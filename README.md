# Hisob

A demo payroll app for one fictional Uzbek company ("Demo Savdo MChJ", fake TIN, 21 invented employees). It shows the whole loop: employees → monthly attendance → payroll run → breakdown → lock.

> **Rates are demo assumptions, not legal advice.** Standard days, overtime multipliers, income tax % and social % are placeholders stored in Settings. They are not law.

Built with Next.js (App Router), TypeScript, Tailwind and Supabase. Money is whole so'm.

**Full documentation: [docs/WIKI.md](docs/WIKI.md)** (how it works, every file, the safety rules).

## Screens

1. **Dashboard** – headcount, last locked payroll total, blockers.
2. **Employees** – list, search, create, edit, archive; one fixed bonus and one fixed deduction each.
3. **Attendance** – pick a month, set the month's **norm days**, then edit scheduled days, absent days and overtime hours (at 1.5× and at 2×), save as a draft; optional CSV import (`name, work_days, absent_days, overtime_hours, overtime_hours_2x`; the last column is optional). Only people employed for part of the month appear.
4. **Payroll** – create or recalculate a draft for a month, see gross, tax (with the INPS part), other deductions and net per employee, plus the **employer cost** (separate from net), open any name for the full breakdown, then lock. A locked run is read-only and never changes when an employee is edited later.
5. **Settings** – company name and the demo rates, plus **Qoidalar** (company rules, see below).

Plus a login page. The only payroll formula lives in `lib/payroll/calculate.ts` (pure TypeScript, no React) and is covered by `npm test`.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. `ANTHROPIC_API_KEY` is optional and only needed for the AI rule assistant.
3. In your Supabase project, run the files in `supabase/migrations/` in numeric order (SQL Editor): `0001_init.sql`, `0002_rule_sets.sql`, `0003_pay_rules.sql`, `0004_data_safety.sql`, `0005_unique_run_per_month.sql`. `0005` stops with a list if a month has more than one payroll run (it never deletes anything); remove the extras by hand and run it again.
4. `npm run setup:admin` – creates the company and the admin user.
5. `npm run seed:reset` – loads 21 fake employees (one joiner and one leaver in November) and a draft attendance month (2026-11). Run it again any time to reset the demo data.
6. `npm test` – runs the calculator tests and the database safety tests (an in-memory Postgres with the real migrations; no Supabase needed).
7. `npm run dev` – open http://localhost:3000 and sign in with the admin email and password.

## How pay is calculated (demo rates)

All of this lives in `lib/payroll/calculate.ts`.

- **Days.** `work_days` is the employee's *scheduled* days; worked = scheduled − absent. Unpaid days = `norm_days` − worked (never below 0). `norm_days` belongs to the attendance month (default: the rule set's standard days, editable). Daily rate = base ÷ `norm_days`; hourly = daily ÷ hours per day. No worked days → gross 0, net 0, warning.
- **Overtime.** Hours at 1.5× (first 2 hours of a day) and hours at 2× (after that) are entered separately. `overtime_hours` is the 1.5× column; `overtime_hours_2x` is the 2× column.
- **Income tax** 12% of gross. **INPS** is 0.1% of gross and is counted *inside* that 12% (shown as INPS + state budget); it never changes net.
- **Social tax** 12%, paid by the **employer**: shown as an employer cost, never subtracted from net. A rule set that charges "social" to the employee still works but shows a warning.
- **Fixed deduction** is limited to the money left after tax, so net is never below 0; the part not taken is shown as a warning.
- **Who is on the payroll.** Anyone employed for any part of the month, even if archived since. Archiving asks for a last working day (`termination_date`); an archived employee without one is excluded.

## Safe data (enforced in the database)

Row level security and triggers, not only the UI:

- **Roles** (`users.role`): `admin` and `accountant` can edit; `viewer` can only read. Only `admin` can approve a rule set or change Settings. Change a role in the SQL editor, e.g. `update users set role = 'accountant' where email = '...'`.
- **Locked runs** cannot be updated, unlocked or deleted by a signed-in user. Their lines cannot be changed, deleted, or moved into or out of a run.
- **One run per company and month** (unique constraint).
- **New runs and rule sets start as `draft`.** A run is locked only by `lock_payroll_run()`; a rule set is approved only by an admin, and the database stamps who and when. Approved sets are immutable.
- **Saving a draft** is one transaction (`save_payroll_draft()`): a failure leaves the previous draft untouched.
- **Locking** recalculates on the server first. It refuses if anyone on the payroll has no attendance, or if any saved amount (not only net) differs from a fresh calculation. The database then refuses if the saved lines changed in between.
- The service-role seed script has no signed-in user, so it can still reset demo data.

What the database cannot check: it cannot recompute pay (that maths is TypeScript only), so "the draft is up to date" is checked in the server action. A user who calls `lock_payroll_run()` directly through the API, with the fingerprint of their own draft, skips that recalculation.

## Company rules and the AI assistant

The calculator (`lib/payroll/calculate.ts`) runs a fixed pipeline: earnings → employee withholdings → capped fixed deduction → net, with employer-side costs kept separate. What a company can change is **data**, a rule set made of a few rule types:

- `withholding` – a percent of gross taken from the employee, or paid by the employer (does not reduce net); can be computed after earlier withholdings.
- `bonus_pct` – a company-wide bonus as a percent of base salary.
- `deduction_cap` – caps an employee's fixed deduction at a percent of gross.
- plus four parameters: standard work days, hours per day, and the overtime multipliers (1.5× for the first 2 hours of a day, 2× after that; older sets without the 2× value use 2).

Rule sets are versioned with an effective date. A set starts as a **draft**; only an **approved** set is used, and an approved set cannot be edited or deleted. A payroll run stores which set it used and a full copy, so locked months never change. With no approved set, the demo rates from Settings apply.

**AI rule assistant** (Settings → Qoidalar): paste the company's policy text; the AI proposes rule changes with a verbatim quote for each. Every proposal is validated in code (allowed types, value ranges, the quote must really appear in the pasted text), you tick what you want, it is saved as a draft, and a person approves it. The AI never calculates pay. Only the policy text and the current rules are sent, never employee names or salaries.

`npm run eval:rules` runs a live evaluation of the assistant on sample policy texts (spends API credits; needs `ANTHROPIC_API_KEY` or `ant auth login`).

## Not included

1C, Telegram, billing, corrections to locked runs.
