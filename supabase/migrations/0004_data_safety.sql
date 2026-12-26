-- Part 2: safe data, enforced in the database. Run after 0003.
-- The service role (seed script, no auth.uid()) bypasses these checks on purpose, so demo data can be reset.

-- ---------------------------------------------------------------- roles
alter table users add constraint users_role_chk check (role in ('admin','accountant','viewer'));

create function current_app_role() returns text
language sql stable security definer set search_path = public as
$$ select role from users where id = auth.uid() $$;

-- Reads stay open to everyone in the company. Writes need admin or accountant.
do $$
declare t text;
begin
  foreach t in array array['employees','pay_components','attendance_months','attendance_lines','payroll_runs','payroll_lines','rule_sets'] loop
    execute format('drop policy if exists %I on %I', t || '_co', t);
    execute format('create policy %I on %I for select using (company_id = current_company_id())', t || '_sel', t);
    execute format('create policy %I on %I for insert with check (company_id = current_company_id() and current_app_role() in (''admin'',''accountant''))', t || '_ins', t);
    execute format('create policy %I on %I for update using (company_id = current_company_id() and current_app_role() in (''admin'',''accountant'')) with check (company_id = current_company_id() and current_app_role() in (''admin'',''accountant''))', t || '_upd', t);
    execute format('create policy %I on %I for delete using (company_id = current_company_id() and current_app_role() in (''admin'',''accountant''))', t || '_del', t);
  end loop;
end $$;

-- Settings: only an admin can change the company row. Nobody signed in can create or delete companies.
drop policy companies_co on companies;
create policy companies_sel on companies for select using (id = current_company_id());
create policy companies_upd on companies for update
  using (id = current_company_id() and current_app_role() = 'admin')
  with check (id = current_company_id() and current_app_role() = 'admin');

-- ---------------------------------------------------------------- payroll runs
-- New runs start as drafts. A locked run cannot be updated, unlocked or deleted.
-- A draft becomes locked only inside lock_payroll_run() (it sets app.locking for its own transaction).
create function payroll_runs_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.locked_at is not null then
      raise exception 'New payroll runs must start as draft';
    end if;
    return new;
  end if;
  if old.status = 'locked' then raise exception 'Payroll run is locked'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.status = 'locked' and coalesce(current_setting('app.locking', true), '') <> 'on' then
    raise exception 'Payroll runs can only be locked with lock_payroll_run()';
  end if;
  if new.status = 'draft' and new.locked_at is not null then raise exception 'A draft has no lock time'; end if;
  if new.company_id <> old.company_id or new.period <> old.period then
    raise exception 'The company and month of a run cannot change';
  end if;
  return new;
end $$;
create trigger payroll_runs_guard before insert or update or delete on payroll_runs
  for each row execute function payroll_runs_guard();

-- ---------------------------------------------------------------- payroll lines
-- Replaces the 0001 function. Checks the OLD and the NEW run, so a line cannot be moved out of or into a locked run.
create or replace function block_locked_edit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_op in ('UPDATE','DELETE') and exists (select 1 from payroll_runs where id = old.run_id and status = 'locked') then
    raise exception 'Payroll run is locked';
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if exists (select 1 from payroll_runs where id = new.run_id and status = 'locked') then
      raise exception 'Payroll run is locked';
    end if;
    if not exists (select 1 from payroll_runs where id = new.run_id and company_id = new.company_id) then
      raise exception 'The line and its run must belong to the same company';
    end if;
  end if;
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------- rule sets
-- New sets start as drafts. Only an admin can approve; approval is stamped by the database. Approved sets are immutable.
create function rule_sets_insert_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is null then return new; end if;
  if new.status <> 'draft' or new.approved_by is not null or new.approved_at is not null then
    raise exception 'New rule sets must start as draft';
  end if;
  return new;
end $$;
create trigger rule_sets_insert_guard before insert on rule_sets
  for each row execute function rule_sets_insert_guard();

create or replace function block_approved_rule_set_edit() returns trigger language plpgsql as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if old.status = 'approved' then raise exception 'Approved rule set cannot be changed'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.status = 'approved' then
    if current_app_role() <> 'admin' then raise exception 'Only an admin can approve rule sets'; end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  else
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- save a draft in one transaction
create function save_payroll_draft(p_period date, p_rules jsonb, p_rule_set_id uuid, p_lines jsonb) returns uuid
language plpgsql as $$
declare
  v_company uuid := current_company_id();
  v_id uuid;
  v_status text;
  v_total bigint;
begin
  if current_app_role() not in ('admin','accountant') then raise exception 'Not allowed'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'A payroll draft needs at least one line';
  end if;
  select coalesce(sum((l->>'net')::bigint), 0) into v_total from jsonb_array_elements(p_lines) l;

  select id, status into v_id, v_status from payroll_runs where company_id = v_company and period = p_period for update;
  if v_id is null then
    insert into payroll_runs (company_id, period, status, rates_snapshot, rule_set_id, total_net)
      values (v_company, p_period, 'draft', p_rules, p_rule_set_id, v_total) returning id into v_id;
  else
    if v_status = 'locked' then raise exception 'Payroll run is locked'; end if;
    update payroll_runs set rates_snapshot = p_rules, rule_set_id = p_rule_set_id, total_net = v_total where id = v_id;
    delete from payroll_lines where run_id = v_id;
  end if;

  insert into payroll_lines (company_id, run_id, employee_id, employee_snapshot, gross, tax, social, other_deductions, net, breakdown, employer_costs)
  select v_company, v_id, (l->>'employee_id')::uuid, l->'employee_snapshot',
         (l->>'gross')::bigint, (l->>'tax')::bigint, (l->>'social')::bigint, (l->>'other_deductions')::bigint, (l->>'net')::bigint,
         l->'breakdown', coalesce(l->'employer_costs', '[]'::jsonb)
  from jsonb_array_elements(p_lines) l;
  return v_id;
end $$;

-- ---------------------------------------------------------------- lock
-- A fingerprint of a run's saved lines. The server action reads it, recalculates and compares every amount,
-- then passes the same fingerprint to lock_payroll_run(): if the lines changed in between, locking is refused.
create function payroll_lines_digest(p_run_id uuid) returns text
language sql stable as $$
  select coalesce(
    md5(string_agg(concat_ws('|', employee_id, gross, tax, social, other_deductions, net, employer_costs::text, breakdown::text), E'\n' order by employee_id)),
    md5(''))
  from payroll_lines where run_id = p_run_id
$$;

create function lock_payroll_run(p_period date, p_digest text) returns uuid
language plpgsql as $$
declare v_run payroll_runs%rowtype;
begin
  if current_app_role() not in ('admin','accountant') then raise exception 'Not allowed'; end if;
  select * into v_run from payroll_runs where company_id = current_company_id() and period = p_period for update;
  if not found then raise exception 'There is no payroll run for this month'; end if;
  if v_run.status <> 'draft' then raise exception 'Only a draft can be locked'; end if;
  if payroll_lines_digest(v_run.id) is distinct from p_digest then raise exception 'The draft changed after it was checked'; end if;
  perform set_config('app.locking', 'on', true);
  update payroll_runs set status = 'locked', locked_at = now() where id = v_run.id;
  perform set_config('app.locking', 'off', true);
  return v_run.id;
end $$;

revoke execute on function save_payroll_draft(date, jsonb, uuid, jsonb) from public;
revoke execute on function lock_payroll_run(date, text) from public;
revoke execute on function payroll_lines_digest(uuid) from public;
grant execute on function save_payroll_draft(date, jsonb, uuid, jsonb) to authenticated;
grant execute on function lock_payroll_run(date, text) to authenticated;
grant execute on function payroll_lines_digest(uuid) to authenticated;
