// Resets the demo company's data to a known seed: 21 fake employees (no real people).
// Includes one joiner and one leaver in the demo month, to show part-month pay.
// Usage: npm run seed:reset   (reads .env.local)
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) { console.error("Missing Supabase env vars in .env.local"); process.exit(1); }
const db = createClient(url, key, { auth: { persistSession: false } });

const { data: company } = await db.from("companies").select("id").limit(1).single();
if (!company) { console.error("No company. Run npm run setup:admin first."); process.exit(1); }
const cid = company.id;

// [name, position, hire_date, base_salary, bonus, deduction, status, termination_date]
const people = [
  ["Aziza Karimova", "Director", "2019-02-01", 12000000, 1000000, 0],
  ["Bobur Rahimov", "Chief Accountant", "2019-03-15", 8500000, 500000, 0],
  ["Dilnoza Yusupova", "Accountant", "2020-06-01", 5200000, 0, 0],
  ["Eldor Tashkentov", "Sales Manager", "2020-09-10", 6800000, 800000, 0],
  ["Feruza Nazarova", "Sales Representative", "2021-01-18", 4400000, 0, 0],
  ["Gulnora Abdullaeva", "Sales Representative", "2021-04-05", 4400000, 0, 200000],
  ["Hamid Sodiqov", "Warehouse Manager", "2020-11-02", 5600000, 300000, 0],
  ["Ilhom Qodirov", "Warehouse Worker", "2021-07-12", 3600000, 0, 0],
  ["Jasur Mirzaev", "Warehouse Worker", "2022-02-21", 3600000, 0, 150000],
  ["Kamola Ergasheva", "Warehouse Worker", "2022-05-30", 3600000, 0, 0],
  ["Lola Hasanova", "HR Specialist", "2021-09-01", 4800000, 0, 0],
  ["Mansur Ismoilov", "Driver", "2021-10-11", 3900000, 200000, 0],
  ["Nodira Saidova", "Driver", "2022-08-08", 3900000, 0, 0],
  ["Otabek Normatov", "IT Support", "2022-01-10", 6000000, 0, 0],
  ["Parvina Aliyeva", "Marketing Specialist", "2022-10-03", 4700000, 0, 0],
  ["Rustam Xolmatov", "Security Guard", "2020-12-01", 3200000, 0, 100000],
  ["Sevara Jurayeva", "Cleaner", "2023-03-06", 2800000, 0, 0],
  ["Timur Bekmuratov", "Sales Representative", "2023-05-15", 4400000, 0, 0],
  ["Umida Fayzieva", "Receptionist", "2023-09-04", 3400000, 0, 0],
  // Leaver: archived, last working day 2026-11-12 (still on the November payroll).
  ["Valijon Ortiqov", "Warehouse Worker", "2022-06-20", 3600000, 0, 0, "archived", "2026-11-12"],
  // Joiner: starts 2026-11-16.
  ["Yulduz Hamidova", "Sales Representative", "2026-11-16", 4400000, 0, 0],
];
const DEMO_MONTH = "2026-11";
const monthStart = `${DEMO_MONTH}-01`, monthEnd = `${DEMO_MONTH}-30`;
// Same rule as lib/payroll/employment.ts: employed for any part of the month; archived without a date is out.
const employed = ([, , hire, , , , status, term]) =>
  !((status === "archived" && !term) || (hire && hire > monthEnd) || (term && term < monthStart));

// Delete order respects foreign keys (runs cascade to lines).
for (const t of ["payroll_runs", "rule_sets", "attendance_months", "pay_components", "employees"]) {
  const r = await db.from(t).delete().eq("company_id", cid);
  if (r.error) { console.error(`Reset failed on ${t}:`, r.error.message); process.exit(1); }
}

const ins = await db.from("employees").insert(
  people.map(([full_name, position, hire_date, base_salary, , , status, termination_date]) => ({
    company_id: cid, full_name, position, hire_date, base_salary, status: status ?? "active", termination_date: termination_date ?? null,
  })),
).select("id, full_name");
if (ins.error) throw ins.error;

const idByName = Object.fromEntries(ins.data.map((e) => [e.full_name, e.id]));
const comps = [];
for (const [name, , , , bonus, deduction] of people) {
  if (bonus) comps.push({ company_id: cid, employee_id: idByName[name], kind: "bonus", label: "Fixed bonus", amount: bonus });
  if (deduction) comps.push({ company_id: cid, employee_id: idByName[name], kind: "deduction", label: "Fixed deduction", amount: deduction });
}
const c = await db.from("pay_components").insert(comps);
if (c.error) throw c.error;
// One demo attendance month (2026-11, draft). work_days = scheduled days; norm_days = the month's norm.
// Overtime: [hours at 1.5x, hours at 2x].
const { data: std } = await db.from("companies").select("standard_days").eq("id", cid).single();
const am = await db.from("attendance_months").insert({ company_id: cid, period: monthStart, status: "draft", norm_days: std.standard_days }).select("id").single();
if (am.error) throw am.error;
// name: [absent days, overtime 1.5x, overtime 2x, scheduled days (default: the norm)]
const special = {
  "Gulnora Abdullaeva": [2, 0, 0], "Ilhom Qodirov": [1, 6, 0], "Hamid Sodiqov": [0, 8, 4], "Mansur Ismoilov": [0, 10, 0], "Sevara Jurayeva": [3, 0, 0],
  "Valijon Ortiqov": [0, 0, 0, 9], // worked 1-12 Nov (9 weekdays)
  "Yulduz Hamidova": [0, 0, 0, 11], // starts 16 Nov (11 weekdays)
};
const lines = people.filter(employed).map(([name]) => ({
  company_id: cid, attendance_month_id: am.data.id, employee_id: idByName[name],
  work_days: special[name]?.[3] ?? std.standard_days, absent_days: special[name]?.[0] ?? 0,
  overtime_hours: special[name]?.[1] ?? 0, overtime_hours_2x: special[name]?.[2] ?? 0,
}));
const al = await db.from("attendance_lines").insert(lines);
if (al.error) throw al.error;
console.log(`Seeded ${ins.data.length} employees and ${comps.length} pay components.`);
