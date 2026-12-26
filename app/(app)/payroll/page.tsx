import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatSom } from "@/lib/format";
import { computeMonth, isMonth } from "@/lib/payroll/run";
import type { BreakdownLine, EmployerCost } from "@/lib/payroll/calculate";
import { compareRuns, type SavedLine } from "@/lib/payroll/compare";
import { employerLabel, labelFor, noteFor } from "@/lib/payroll/labels";
import { sameLine } from "@/lib/payroll/lines";
import { ruleSetWarnings, validateRuleSet } from "@/lib/payroll/rules";
import RunButtons from "./RunButtons";

type SP = Promise<{ month?: string }>;
type Row = { key: string; employeeId: string; name: string; gross: number; tax: number; social: number; other: number; net: number; employerCosts: EmployerCost[]; breakdown: BreakdownLine[] };

const employerTotal = (r: { employerCosts: EmployerCost[] }) => r.employerCosts.reduce((s, c) => s + c.amount, 0);
const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + formatSom(Math.abs(n));

function Table({ rows, lineLinks }: { rows: Row[]; lineLinks: boolean }) {
  const t = (k: "gross" | "tax" | "social" | "other" | "net") => rows.reduce((s, r) => s + r[k], 0);
  const th = "px-4 py-3 text-right";
  const td = "px-4 py-3 text-right whitespace-nowrap tabular-nums";
  const tile = "card p-4";
  const employer = rows.reduce((s, r) => s + employerTotal(r), 0);
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={tile + " border-l-4 border-l-brand-500"}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Hisoblangan · jami</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatSom(t("gross"))}</p></div>
        <div className={tile + " border-l-4 border-l-amber-400"}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Daromad solig‘i · jami</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatSom(t("tax"))}</p></div>
        <div className={tile + " border-l-4 border-l-emerald-500"}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Qo‘lga tegadigan · jami</p><p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{formatSom(t("net"))}</p></div>
        <div className={tile + " border-l-4 border-l-slate-300"}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ish beruvchi xarajati · jami</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-700">{formatSom(employer)}</p><p className="text-xs text-slate-500">Qo‘lga tegadiganga kirmaydi</p></div>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-3">Xodim</th><th className={th}>Hisoblangan</th><th className={th}>Daromad solig‘i</th><th className={th}>Ijtimoiy (xodimdan)</th><th className={th}>Boshqa ushlamalar</th><th className={th}>Qo‘lga tegadigan</th><th className={th + " text-slate-400"}>Ish beruvchi xarajati</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-slate-100 align-top transition hover:bg-slate-50">
                <td className="px-4 py-3">
                  <details>
                    <summary className="cursor-pointer font-medium text-slate-900">{r.name}</summary>
                    <ul className="mt-2 space-y-1 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                      {r.breakdown.map((b, i) => (
                        <li key={i} className="flex justify-between gap-4">
                          <span>{labelFor(b)}{noteFor(b) ? <span className="text-slate-500"> — {noteFor(b)}</span> : null}</span>
                          <span className="whitespace-nowrap tabular-nums">{formatSom(b.amount)}</span>
                        </li>
                      ))}
                      {r.employerCosts.map((c, i) => (
                        <li key={"e" + i} className="flex justify-between gap-4 border-t border-slate-200 pt-1 text-slate-500">
                          <span>{employerLabel(c)} <span>— ish beruvchi to‘laydi, qo‘lga tegadiganga ta’sir qilmaydi</span></span>
                          <span className="whitespace-nowrap tabular-nums">{formatSom(c.amount)}</span>
                        </li>
                      ))}
                    </ul>
                    {lineLinks && (
                      <a href={`/api/payslip/${r.key}`} className="btn btn-secondary btn-sm mt-2">Varaqani yuklash</a>
                    )}
                  </details>
                </td>
                <td className={td}>{formatSom(r.gross)}</td><td className={td}>{formatSom(r.tax)}</td>
                <td className={td}>{formatSom(r.social)}</td><td className={td}>{formatSom(r.other)}</td>
                <td className={td + " font-semibold text-emerald-700"}>{formatSom(r.net)}</td>
                <td className={td + " text-slate-500"}>{formatSom(employerTotal(r))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-brand-200 bg-brand-50 font-semibold text-brand-900">
              <td className="px-4 py-3">Jami ({rows.length})</td>
              <td className={td}>{formatSom(t("gross"))}</td><td className={td}>{formatSom(t("tax"))}</td>
              <td className={td}>{formatSom(t("social"))}</td><td className={td}>{formatSom(t("other"))}</td>
              <td className={td}>{formatSom(t("net"))}</td>
              <td className={td + " text-slate-600"}>{formatSom(employer)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

async function loadSaved(supabase: Awaited<ReturnType<typeof createClient>>, runId: string): Promise<Row[]> {
  const { data: lines } = await supabase
    .from("payroll_lines")
    .select("id, employee_id, employee_snapshot, gross, tax, social, other_deductions, net, breakdown, employer_costs")
    .eq("run_id", runId);
  return (lines ?? [])
    .map((l) => ({
      key: l.id, employeeId: l.employee_id, name: (l.employee_snapshot as { full_name: string }).full_name,
      gross: Number(l.gross), tax: Number(l.tax), social: Number(l.social), other: Number(l.other_deductions), net: Number(l.net),
      employerCosts: (l.employer_costs ?? []) as EmployerCost[],
      breakdown: l.breakdown as BreakdownLine[],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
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
      <label className="text-sm">Oy <input type="month" name="month" defaultValue={month} className="input ml-1 w-auto py-1.5" /></label>
      <button className="btn btn-secondary">Ochish</button>
    </form>
  );

  const calc = await computeMonth(supabase, month);
  if (!calc.ok && !calc.companyId) return <>{picker}<p className="callout-red">{calc.error}</p></>;

  const { data: runs } = await supabase.from("payroll_runs").select("id, status, locked_at, total_net, rates_snapshot").eq("period", `${month}-01`);
  const run = runs?.find((r) => r.status === "locked") ?? runs?.find((r) => r.status === "draft");
  const status: "none" | "draft" | "locked" = run ? (run.status as "draft" | "locked") : "none";

  const saved = run ? await loadSaved(supabase, run.id) : [];
  const live: Row[] = calc.ok
    ? calc.rows.map((r) => ({
        key: r.employeeId, employeeId: r.employeeId, name: r.fullName, gross: r.result.gross, tax: r.result.tax, social: r.result.social,
        other: r.result.otherDeductions, net: r.result.net, employerCosts: r.result.employerCosts, breakdown: r.result.breakdown,
      }))
    : [];

  const rows = run ? saved : live;
  const stale =
    status === "draft" && calc.ok &&
    (live.length !== saved.length ||
      live.some((l) => {
        const sv = saved.find((x) => x.employeeId === l.employeeId);
        return !sv || !sameLine(sv, l);
      }));

  // Compare with the latest EARLIER locked run (saved lines only; no calculate()).
  let changes: ReturnType<typeof compareRuns> | null = null;
  if (run) {
    const { data: prevRun } = await supabase
      .from("payroll_runs").select("id").eq("status", "locked").lt("period", `${month}-01`)
      .order("period", { ascending: false }).limit(1).maybeSingle();
    if (prevRun) {
      const prevRows = await loadSaved(supabase, prevRun.id);
      const toSaved = (rs: Row[]): SavedLine[] => rs.map((r) => ({ employeeId: r.employeeId, name: r.name, net: r.net, breakdown: r.breakdown }));
      changes = compareRuns(toSaved(prevRows), toSaved(saved));
    }
  }

  const snap = run ? validateRuleSet(run.rates_snapshot) : null;
  const warnings = snap?.ok ? ruleSetWarnings(snap.value) : calc.ok ? ruleSetWarnings(calc.ruleSet) : [];
  const lockedAt = run?.locked_at ? new Date(run.locked_at).toISOString().slice(0, 16).replace("T", " ") : null;
  return (
    <>
      {picker}
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className={"badge " + (status === "locked" ? "badge-green" : status === "draft" ? "badge-amber" : "badge-blue")}>
          {status === "locked" ? "Qulflangan" : status === "draft" ? "Qoralama" : "Ko‘rinish — saqlanmagan"}
        </span>
        {lockedAt && <span className="text-slate-500">Qulflangan: {lockedAt}</span>}
        {status === "locked" && run && (
          <a href={`/api/register/${run.id}`} className="btn btn-secondary btn-sm">Reyestrni yuklash</a>
        )}
      </div>
      {warnings.map((w) => <p key={w} className="callout-amber mb-3">{w}</p>)}
      {stale && <p className="callout-amber mb-3">Davomat yoki xodim ma’lumoti qoralamadan keyin o‘zgargan. Yangilash uchun Qayta hisoblash tugmasini bosing.</p>}
      {!calc.ok && status === "none" && <p className="mb-3 text-slate-700">{calc.error}</p>}
      {calc.ok && calc.blockers.length > 0 && status !== "locked" && (
        <div className="callout-red mb-3">
          <p className="font-semibold">To‘siqlar — davomat yo‘q, bu hisobdan chiqarildi:</p>
          <p>{calc.blockers.join(", ")}</p>
        </div>
      )}
      <div className="mb-5"><RunButtons month={month} status={status} canRun={calc.ok && calc.rows.length > 0} /></div>
      {rows.length > 0 && <Table rows={rows} lineLinks={status === "locked"} />}
      {changes && (
        <section className="card mt-6 p-5">
          <h2 className="mb-3 text-lg font-bold text-slate-900">O‘tgan oyga nisbatan</h2>
          {changes.length === 0 ? (
            <p className="text-sm text-slate-700">O‘tgan oy bilan farq yo‘q.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {changes.map((c) => (
                <li key={c.employeeId}>
                  <span className="font-medium">{c.name}</span>: {c.prev === null ? "—" : formatSom(c.prev)} → {formatSom(c.net)} (<span className={c.diff < 0 ? "font-semibold text-rose-600" : "font-semibold text-emerald-600"}>{signed(c.diff)}</span>) — <span className="text-slate-600">{c.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="mt-4 text-xs text-slate-500">Xodim nomini bosing — qo‘lga tegadigan summa qanday hisoblangani ko‘rinadi. Stavkalar namuna. Bu yuridik maslahat emas.</p>
    </>
  );
}

export default function PayrollPage({ searchParams }: { searchParams: SP }) {
  return (
    <div>
      <h1 className="page-title">Ish haqi</h1>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Month searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
