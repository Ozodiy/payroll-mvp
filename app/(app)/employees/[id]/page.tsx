import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import EmployeeForm from "../EmployeeForm";
import { updateEmployee } from "../actions";

async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: e } = await supabase.from("employees").select("*, pay_components(kind, amount)").eq("id", id).maybeSingle();
  if (!e) notFound();
  const sum = (k: string) => (e.pay_components as { kind: string; amount: number }[]).filter((c) => c.kind === k).reduce((s, c) => s + Number(c.amount), 0);
  return (
    <EmployeeForm
      action={updateEmployee.bind(null, id)}
      values={{ ...e, base_salary: Number(e.base_salary), bonus: sum("bonus"), deduction: sum("deduction") }}
    />
  );
}

export default function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Xodimni tahrirlash</h1>
      <Suspense fallback={<p className="text-slate-500">Yuklanmoqda…</p>}>
        <Edit params={params} />
      </Suspense>
    </div>
  );
}
