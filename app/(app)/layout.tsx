import Link from "next/link";
import { logout } from "../login/actions";

const nav = [
  ["Dashboard", "/dashboard"],
  ["Employees", "/employees"],
  ["Attendance", "/attendance"],
  ["Payroll", "/payroll"],
  ["Settings", "/settings"],
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 p-3">
          <span className="font-semibold">Hisob</span>
          <nav className="flex flex-1 flex-wrap gap-3 text-sm">
            {nav.map(([label, href]) => (
              <Link key={href} href={href} className="hover:underline">{label}</Link>
            ))}
          </nav>
          <form action={logout}><button className="text-sm text-slate-600 hover:underline">Sign out</button></form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4">{children}</main>
    </div>
  );
}
