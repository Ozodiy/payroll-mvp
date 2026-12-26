-- Part 1: correct pay. Run after 0001 and 0002.

-- 1) Social tax default: 12%, paid by the employer (DEMO value).
alter table companies alter column social_pct set default 12;
-- The demo company still carries the old 1% default. Change it only if it was never edited.
update companies set social_pct = 12 where social_pct = 1;

-- 2) Norm days per attendance month (editable). Backfilled from the company's standard days.
alter table attendance_months add column norm_days numeric not null default 22 check (norm_days > 0);
update attendance_months am set norm_days = c.standard_days from companies c where c.id = am.company_id;

-- 3) Overtime: existing overtime_hours stays the 1.5x value; add hours paid at 2x.
alter table attendance_lines add column overtime_hours_2x numeric not null default 0 check (overtime_hours_2x >= 0);

-- 4) Joiners and leavers.
alter table employees add column termination_date date;

-- 5) Employer costs are saved with each payroll line. Old lines get an empty list.
alter table payroll_lines add column employer_costs jsonb not null default '[]'::jsonb;
