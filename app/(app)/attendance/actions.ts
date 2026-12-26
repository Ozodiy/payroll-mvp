"use server";
import { revalidatePath } from "next/cache";
import { canEdit, getContext, NO_COMPANY, NO_EDIT } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SaveState = { error?: string; saved?: boolean } | undefined;

export async function saveAttendance(month: string, _p: SaveState, form: FormData): Promise<SaveState> {
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Oyni to‘g‘ri tanlang." };
  const supabase = await createClient();
  const ctx = await getContext(supabase);
  if (!ctx.companyId) return { error: NO_COMPANY };
  if (!canEdit(ctx.role)) return { error: NO_EDIT };
  const u = { company_id: ctx.companyId };

  const norm = Number(form.get("norm_days"));
  if (!Number.isFinite(norm) || norm < 1 || norm > 31) return { error: "Me’yoriy ish kunlari 1 dan 31 gacha bo‘lishi kerak." };

  const ids = form.getAll("employee_id").map(String);
  const lines: { employee_id: string; work_days: number; absent_days: number; overtime_hours: number; overtime_hours_2x: number }[] = [];
  for (const id of ids) {
    const wd = Number(form.get(`wd_${id}`));
    const ab = Number(form.get(`ab_${id}`));
    const ot = Number(form.get(`ot_${id}`));
    const ot2 = Number(form.get(`o2_${id}`) ?? 0);
    const name = String(form.get(`name_${id}`) ?? "xodim");
    if (![wd, ab, ot, ot2].every((n) => Number.isFinite(n) && n >= 0)) return { error: `${name} uchun raqamlarni tekshiring: 0 yoki undan katta bo‘lsin.` };
    if (ab > wd) return { error: `${name}: kelmagan kunlar (${ab}) ish kunlaridan (${wd}) ko‘p bo‘lishi mumkin emas.` };
    lines.push({ employee_id: id, work_days: wd, absent_days: ab, overtime_hours: ot, overtime_hours_2x: ot2 });
  }

  const period = `${month}-01`;
  const m = await supabase
    .from("attendance_months")
    .upsert({ company_id: u.company_id, period, status: "draft", norm_days: norm }, { onConflict: "company_id,period" })
    .select("id")
    .single();
  if (m.error || !m.data) return { error: "Oy saqlanmadi. Qayta urinib ko‘ring." };

  const r = await supabase.from("attendance_lines").upsert(
    lines.map((l) => ({ ...l, company_id: u.company_id, attendance_month_id: m.data.id })),
    { onConflict: "attendance_month_id,employee_id" },
  );
  if (r.error) return { error: "Davomat saqlanmadi. Qayta urinib ko‘ring." };
  revalidatePath("/attendance");
  return { saved: true };
}
