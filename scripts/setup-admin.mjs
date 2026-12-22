// Creates the demo company + one admin user. Idempotent.
// Usage: npm run setup:admin   (reads .env.local; set ADMIN_EMAIL and ADMIN_PASSWORD there)
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
if (!url || !key || !email || !password) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

let { data: company } = await db.from("companies").select("id").limit(1).maybeSingle();
if (!company) {
  const r = await db.from("companies").insert({ name: "Demo Savdo MChJ", tin: "000000000" }).select("id").single();
  if (r.error) throw r.error;
  company = r.data;
}

const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
let userId = created.data?.user?.id;
if (!userId) {
  const list = await db.auth.admin.listUsers();
  userId = list.data?.users.find((u) => u.email === email)?.id;
}
if (!userId) throw created.error ?? new Error("Could not create or find user");

const up = await db.from("users").upsert({ id: userId, company_id: company.id, email, role: "admin" });
if (up.error) throw up.error;
console.log("OK: company", company.id, "admin", email);
