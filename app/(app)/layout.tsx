import { Suspense } from "react";
import { logout } from "../login/actions";
import Nav from "./Nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen md:flex">
      <aside className="flex items-center gap-3 overflow-x-auto bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-900 px-3 py-2 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:flex-col md:items-stretch md:gap-6 md:overflow-visible md:px-4 md:py-6">
        <div className="flex shrink-0 items-center gap-3 px-1">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-sky-400 text-lg font-bold text-white shadow-lg">H</span>
          <div className="hidden md:block">
            <p className="text-base font-semibold leading-tight text-white">Hisob</p>
            <p className="text-xs text-indigo-200/70">Ish haqi tizimi</p>
          </div>
        </div>
        <div className="flex-1">
          <Suspense fallback={<div className="h-10" />}>
            <Nav />
          </Suspense>
        </div>
        <form action={logout} className="shrink-0">
          <button className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-indigo-100/80 transition hover:bg-white/10 hover:text-white">Chiqish</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
