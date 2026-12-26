// Comparing a freshly calculated line with a saved one. Used for "out of date" checks and before locking.
import type { BreakdownLine, EmployerCost, PayrollResult } from "./calculate";

export type LineAmounts = {
  gross: number;
  tax: number;
  social: number;
  other: number;
  net: number;
  employerCosts: EmployerCost[];
  breakdown: BreakdownLine[];
};

export const toAmounts = (r: PayrollResult): LineAmounts => ({
  gross: r.gross, tax: r.tax, social: r.social, other: r.otherDeductions, net: r.net, employerCosts: r.employerCosts, breakdown: r.breakdown,
});

// Postgres jsonb does not keep key order, so compare with sorted keys.
export const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );

// Every amount must match, not only net.
export function sameLine(a: LineAmounts, b: LineAmounts): boolean {
  return (
    a.gross === b.gross && a.tax === b.tax && a.social === b.social && a.other === b.other && a.net === b.net &&
    canon(a.employerCosts) === canon(b.employerCosts) && canon(a.breakdown) === canon(b.breakdown)
  );
}

export type SavedLine = LineAmounts & { employeeId: string };

// True when the saved draft no longer matches a fresh calculation: a different set of employees,
// or any amount, employer cost or breakdown line that differs.
export function draftIsOutOfDate(saved: SavedLine[], live: SavedLine[]): boolean {
  if (saved.length !== live.length) return true;
  const byEmp = new Map(saved.map((l) => [l.employeeId, l]));
  return live.some((l) => {
    const s = byEmp.get(l.employeeId);
    return !s || !sameLine(s, l);
  });
}
