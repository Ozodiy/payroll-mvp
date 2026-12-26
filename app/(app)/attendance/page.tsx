import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import AttendanceGrid, { type Row } from "./AttendanceGrid";

type SP = Promise<{ month?: string }>;

async function Month({ searchParams }: { searchParams: SP }) {
  const { month: m } = await searchParams;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("standard_days").single();
  if (!company) return <p className="text-red-600">Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.</p>;

  let month = m && /^\d{4}-\d{2}$/.test(m) ? m : "";
  if (!month) {
    const { data: last } = await supabase.from("attendance_months").select("period").order("period", { ascending: false }).limit(1).maybeSingle();
    month = last ? String(last.period).slice(0, 7) : new Date().toISOString().slice(0, 7);
  }

  const [{ data: emps }, { data: am }] = await Promise.all([
    supabase.from("employees").select("id, full_name, position").eq("status", "active").order("full_name"),
    supabase.from("attendance_months").select("id, status").eq("period", `${month}-01`).maybeSingle(),
  ]);
  const { data: lines } = am
    ? await supabase.from("attendance_lines").select("*").eq("attendance_month_id", am.id)
    : { data: [] };
  const byEmp = new Map((lines ?? []).map((l) => [l.employee_id, l]));

  const rows: Row[] = (emps ?? []).map((e) => {
    const l = byEmp.get(e.id);
    return {
      id: e.id, name: e.full_name, position: e.position,
      wd: l ? Number(l.work_days) : Number(company.standard_days),
      ab: l ? Number(l.absent_days) : 0,
      ot: l ? Number(l.overtime_hours) : 0,
    };
  });

  return (
    <>
      <form className="mb-4 flex items-center gap-3">
        <label className="text-sm">Oy <input type="month" name="month" defaultValue={month} className="ml-1 rounded border p-1" /></label>
        <button className="rounded border px-3 py-1 text-sm">Ochish</button>
      </form>
      {rows.length === 0 ? (
        <p className="text-slate-600">Faol xodim yo‘q. Avval xodim qo‘shing.</p>
      ) : (
        <AttendanceGrid key={month + (am?.id ?? "new") + rows.length} month={month} initial={rows} isDraft={!!am} />
      )}
    </>
  );
}

export default function AttendancePage({ searchParams }: { searchParams: SP }) {
  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Davomat</h1>
      <p className="mb-4 text-sm text-slate-600">Kunlar va qo‘shimcha soatlarni kiriting. Ish haqi Ish haqi bo‘limida hisoblanadi.</p>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Month searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
