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
  if (error) return <p className="text-red-600">Xodimlar yuklanmadi. Sahifani yangilang.</p>;
  const rows = data ?? [];
  const sum = (r: (typeof rows)[number], k: string) =>
    (r.pay_components as { kind: string; amount: number }[]).filter((c) => c.kind === k).reduce((s, c) => s + Number(c.amount), 0);

  return (
    <>
      <form className="mb-4 flex flex-wrap items-center gap-3">
        <input name="q" defaultValue={q} placeholder="Ism bo‘yicha qidirish" className="rounded border p-2" />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="archived" value="1" defaultChecked={showArchived} /> Arxivdagilarni ko‘rsatish
        </label>
        <button className="rounded border px-3 py-2 text-sm">Qidirish</button>
        <span className="text-sm text-slate-500">{rows.length} xodim</span>
      </form>
      {rows.length === 0 ? (
        <p className="text-slate-600">Xodim topilmadi. Yuqoridagi tugma orqali qo‘shing.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="p-2">Xodim</th><th className="p-2">Lavozim</th><th className="p-2">Ishga olingan</th>
                <th className="p-2 text-right">Oylik maosh</th><th className="p-2 text-right">Mukofot</th>
                <th className="p-2 text-right">Ushlama</th><th className="p-2">Holat</th><th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b">
                  <td className="p-2"><Link href={`/employees/${r.id}`} className="font-medium hover:underline">{r.full_name}</Link></td>
                  <td className="p-2">{r.position}</td>
                  <td className="p-2 whitespace-nowrap">{r.hire_date}</td>
                  <td className="p-2 text-right whitespace-nowrap">{formatSom(Number(r.base_salary))}</td>
                  <td className="p-2 text-right whitespace-nowrap">{sum(r, "bonus") ? formatSom(sum(r, "bonus")) : "—"}</td>
                  <td className="p-2 text-right whitespace-nowrap">{sum(r, "deduction") ? formatSom(sum(r, "deduction")) : "—"}</td>
                  <td className="p-2">{r.status === "archived" ? "Arxivda" : "Faol"}</td>
                  <td className="p-2">
                    <form action={setArchived.bind(null, r.id, r.status !== "archived")}>
                      <button className="text-slate-600 hover:underline">{r.status === "archived" ? "Qaytarish" : "Arxivlash"}</button>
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
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Xodimlar</h1>
        <Link href="/employees/new" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Xodim qo‘shish</Link>
      </div>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
