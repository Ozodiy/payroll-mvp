"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canEdit, getContext, NO_EDIT } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type State = { error?: string } | undefined;

const money = (v: FormDataEntryValue | null) => Math.max(0, Math.round(Number(String(v ?? "0").replace(/\s/g, "")) || 0));

const isDate = (s: string | null) => s === null || (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)));

function parse(form: FormData) {
  return {
    full_name: String(form.get("full_name") ?? "").trim(),
    position: String(form.get("position") ?? "").trim() || null,
    hire_date: String(form.get("hire_date") ?? "") || null,
    base_salary: money(form.get("base_salary")),
    status: form.get("status") === "archived" ? "archived" : "active",
    termination_date: String(form.get("termination_date") ?? "") || null,
  };
}

// Archiving needs the last working day; an active employee has none.
function checkDates(e: ReturnType<typeof parse>): string | null {
  if (!isDate(e.hire_date) || !isDate(e.termination_date)) return "Sanani to‘g‘ri kiriting.";
  if (e.status === "archived" && !e.termination_date) return "Arxivlash uchun ishdan bo‘shagan sanani kiriting.";
  if (e.hire_date && e.termination_date && e.termination_date < e.hire_date) return "Ishdan bo‘shagan sana ishga olingan sanadan oldin bo‘lishi mumkin emas.";
  return null;
}

async function setComponent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  employeeId: string,
  kind: "bonus" | "deduction",
  amount: number,
) {
  await supabase.from("pay_components").delete().eq("employee_id", employeeId).eq("kind", kind);
  if (amount > 0) {
    await supabase.from("pay_components").insert({
      company_id: companyId,
      employee_id: employeeId,
      kind,
      label: kind === "bonus" ? "Fixed bonus" : "Fixed deduction",
      amount,
    });
  }
}

async function companyId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const ctx = await getContext(supabase);
  return ctx.companyId;
}

async function allowed(supabase: Awaited<ReturnType<typeof createClient>>) {
  return canEdit((await getContext(supabase)).role);
}

export async function createEmployee(_p: State, form: FormData): Promise<State> {
  const e = parse(form);
  if (!e.full_name) return { error: "To‘liq ism kiritilishi shart." };
  const dateError = checkDates(e);
  if (dateError) return { error: dateError };
  const supabase = await createClient();
  if (!(await allowed(supabase))) return { error: NO_EDIT };
  const cid = await companyId(supabase);
  if (!cid) return { error: "Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang." };
  const { data, error } = await supabase.from("employees").insert({ ...e, company_id: cid }).select("id").single();
  if (error || !data) return { error: "Xodim saqlanmadi. Qayta urinib ko‘ring." };
  await setComponent(supabase, cid, data.id, "bonus", money(form.get("bonus")));
  await setComponent(supabase, cid, data.id, "deduction", money(form.get("deduction")));
  revalidatePath("/employees");
  redirect("/employees");
}

export async function updateEmployee(id: string, _p: State, form: FormData): Promise<State> {
  const e = parse(form);
  if (!e.full_name) return { error: "To‘liq ism kiritilishi shart." };
  const dateError = checkDates(e);
  if (dateError) return { error: dateError };
  const supabase = await createClient();
  if (!(await allowed(supabase))) return { error: NO_EDIT };
  const cid = await companyId(supabase);
  if (!cid) return { error: "Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang." };
  const { error } = await supabase.from("employees").update(e).eq("id", id);
  if (error) return { error: "Xodim saqlanmadi. Qayta urinib ko‘ring." };
  await setComponent(supabase, cid, id, "bonus", money(form.get("bonus")));
  await setComponent(supabase, cid, id, "deduction", money(form.get("deduction")));
  revalidatePath("/employees");
  redirect("/employees");
}

// Archiving takes the last working day from the form. Restoring clears it.
export async function setArchived(id: string, archived: boolean, form: FormData) {
  const termination = String(form.get("termination_date") ?? "") || null;
  if (archived && (!termination || !isDate(termination))) return;
  const supabase = await createClient();
  if (!(await allowed(supabase))) return;
  await supabase.from("employees").update({ status: archived ? "archived" : "active", termination_date: archived ? termination : null }).eq("id", id);
  revalidatePath("/employees");
}
