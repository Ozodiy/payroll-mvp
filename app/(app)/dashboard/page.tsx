import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatSom } from "@/lib/format";

async function Stats() {
  const supabase = await createClient();
  const [{ count }, { data: locked }, { data: zero }, { data: am }, { data: emps }] = await Promise.all([
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("payroll_runs").select("period, total_net").eq("status", "locked").order("locked_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("employees").select("full_name").eq("status", "active").eq("base_salary", 0),
    supabase.from("attendance_months").select("id, period").order("period", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("employees").select("id, full_name").eq("status", "active"),
  ]);

  let missing: string[] = [];
  if (am) {
    const { data: lines } = await supabase.from("attendance_lines").select("employee_id").eq("attendance_month_id", am.id);
    const have = new Set((lines ?? []).map((l) => l.employee_id));
    missing = (emps ?? []).filter((e) => !have.has(e.id)).map((e) => e.full_name);
  }
  const blockers: string[] = [];
  if (zero?.length) blockers.push(`Oylik maosh 0: ${zero.map((e) => e.full_name).join(", ")}`);
  if (am && missing.length) blockers.push(`${String(am.period).slice(0, 7)} uchun davomat yo‘q: ${missing.join(", ")}`);

  const card = "rounded border bg-white p-4";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={card}>
          <p className="text-sm text-slate-500">Xodimlar soni</p>
          <p className="text-3xl font-semibold">{count ?? 0}</p>
          <Link href="/employees" className="text-sm hover:underline">Xodimlarni ko‘rish</Link>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-500">Oxirgi qulflangan oy</p>
          {locked ? (
            <>
              <p className="text-3xl font-semibold">{formatSom(Number(locked.total_net))} <span className="text-base font-normal text-slate-500">qo‘lga tegadigan</span></p>
              <p className="text-sm text-slate-600">{String(locked.period).slice(0, 7)}</p>
            </>
          ) : (
            <p className="mt-1 text-lg">Hali qulflangan oy yo‘q</p>
          )}
          <Link href="/payroll" className="text-sm hover:underline">Ish haqi bo‘limini ochish</Link>
        </div>
      </div>
      <div className={card + " mt-4"}>
        <p className="mb-1 font-medium">To‘siqlar</p>
        {blockers.length === 0 ? (
          <p className="text-sm text-green-700">To‘siq yo‘q.</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
        )}
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Boshqaruv</h1>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Stats />
      </Suspense>
    </div>
  );
}
