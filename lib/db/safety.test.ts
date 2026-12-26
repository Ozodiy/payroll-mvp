// Database tests for Part 2 (safe data). They run the real migrations in an in-memory Postgres and act as normal
// signed-in users. The service role is used only to set up data and to prove the seed script can still reset it.
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asService, asUser, ID, line, newDb, seedBasics } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await newDb();
  await seedBasics(db);
}, 60_000);

const q = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[];
const draft = (period: string, lines = [line(ID.emp1, 100), line(ID.emp2, 200)]) =>
  q("select save_payroll_draft($1::date, '{\"v\":1}'::jsonb, null, $2::jsonb) as id", [period, JSON.stringify(lines)]).then((r) => r[0].id as string);
const digest = (id: string) => q("select payroll_lines_digest($1) as d", [id]).then((r) => r[0].d as string);
const lock = async (period: string, id: string) => q("select lock_payroll_run($1::date, $2)", [period, await digest(id)]);
const lockedRun = async (period: string) => {
  await asUser(db, ID.accountant);
  const id = await draft(period);
  await lock(period, id);
  return id;
};
const rejects = (p: Promise<unknown>, re: RegExp) => expect(p).rejects.toThrow(re);

describe("1. a locked run cannot be changed, unlocked or deleted", () => {
  it("update, unlock and delete are all refused", async () => {
    const id = await lockedRun("2030-01-01");
    await rejects(q("update payroll_runs set total_net = 1 where id = $1", [id]), /locked/);
    await rejects(q("update payroll_runs set status = 'draft', locked_at = null where id = $1", [id]), /locked/);
    await rejects(q("delete from payroll_runs where id = $1", [id]), /locked/);
    expect((await q("select status from payroll_runs where id = $1", [id]))[0].status).toBe("locked");
  });
  it("saving a draft over a locked month is refused", async () => {
    await lockedRun("2030-02-01");
    await rejects(draft("2030-02-01"), /locked/);
  });
});

describe("2. locked lines cannot be changed, deleted or moved (OLD and NEW run)", () => {
  it("update and delete of a locked line are refused", async () => {
    const id = await lockedRun("2030-03-01");
    await rejects(q("update payroll_lines set net = 5 where run_id = $1", [id]), /locked/);
    await rejects(q("delete from payroll_lines where run_id = $1", [id]), /locked/);
  });
  it("a locked line cannot be moved to another run", async () => {
    const id = await lockedRun("2030-04-01");
    const other = await draft("2030-05-01");
    await rejects(q("update payroll_lines set run_id = $1 where run_id = $2", [other, id]), /locked/);
  });
  it("a draft line cannot be moved INTO a locked run", async () => {
    const lockedId = await lockedRun("2030-06-01");
    await asUser(db, ID.accountant);
    const draftId = await draft("2030-07-01");
    await rejects(q("update payroll_lines set run_id = $1 where run_id = $2", [lockedId, draftId]), /locked/);
  });
  it("a new line cannot be inserted into a locked run", async () => {
    const id = await lockedRun("2030-08-01");
    await rejects(
      q(`insert into payroll_lines (company_id, run_id, employee_id, employee_snapshot, gross, tax, social, net, breakdown)
         values ($1, $2, $3, '{}', 1, 0, 0, 1, '[]')`, [ID.company, id, ID.emp1]),
      /locked/,
    );
  });
  it("a line cannot be attached to a run of another company", async () => {
    await asService(db);
    const foreign = (await q("insert into payroll_runs (company_id, period, status, rates_snapshot) values ($1, '2030-09-01', 'draft', '{}') returning id", [ID.otherCompany]))[0].id as string;
    await asUser(db, ID.accountant);
    const mine = await draft("2030-09-01");
    await rejects(q("update payroll_lines set run_id = $1 where run_id = $2", [foreign, mine]), /same company|row-level|violates/);
  });
});

describe("3. one payroll run per company and month", () => {
  it("a second run for the same month is refused", async () => {
    await asUser(db, ID.accountant);
    await draft("2030-10-01");
    await rejects(q("insert into payroll_runs (company_id, period, status, rates_snapshot) values ($1, '2030-10-01', 'draft', '{}')", [ID.company]), /unique|duplicate/);
  });
  it("saving the same month twice replaces the draft instead of adding a run", async () => {
    await asUser(db, ID.accountant);
    await draft("2030-11-01");
    await draft("2030-11-01", [line(ID.emp1, 7)]);
    expect((await q("select count(*)::int as n from payroll_runs where period = '2030-11-01'"))[0].n).toBe(1);
    expect((await q("select count(*)::int as n from payroll_lines l join payroll_runs r on r.id = l.run_id where r.period = '2030-11-01'"))[0].n).toBe(1);
  });
  it("migration 0005 reports duplicates and stops without deleting", async () => {
    const old = await newDb(4);
    await seedBasics(old);
    await old.exec(`insert into payroll_runs (company_id, period, status, rates_snapshot) values
      ('${ID.company}', '2030-01-01', 'draft', '{}'), ('${ID.company}', '2030-01-01', 'draft', '{}')`);
    const sql = (await import("node:fs")).readFileSync("supabase/migrations/0005_unique_run_per_month.sql", "utf8");
    await expect(old.exec(sql)).rejects.toThrow(/Duplicate payroll runs found[\s\S]*2030-01/);
    expect((await old.query("select count(*)::int as n from payroll_runs")).rows[0]).toEqual({ n: 2 });
  });
});

describe("4. new runs and rule sets start as draft", () => {
  it("a run cannot be inserted as locked", async () => {
    await asUser(db, ID.accountant);
    await rejects(q("insert into payroll_runs (company_id, period, status, rates_snapshot, locked_at) values ($1, '2031-01-01', 'locked', '{}', now())", [ID.company]), /start as draft/);
  });
  it("a rule set cannot be inserted as approved", async () => {
    await asUser(db, ID.admin);
    await rejects(q("insert into rule_sets (company_id, effective_from, status, rules) values ($1, '2031-01-01', 'approved', '{}')", [ID.company]), /start as draft/);
    await rejects(q("insert into rule_sets (company_id, effective_from, status, rules, approved_by) values ($1, '2031-01-01', 'draft', '{}', $2)", [ID.company, ID.admin]), /start as draft/);
  });
  it("a draft run cannot be locked by a plain update", async () => {
    await asUser(db, ID.accountant);
    const id = await draft("2031-02-01");
    await rejects(q("update payroll_runs set status = 'locked', locked_at = now() where id = $1", [id]), /lock_payroll_run/);
  });
});

describe("5. roles", () => {
  it("a viewer can read but not write", async () => {
    await asUser(db, ID.viewer);
    expect((await q("select count(*)::int as n from employees"))[0].n).toBe(2);
    await rejects(q("insert into employees (company_id, full_name) values ($1, 'X')", [ID.company]), /row-level security/);
    const r = await db.query("update employees set base_salary = 1 where id = $1", [ID.emp1]);
    expect(r.affectedRows).toBe(0);
    const d = await db.query("delete from employees where id = $1", [ID.emp2]);
    expect(d.affectedRows).toBe(0);
  });
  it("a viewer cannot save a draft or lock", async () => {
    await asUser(db, ID.viewer);
    await rejects(draft("2031-03-01"), /Not allowed/);
    await rejects(q("select lock_payroll_run('2030-10-01', 'x')"), /Not allowed/);
  });
  it("an accountant can edit employees and attendance", async () => {
    await asUser(db, ID.accountant);
    const r = await db.query("update employees set position = 'Boss' where id = $1", [ID.emp1]);
    expect(r.affectedRows).toBe(1);
    await q("insert into attendance_months (company_id, period) values ($1, '2031-04-01')", [ID.company]);
  });
  it("only an admin can approve a rule set", async () => {
    await asUser(db, ID.accountant);
    const id = (await q("insert into rule_sets (company_id, effective_from, rules) values ($1, '2031-05-01', '{}') returning id", [ID.company]))[0].id as string;
    await rejects(q("update rule_sets set status = 'approved' where id = $1", [id]), /Only an admin/);
    await asUser(db, ID.admin);
    await q("update rule_sets set status = 'approved', approved_by = null where id = $1", [id]);
    const row = (await q("select status, approved_by from rule_sets where id = $1", [id]))[0];
    expect(row).toEqual({ status: "approved", approved_by: ID.admin }); // stamped by the database, not the client
    await rejects(q("update rule_sets set note = 'x' where id = $1", [id]), /cannot be changed/);
    await rejects(q("delete from rule_sets where id = $1", [id]), /cannot be changed/);
  });
  it("only an admin can change Settings", async () => {
    await asUser(db, ID.accountant);
    expect((await db.query("update companies set social_pct = 5 where id = $1", [ID.company])).affectedRows).toBe(0);
    await asUser(db, ID.viewer);
    expect((await db.query("update companies set social_pct = 5 where id = $1", [ID.company])).affectedRows).toBe(0);
    await asUser(db, ID.admin);
    expect((await db.query("update companies set social_pct = 12 where id = $1", [ID.company])).affectedRows).toBe(1);
  });
  it("users cannot create or delete companies", async () => {
    await asUser(db, ID.admin);
    await rejects(q("insert into companies (name) values ('Evil')"), /row-level security/);
    expect((await db.query("delete from companies where id = $1", [ID.company])).affectedRows).toBe(0);
  });
  it("a user of another company sees and changes nothing here", async () => {
    await asUser(db, ID.outsider);
    expect((await q("select count(*)::int as n from employees"))[0].n).toBe(0);
    expect((await db.query("update employees set base_salary = 1")).affectedRows).toBe(0);
  });
});

describe("6. saving a draft is one transaction", () => {
  it("a failure on any line leaves the previous draft and its lines intact", async () => {
    await asUser(db, ID.accountant);
    const id = await draft("2031-06-01", [line(ID.emp1, 111), line(ID.emp2, 222)]);
    const bad = [line(ID.emp1, 999), line(ID.emp2, 999, { gross: null })];
    await rejects(draft("2031-06-01", bad), /null value|not-null/);
    const run = (await q("select total_net from payroll_runs where id = $1", [id]))[0];
    expect(Number(run.total_net)).toBe(333);
    expect((await q("select net from payroll_lines where run_id = $1 order by net", [id])).map((r) => Number(r.net))).toEqual([111, 222]);
  });
  it("a failed first save leaves no run behind", async () => {
    await asUser(db, ID.accountant);
    await rejects(draft("2031-07-01", [line(ID.emp1, 1, { gross: null })]), /null value|not-null/);
    expect((await q("select count(*)::int as n from payroll_runs where period = '2031-07-01'"))[0].n).toBe(0);
  });
  it("total_net is the sum of the saved lines", async () => {
    await asUser(db, ID.accountant);
    const id = await draft("2031-08-01", [line(ID.emp1, 10), line(ID.emp2, 32)]);
    expect(Number((await q("select total_net from payroll_runs where id = $1", [id]))[0].total_net)).toBe(42);
  });
  it("employer costs are saved with each line", async () => {
    await asUser(db, ID.accountant);
    const id = await draft("2031-09-01", [line(ID.emp1, 10, { employer_costs: [{ code: "social", label: "Social", amount: 528000 }] })]);
    expect((await q("select employer_costs from payroll_lines where run_id = $1", [id]))[0].employer_costs).toEqual([{ code: "social", label: "Social", amount: 528000 }]);
  });
});

describe("7. locking goes through one checked function", () => {
  it("locks a draft when the fingerprint matches", async () => {
    await asUser(db, ID.accountant);
    const id = await draft("2031-10-01");
    await lock("2031-10-01", id);
    const row = (await q("select status, locked_at from payroll_runs where id = $1", [id]))[0];
    expect(row.status).toBe("locked");
    expect(row.locked_at).not.toBeNull();
  });
  it("refuses when the lines changed after they were checked", async () => {
    await asUser(db, ID.accountant);
    const id = await draft("2031-11-01");
    const d = await digest(id);
    await q("update payroll_lines set net = net + 1 where run_id = $1", [id]);
    await rejects(q("select lock_payroll_run('2031-11-01', $1)", [d]), /changed after/);
    expect((await q("select status from payroll_runs where id = $1", [id]))[0].status).toBe("draft");
  });
  it("refuses a missing month, an already locked month and a missing fingerprint", async () => {
    await asUser(db, ID.accountant);
    await rejects(q("select lock_payroll_run('2040-01-01', 'x')"), /no payroll run/);
    const id = await lockedRun("2031-12-01");
    await rejects(q("select lock_payroll_run('2031-12-01', $1)", [await digest(id)]), /Only a draft/);
    const id2 = await draft("2032-01-01");
    await rejects(q("select lock_payroll_run('2032-01-01', null)"), /changed after/);
    expect(id2).toBeTruthy();
  });
});

describe("8. the service-role seed script can still reset demo data", () => {
  it("deletes locked runs (their lines too), approved rule sets and attendance, with no signed-in user", async () => {
    await lockedRun("2033-01-01");
    await asService(db);
    await q("insert into rule_sets (company_id, effective_from, status, rules) values ($1, '2033-01-01', 'approved', '{}')", [ID.company]);
    await q("delete from payroll_runs where company_id = $1", [ID.company]);
    await q("delete from rule_sets where company_id = $1", [ID.company]);
    await q("delete from attendance_months where company_id = $1", [ID.company]);
    expect((await q("select count(*)::int as n from payroll_lines"))[0].n).toBe(0);
    expect((await q("select count(*)::int as n from rule_sets"))[0].n).toBe(0);
    await q("delete from employees where company_id = $1", [ID.company]);
    expect((await q("select count(*)::int as n from employees where company_id = $1", [ID.company]))[0].n).toBe(0);
  });
});
