"use client";
import { useActionState, useState } from "react";
import { proposeRules, saveProposal, type ProposeState } from "./actions";
import { describeRule, paramLabel } from "@/lib/payroll/describe";

function Review({ state }: { state: NonNullable<ProposeState> }) {
  const p = state.proposal!;
  const [off, setOff] = useState<Set<string>>(new Set());
  const [saved, save, saving] = useActionState(saveProposal, undefined);
  const toggle = (k: string) => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const params = p.params.filter((_, i) => !off.has(`p${i}`));
  const rules = p.rules.filter((_, i) => !off.has(`r${i}`));
  const payload = JSON.stringify({ policy: state.policy, effectiveFrom: state.effectiveFrom, params, rules });
  const nothing = p.params.length + p.rules.length === 0;

  return (
    <div className="mt-5 space-y-4">
      <h3 className="font-semibold text-slate-900">AI taklifi — tekshiring</h3>
      <p className="callout-amber">AI faqat taklif qiladi. Tanlangan qoidalar qoralamaga saqlanadi va hisobga faqat siz tasdiqlagandan keyin qo‘llanadi. “Hujjatdan” ustunidagi matn sizning hujjatingizdan olingan.</p>
      {nothing && <p className="text-sm text-slate-600">Hujjatda o‘zgartiriladigan aniq qoida topilmadi.</p>}

      {!nothing && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-3 py-2" /><th className="px-3 py-2">Taklif</th><th className="px-3 py-2">Hozir</th><th className="px-3 py-2">Hujjatdan</th></tr>
            </thead>
            <tbody>
              {p.params.map((x, i) => (
                <tr key={`p${i}`} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2"><input type="checkbox" checked={!off.has(`p${i}`)} onChange={() => toggle(`p${i}`)} /></td>
                  <td className="px-3 py-2 font-medium">{paramLabel(x.key)}: {x.to}</td>
                  <td className="px-3 py-2 text-slate-600">{x.from}</td>
                  <td className="px-3 py-2 text-slate-600">“{x.quote}”</td>
                </tr>
              ))}
              {p.rules.map((x, i) => (
                <tr key={`r${i}`} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2"><input type="checkbox" checked={!off.has(`r${i}`)} onChange={() => toggle(`r${i}`)} /></td>
                  <td className="px-3 py-2 font-medium">{describeRule(x.rule)}</td>
                  <td className="px-3 py-2 text-slate-600">{x.replaces ? describeRule(x.replaces) : "yangi qoida"}</td>
                  <td className="px-3 py-2 text-slate-600">“{x.quote}”</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {p.questions.length > 0 && (
        <div className="callout-amber"><p className="font-semibold">Buxgalterga savollar:</p><ul className="list-disc pl-5">{p.questions.map((q, i) => <li key={i}>{q}</li>)}</ul></div>
      )}
      {p.unsupported.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"><p className="font-semibold">Hozircha qo‘llab-quvvatlanmaydi:</p><ul className="list-disc pl-5">{p.unsupported.map((u, i) => <li key={i}>{u.text} — {u.reason}</li>)}</ul></div>
      )}
      {p.rejected.length > 0 && (
        <div className="callout-red"><p className="font-semibold">Tekshiruvdan o‘tmadi (rad etildi):</p><ul className="list-disc pl-5">{p.rejected.map((u, i) => <li key={i}>{u.text} — {u.reason}</li>)}</ul></div>
      )}

      {!nothing && (
        <form action={save} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="payload" value={payload} />
          <button disabled={saving || params.length + rules.length === 0} className="btn btn-primary">{saving ? "Saqlanmoqda…" : "Tanlanganlarni qoralamaga saqlash"}</button>
          {saved?.ok && <span className="text-sm font-medium text-emerald-700">✓ {saved.ok}</span>}
          {saved?.error && <span className="callout-red">{saved.error}</span>}
        </form>
      )}
    </div>
  );
}

export default function AiAssistant({ defaultDate }: { defaultDate: string }) {
  const [state, action, pending] = useActionState(proposeRules, undefined);
  return (
    <div>
      <form action={action} className="space-y-3">
        <label className="block text-sm font-medium text-slate-700">Kompaniyaning ish haqi qoidalari matni
          <textarea name="policy" rows={7} required minLength={20} maxLength={20000} defaultValue={state?.policy} placeholder="Masalan: Qo‘shimcha ish vaqti uchun soatbay stavkaning 2 baravari to‘lanadi…" className="input mt-1" />
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm font-medium text-slate-700">Kuchga kirish sanasi
            <input type="date" name="effectiveFrom" defaultValue={state?.effectiveFrom ?? defaultDate} required className="input mt-1 w-auto" />
          </label>
          <button disabled={pending} className="btn btn-primary">{pending ? "AI o‘qiyapti…" : "AI taklif qilsin"}</button>
        </div>
        <p className="text-xs text-slate-500">AIga faqat shu matn va joriy qoidalar yuboriladi. Xodimlar ismi va maoshi yuborilmaydi.</p>
      </form>
      {state?.error && <p className="callout-red mt-3">{state.error}</p>}
      {state?.proposal && <Review key={state.stamp} state={state} />}
    </div>
  );
}
