// Compares two SAVED payroll runs by employee_id. Never calls calculate().
import type { BreakdownLine } from "./calculate";
import { labelFor } from "./labels";

export type SavedLine = { employeeId: string; name: string; net: number; breakdown: BreakdownLine[] };
export type Change = { employeeId: string; name: string; prev: number | null; net: number; diff: number; reason: string };

const REASON_CODES = ["base", "absence", "overtime", "overtime2", "bonus", "deduction"] as const;
const amountOf = (b: BreakdownLine[] | undefined, code: string) =>
  (b ?? []).filter((l) => l.code === code).reduce((s, l) => s + l.amount, 0);

export function compareRuns(prev: SavedLine[], current: SavedLine[]): Change[] {
  const before = new Map(prev.map((l) => [l.employeeId, l]));
  const out: Change[] = [];
  for (const cur of current) {
    const p = before.get(cur.employeeId);
    if (p && p.net === cur.net) continue;
    const code = REASON_CODES.find((c) => amountOf(p?.breakdown, c) !== amountOf(cur.breakdown, c));
    out.push({
      employeeId: cur.employeeId,
      name: cur.name,
      prev: p ? p.net : null,
      net: cur.net,
      diff: cur.net - (p ? p.net : 0),
      reason: code ? labelFor({ code, label: code }) : p ? "Stavkalar o‘zgargan" : "Yangi xodim",
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
