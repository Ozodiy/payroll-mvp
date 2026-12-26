import { describe, expect, it } from "vitest";
import { compareRuns, type SavedLine } from "./compare";

const line = (id: string, net: number, extra: Record<string, number> = {}): SavedLine => ({
  employeeId: id,
  name: id,
  net,
  breakdown: [{ code: "base", label: "Base salary", amount: 4_400_000 }, ...Object.entries(extra).map(([code, amount]) => ({ code, label: code, amount }))],
});

describe("compareRuns", () => {
  it("lists only changed employees, matched by id, with the first differing reason", () => {
    const prev = [line("a", 3_828_000), line("b", 3_828_000)];
    const cur = [line("a", 3_828_000), line("b", 3_480_000, { absence: -400_000 })];
    const r = compareRuns(prev, cur);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ employeeId: "b", prev: 3_828_000, net: 3_480_000, diff: -348_000, reason: "To‘lanmagan kelmaslik" });
  });
  it("returns nothing when every net is the same", () => {
    expect(compareRuns([line("a", 1)], [line("a", 1)])).toEqual([]);
  });
  it("matches by id even if the name changed", () => {
    const r = compareRuns([{ ...line("a", 1), name: "Old" }], [{ ...line("a", 1), name: "New" }]);
    expect(r).toEqual([]);
  });
});
