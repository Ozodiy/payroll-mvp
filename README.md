# Hisob

A demo payroll app for one fictional Uzbek company ("Demo Savdo MChJ", fake TIN, 20 invented employees). It shows the whole loop: employees → monthly attendance → payroll run → breakdown → lock.

> **Rates are demo assumptions, not legal advice.** Standard days, overtime multiplier, income tax % and social % are placeholders stored in Settings. They are not law.

Built with Next.js (App Router), TypeScript, Tailwind and Supabase. Money is whole so'm.

## Screens

1. **Dashboard** – headcount, last locked payroll total, blockers.
2. **Employees** – list, search, create, edit, archive; one fixed bonus and one fixed deduction each.
3. **Attendance** – pick a month, edit work days, absent days and overtime hours, save as a draft; optional CSV import (`name, work_days, absent_days, overtime_hours`).
4. **Payroll** – create or recalculate a draft for a month, see gross, tax, social, other deductions and net per employee, open any name for the full breakdown, then lock. A locked run is read-only and never changes when an employee is edited later.
5. **Settings** – company name and the demo rates, plus **Qoidalar** (company rules, see below).

Plus a login page. The only payroll formula lives in `lib/payroll/calculate.ts` (pure TypeScript, no React) and is covered by `npm test`.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. `ANTHROPIC_API_KEY` is optional and only needed for the AI rule assistant.
3. In your Supabase project, run `supabase/migrations/0001_init.sql` and then `0002_rule_sets.sql` (SQL Editor).
4. `npm run setup:admin` – creates the company and the admin user.
5. `npm run seed:reset` – loads 20 fake employees and a draft attendance month (2026-11). Run it again any time to reset the demo data.
6. `npm test` – runs the calculator tests.
7. `npm run dev` – open http://localhost:3000 and sign in with the admin email and password.

## Company rules and the AI assistant

The calculator (`lib/payroll/calculate.ts`) runs a fixed pipeline: earnings → employee withholdings → capped fixed deduction → net, with employer-side costs kept separate. What a company can change is **data**, a rule set made of a few rule types:

- `withholding` – a percent of gross taken from the employee, or paid by the employer (does not reduce net); can be computed after earlier withholdings.
- `bonus_pct` – a company-wide bonus as a percent of base salary.
- `deduction_cap` – caps an employee's fixed deduction at a percent of gross.
- plus three parameters: standard work days, hours per day, overtime multiplier.

Rule sets are versioned with an effective date. A set starts as a **draft**; only an **approved** set is used, and an approved set cannot be edited or deleted. A payroll run stores which set it used and a full copy, so locked months never change. With no approved set, the demo rates from Settings apply.

**AI rule assistant** (Settings → Qoidalar): paste the company's policy text; the AI proposes rule changes with a verbatim quote for each. Every proposal is validated in code (allowed types, value ranges, the quote must really appear in the pasted text), you tick what you want, it is saved as a draft, and a person approves it. The AI never calculates pay. Only the policy text and the current rules are sent, never employee names or salaries.

`npm run eval:rules` runs a live evaluation of the assistant on sample policy texts (spends API credits; needs `ANTHROPIC_API_KEY` or `ant auth login`).

## Not included

PDF payslips and registers, 1C, Telegram, billing, AI, multiple roles, corrections to locked runs.
