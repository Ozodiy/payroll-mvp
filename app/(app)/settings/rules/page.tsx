import Link from "next/link";
import { Suspense } from "react";
import { getContext, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { resolveRuleSet } from "@/lib/payroll/ruleset";
import { describeRule, paramLines } from "@/lib/payroll/describe";
import { labelFor } from "@/lib/payroll/labels";
import { ruleSetWarnings, validateRuleSet } from "@/lib/payroll/rules";
import AiAssistant from "./AiAssistant";
import RuleEditor from "./RuleEditor";
import { approveRuleSet, deleteDraft } from "./actions";

type Item = { kind: string; key?: string; from?: number; to?: number; rule?: Parameters<typeof describeRule>[0]; quote?: string };

async function Content() {
  const supabase = await createClient();
  const ctx = await getContext(supabase);
  const u = ctx.companyId ? { company_id: ctx.companyId } : null;
  if (!u) return <p className="callout-red">Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.</p>;

  const today = new Date().toISOString().slice(0, 10);
  const cur = await resolveRuleSet(supabase, u.company_id, `${today.slice(0, 7)}-01`);
  const { data: sets } = await supabase.from("rule_sets").select("*").order("effective_from", { ascending: false }).order("created_at", { ascending: false });
  const labels = Object.fromEntries(cur.ruleSet.rules.flatMap((r) => (r.type === "deduction_cap" ? [] : [[r.code, labelFor({ code: r.code, label: r.label })]])));

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">Amaldagi qoidalar</h2>
          <span className={"badge " + (cur.source === "approved" ? "badge-green" : "badge-slate")}>
            {cur.source === "approved" ? `Tasdiqlangan · ${cur.effectiveFrom} dan` : "Namuna stavkalar (Sozlamalar)"}
          </span>
        </div>
        {ruleSetWarnings(cur.ruleSet).map((w) => <p key={w} className="callout-amber mb-3">{w}</p>)}
        <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">{paramLines(cur.ruleSet).map((l) => <li key={l}>{l}</li>)}</ul>
        <ul className="list-disc space-y-1 pl-5 text-sm">{cur.ruleSet.rules.map((r, i) => <li key={i}>{describeRule(r)}</li>)}</ul>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold">Versiyalar</h2>
        {!sets?.length ? (
          <p className="text-sm text-slate-600">Hali versiya yo‘q. Quyida AI yordamida yoki qo‘lda qoralama yarating.</p>
        ) : (
          <ul className="space-y-3">
            {sets.map((s) => {
              const v = validateRuleSet(s.rules);
              const items = ((s.evidence as { items?: Item[] } | null)?.items ?? []) as Item[];
              return (
                <li key={s.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className={"badge " + (s.status === "approved" ? "badge-green" : "badge-amber")}>{s.status === "approved" ? "Tasdiqlangan" : "Qoralama"}</span>
                    <span className={"badge " + (s.source === "ai" ? "badge-blue" : "badge-slate")}>{s.source === "ai" ? "AI taklifi" : "Qo‘lda"}</span>
                    <span className="font-medium">{s.effective_from} dan</span>
                    {s.note && <span className="text-slate-500">· {s.note}</span>}
                    {s.approved_at && <span className="text-slate-500">· tasdiqlangan {String(s.approved_at).slice(0, 10)}</span>}
                  </div>
                  {v.ok ? (
                    <>
                      {ruleSetWarnings(v.value).map((w) => <p key={w} className="callout-amber mb-2">{w}</p>)}
                      <ul className="mb-2 flex flex-wrap gap-x-6 text-xs text-slate-500">{paramLines(v.value).map((l) => <li key={l}>{l}</li>)}</ul>
                      <ul className="list-disc space-y-1 pl-5 text-sm">{v.value.rules.map((r, i) => <li key={i}>{describeRule(r)}</li>)}</ul>
                    </>
                  ) : <p className="callout-red">Bu to‘plam noto‘g‘ri va ishlatilmaydi.</p>}
                  {items.length > 0 && (
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer font-medium text-brand-600">Hujjatdan olingan matnlar ({items.length})</summary>
                      <ul className="mt-1 space-y-1 text-slate-600">{items.map((it, i) => <li key={i}>“{it.quote}”</li>)}</ul>
                    </details>
                  )}
                  {s.status === "draft" && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {isAdmin(ctx.role)
                        ? <form action={approveRuleSet.bind(null, s.id)}><button className="btn btn-primary btn-sm" disabled={!v.ok}>Tasdiqlash</button></form>
                        : <span className="text-xs text-slate-500">Tasdiqlashni faqat administrator bajaradi.</span>}
                      <form action={deleteDraft.bind(null, s.id)}><button className="btn btn-secondary btn-sm">O‘chirish</button></form>
                      <span className="text-xs text-slate-500">Tasdiqlangandan keyin o‘zgartirib bo‘lmaydi. Qulflangan oylar o‘zgarmaydi.</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-bold">AI yordamchi</h2>
        <p className="mb-4 text-sm text-slate-600">Kompaniya qoidalari matnini kiriting. AI uni qoidalarga aylantirishni taklif qiladi; qaror sizniki.</p>
        <AiAssistant defaultDate={today} />
      </section>

      <section className="card p-5">
        <h2 className="mb-4 text-lg font-bold">Qo‘lda qoralama yaratish</h2>
        <RuleEditor initial={cur.ruleSet} labels={labels} defaultDate={today} />
      </section>
    </div>
  );
}

export default function RulesPage() {
  return (
    <div className="max-w-4xl">
      <Link href="/settings" className="text-sm font-medium text-brand-600 hover:underline">← Sozlamalar</Link>
      <h1 className="page-title mt-2">Qoidalar</h1>
      <p className="callout-amber mb-6">Stavkalar namuna. Bu yuridik maslahat emas.</p>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}
