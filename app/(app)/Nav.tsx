"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const icons: Record<string, React.ReactNode> = {
  dashboard: <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />,
  employees: (<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>),
  attendance: (<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
  payroll: (<><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></>),
  settings: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
};

export const NAV = [
  { label: "Boshqaruv", href: "/dashboard", icon: "dashboard" },
  { label: "Xodimlar", href: "/employees", icon: "employees" },
  { label: "Davomat", href: "/attendance", icon: "attendance" },
  { label: "Ish haqi", href: "/payroll", icon: "payroll" },
  { label: "Sozlamalar", href: "/settings", icon: "settings" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 md:flex-col">
      {NAV.map((n) => {
        const active = path === n.href || path.startsWith(n.href + "/");
        return (
          <Link
            key={n.href}
            href={n.href}
            className={
              "flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition " +
              (active ? "bg-white/15 text-white shadow-inner" : "text-indigo-100/80 hover:bg-white/10 hover:text-white")
            }
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              {icons[n.icon]}
            </svg>
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
