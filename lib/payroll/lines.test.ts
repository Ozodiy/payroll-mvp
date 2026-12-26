import { describe, expect, it } from "vitest";
import { canEdit, isAdmin } from "../auth";
import { draftIsOutOfDate, type SavedLine } from "./lines";

const l = (id: string, o: Partial<SavedLine> = {}): SavedLine => ({
  employeeId: id, gross: 4_400_000, tax: 528_000, social: 0, other: 0, net: 3_872_000,
  employerCosts: [{ code: "social", label: "Social", amount: 528_000 }],
  breakdown: [{ code: "base", label: "Base salary", amount: 4_400_000 }, { code: "net", label: "Net", amount: 3_872_000 }],
  ...o,
});

describe("draftIsOutOfDate (checked before locking)", () => {
  it("is current when every amount matches", () => expect(draftIsOutOfDate([l("a"), l("b")], [l("b"), l("a")])).toBe(false));
  it("ignores key order inside jsonb breakdown lines", () => {
    const reordered = l("a", { breakdown: [{ amount: 4_400_000, label: "Base salary", code: "base" }, { amount: 3_872_000, code: "net", label: "Net" }] });
    expect(draftIsOutOfDate([reordered], [l("a")])).toBe(false);
  });
  it("catches an employee with no saved line (attendance added later)", () => expect(draftIsOutOfDate([l("a")], [l("a"), l("b")])).toBe(true));
  it("catches a saved line for someone who is no longer on the payroll", () => expect(draftIsOutOfDate([l("a"), l("b")], [l("a")])).toBe(true));
  it("catches a different net", () => expect(draftIsOutOfDate([l("a")], [l("a", { net: 1 })])).toBe(true));
  it("catches a difference in an amount other than net", () => {
    expect(draftIsOutOfDate([l("a")], [l("a", { tax: 1 })])).toBe(true);
    expect(draftIsOutOfDate([l("a")], [l("a", { gross: 1 })])).toBe(true);
    expect(draftIsOutOfDate([l("a")], [l("a", { social: 1 })])).toBe(true);
    expect(draftIsOutOfDate([l("a")], [l("a", { other: 1 })])).toBe(true);
  });
  it("catches different employer costs while net stays the same", () => {
    expect(draftIsOutOfDate([l("a")], [l("a", { employerCosts: [{ code: "social", label: "Social", amount: 1 }] })])).toBe(true);
  });
  it("catches a different breakdown while all totals stay the same", () => {
    expect(draftIsOutOfDate([l("a")], [l("a", { breakdown: [{ code: "base", label: "Base salary", amount: 4_400_001 }] })])).toBe(true);
  });
});

describe("roles", () => {
  it("admin and accountant can edit, viewer cannot", () => {
    expect([canEdit("admin"), canEdit("accountant"), canEdit("viewer"), canEdit(undefined)]).toEqual([true, true, false, false]);
  });
  it("only admin is admin", () => expect([isAdmin("admin"), isAdmin("accountant"), isAdmin("viewer")]).toEqual([true, false, false]));
});
