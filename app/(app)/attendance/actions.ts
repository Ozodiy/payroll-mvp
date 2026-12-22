"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type SaveState = { error?: string; saved?: boolean } | undefined;

export async function saveAttendance(month: string, _p: SaveState, form: FormData): Promise<SaveState> {
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Pick a valid month." };
  const supabase = await createClient();
  const { data: u } = await supabase.from("users").select("company_id").single();
  if (!u) return { error: "No company found for this user." };

  const ids = form.getAll("employee_id").map(String);
  const lines: { employee_id: string; work_days: number; absent_days: number; overtime_hours: number }[] = [];
  for (const id of ids) {
    const wd = Number(form.get(`wd_${id}`));
    const ab = Number(form.get(`ab_${id}`));
    const ot = Number(form.get(`ot_${id}`));
    const name = String(form.get(`name_${id}`) ?? "an employee");
    if (![wd, ab, ot].every((n) => Number.isFinite(n) && n >= 0)) return { error: `Check the numbers for ${name}: use 0 or more.` };
    if (ab > wd) return { error: `${name}: absent days (${ab}) cannot be more than work days (${wd}).` };
    lines.push({ employee_id: id, work_days: wd, absent_days: ab, overtime_hours: ot });
  }

  const period = `${month}-01`;
  const m = await supabase
    .from("attendance_months")
    .upsert({ company_id: u.company_id, period, status: "draft" }, { onConflict: "company_id,period" })
    .select("id")
    .single();
  if (m.error || !m.data) return { error: "Could not save the month. Please try again." };

  const r = await supabase.from("attendance_lines").upsert(
    lines.map((l) => ({ ...l, company_id: u.company_id, attendance_month_id: m.data.id })),
    { onConflict: "attendance_month_id,employee_id" },
  );
  if (r.error) return { error: "Could not save attendance. Please try again." };
  revalidatePath("/attendance");
  return { saved: true };
}
