import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatSom } from "@/lib/format";
import { setArchived } from "./actions";

type SP = Promise<{ q?: string; archived?: string }>;

async function List({ searchParams }: { searchParams: SP }) {
  const { q = "", archived } = await searchParams;
  const showArchived = archived === "1";
  const supabase = await createClient();
  let query = supabase.from("employees").select("*, pay_components(kind, amount)").order("full_name");
  if (!showArchived) query = query.eq("status", "active");
  if (q.trim()) query = query.ilike("full_name", `%${q.trim().replace(/[%,]/g, "")}%`);
  const { data, error } = await query;
  if (error) return <p className="callout-red">Xodimlar yuklanmadi. Sahifani yangilang.</p>;
  const rows = data ?? [];
  const sum = (r: (typeof rows)[number], k: string) =>
    (r.pay_components as { kind: string; amount: number }[]).filter((c) => c.kind === k).reduce((s, c) => s + Number(c.amount), 0);

  return (
    <>
      <form className="mb-4 flex flex-wrap items-center gap-3">
        <input name="q" defaultValue={q} placeholder="Ism bo‘yicha qidirish" className="input w-64" />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" name="archived" value="1" defaultChecked={showArchived} /> Arxivdagilarni ko‘rsatish
        </label>
        <button className="btn btn-secondary">Qidirish</button>
        <span className="text-sm text-slate-500">{rows.length} xodim</span>
      </form>
      {rows.length === 0 ? (
        <p className="text-slate-600">Xodim topilmadi. Yuqoridagi tugma orqali qo‘shing.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Xodim</th><th className="px-4 py-3">Lavozim</th><th className="px-4 py-3">Ishga olingan</th>
                <th className="px-4 py-3 text-right">Oylik maosh</th><th className="px-4 py-3 text-right">Mukofot</th>
                <th className="px-4 py-3 text-right">Ushlama</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 transition hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/employees/${r.id}`} className="flex items-center gap-3 font-medium text-slate-900 hover:text-brand-600">
                      <span style={{ background: `hsl(${[...r.full_name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7)} 70% 90%)`, color: `hsl(${[...r.full_name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7)} 55% 30%)` }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                        {r.full_name.split(" ").map((w: string) => w[0]).slice(0, 2).join("")}
                      </span>
                      {r.full_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{r.position}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{r.hire_date}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">{formatSom(Number(r.base_salary))}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">{sum(r, "bonus") ? formatSom(sum(r, "bonus")) : "—"}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">{sum(r, "deduction") ? formatSom(sum(r, "deduction")) : "—"}</td>
                  <td className="px-4 py-3"><span className={"badge " + (r.status === "archived" ? "badge-slate" : "badge-green")}>{r.status === "archived" ? "Arxivda" : "Faol"}</span></td>
                  <td className="px-4 py-3">
                    <form action={setArchived.bind(null, r.id, r.status !== "archived")} className="flex items-center gap-2">
                      {r.status !== "archived" && <input type="date" name="termination_date" required title="Ishdan bo‘shagan sana" aria-label="Ishdan bo‘shagan sana" className="input w-36 py-1 text-xs" />}
                      {r.status === "archived" && r.termination_date && <span className="text-xs text-slate-500">{r.termination_date} gacha</span>}
                      <button className="text-sm font-medium text-brand-600 hover:underline">{r.status === "archived" ? "Qaytarish" : "Arxivlash"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function EmployeesPage({ searchParams }: { searchParams: SP }) {
  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title mb-0">Xodimlar</h1>
        <Link href="/employees/new" className="btn btn-primary">+ Xodim qo‘shish</Link>
      </div>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
