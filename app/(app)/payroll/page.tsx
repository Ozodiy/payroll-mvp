import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatSom } from "@/lib/format";
import { computeMonth, isMonth } from "@/lib/payroll/run";
import type { BreakdownLine } from "@/lib/payroll/calculate";
import RunButtons from "./RunButtons";

type SP = Promise<{ month?: string }>;
type Row = { key: string; name: string; gross: number; tax: number; social: number; other: number; net: number; breakdown: BreakdownLine[] };

function Table({ rows }: { rows: Row[] }) {
  const t = (k: "gross" | "tax" | "social" | "other" | "net") => rows.reduce((s, r) => s + r[k], 0);
  const th = "p-2 text-right";
  const td = "p-2 text-right whitespace-nowrap";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-slate-500">
          <tr><th className="p-2">Employee</th><th className={th}>Gross</th><th className={th}>Tax</th><th className={th}>Social</th><th className={th}>Other deductions</th><th className={th}>Net</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b align-top">
              <td className="p-2">
                <details>
                  <summary className="cursor-pointer font-medium">{r.name}</summary>
                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                    {r.breakdown.map((b, i) => (
                      <li key={i} className="flex justify-between gap-4">
                        <span>{b.label}{b.note ? <span className="text-slate-500"> — {b.note}</span> : null}</span>
                        <span className="whitespace-nowrap">{formatSom(b.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </td>
              <td className={td}>{formatSom(r.gross)}</td><td className={td}>{formatSom(r.tax)}</td>
              <td className={td}>{formatSom(r.social)}</td><td className={td}>{formatSom(r.other)}</td>
              <td className={td + " font-medium"}>{formatSom(r.net)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <td className="p-2">Total ({rows.length})</td>
            <td className={td}>{formatSom(t("gross"))}</td><td className={td}>{formatSom(t("tax"))}</td>
            <td className={td}>{formatSom(t("social"))}</td><td className={td}>{formatSom(t("other"))}</td>
            <td className={td}>{formatSom(t("net"))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

async function Month({ searchParams }: { searchParams: SP }) {
  const { month: m } = await searchParams;
  const supabase = await createClient();

  let month = m && isMonth(m) ? m : "";
  if (!month) {
    const { data: last } = await supabase.from("attendance_months").select("period").order("period", { ascending: false }).limit(1).maybeSingle();
    month = last ? String(last.period).slice(0, 7) : new Date().toISOString().slice(0, 7);
  }

  const picker = (
    <form className="mb-4 flex items-center gap-3">
      <label className="text-sm">Month <input type="month" name="month" defaultValue={month} className="ml-1 rounded border p-1" /></label>
      <button className="rounded border px-3 py-1 text-sm">Open</button>
    </form>
  );

  const calc = await computeMonth(supabase, month);
  if (!calc.ok && !calc.companyId) return <>{picker}<p className="text-red-600">{calc.error}</p></>;

  const { data: runs } = await supabase.from("payroll_runs").select("id, status, locked_at, total_net").eq("period", `${month}-01`);
  const run = runs?.find((r) => r.status === "locked") ?? runs?.find((r) => r.status === "draft");
  const status: "none" | "draft" | "locked" = run ? (run.status as "draft" | "locked") : "none";

  let saved: Row[] = [];
  if (run) {
    const { data: lines } = await supabase.from("payroll_lines").select("id, employee_snapshot, gross, tax, social, other_deductions, net, breakdown").eq("run_id", run.id);
    saved = (lines ?? [])
      .map((l) => ({
        key: l.id, name: (l.employee_snapshot as { full_name: string }).full_name,
        gross: Number(l.gross), tax: Number(l.tax), social: Number(l.social), other: Number(l.other_deductions), net: Number(l.net),
        breakdown: l.breakdown as BreakdownLine[],
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  const live: Row[] = calc.ok
    ? calc.rows.map((r) => ({
        key: r.employeeId, name: r.fullName, gross: r.result.gross, tax: r.result.tax, social: r.result.social,
        other: r.result.otherDeductions, net: r.result.net, breakdown: r.result.breakdown,
      }))
    : [];

  const rows = run ? saved : live;
  const stale =
    status === "draft" && calc.ok &&
    (live.length !== saved.length || live.some((l) => saved.find((s) => s.name === l.name)?.net !== l.net));

  return (
    <>
      {picker}
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className={status === "locked" ? "rounded bg-green-100 px-2 py-1 text-green-800" : "rounded bg-amber-100 px-2 py-1 text-amber-800"}>
          {status === "locked" ? "Locked" : status === "draft" ? "Draft" : "Preview — not saved"}
        </span>
        {run?.locked_at && <span className="text-slate-500">Locked {new Date(run.locked_at).toLocaleString()}</span>}
      </div>
      {stale && <p className="mb-3 rounded bg-amber-50 p-2 text-sm text-amber-800">Attendance or employee data changed since this draft. Press Recalculate to update it.</p>}
      {!calc.ok && status === "none" && <p className="mb-3 text-slate-700">{calc.error}</p>}
      {calc.ok && calc.blockers.length > 0 && status !== "locked" && (
        <div className="mb-3 rounded border border-red-200 bg-red-50 p-3 text-sm">
          <p className="font-medium text-red-700">Blockers — no attendance, excluded from this run:</p>
          <p className="text-red-700">{calc.blockers.join(", ")}</p>
        </div>
      )}
      <div className="mb-4"><RunButtons month={month} status={status} canRun={calc.ok && calc.rows.length > 0} /></div>
      {rows.length > 0 && <Table rows={rows} />}
      <p className="mt-4 text-xs text-slate-500">Click an employee name to see how the net was built. Rates are demo assumptions, not legal advice.</p>
    </>
  );
}

export default function PayrollPage({ searchParams }: { searchParams: SP }) {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Payroll</h1>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <Month searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
