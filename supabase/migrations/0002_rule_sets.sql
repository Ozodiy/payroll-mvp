-- Versioned company rule sets. A set is created as a draft and becomes usable only after a human approves it.
create table rule_sets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  effective_from date not null,
  status text not null default 'draft' check (status in ('draft','approved')),
  rules jsonb not null,
  source text not null default 'manual' check (source in ('manual','ai')),
  note text,
  evidence jsonb,                       -- AI proposals: the quoted source passages
  created_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

alter table rule_sets enable row level security;
create policy rule_sets_co on rule_sets for all
  using (company_id = current_company_id()) with check (company_id = current_company_id());

-- Approved sets are immutable for signed-in users. (The service role, used by the reset script, has no auth.uid().)
create function block_approved_rule_set_edit() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and old.status = 'approved' then
    raise exception 'Approved rule set cannot be changed';
  end if;
  return coalesce(new, old);
end $$;
create trigger rule_sets_immutable before update or delete on rule_sets
  for each row execute function block_approved_rule_set_edit();

-- Which rule set a run used (null = the default demo rates from Settings).
alter table payroll_runs add column rule_set_id uuid references rule_sets(id);
