import { describe, expect, it } from "vitest";
import { calculate, calculateWithRules, type Rates } from "./calculate";
import { defaultRuleSet, ruleSetWarnings, validateRuleSet, type RuleSet } from "./rules";

const rates: Rates = { standardDays: 22, hoursPerDay: 8, overtimeMultiplier: 1.5, incomeTaxPct: 12, socialPct: 12 };
const emp = { baseSalary: 4_400_000, fixedBonus: 0, fixedDeduction: 0 };
const full = { workDays: 22, absentDays: 0, overtimeHours: 0 };
const withRules = (extra: RuleSet["rules"], replaceDefaults = false): RuleSet => {
  const d = defaultRuleSet(rates);
  return { ...d, rules: replaceDefaults ? extra : [...d.rules, ...extra] };
};

describe("default rule set", () => {
  it("calculate() equals calculateWithRules(defaultRuleSet)", () => {
    expect(calculate(emp, full, rates)).toEqual(calculateWithRules(emp, full, defaultRuleSet(rates)));
  });
});

describe("withholding rule", () => {
  it("custom employee withholding (2% union) reduces net and counts in otherDeductions", () => {
    const r = calculateWithRules(emp, full, withRules([{ type: "withholding", code: "union", label: "Kasaba", pct: 2, payer: "employee" }]));
    expect([r.gross, r.tax, r.social, r.otherDeductions, r.net]).toEqual([4_400_000, 528_000, 0, 88_000, 3_784_000]);
  });
  it("employer-side withholding never changes net, and is listed as employer cost", () => {
    const r = calculateWithRules(emp, full, withRules([{ type: "withholding", code: "soc_er", label: "Ish beruvchi", pct: 12, payer: "employer" }]));
    expect(r.net).toBe(3_872_000);
    expect(r.employerCosts).toEqual([
      { code: "social", label: "Social", amount: 528_000 },
      { code: "soc_er", label: "Ish beruvchi", amount: 528_000 },
    ]);
    expect(r.breakdown.some((b) => b.code === "soc_er")).toBe(false);
  });
  it("baseAfter: tax is computed after social (4 356 000 × 12% = 522 720)", () => {
    const set = withRules(
      [
        { type: "withholding", code: "social", label: "Social", pct: 1, payer: "employee" },
        { type: "withholding", code: "tax", label: "Income tax", pct: 12, payer: "employee", baseAfter: ["social"] },
      ],
      true,
    );
    const r = calculateWithRules(emp, full, set);
    expect([r.social, r.tax, r.net]).toEqual([44_000, 522_720, 3_833_280]);
  });
});

describe("bonus_pct rule", () => {
  it("5% of base salary is added to gross before withholdings", () => {
    const r = calculateWithRules(emp, full, withRules([{ type: "bonus_pct", code: "kpi", label: "KPI", pct: 5 }]));
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_620_000, 554_400, 0, 4_065_600]);
    expect(r.breakdown.find((b) => b.code === "bonus_pct:kpi")?.amount).toBe(220_000);
  });
});

describe("deduction_cap rule", () => {
  it("caps a fixed deduction at 20% of gross (880 000)", () => {
    const r = calculateWithRules({ ...emp, fixedDeduction: 1_000_000 }, full, withRules([{ type: "deduction_cap", maxPctOfGross: 20 }]));
    expect([r.otherDeductions, r.net]).toEqual([880_000, 2_992_000]);
    expect(r.breakdown.find((b) => b.code === "deduction")?.note).toContain("20%");
  });
  it("does not change a deduction under the cap", () => {
    const r = calculateWithRules({ ...emp, fixedDeduction: 200_000 }, full, withRules([{ type: "deduction_cap", maxPctOfGross: 20 }]));
    expect(r.otherDeductions).toBe(200_000);
  });
});

describe("default rule set social tax", () => {
  it("is paid by the employer", () => {
    expect(defaultRuleSet(rates).rules.find((r) => r.type === "withholding" && r.code === "social")).toMatchObject({ payer: "employer", pct: 12 });
  });
  it("warns when an approved set charges social to the employee", () => {
    const set = defaultRuleSet(rates);
    expect(ruleSetWarnings(set)).toEqual([]);
    const emp1: RuleSet = { ...set, rules: [{ type: "withholding", code: "social", label: "Social", pct: 1, payer: "employee" }] };
    expect(ruleSetWarnings(emp1)).toHaveLength(1);
  });
  it("rejects employee withholdings that add up to more than 100%", () => {
    const set: RuleSet = { ...defaultRuleSet(rates), rules: [
      { type: "withholding", code: "a", label: "A", pct: 60, payer: "employee" },
      { type: "withholding", code: "b", label: "B", pct: 60, payer: "employee" },
    ] };
    expect(validateRuleSet(set).ok).toBe(false);
  });
});

describe("determinism", () => {
  it("same inputs and rules give identical output", () => {
    const set = withRules([{ type: "bonus_pct", code: "kpi", label: "KPI", pct: 5 }]);
    expect(calculateWithRules(emp, full, set)).toEqual(calculateWithRules(emp, full, set));
  });
});

describe("validateRuleSet", () => {
  const ok = defaultRuleSet(rates);
  it("accepts the default set", () => expect(validateRuleSet(ok).ok).toBe(true));
  const bad = (patch: Partial<RuleSet> | { rules: unknown[] }) => validateRuleSet({ ...ok, ...patch });
  it("rejects pct over 100", () => expect(bad({ rules: [{ type: "bonus_pct", code: "x", label: "X", pct: 150 }] }).ok).toBe(false));
  it("rejects negative pct", () => expect(bad({ rules: [{ type: "bonus_pct", code: "x", label: "X", pct: -1 }] }).ok).toBe(false));
  it("rejects unknown rule type", () => expect(bad({ rules: [{ type: "magic", code: "x" }] }).ok).toBe(false));
  it("rejects reserved and duplicate codes", () => {
    expect(bad({ rules: [{ type: "bonus_pct", code: "net", label: "X", pct: 1 }] }).ok).toBe(false);
    expect(bad({ rules: [{ type: "bonus_pct", code: "a", label: "A", pct: 1 }, { type: "bonus_pct", code: "a", label: "B", pct: 1 }] }).ok).toBe(false);
  });
  it("rejects baseAfter that points at a later or unknown code", () => {
    expect(bad({ rules: [{ type: "withholding", code: "tax", label: "T", pct: 12, payer: "employee", baseAfter: ["social"] }] }).ok).toBe(false);
  });
  it("rejects two deduction caps and out-of-range params", () => {
    expect(bad({ rules: [{ type: "deduction_cap", maxPctOfGross: 20 }, { type: "deduction_cap", maxPctOfGross: 30 }] }).ok).toBe(false);
    expect(bad({ standardDays: 0 }).ok).toBe(false);
    expect(bad({ overtimeMultiplier: 50 }).ok).toBe(false);
  });
  it("rejects non-objects", () => expect(validateRuleSet(null).ok).toBe(false));
});
