"use client";
import Link from "next/link";
import { useActionState } from "react";

type Values = {
  full_name?: string; position?: string | null; hire_date?: string | null;
  base_salary?: number; status?: string; bonus?: number; deduction?: number;
};
type Action = (prev: { error?: string } | undefined, form: FormData) => Promise<{ error?: string } | undefined>;

export default function EmployeeForm({ action, values = {} }: { action: Action; values?: Values }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const input = "mt-1 w-full rounded border p-2";
  return (
    <form action={formAction} className="max-w-md space-y-3">
      <label className="block text-sm">To‘liq ism
        <input name="full_name" required defaultValue={values.full_name} className={input} />
      </label>
      <label className="block text-sm">Lavozim
        <input name="position" defaultValue={values.position ?? ""} className={input} />
      </label>
      <label className="block text-sm">Ishga olingan sana
        <input name="hire_date" type="date" defaultValue={values.hire_date ?? ""} className={input} />
      </label>
      <label className="block text-sm">Oylik maosh (so‘m)
        <input name="base_salary" type="number" min="0" step="1" required defaultValue={values.base_salary ?? 0} className={input} />
      </label>
      <label className="block text-sm">Qat’iy mukofot (so‘m)
        <input name="bonus" type="number" min="0" step="1" defaultValue={values.bonus ?? 0} className={input} />
      </label>
      <label className="block text-sm">Qat’iy ushlama (so‘m)
        <input name="deduction" type="number" min="0" step="1" defaultValue={values.deduction ?? 0} className={input} />
      </label>
      <label className="block text-sm">Holat
        <select name="status" defaultValue={values.status ?? "active"} className={input}>
          <option value="active">Faol</option>
          <option value="archived">Arxivda</option>
        </select>
      </label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex gap-3">
        <button disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">
          {pending ? "Saqlanmoqda…" : "Saqlash"}
        </button>
        <Link href="/employees" className="px-4 py-2 text-slate-600 hover:underline">Bekor qilish</Link>
      </div>
    </form>
  );
}
