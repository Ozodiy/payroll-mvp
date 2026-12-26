-- One payroll run per company and month. Run after 0004.
-- If duplicates exist this STOPS and lists them. It never deletes anything: review them and remove the extras by hand.
do $$
declare dupes text;
begin
  select string_agg(format('%s %s (%s runs: %s)', company_id, to_char(period, 'YYYY-MM'), n, ids), E'\n')
    into dupes
  from (
    select company_id, period, count(*) as n, string_agg(id::text || ':' || status, ', ') as ids
    from payroll_runs group by company_id, period having count(*) > 1
  ) d;
  if dupes is not null then
    raise exception E'Duplicate payroll runs found. Nothing was changed. Remove the extra runs, then run this file again:\n%', dupes;
  end if;
end $$;

alter table payroll_runs add constraint payroll_runs_company_period_key unique (company_id, period);
