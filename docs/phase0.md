# Payroll MVP — Phase 0 note (working name: "Hisob")

> Every rate below is a DEMO assumption, not law and not legal advice. Money is integer so'm.
> Updated after the pay-rules review. The original sketch had employee social 1%, no norm days and one overtime rate; those are gone. Full details: [WIKI.md](WIKI.md) and the README.

## Screens (5)
1. **Dashboard** – headcount, last locked total, blockers (no attendance, zero salary) for the month being worked on.
2. **Employees** – list, search, create, edit, archive (asks for the last working day); fixed bonus / fixed deduction.
3. **Attendance** – pick month, set the month's norm days, grid: scheduled days, absent days, overtime hours at 1.5×, overtime hours at 2×; save as draft; optional CSV.
4. **Payroll** – create draft for month, table (gross, tax, other deductions, net, employer cost), row → breakdown, recalc, lock, payslip and register PDFs.
5. **Settings** – company name, demo rates, demo disclaimer (admin only), link to company rules.
(+ Login page)

## Tables (all rows carry company_id)
companies, users, employees, pay_components, attendance_months, attendance_lines, payroll_runs, payroll_lines, rule_sets

## Demo rates (Settings)
standard_days = 22 · hours_per_day = 8 · overtime 1.5× (first 2 h of a day) and 2× (after that) · income_tax = 12% (X, demo) · employer social = 12% (Y, demo)

## Demo formulas
- worked = work_days (scheduled) − absent_days
- daily = base / norm_days; hourly = daily / hours_per_day (norm_days is set per attendance month, default standard_days)
- unpaid_days = max(0, norm_days − worked); absence_deduction = unpaid_days × daily
- overtime = hours_1.5× × hourly × 1.5 + hours_2× × hourly × 2
- gross = base − absence_deduction + overtime + fixed_bonus
- tax = gross × 12%, of which INPS = gross × 0.1% (counted inside the tax; display only)
- employer social = gross × 12% (a company cost; never reduces net)
- fixed_deduction is limited to the money left after tax; the rest is a warning
- net = gross − tax − fixed_deduction
- Rounding: round each line to whole so'm (half up).

## Calculator cases (base = 4,400,000 → daily 200,000, hourly 25,000)
| # | Case | Inputs | Gross | Tax 12% | Other ded. | Net | Employer social 12% |
|---|------|--------|-------|---------|-----------|-----|-----|
| 1 | Full month | 22 scheduled, 0 absent | 4,400,000 | 528,000 (INPS 4,400 + budget 523,600) | 0 | 3,872,000 | 528,000 |
| 2 | 2 unpaid absences | 22 scheduled, 2 absent | 4,000,000 | 480,000 | 0 | 3,520,000 | 480,000 |
| 3 | Overtime 1.5× | 10 h | 4,775,000 | 573,000 | 0 | 4,202,000 | 573,000 |
| 4 | Overtime 2× | 4 h | 4,600,000 | 552,000 | 0 | 4,048,000 | 552,000 |
| 5 | One fixed bonus | bonus 500,000 | 4,900,000 | 588,000 | 0 | 4,312,000 | 588,000 |
| 6 | One fixed deduction | ded 200,000 | 4,400,000 | 528,000 | 200,000 | 3,672,000 | 528,000 |
| 7 | Bonus + absence | abs 1, bonus 500,000 | 4,700,000 | 564,000 | 0 | 4,136,000 | 564,000 |
| 8 | Joiner mid-month | 5 scheduled days | 1,000,000 | 120,000 | 0 | 880,000 | 120,000 |
| 9 | Zero worked days | scheduled 0, or all absent | 0 | 0 | 0 (skipped, flagged) | 0 | 0 |
| 10 | Deduction too large | ded 5,000,000 | 4,400,000 | 528,000 | 3,872,000 (1,128,000 not deducted) | 0 | 528,000 |
| 11 | Locked run immutable | lock, then edit employee salary | run lines unchanged | | | same as before | |
| 12 | Determinism | same inputs twice | identical output | | | same net | |

Decisions:
- Zero worked days: gross = 0 and net = 0 (never negative); fixed deduction is not applied and a warning line appears in the breakdown.
- Mid-month joiners and leavers are in the MVP now: anyone employed for any part of the month is on the payroll, and the days they did not work are unpaid (norm_days − worked).
- Deduction larger than the money left after tax: the deduction is limited, net is 0, the rest is shown as a warning and is not carried forward.

## Seed company (fictional)
"Demo Savdo MChJ", fake TIN 000000000, 21 fake employees (no real people; one joiner and one leaver in the demo month), one month: 2026-11.

## Out of scope
1C, my.mehnat.uz, Telegram, billing, real legal rates, corrections to locked runs. (AI is only an optional helper that drafts rule changes for a human to approve; it never calculates pay.)
