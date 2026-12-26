"use client";
import { useActionState, useState } from "react";
import { saveAttendance } from "./actions";

export type Row = { id: string; name: string; position: string | null; wd: number; ab: number; ot: number };

function parseCsv(text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const split = (l: string) => l.split(/[;,\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = head.includes("name");
  const col = (n: string, fallback: number) => (hasHeader ? head.indexOf(n) : fallback);
  const [ci, wi, ai, oi] = [col("name", 0), col("work_days", 1), col("absent_days", 2), col("overtime_hours", 3)];
  return lines.slice(hasHeader ? 1 : 0).map((l) => {
    const c = split(l);
    return { name: c[ci] ?? "", wd: Number(c[wi]), ab: Number(c[ai]), ot: Number(c[oi]) };
  });
}

export default function AttendanceGrid({ month, initial, isDraft }: { month: string; initial: Row[]; isDraft: boolean }) {
  const [rows, setRows] = useState(initial);
  const [note, setNote] = useState<string>();
  const [state, action, pending] = useActionState(saveAttendance.bind(null, month), undefined);

  const set = (id: string, k: "wd" | "ab" | "ot", v: string) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: v === "" ? 0 : Number(v) } : r)));

  async function importCsv(file: File | undefined) {
    if (!file) return;
    const parsed = parseCsv(await file.text());
    const missing: string[] = [];
    const next = rows.map((r) => ({ ...r }));
    let matched = 0;
    for (const p of parsed) {
      const row = next.find((r) => r.name.toLowerCase() === p.name.toLowerCase());
      if (!row || ![p.wd, p.ab, p.ot].every(Number.isFinite)) { if (p.name) missing.push(p.name); continue; }
      row.wd = p.wd; row.ab = p.ab; row.ot = p.ot; matched++;
    }
    setRows(next);
    setNote(`${matched} ta qator yuklandi. ${missing.length ? `Topilmadi: ${missing.join(", ")}. ` : ""}Tekshiring va Qoralamani saqlash tugmasini bosing.`);
  }

  const num = "input w-24 py-1.5 text-right tabular-nums";
  return (
    <form action={action}>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className={isDraft ? "badge badge-amber" : "badge badge-slate"}>
          {isDraft ? "Qoralama saqlangan" : "Hali saqlanmagan"}
        </span>
        <label className="btn btn-secondary btn-sm">
          CSV yuklash
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { importCsv(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <span className="text-slate-500">ustunlar: name, work_days, absent_days, overtime_hours</span>
      </div>
      {note && <p className="callout-amber mb-3">{note}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-3">Xodim</th><th className="px-4 py-3 text-right">Ish kunlari</th><th className="px-4 py-3 text-right">Kelmagan kunlar</th><th className="px-4 py-3 text-right">Qo‘shimcha soatlar</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 transition hover:bg-slate-50">
                <td className="px-4 py-3">
                  <input type="hidden" name="employee_id" value={r.id} />
                  <input type="hidden" name={`name_${r.id}`} value={r.name} />
                  <div className="font-medium text-slate-900">{r.name}</div>
                  <div className="text-xs text-slate-500">{r.position}</div>
                </td>
                <td className="px-4 py-3 text-right"><input name={`wd_${r.id}`} type="number" min="0" step="0.5" value={r.wd} onChange={(e) => set(r.id, "wd", e.target.value)} className={num} /></td>
                <td className="px-4 py-3 text-right"><input name={`ab_${r.id}`} type="number" min="0" step="0.5" value={r.ab} onChange={(e) => set(r.id, "ab", e.target.value)} className={num} /></td>
                <td className="px-4 py-3 text-right"><input name={`ot_${r.id}`} type="number" min="0" step="0.5" value={r.ot} onChange={(e) => set(r.id, "ot", e.target.value)} className={num} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button disabled={pending} className="btn btn-primary">{pending ? "Saqlanmoqda…" : "Qoralamani saqlash"}</button>
        {state?.saved && <span className="text-sm font-medium text-emerald-700">✓ Saqlandi.</span>}
        {state?.error && <span className="callout-red">{state.error}</span>}
      </div>
    </form>
  );
}
