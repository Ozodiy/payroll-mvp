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
  if (error) return <p className="text-red-600">Could not load employees. Please refresh the page.</p>;
  const rows = data ?? [];
  const sum = (r: (typeof rows)[number], k: string) =>
    (r.pay_components as { kind: string; amount: number }[]).filter((c) => c.kind === k).reduce((s, c) => s + Number(c.amount), 0);

  return (
    <>
      <form className="mb-4 flex flex-wrap items-center gap-3">
        <input name="q" defaultValue={q} placeholder="Search by name" className="rounded border p-2" />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="archived" value="1" defaultChecked={showArchived} /> Show archived
        </label>
        <button className="rounded border px-3 py-2 text-sm">Search</button>
        <span className="text-sm text-slate-500">{rows.length} employees</span>
      </form>
      {rows.length === 0 ? (
        <p className="text-slate-600">No employees found. Add one with the button above.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="p-2">Name</th><th className="p-2">Position</th><th className="p-2">Hired</th>
                <th className="p-2 text-right">Base salary</th><th className="p-2 text-right">Bonus</th>
                <th className="p-2 text-right">Deduction</th><th className="p-2">Status</th><th className="p-2" />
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
                  <td className="p-2">{r.status}</td>
                  <td className="p-2">
                    <form action={setArchived.bind(null, r.id, r.status !== "archived")}>
                      <button className="text-slate-600 hover:underline">{r.status === "archived" ? "Restore" : "Archive"}</button>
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
        <h1 className="text-2xl font-semibold">Employees</h1>
        <Link href="/employees/new" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Add employee</Link>
      </div>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
