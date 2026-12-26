# Hisob Wiki

Everything about this codebase: what it does, how the pieces fit, what each file is for, and the rules you must not break.

> **Hisob is a demo.** The company ("Demo Savdo MChJ"), its TIN and its 21 employees are invented. All rates are **demo assumptions, not legal advice** until an accountant signs them off.

---

## Contents

1. [What Hisob is](#1-what-hisob-is)
2. [Tech stack](#2-tech-stack)
3. [Run it](#3-run-it)
4. [The big picture](#4-the-big-picture)
5. [The month cycle](#5-the-month-cycle)
6. [How pay is calculated](#6-how-pay-is-calculated)
7. [Rule sets](#7-rule-sets-company-rules)
8. [The AI rule assistant](#8-the-ai-rule-assistant)
9. [Database](#9-database)
10. [Safety rules in the database](#10-safety-rules-in-the-database)
11. [Roles](#11-roles)
12. [Screens](#12-screens)
13. [PDFs](#13-pdfs)
14. [File map](#14-file-map)
15. [Tests](#15-tests)
16. [Scripts](#16-scripts)
17. [Environment variables](#17-environment-variables)
18. [Golden rules](#18-golden-rules)
19. [Common tasks](#19-common-tasks)
20. [Known limits and open questions](#20-known-limits-and-open-questions)
21. [Glossary](#21-glossary)

---

## 1. What Hisob is

A small payroll web app for **one company**. It covers the loop that a payroll clerk repeats every month:

```
employees  →  monthly attendance  →  payroll run (draft)  →  check  →  lock  →  payslip + register PDFs
```

- The UI text is **Uzbek (Latin script)**.
- Money is **whole so'm** (integers, no decimals).
- One company per database. Every row still carries a `company_id`, and row level security keeps companies apart.

What it is **not**: multi-company billing, 1C or Telegram integration, corrections to locked months (not built yet).

---

## 2. Tech stack

| Part | Choice | Notes |
|---|---|---|
| Web framework | Next.js 16 (App Router) | Not the Next.js older docs describe. `AGENTS.md` says to read `node_modules/next/dist/docs/` before changing framework-level code. |
| Language | TypeScript, React 19 | |
| Styling | Tailwind 4 | Design tokens and component classes are in `app/globals.css`. |
| Database and login | Supabase (Postgres, Auth, RLS) | |
| PDFs | `@react-pdf/renderer` | Font: Noto Sans, so Uzbek letters (oʻ gʻ) print correctly. |
| AI | `@anthropic-ai/sdk`, model `claude-opus-5-5` | Only drafts rule changes. Optional. |
| Tests | Vitest, PGlite (in-memory Postgres) | |

Next.js 16 specifics used here:
- **`proxy.ts`** replaces `middleware.ts` (it guards every route).
- **`cacheComponents: true`** in `next.config.ts`: anything that reads cookies or the database must be inside `<Suspense>`. That is why every page is a small shell around an `async` inner component.
- Server Actions (`"use server"`) do all writes. There is no separate REST API except the two PDF routes.

---

## 3. Run it

```bash
npm install
cp .env.example .env.local      # fill in the Supabase keys, see section 17
# In the Supabase SQL editor run supabase/migrations/0001 … 0005 in order
npm run setup:admin             # creates the company and the admin user
npm run seed:reset              # 21 fake employees + a draft attendance month (2026-11)
npm run dev                     # http://localhost:3000
```

Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env.local`. If login says "Elektron pochta yoki parol noto‘g‘ri", the password does not match; run `npm run setup:admin` again.

Other commands: `npm test`, `npm run lint`, `npm run build`, `npm run eval:rules` (spends AI credits).

---

## 4. The big picture

```
Browser
  │  pages (React Server Components) read data, forms call Server Actions
  ▼
proxy.ts ─ every request: not signed in → /login
  ▼
app/(app)/*  pages + actions.ts
  │
  ├── lib/payroll/*   pure maths + rule sets   (NO database access in calculate.ts)
  ├── lib/auth.ts     who is signed in, which role
  ├── lib/ai/rules.ts Claude: drafts rule proposals from policy text
  ├── lib/pdf/*       payslip and register layouts
  ▼
Supabase (Postgres)
  tables + RLS + triggers + 3 SQL functions   ← the last line of defence
```

Two ideas run through the whole design:

1. **One calculator.** All pay maths is in `lib/payroll/calculate.ts`, pure TypeScript with no React and no I/O. The screens, the PDFs and the lock check all use its output; nothing else re-implements pay.
2. **Saved means final.** A payroll line stores its own result (amounts and a line-by-line breakdown). Locked months are only ever *read* from those saved lines. PDFs never recalculate.

---

## 5. The month cycle

1. **Employees** – maintain people, base salary, one fixed bonus, one fixed deduction.
2. **Attendance** – pick a month, set the month's **norm days**, enter for each person who worked: scheduled days, absent days, overtime hours at 1.5×, overtime hours at 2×. Saved as a draft attendance month. CSV import is available.
3. **Payroll** – the page shows a live calculation. **Qoralama yaratish** saves it as a *draft run* (one database transaction). **Qayta hisoblash** replaces the draft.
4. **Check** – open any name for the full breakdown. Warnings appear for people missing attendance, for approved rule sets that charge social tax to the employee, and when the draft is out of date.
5. **Lock (Oyni qulflash)** – the server recalculates and compares every amount with the saved draft. If anything differs, or someone has no attendance, locking is refused. Otherwise the run becomes read-only forever.
6. **PDFs** – download a payslip per employee and a register for the month (locked months only).
7. **Next month** – the payroll page compares against the previous locked month and lists who changed and why.

Who appears in a month is decided by one rule (`lib/payroll/employment.ts`): anyone employed for **any part of the month**, including someone archived since. An archived employee with no termination date is excluded.

---

## 6. How pay is calculated

All of it lives in `lib/payroll/calculate.ts` (`calculateWithRules`; `calculate` is a thin wrapper that builds the default rule set from simple rates). Rounding: each line is rounded to whole so'm, half up.

### Inputs

| Input | Meaning |
|---|---|
| `baseSalary` | Monthly salary |
| `fixedBonus`, `fixedDeduction` | Per-employee fixed amounts |
| `workDays` | **Scheduled** days for this employee this month |
| `absentDays` | Days absent among the scheduled ones |
| `overtimeHours` | Hours paid at the first multiplier (1.5×, first 2 hours of a day) |
| `overtimeHours2` | Hours paid at the second multiplier (2×, hours after that) |
| `normDays` | The month's norm (defaults to the rule set's `standardDays`) |

### Steps

1. **Worked days** = `workDays − absentDays`. If this is 0 or less → gross 0, net 0, a warning line, and bonus/deduction are skipped.
2. **Daily rate** = base ÷ `normDays`. **Hourly rate** = daily ÷ hours per day.
3. **Unpaid days** = `max(0, normDays − worked)`. **Absence** = unpaid days × daily rate. So a 5-day joiner in a 22-day month loses 17 days of pay.
4. **Overtime** = hours at 1.5× × hourly × `overtimeMultiplier`, plus hours at 2× × hourly × `overtimeMultiplier2`.
5. **Gross** = base − absence + overtime(s) + fixed bonus + any `bonus_pct` rules.
6. **Withholdings**, in rule order. Employee withholdings reduce net. Employer withholdings become **employer costs** and never touch net.
   - **Income tax** (rule code `tax`) – 12% of gross. **INPS** is 0.1% of gross and is counted *inside* that tax: tax = INPS part + state budget part. The split is only for display; net is unchanged.
   - **Social tax** (code `social`) – 12%, paid by the **employer**, so it is an employer cost.
7. **Fixed deduction** – first capped by a `deduction_cap` rule if there is one, then limited to the money left after tax. Whatever could not be taken becomes a warning line ("Ushlanmadi …") and `notDeducted`.
8. **Net** = gross − tax − employee social − other deductions. Never below 0 in practice (see limits).

### Worked example (demo rates)

Base 4 400 000, norm 22, 8 h/day, full month:

| | so'm |
|---|---|
| Gross | 4 400 000 |
| Income tax 12% | 528 000 (INPS 4 400 + budget 523 600) |
| Net | **3 872 000** |
| Employer social 12% | 528 000 (company cost, not in net) |

Other checks used in the tests: 5 scheduled days → gross 1 000 000, net 880 000; 22 scheduled / 2 absent → gross 4 000 000, net 3 520 000; 10 h at 1.5× → gross 4 775 000; 4 h at 2× → gross 4 600 000; deduction 5 000 000 → net 0, 1 128 000 not deducted.

### What the result contains

`PayrollResult`: `gross, tax, taxInps, taxBudget, social, otherDeductions, net, notDeducted, breakdown[], employerCosts[]`.

`breakdown` is the ordered list shown on screen and in the payslip. Each line has `code`, an English `label`, `amount` (negative for deductions) and an optional `note`. Codes: `base, absence, overtime, overtime2, bonus, bonus_pct:<code>, gross, tax, social, <custom>, deduction, net, warning, warning_deduction`. Warning lines have amount 0, so the lines always sum to net.

Breakdowns are stored in English and **translated at display time** by `lib/payroll/labels.ts` (by `code`, plus text replacements for notes).

---

## 7. Rule sets (company rules)

The calculator's pipeline is fixed. What a company can change is **data**: a *rule set* (`lib/payroll/rules.ts`).

```ts
RuleSet = {
  version: 1,
  standardDays, hoursPerDay,
  overtimeMultiplier,          // 1.5× rate
  overtimeMultiplier2?,        // 2× rate; older sets omit it → 2
  rules: Rule[]                // max 30
}
```

Rule types:

| Type | Effect |
|---|---|
| `withholding` | A percent of gross taken from the employee, or paid by the employer. Can be computed after earlier employee withholdings (`baseAfter`). Optional `demo` flag. |
| `bonus_pct` | A company-wide bonus as a percent of base salary. |
| `deduction_cap` | Caps an employee's fixed deduction at a percent of gross (only one allowed). |

Validation (`validateRuleSet`): code format `^[a-z][a-z0-9_]{0,31}$`, reserved codes refused, no duplicate codes, percentages 0–100, employee withholdings may not add up to more than 100%, `baseAfter` must point at an earlier employee withholding. Messages are in Uzbek.

### Versions and approval

- Table `rule_sets`: `draft` or `approved`, `effective_from`, `source` (`manual` or `ai`), `evidence` (AI quotes), who approved and when.
- A set starts as **draft**. Only an **admin** approves it. An **approved set can never be edited or deleted** (database trigger).
- `resolveRuleSet` (`lib/payroll/ruleset.ts`) picks the latest *approved* set whose `effective_from` is on or before the month. With none, it builds the **default rules** from the company's Settings columns.
- A run stores the full rule set it used (`rates_snapshot`) and its id (`rule_set_id`), so locked months never change when rules change later.
- `ruleSetWarnings` flags an approved set that charges `social` to the employee (the default is employer-paid).

---

## 8. The AI rule assistant

Settings → Qoidalar → AI yordamchi. Code: `lib/ai/rules.ts`, UI `settings/rules/AiAssistant.tsx`, actions `settings/rules/actions.ts`.

Flow: a person pastes the company's own policy text → Claude proposes rule changes → code validates → the person ticks what they want → saved as a **draft** → an admin approves it.

Safety design:
- The AI **never calculates** pay or tax. It only proposes rule data.
- Only the policy text and the current rules are sent. **Never employee names or salaries.**
- Output uses a JSON schema (structured outputs). Every item must carry a **verbatim quote** that really appears in the pasted text (checked in code, `quoteInText`).
- Every item is validated like a manual rule; failures go to a "rejected" list with a reason.
- Vague or contradictory text becomes a *question* for the accountant, not a guess. Things that don't fit the rule types become "unsupported".
- The save action re-checks everything again on the server (the browser is not trusted).
- Needs `ANTHROPIC_API_KEY` (or `ant auth login`). Without it the UI says "AI sozlanmagan…". Nothing else depends on it.

`npm run eval:rules` runs 8 live cases (overtime, employer social, KPI bonus, cap, vague text, unrelated text, prompt injection, contradiction). It has never been run yet because there is no key in `.env.local`.

---

## 9. Database

Defined by the migrations in `supabase/migrations/` (run in numeric order, never edit an applied one; add a new one).

| Table | Purpose | Notable columns |
|---|---|---|
| `companies` | The company and its default demo rates | `standard_days, hours_per_day, overtime_multiplier, income_tax_pct, social_pct` (default 12) |
| `users` | Links a Supabase auth user to a company and a role | `role`: admin / accountant / viewer |
| `employees` | People | `base_salary`, `hire_date`, `termination_date`, `status` active/archived |
| `pay_components` | One fixed bonus and/or deduction per employee | `kind` bonus/deduction, `amount` |
| `attendance_months` | One per company and month | `period` (first of month), `norm_days` |
| `attendance_lines` | One per employee and month | `work_days, absent_days, overtime_hours` (1.5×), `overtime_hours_2x` |
| `payroll_runs` | One per company and month | `status` draft/locked, `rates_snapshot`, `rule_set_id`, `total_net`, `locked_at` |
| `payroll_lines` | One per employee per run | `employee_snapshot`, `gross, tax, social, other_deductions, net`, `breakdown`, `employer_costs` |
| `rule_sets` | Versioned company rules | see section 7 |

Migrations:

| File | What it does |
|---|---|
| `0001_init.sql` | Eight base tables, RLS (company isolation), `current_company_id()`, locked-line trigger |
| `0002_rule_sets.sql` | `rule_sets` table, approved-set immutability trigger, `payroll_runs.rule_set_id` |
| `0003_pay_rules.sql` | Part 1 pay fixes: social default 12 (and an update of an untouched 1%), `norm_days`, `overtime_hours_2x`, `termination_date`, `employer_costs` |
| `0004_data_safety.sql` | Part 2: roles, split RLS policies, run/line/rule-set guards, `save_payroll_draft`, `payroll_lines_digest`, `lock_payroll_run` |
| `0005_unique_run_per_month.sql` | Stops with a list if duplicate runs exist (never deletes), then adds the unique constraint |

The **service role** (used only by the setup and seed scripts) has no signed-in user (`auth.uid()` is null) and deliberately bypasses the guards, so demo data can be reset. The service-role key must never reach the browser.

---

## 10. Safety rules in the database

Enforced by triggers, RLS and functions, not only the UI. Each one has a test in `lib/db/safety.test.ts`.

1. A locked run cannot be updated, unlocked or deleted by a signed-in user.
2. Locked lines cannot be changed, deleted, inserted into, or moved to/from another run. The trigger checks both the OLD and NEW `run_id`, and that a line and its run share a company.
3. One run per company and month (unique constraint).
4. New runs and rule sets must start as `draft`. A run becomes locked **only** through `lock_payroll_run()`; a rule set becomes approved **only** by an admin, and the database stamps `approved_by` and `approved_at`.
5. Roles are enforced by RLS (section 11).
6. `save_payroll_draft(period, rules, rule_set_id, lines)` creates or replaces the draft run and all its lines in **one transaction**. A failure leaves the previous draft intact.
7. Locking: the server action recalculates first. It then calls `payroll_lines_digest(run)` (a fingerprint of the saved lines) and `lock_payroll_run(period, digest)`, which refuses if the lines changed in between.
8. The seed script (service role) can still reset everything.

---

## 11. Roles

| Role | Read | Edit employees, attendance, payroll, rule drafts | Approve rules, change Settings |
|---|---|---|---|
| `admin` | ✓ | ✓ | ✓ |
| `accountant` | ✓ | ✓ | – |
| `viewer` | ✓ | – | – |

Roles live in `users.role`. `lib/auth.ts` (`getContext`, `canEdit`, `isAdmin`) gives Uzbek messages in the server actions before a request is sent; RLS is what actually enforces it. Change a role with SQL, for example:

```sql
update users set role = 'accountant' where email = 'someone@example.com';
```

---

## 12. Screens

| URL | Page | What it does |
|---|---|---|
| `/login` | Kirish | Email + password sign-in |
| `/dashboard` | Boshqaruv | Headcount, last locked month total, "to‘siqlar" (blockers: zero salary, missing attendance), for the latest attendance month |
| `/employees` | Xodimlar | List, search, show archived. Archive asks for the last working day; restore clears it |
| `/employees/new`, `/employees/[id]` | Xodim | Create / edit one employee, bonus, deduction, hire and termination dates |
| `/attendance` | Davomat | Month picker, norm days, grid, CSV import (`name, work_days, absent_days, overtime_hours, overtime_hours_2x`) |
| `/payroll` | Ish haqi | Live or saved results, tiles (gross, tax, net, employer cost), breakdowns, draft/lock buttons, PDFs, comparison with the previous locked month |
| `/settings` | Sozlamalar | Company name and default demo rates (admin only), link to rules |
| `/settings/rules` | Qoidalar | Current rules, versions (approve / delete draft), AI assistant, manual editor |
| `/api/payslip/[lineId]` | PDF | One employee's payslip (locked months only) |
| `/api/register/[runId]` | PDF | The month's register (locked months only) |

`/` redirects to the dashboard (or login). The sidebar is `app/(app)/layout.tsx` plus `Nav.tsx`.

---

## 13. PDFs

- Routes read **saved lines of a locked run** and return `404` otherwise. They never recalculate, so a PDF always equals what was locked.
- `lib/pdf/font.ts` registers Noto Sans 400/700 from `lib/pdf/fonts/*.ttf` (read from `process.cwd()`).
- `payslip.tsx`: company, period, employee, the translated breakdown, net, and the demo sentence. `register.tsx`: one row per employee (gross, tax, social, other, net) and an employer-cost column, with totals.
- If you deploy, make sure the font files are included in the server bundle (not set up yet).

---

## 14. File map

### Root

| File | Meaning |
|---|---|
| `AGENTS.md` | Notes for AI coding agents (Next.js 16 differs from older versions). Re-written by `next dev`. |
| `README.md` | Short overview and setup. |
| `docs/phase0.md` | The original Phase 0 planning note. Its rates are **superseded** (see section 6). |
| `docs/WIKI.md` | This page. |
| `proxy.ts` | Guards every route: signed out → `/login`; signed in on `/login` or `/` → `/dashboard`. |
| `next.config.ts` | `cacheComponents`, `partialPrefetching`, Tailwind loader. |
| `vitest.config.ts` | Test setup; `@` alias to the repo root; tests under `lib/**`. |
| `eslint.config.mjs`, `tsconfig.json` | Lint and TypeScript config. |
| `.env.example` | The environment variables, no secrets. `.env.local` is git-ignored. |

### `app/`

| File | Meaning |
|---|---|
| `layout.tsx` | Root HTML (`lang="uz"`), fonts, global CSS. |
| `globals.css` | Brand colours and the shared classes: `.card .btn .btn-primary .btn-secondary .btn-sm .input .badge .page-title .callout-amber .callout-red`. Forces a light theme. |
| `page.tsx` | `/` entry. |
| `login/page.tsx`, `login/actions.ts` | Login form; `login()` calls `signInWithPassword`, `logout()` signs out. |
| `(app)/layout.tsx`, `(app)/Nav.tsx` | Signed-in shell: sidebar, active link (`usePathname`, wrapped in Suspense). |
| `(app)/dashboard/page.tsx` | Dashboard tiles and blockers. |
| `(app)/employees/page.tsx`, `new/page.tsx`, `[id]/page.tsx` | Employee list, create, edit. |
| `(app)/employees/EmployeeForm.tsx` | Shared form. |
| `(app)/employees/actions.ts` | `createEmployee`, `updateEmployee`, `setArchived`; date and role checks. |
| `(app)/attendance/page.tsx` | Loads the month and employed people, passes rows to the grid. |
| `(app)/attendance/AttendanceGrid.tsx` | Client grid, norm days, CSV import. |
| `(app)/attendance/actions.ts` | `saveAttendance`: validates numbers, upserts month and lines. |
| `(app)/payroll/page.tsx` | Payroll screen: tables, breakdowns, warnings, comparison. |
| `(app)/payroll/RunButtons.tsx` | Create/recalculate/lock buttons. |
| `(app)/payroll/actions.ts` | `saveDraft` (calls `save_payroll_draft`), `lockRun` (recalculate, compare, `lock_payroll_run`). |
| `(app)/settings/page.tsx`, `actions.ts` | Company settings (admin only). |
| `(app)/settings/rules/page.tsx` | Rules overview, versions, approval. |
| `(app)/settings/rules/RuleEditor.tsx` | Manual rule set editor. |
| `(app)/settings/rules/AiAssistant.tsx` | Policy text → proposal → tick → save draft. |
| `(app)/settings/rules/actions.ts` | `createDraft`, `approveRuleSet`, `deleteDraft`, `proposeRules`, `saveProposal`. |
| `api/payslip/[lineId]/route.ts`, `api/register/[runId]/route.ts` | PDF endpoints. |

### `lib/payroll/` (the heart)

| File | Meaning |
|---|---|
| `calculate.ts` | **The only calculator.** Pure. Types and `calculate`, `calculateWithRules`. |
| `rules.ts` | Rule set types, default rule set, validation, parameter bounds, warnings. |
| `ruleset.ts` | `resolveRuleSet`: latest approved set for a period, else default from Settings. |
| `run.ts` | `computeMonth`: loads employees and attendance, filters who is employed, calls the calculator, lists blockers. |
| `employment.ts` | `isEmployedInMonth`: one rule for joiners and leavers. |
| `lines.ts` | `sameLine`, `draftIsOutOfDate`, `canon`: compare saved vs fresh results. |
| `compare.ts` | Compare two saved runs and give a reason per change. |
| `labels.ts` | Uzbek labels and notes for breakdown lines, `DEMO_SENTENCE`, employer-cost labels. |
| `describe.ts` | Uzbek descriptions of rules and parameters. |
| `*.test.ts` | Tests next to each module. |

### Other `lib/`

| File | Meaning |
|---|---|
| `auth.ts` | `getContext`, `canEdit`, `isAdmin`, shared messages. |
| `format.ts` | `formatSom` (spaces as thousands separator). |
| `ai/rules.ts` | Claude call, prompt, JSON schema, validation, apply/check selection. |
| `ai/rules.test.ts`, `ai/rules.eval.test.ts` | Offline unit tests; live eval (skipped unless `RUN_AI_EVAL=1`). |
| `pdf/font.ts`, `payslip.tsx`, `register.tsx`, `fonts/` | PDF layouts and Noto Sans fonts. |
| `supabase/server.ts`, `client.ts` | Server (cookie-based) and browser Supabase clients. |
| `db/harness.ts`, `db/safety.test.ts` | In-memory Postgres test harness and the database safety tests. |

### `scripts/` and `supabase/`

| File | Meaning |
|---|---|
| `scripts/setup-admin.mjs` | Creates the demo company and the admin user (idempotent). |
| `scripts/seed.mjs` | Resets demo data: 21 employees, pay components, a draft attendance month (2026-11) with absences, overtime, one joiner and one leaver. |
| `scripts/eval-rules.mjs` | Runs the live AI eval. |
| `supabase/migrations/*.sql` | The schema history (section 9). |

---

## 15. Tests

`npm test` runs everything offline (about 107 tests, 8 skipped).

| Area | File | Covers |
|---|---|---|
| Pay maths | `lib/payroll/calculate.test.ts` | Base cases, norm days, two overtime rates, INPS split, employer social, deduction limit, old rule sets |
| Rules | `lib/payroll/rules.test.ts` | Each rule type with hand-checked numbers, validation, warnings |
| Employment | `lib/payroll/employment.test.ts` | Joiners, leavers, archived, leap February |
| Lock check | `lib/payroll/lines.test.ts` | Out-of-date detection on every amount, roles helpers |
| Comparison | `lib/payroll/compare.test.ts` | Month-over-month reasons |
| AI | `lib/ai/rules.test.ts` | Proposal building, quote checks, selection re-check |
| Database | `lib/db/safety.test.ts` | Every safety rule in section 10, as a signed-in user in an in-memory Postgres (PGlite) running the real migrations |

Not covered by automated tests: the real Supabase project, server actions end to end, the real AI call, browser screens, PDF visuals.

---

## 16. Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run setup:admin` | Company + admin user (service role) |
| `npm run seed:reset` | **Wipes and reseeds demo data** (service role). Not for real data. |
| `npm run eval:rules` | Live AI evaluation (costs credits) |

---

## 17. Environment variables

In `.env.local` (never commit it):

| Name | Used by | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | app, scripts | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | app | Public key; RLS protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | scripts only | **Secret.** Bypasses RLS. Never in the browser |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | `setup:admin` | The first admin |
| `ANTHROPIC_API_KEY` | AI assistant | Optional; or `ant auth login` |

---

## 18. Golden rules

1. **All pay maths stays in `lib/payroll/calculate.ts`**, pure and tested. Screens must never re-implement it.
2. **Never recalculate or change a locked month.** Read its saved lines.
3. **Money is whole so'm.**
4. **UI text is Uzbek (Latin).** Breakdown lines are stored in English and translated when shown.
5. **Rates are DEMO** and the demo sentence stays until an accountant signs off: "Stavkalar namuna. Bu yuridik maslahat emas."
6. **The AI proposes, a human approves.** It never calculates and never sees employee data.
7. **Never edit an applied migration.** Add a new one.
8. **Never put the service-role key in client code.**
9. **Re-run `npm run build` after UI changes.** `next dev` hides Suspense errors that `build` catches.

---

## 19. Common tasks

**Add a rule type**: extend `Rule` and `validateRule` in `rules.ts`, handle it in `calculate.ts`, describe it in `describe.ts`, add the type to the AI schema in `ai/rules.ts` and the editor in `RuleEditor.tsx`, and add tests with hand-checked numbers.

**Add a column**: new migration (`0006_…sql`), then the query that reads it, the screen, and the seed if needed. If a payroll line needs it, add it to `save_payroll_draft` and to the lock comparison.

**Add a role or permission**: update `current_app_role()` policies in a new migration, `lib/auth.ts`, then the server actions; add a test in `lib/db/safety.test.ts`.

**Change a rate for real use**: do not edit code. Create a rule set draft in Settings → Qoidalar with an effective date, have an admin approve it.

**Give someone read-only access**: create the user in Supabase Auth, insert a `users` row with their company and `role = 'viewer'`.

**Reset the demo**: `npm run seed:reset`. It deletes locked runs and approved rule sets too (service role only).

---

## 20. Known limits and open questions

- **Lock bypass through the API.** The database cannot recompute pay. The "draft is up to date" check lives in the server action. A user who calls `lock_payroll_run()` directly, with the fingerprint of their own draft, skips it.
- **Net can only fall below zero** if a rule set's employee withholdings exceed 100% (validation blocks this).
- **No corrections** to locked months yet.
- **Old locked runs** have no employer costs or INPS split (saved before those existed) and show none.
- **Overtime** is entered as monthly totals; splitting hours per day into 1.5× and 2× is up to the person entering them.
- **Not verified**: the real Supabase project with migrations 0003–0005, the live AI call, PDF page layouts as images, mobile layout, deployment (fonts need to be bundled).
- **For the accountant to confirm**: the 12% income tax, 0.1% INPS inside it, 12% employer social tax, overtime 1.5×/2×, unpaid-day rule, deduction limit, and how a leaver's last day is treated.

---

## 21. Glossary

| Term | Meaning |
|---|---|
| Hisob | "Calculation / account"; the app name |
| Kirish | Login |
| Qoralama | Draft |
| Qulflash / qulflangan | Lock / locked |
| Davomat | Attendance |
| Ish haqi | Payroll / wages |
| Xodim | Employee |
| Sozlamalar | Settings |
| Qoidalar | Rules |
| Tasdiqlash | Approve |
| Gross (Hisoblangan) | Pay before tax and deductions |
| Net (Qo‘lga tegadigan) | Pay the employee receives |
| Norm days | Working days in the month's norm |
| INPS | Pension contribution, counted inside the 12% income tax |
| Employer cost | Cost the company pays on top of gross (e.g. social tax); never reduces net |
| RLS | Row level security: database rules that decide which rows a user can see or change |
| Service role | Supabase's all-powerful key, used only by setup scripts |
| Rule set | Versioned company rules the calculator interprets |
