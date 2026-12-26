import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatSom } from "@/lib/format";
import { isEmployedInMonth } from "@/lib/payroll/employment";

async function Stats() {
  const supabase = await createClient();
  const [{ count }, { data: locked }, { data: am }, { data: emps }] = await Promise.all([
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("payroll_runs").select("period, total_net").eq("status", "locked").order("locked_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("attendance_months").select("id, period").order("period", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("employees").select("id, full_name, base_salary, hire_date, termination_date, status"),
  ]);

  // Warnings are about the month being worked on: the latest attendance month, else the current month.
  const month = am ? String(am.period).slice(0, 7) : new Date().toISOString().slice(0, 7);
  const onPayroll = (emps ?? []).filter((e) => isEmployedInMonth(e, month));
  const zero = onPayroll.filter((e) => Number(e.base_salary) === 0);

  let missing: string[] = [];
  if (am) {
    const { data: lines } = await supabase.from("attendance_lines").select("employee_id").eq("attendance_month_id", am.id);
    const have = new Set((lines ?? []).map((l) => l.employee_id));
    missing = onPayroll.filter((e) => !have.has(e.id)).map((e) => e.full_name);
  }
  const blockers: string[] = [];
  if (zero.length) blockers.push(`Oylik maosh 0: ${zero.map((e) => e.full_name).join(", ")}`);
  if (am && missing.length) blockers.push(`${String(am.period).slice(0, 7)} uchun davomat yo‘q: ${missing.join(", ")}`);

  const tile = "card flex items-start gap-4 p-5";
  const chip = "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className={tile}>
          <span className={chip + " bg-brand-100 text-brand-700"}>👥</span>
          <div>
            <p className="text-sm font-medium text-slate-500">Xodimlar soni</p>
            <p className="text-3xl font-bold text-slate-900">{count ?? 0}</p>
            <Link href="/employees" className="text-sm font-medium text-brand-600 hover:underline">Xodimlarni ko‘rish</Link>
          </div>
        </div>
        <div className={tile}>
          <span className={chip + " bg-emerald-100 text-emerald-700"}>💰</span>
          <div>
            <p className="text-sm font-medium text-slate-500">Oxirgi qulflangan oy</p>
            {locked ? (
              <>
                <p className="text-3xl font-bold text-slate-900">{formatSom(Number(locked.total_net))}</p>
                <p className="text-sm text-slate-500">{String(locked.period).slice(0, 7)} · qo‘lga tegadigan</p>
              </>
            ) : (
              <p className="mt-1 text-lg font-semibold text-slate-700">Hali qulflangan oy yo‘q</p>
            )}
            <Link href="/payroll" className="text-sm font-medium text-brand-600 hover:underline">Ish haqi bo‘limini ochish</Link>
          </div>
        </div>
        <div className={tile + " sm:col-span-2 lg:col-span-1"}>
          <span className={chip + (blockers.length ? " bg-amber-100 text-amber-700" : " bg-emerald-100 text-emerald-700")}>{blockers.length ? "⚠️" : "✅"}</span>
          <div>
            <p className="text-sm font-medium text-slate-500">To‘siqlar</p>
            <p className="text-3xl font-bold text-slate-900">{blockers.length}</p>
          </div>
        </div>
      </div>
      <div className="card mt-4 p-5">
        <p className="mb-2 font-semibold text-slate-900">To‘siqlar</p>
        {blockers.length === 0 ? (
          <p className="text-sm font-medium text-emerald-700">To‘siq yo‘q.</p>
        ) : (
          <ul className="space-y-2 text-sm">{blockers.map((b) => <li key={b} className="callout-red">{b}</li>)}</ul>
        )}
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <div>
      <h1 className="page-title">Boshqaruv</h1>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Stats />
      </Suspense>
    </div>
  );
}
