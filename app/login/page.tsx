"use client";
import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-600 via-indigo-800 to-slate-900 p-4">
      <form action={action} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-sky-400 text-xl font-bold text-white shadow">H</span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Hisob</h1>
            <p className="text-sm text-slate-500">Kirish</p>
          </div>
        </div>
        <input name="email" type="email" required placeholder="Elektron pochta" className="input" />
        <input name="password" type="password" required placeholder="Parol" className="input" />
        {state?.error && <p className="callout-red">{state.error}</p>}
        <button disabled={pending} className="btn btn-primary w-full py-2.5">
          {pending ? "Kirilmoqda…" : "Kirish"}
        </button>
      </form>
    </main>
  );
}
