> NOTE: superseded by the README ("How pay is calculated"): social tax is now 12% paid by the employer, unpaid days use norm_days, overtime has two rates. The table below is the original Phase 0 sketch.

# Payroll MVP — Phase 0 note (working name: "Hisob")

> Every rate below is a DEMO assumption, not law and not legal advice. Money is integer so'm.

## Screens (5)
1. **Dashboard** – headcount, last locked total, blockers (no attendance, zero salary).
2. **Employees** – list, search, create, edit, archive; fixed bonus / fixed deduction.
3. **Attendance** – pick month, grid: work days, absent days, overtime hours; save as draft; optional CSV.
4. **Payroll** – create draft for month, table (gross, tax, other deductions, net), row → breakdown, recalc, lock.
5. **Settings** – company name, demo rates, demo disclaimer.
(+ Login page)

## Tables (all rows carry company_id)
companies, users, employees, pay_components, attendance_months, attendance_lines, payroll_runs, payroll_lines

## Demo rates (Settings)
standard_days = 22 · hours_per_day = 8 · overtime_multiplier = 1.5 · income_tax = 12% (X, demo) · social = 1% (Y, demo)

## Demo formulas
- daily = base / standard_days; hourly = daily / hours_per_day
- absence_deduction = absent_days × daily
- overtime = overtime_hours × hourly × multiplier
- gross = base − absence_deduction + overtime + fixed_bonus
- tax = gross × tax%; social = gross × social%
- net = gross − tax − social − fixed_deduction
- Rounding: round each line to whole so'm (half up).

## 10 calculator cases (base = 4,400,000 → daily 200,000, hourly 25,000)
| # | Case | Inputs | Gross | Tax 12% | Social 1% | Other ded. | Net |
|---|------|--------|-------|---------|-----------|-----------|-----|
| 1 | Full month | 22 days, 0 abs | 4,400,000 | 528,000 | 44,000 | 0 | 3,828,000 |
| 2 | 2 unpaid absences | abs 2 | 4,000,000 | 480,000 | 40,000 | 0 | 3,480,000 |
| 3 | Overtime only | OT 10h | 4,775,000 | 573,000 | 47,750 | 0 | 4,154,250 |
| 4 | One fixed bonus | bonus 500,000 | 4,900,000 | 588,000 | 49,000 | 0 | 4,263,000 |
| 5 | One fixed deduction | ded 200,000 | 4,400,000 | 528,000 | 44,000 | 200,000 | 3,628,000 |
| 6 | Bonus + absence | abs 1, bonus 500,000 | 4,700,000 | 564,000 | 47,000 | 0 | 4,089,000 |
| 7 | Zero work days | work_days 0 | 0 | 0 | 0 | 0 (skipped, flagged) | 0 |
| 8 | New hire mid-month | — | LATER (not in MVP) | | | | |
| 9 | Locked run immutable | lock, then edit employee salary | run lines unchanged | | | | same as before |
| 10 | Determinism | same inputs twice | identical output | | | | same net |

Decision for #7: if work_days = 0, gross = 0 and net = 0 (never negative); fixed deduction is not applied and a warning line appears in the breakdown.

## Seed company (fictional)
"Demo Savdo MChJ", fake TIN 000000000, 20 fake employees (no real people), one month: 2026-11.

## Out of scope
1C, my.mehnat.uz, Telegram, billing, AI, mid-month hires, real legal rates, multi-user roles.
