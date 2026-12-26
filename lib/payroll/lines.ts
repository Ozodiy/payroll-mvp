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
const canon = (v: unknown): string =>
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
