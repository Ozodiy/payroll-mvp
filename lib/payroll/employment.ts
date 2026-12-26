// Who is on the payroll for a month. One rule, used by attendance, payroll and the dashboard.
export type EmploymentFacts = { hire_date: string | null; termination_date: string | null; status: string };

const lastDay = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

// month = "YYYY-MM". Employed for any part of the month counts, even if archived since.
// An archived employee with no termination_date is excluded.
export function isEmployedInMonth(e: EmploymentFacts, month: string): boolean {
  const start = `${month}-01`;
  const end = lastDay(month);
  if (e.status === "archived" && !e.termination_date) return false;
  if (e.hire_date && e.hire_date > end) return false;
  if (e.termination_date && e.termination_date < start) return false;
  return true;
}
