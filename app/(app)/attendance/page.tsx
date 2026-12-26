import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { isEmployedInMonth } from "@/lib/payroll/employment";
import { resolveRuleSet } from "@/lib/payroll/ruleset";
import AttendanceGrid, { type Row } from "./AttendanceGrid";

type SP = Promise<{ month?: string }>;

async function Month({ searchParams }: { searchParams: SP }) {
  const { month: m } = await searchParams;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("id").single();
  if (!company) return <p className="callout-red">Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.</p>;

  let month = m && /^\d{4}-\d{2}$/.test(m) ? m : "";
  if (!month) {
    const { data: last } = await supabase.from("attendance_months").select("period").order("period", { ascending: false }).limit(1).maybeSingle();
    month = last ? String(last.period).slice(0, 7) : new Date().toISOString().slice(0, 7);
  }

  const [{ data: emps }, { data: am }] = await Promise.all([
    supabase.from("employees").select("id, full_name, position, hire_date, termination_date, status").order("full_name"),
    supabase.from("attendance_months").select("id, status, norm_days").eq("period", `${month}-01`).maybeSingle(),
  ]);
  const { data: lines } = am
    ? await supabase.from("attendance_lines").select("*").eq("attendance_month_id", am.id)
    : { data: [] };
  const byEmp = new Map((lines ?? []).map((l) => [l.employee_id, l]));

  const { ruleSet } = await resolveRuleSet(supabase, company.id, `${month}-01`);
  const norm = am ? Number(am.norm_days) : ruleSet.standardDays;

  const rows: Row[] = (emps ?? []).filter((e) => isEmployedInMonth(e, month)).map((e) => {
    const l = byEmp.get(e.id);
    return {
      id: e.id, name: e.full_name, position: e.position,
      wd: l ? Number(l.work_days) : norm,
      ab: l ? Number(l.absent_days) : 0,
      ot: l ? Number(l.overtime_hours) : 0,
      ot2: l ? Number(l.overtime_hours_2x ?? 0) : 0,
    };
  });

  return (
    <>
      <form className="mb-4 flex items-center gap-3">
        <label className="text-sm">Oy <input type="month" name="month" defaultValue={month} className="input ml-1 w-auto py-1.5" /></label>
        <button className="btn btn-secondary">Ochish</button>
      </form>
      {rows.length === 0 ? (
        <p className="text-slate-600">Bu oyda ishlagan xodim yo‘q. Avval xodim qo‘shing.</p>
      ) : (
        <AttendanceGrid key={month + (am?.id ?? "new") + rows.length} month={month} initial={rows} initialNorm={norm} isDraft={!!am} />
      )}
    </>
  );
}

export default function AttendancePage({ searchParams }: { searchParams: SP }) {
  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Davomat</h1>
      <p className="mb-6 text-sm text-slate-600">Kunlar va qo‘shimcha soatlarni kiriting. Ish haqi Ish haqi bo‘limida hisoblanadi.</p>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Month searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
