-- Payroll MVP schema. Every row carries company_id. All rates are DEMO values.
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tin text,
  standard_days int not null default 22,
  hours_per_day int not null default 8,
  overtime_multiplier numeric not null default 1.5,
  income_tax_pct numeric not null default 12,
  social_pct numeric not null default 1,
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references companies(id),
  email text,
  role text not null default 'admin'
);

create table employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  full_name text not null,
  position text,
  hire_date date,
  base_salary bigint not null default 0,
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now()
);

create table pay_components (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  employee_id uuid not null references employees(id) on delete cascade,
  kind text not null check (kind in ('bonus','deduction')),
  label text not null,
  amount bigint not null check (amount >= 0)
);

create table attendance_months (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  period date not null, -- first day of month
  status text not null default 'draft',
  unique (company_id, period)
);

create table attendance_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  attendance_month_id uuid not null references attendance_months(id) on delete cascade,
  employee_id uuid not null references employees(id),
  work_days numeric not null default 0,
  absent_days numeric not null default 0,
  overtime_hours numeric not null default 0,
  unique (attendance_month_id, employee_id)
);

create table payroll_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  period date not null,
  status text not null default 'draft' check (status in ('draft','locked')),
  rates_snapshot jsonb not null,
  total_net bigint not null default 0,
  locked_at timestamptz,
  created_at timestamptz not null default now()
);

create table payroll_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  run_id uuid not null references payroll_runs(id) on delete cascade,
  employee_id uuid not null references employees(id),
  employee_snapshot jsonb not null, -- name, salary, components frozen at calc time
  gross bigint not null,
  tax bigint not null,
  social bigint not null,
  other_deductions bigint not null default 0,
  net bigint not null,
  breakdown jsonb not null
);

-- Row level security: a user sees only their own company's rows.
create function current_company_id() returns uuid
language sql stable security definer set search_path = public as
$$ select company_id from users where id = auth.uid() $$;

do $$
declare t text;
begin
  foreach t in array array['employees','pay_components','attendance_months','attendance_lines','payroll_runs','payroll_lines'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for all using (company_id = current_company_id()) with check (company_id = current_company_id())', t||'_co', t);
  end loop;
end $$;

alter table companies enable row level security;
create policy companies_co on companies for all using (id = current_company_id()) with check (id = current_company_id());
alter table users enable row level security;
create policy users_self on users for select using (id = auth.uid());

-- Locked runs are immutable.
create function block_locked_edit() returns trigger language plpgsql as $$
begin
  if (select status from payroll_runs where id = coalesce(new.run_id, old.run_id)) = 'locked' then
    raise exception 'Payroll run is locked';
  end if;
  return coalesce(new, old);
end $$;
create trigger payroll_lines_locked before insert or update or delete on payroll_lines
  for each row execute function block_locked_edit();
