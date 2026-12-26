// In-memory Postgres (PGlite) with the real migrations applied, for database safety tests.
// It stubs the small part of Supabase that the migrations rely on: auth.users, auth.uid() and the "authenticated" role.
// Tests act as a normal signed-in user (role authenticated + a user id), never as the service role.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const DIR = join(process.cwd(), "supabase", "migrations");

export const ID = {
  company: "00000000-0000-0000-0000-0000000000c1",
  otherCompany: "00000000-0000-0000-0000-0000000000c2",
  admin: "00000000-0000-0000-0000-0000000000a1",
  accountant: "00000000-0000-0000-0000-0000000000a2",
  viewer: "00000000-0000-0000-0000-0000000000a3",
  outsider: "00000000-0000-0000-0000-0000000000a4",
  emp1: "00000000-0000-0000-0000-0000000000e1",
  emp2: "00000000-0000-0000-0000-0000000000e2",
};

export async function newDb(upTo = 99): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated nologin;
    grant usage on schema auth, public to authenticated;
  `);
  const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (Number(f.slice(0, 4)) > upTo) break;
    await db.exec(readFileSync(join(DIR, f), "utf8"));
  }
  // Supabase grants these by default to its API roles.
  await db.exec(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant execute on all functions in schema public to authenticated;
  `);
  return db;
}

// Two companies, one user per role, two employees in the first company.
export async function seedBasics(db: PGlite) {
  await db.exec(`
    insert into companies (id, name) values ('${ID.company}', 'Demo'), ('${ID.otherCompany}', 'Other');
    insert into auth.users (id) values ('${ID.admin}'), ('${ID.accountant}'), ('${ID.viewer}'), ('${ID.outsider}');
    insert into users (id, company_id, email, role) values
      ('${ID.admin}', '${ID.company}', 'admin@x', 'admin'),
      ('${ID.accountant}', '${ID.company}', 'acc@x', 'accountant'),
      ('${ID.viewer}', '${ID.company}', 'view@x', 'viewer'),
      ('${ID.outsider}', '${ID.otherCompany}', 'out@x', 'admin');
    insert into employees (id, company_id, full_name, base_salary) values
      ('${ID.emp1}', '${ID.company}', 'Test One', 4400000),
      ('${ID.emp2}', '${ID.company}', 'Test Two', 3600000);
  `);
}

// Act as a signed-in user (RLS and the triggers see auth.uid() = that user).
export async function asUser(db: PGlite, userId: string) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId}', false); set role authenticated;`);
}
// Act as the service role / superuser with no signed-in user (the seed script). Used only for setup and for the seed-reset test.
export async function asService(db: PGlite) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
}

export const line = (employeeId: string, net: number, extra: Record<string, unknown> = {}) => ({
  employee_id: employeeId,
  employee_snapshot: { full_name: "Test" },
  gross: net, tax: 0, social: 0, other_deductions: 0, net,
  breakdown: [{ code: "net", label: "Net", amount: net }],
  employer_costs: [],
  ...extra,
});
