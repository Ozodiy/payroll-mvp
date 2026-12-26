import { describe, expect, it } from "vitest";
import { applySelection, buildProposal, quoteInText } from "./rules";
import { defaultRuleSet } from "@/lib/payroll/rules";

const current = defaultRuleSet({ standardDays: 22, hoursPerDay: 8, overtimeMultiplier: 1.5, incomeTaxPct: 12, socialPct: 1 });
const policy = "Qo‘shimcha ish vaqti uchun soatbay stavkaning 2 baravari to‘lanadi. Ish beruvchi yalpi oylikning 12 foizini ijtimoiy badal sifatida to‘laydi.";

const rule = (o: Record<string, unknown> = {}) => ({
  rule_type: "withholding", code: "soc_er", label: "Ish beruvchi badali", pct: 12, payer: "employer", base_after: [], max_pct: 0,
  source_quote: "Ish beruvchi yalpi oylikning 12 foizini ijtimoiy badal sifatida to‘laydi", ...o,
});

describe("quoteInText", () => {
  it("matches ignoring case and whitespace, rejects invented or too-short quotes", () => {
    expect(quoteInText("soatbay   stavkaning 2 BARAVARI", policy)).toBe(true);
    expect(quoteInText("soatbay stavkaning 3 baravari", policy)).toBe(false);
    expect(quoteInText("2 baravari", policy)).toBe(true);
    expect(quoteInText("12", policy)).toBe(false);
  });
});

describe("buildProposal", () => {
  it("accepts a valid parameter change and a valid rule, each with its quote", () => {
    const p = buildProposal(
      { params: [{ key: "overtimeMultiplier", value: 2, source_quote: "soatbay stavkaning 2 baravari to‘lanadi" }], rules: [rule()], questions: [], unsupported: [] },
      policy, current,
    );
    expect(p.params).toEqual([{ key: "overtimeMultiplier", from: 1.5, to: 2, quote: "soatbay stavkaning 2 baravari to‘lanadi" }]);
    expect(p.rules).toHaveLength(1);
    expect(p.rules[0].rule).toMatchObject({ type: "withholding", code: "soc_er", pct: 12, payer: "employer" });
    expect(p.rejected).toEqual([]);
  });
  it("rejects an item whose quote is not in the policy (hallucination)", () => {
    const p = buildProposal({ params: [], rules: [rule({ source_quote: "Kompaniya barcha xodimlarga 30 foiz mukofot beradi" })] }, policy, current);
    expect(p.rules).toEqual([]);
    expect(p.rejected[0].reason).toContain("topilmadi");
  });
  it("rejects pct over 100, unknown rule types, and out-of-range parameters", () => {
    const p = buildProposal(
      {
        params: [{ key: "overtimeMultiplier", value: 50, source_quote: "soatbay stavkaning 2 baravari to‘lanadi" }, { key: "evil", value: 1, source_quote: "x" }],
        rules: [rule({ pct: 150 }), rule({ rule_type: "magic" })],
      },
      policy, current,
    );
    expect(p.params).toEqual([]);
    expect(p.rules).toEqual([]);
    expect(p.rejected).toHaveLength(4);
  });
  it("skips a parameter that already has the proposed value", () => {
    const same = buildProposal({ params: [{ key: "overtimeMultiplier", value: 1.5, source_quote: "soatbay stavkaning 2 baravari to‘lanadi" }] }, policy, current);
    expect(same.params).toEqual([]);
    expect(same.rejected).toEqual([]);
  });
  it("shows the replaced rule when the code already exists with a different value", () => {
    const p = buildProposal({ rules: [rule({ code: "social", label: "Ijtimoiy", payer: "employee", pct: 5, source_quote: "yalpi oylikning 12 foizini ijtimoiy badal" })] }, policy, current);
    expect(p.rules[0].replaces).toMatchObject({ code: "social", pct: 1 });
  });
  it("copes with garbage input without throwing", () => {
    for (const raw of [null, undefined, "x", 5, [], { rules: "no", params: 7 }, { rules: [null, 3] }]) {
      expect(() => buildProposal(raw, policy, current)).not.toThrow();
    }
  });
  it("keeps questions and unsupported notes, capped", () => {
    const p = buildProposal({ questions: Array.from({ length: 30 }, (_, i) => `Savol ${i}`), unsupported: [{ text: "Yillik ta’til", reason: "Qo‘llab-quvvatlanmaydi" }] }, policy, current);
    expect(p.questions).toHaveLength(10);
    expect(p.unsupported).toEqual([{ text: "Yillik ta’til", reason: "Qo‘llab-quvvatlanmaydi" }]);
  });
});

describe("applySelection", () => {
  it("applies selected params and rules, replacing by code", () => {
    const p = buildProposal(
      { params: [{ key: "overtimeMultiplier", value: 2, source_quote: "soatbay stavkaning 2 baravari to‘lanadi" }], rules: [rule({ code: "social", label: "Ijtimoiy", payer: "employee", pct: 5, source_quote: "yalpi oylikning 12 foizini ijtimoiy badal" })] },
      policy, current,
    );
    const v = applySelection(current, p.params, p.rules);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.value.overtimeMultiplier).toBe(2);
      expect(v.value.rules.find((r) => r.type === "withholding" && r.code === "social")).toMatchObject({ pct: 5 });
      expect(v.value.rules).toHaveLength(2);
    }
  });
  it("does not mutate the current set and rejects an invalid result", () => {
    const before = JSON.stringify(current);
    const bad = applySelection(current, [], [{ rule: { type: "withholding", code: "x", label: "X", pct: 1, payer: "employee", baseAfter: ["nope"] }, quote: "q", replaces: null }]);
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(current)).toBe(before);
  });
});
