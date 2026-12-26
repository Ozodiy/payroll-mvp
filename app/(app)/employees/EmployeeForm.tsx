"use client";
import Link from "next/link";
import { useActionState } from "react";

type Values = {
  full_name?: string; position?: string | null; hire_date?: string | null;
  base_salary?: number; status?: string; termination_date?: string | null; bonus?: number; deduction?: number;
};
type Action = (prev: { error?: string } | undefined, form: FormData) => Promise<{ error?: string } | undefined>;

export default function EmployeeForm({ action, values = {} }: { action: Action; values?: Values }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const input = "input mt-1";
  return (
    <form action={formAction} className="card max-w-lg space-y-4 p-6">
      <label className="block text-sm font-medium text-slate-700">To‘liq ism
        <input name="full_name" required defaultValue={values.full_name} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Lavozim
        <input name="position" defaultValue={values.position ?? ""} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Ishga olingan sana
        <input name="hire_date" type="date" defaultValue={values.hire_date ?? ""} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Oylik maosh (so‘m)
        <input name="base_salary" type="number" min="0" step="1" required defaultValue={values.base_salary ?? 0} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Qat’iy mukofot (so‘m)
        <input name="bonus" type="number" min="0" step="1" defaultValue={values.bonus ?? 0} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Qat’iy ushlama (so‘m)
        <input name="deduction" type="number" min="0" step="1" defaultValue={values.deduction ?? 0} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Holat
        <select name="status" defaultValue={values.status ?? "active"} className={input}>
          <option value="active">Faol</option>
          <option value="archived">Arxivda</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-slate-700">Ishdan bo‘shagan sana (arxivlashda majburiy)
        <input name="termination_date" type="date" defaultValue={values.termination_date ?? ""} className={input} />
      </label>
      {state?.error && <p className="callout-red">{state.error}</p>}
      <div className="flex gap-3">
        <button disabled={pending} className="btn btn-primary">
          {pending ? "Saqlanmoqda…" : "Saqlash"}
        </button>
        <Link href="/employees" className="btn btn-secondary">Bekor qilish</Link>
      </div>
    </form>
  );
}
