"use client";
import { useActionState, useState } from "react";
import { createDraft } from "./actions";
import type { Payer, Rule, RuleSet } from "@/lib/payroll/rules";

type Row = { type: Rule["type"]; code: string; label: string; pct: string; payer: Payer; baseAfter: string; max: string };

const toRow = (r: Rule): Row =>
  r.type === "deduction_cap"
    ? { type: r.type, code: "", label: "", pct: "", payer: "employee", baseAfter: "", max: String(r.maxPctOfGross) }
    : { type: r.type, code: r.code, label: r.label, pct: String(r.pct), payer: r.type === "withholding" ? r.payer : "employee", baseAfter: r.type === "withholding" ? (r.baseAfter ?? []).join(", ") : "", max: "" };

function toRule(r: Row): Rule {
  if (r.type === "deduction_cap") return { type: "deduction_cap", maxPctOfGross: Number(r.max) };
  if (r.type === "bonus_pct") return { type: "bonus_pct", code: r.code.trim(), label: r.label.trim(), pct: Number(r.pct) };
  const baseAfter = r.baseAfter.split(",").map((c) => c.trim()).filter(Boolean);
  return { type: "withholding", code: r.code.trim(), label: r.label.trim(), pct: Number(r.pct), payer: r.payer, ...(baseAfter.length ? { baseAfter } : {}) };
}

const TYPE_LABEL: Record<Rule["type"], string> = {
  withholding: "Ushlama (foiz)",
  bonus_pct: "Mukofot (oylikdan %)",
  deduction_cap: "Ushlama chegarasi",
};

export default function RuleEditor({ initial, labels, defaultDate }: { initial: RuleSet; labels: Record<string, string>; defaultDate: string }) {
  const [state, action, pending] = useActionState(createDraft, undefined);
  const [params, setParams] = useState({ standardDays: String(initial.standardDays), hoursPerDay: String(initial.hoursPerDay), overtimeMultiplier: String(initial.overtimeMultiplier), overtimeMultiplier2: String(initial.overtimeMultiplier2 ?? 2) });
  const [rows, setRows] = useState<Row[]>(initial.rules.map((r) => { const x = toRow(r); return r.type !== "deduction_cap" && labels[r.code] ? { ...x, label: labels[r.code] } : x; }));
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState("");

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = (type: Rule["type"]) => setRows((rs) => [...rs, { type, code: "", label: "", pct: "", payer: "employee", baseAfter: "", max: "" }]);
  const payload = JSON.stringify({
    effectiveFrom: date, note,
    ruleSet: { version: 1, standardDays: Number(params.standardDays), hoursPerDay: Number(params.hoursPerDay), overtimeMultiplier: Number(params.overtimeMultiplier), overtimeMultiplier2: Number(params.overtimeMultiplier2), rules: rows.map(toRule) },
  });
  const cell = "input py-1.5";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="payload" value={payload} />
      <div className="grid gap-3 sm:grid-cols-5">
        <label className="block text-sm font-medium text-slate-700">Kuchga kirish sanasi
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input mt-1" required />
        </label>
        <label className="block text-sm font-medium text-slate-700">Standart ish kunlari
          <input type="number" step="any" value={params.standardDays} onChange={(e) => setParams({ ...params, standardDays: e.target.value })} className="input mt-1" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Kuniga ish soatlari
          <input type="number" step="any" value={params.hoursPerDay} onChange={(e) => setParams({ ...params, hoursPerDay: e.target.value })} className="input mt-1" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Qo‘shimcha ish ×1 (dastlabki 2 soat)
          <input type="number" step="any" value={params.overtimeMultiplier} onChange={(e) => setParams({ ...params, overtimeMultiplier: e.target.value })} className="input mt-1" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Qo‘shimcha ish ×2 (keyingi soatlar)
          <input type="number" step="any" value={params.overtimeMultiplier2} onChange={(e) => setParams({ ...params, overtimeMultiplier2: e.target.value })} className="input mt-1" />
        </label>
      </div>

      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="badge badge-blue">{TYPE_LABEL[r.type]}</span>
              <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="text-sm font-medium text-rose-600 hover:underline">O‘chirish</button>
            </div>
            {r.type === "deduction_cap" ? (
              <label className="block text-sm text-slate-700">Yalpi summaning ko‘pi bilan (%)
                <input type="number" step="any" value={r.max} onChange={(e) => set(i, { max: e.target.value })} className={cell + " mt-1 w-40"} />
              </label>
            ) : (
              <div className="grid gap-3 sm:grid-cols-5">
                <input placeholder="Nomi" value={r.label} onChange={(e) => set(i, { label: e.target.value })} className={cell + " sm:col-span-2"} />
                <input placeholder="kod (masalan: kasaba)" value={r.code} onChange={(e) => set(i, { code: e.target.value })} className={cell} />
                <input type="number" step="any" placeholder="%" value={r.pct} onChange={(e) => set(i, { pct: e.target.value })} className={cell} />
                {r.type === "withholding" && (
                  <select value={r.payer} onChange={(e) => set(i, { payer: e.target.value as Payer })} className={cell}>
                    <option value="employee">Xodimdan ushlanadi</option>
                    <option value="employer">Ish beruvchi to‘laydi</option>
                  </select>
                )}
                {r.type === "withholding" && (
                  <input placeholder="Baza: oldin ushlangan kodlar (ixtiyoriy)" value={r.baseAfter} onChange={(e) => set(i, { baseAfter: e.target.value })} className={cell + " sm:col-span-5"} />
                )}
              </div>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-slate-500">Qoida yo‘q.</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => add("withholding")} className="btn btn-secondary btn-sm">+ Ushlama</button>
        <button type="button" onClick={() => add("bonus_pct")} className="btn btn-secondary btn-sm">+ Mukofot %</button>
        {!rows.some((r) => r.type === "deduction_cap") && <button type="button" onClick={() => add("deduction_cap")} className="btn btn-secondary btn-sm">+ Ushlama chegarasi</button>}
      </div>

      <input placeholder="Izoh (ixtiyoriy)" value={note} onChange={(e) => setNote(e.target.value)} className="input" />
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn btn-primary">{pending ? "Saqlanmoqda…" : "Qoralama sifatida saqlash"}</button>
        {state?.ok && <span className="text-sm font-medium text-emerald-700">✓ {state.ok}</span>}
        {state?.error && <span className="callout-red">{state.error}</span>}
      </div>
    </form>
  );
}
