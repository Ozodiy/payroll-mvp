import { describe, expect, it } from "vitest";
import { calculate, calculateWithRules, type Rates } from "./calculate";
import { validateRuleSet, type RuleSet } from "./rules";

// Demo rates: norm 22 days, 8 h, overtime 1.5x / 2x, income tax 12%, social 12% paid by the EMPLOYER.
const rates: Rates = { standardDays: 22, hoursPerDay: 8, overtimeMultiplier: 1.5, incomeTaxPct: 12, socialPct: 12 };
const emp = { baseSalary: 4_400_000, fixedBonus: 0, fixedDeduction: 0 };
const full = { workDays: 22, absentDays: 0, overtimeHours: 0 };

describe("payroll calculate (demo rates)", () => {
  it("1 full month: tax split into INPS + budget, employer social does not reduce net", () => {
    const r = calculate(emp, full, rates);
    expect([r.gross, r.tax, r.taxInps, r.taxBudget, r.social, r.net]).toEqual([4_400_000, 528_000, 4_400, 523_600, 0, 3_872_000]);
    expect(r.employerCosts).toEqual([{ code: "social", label: "Social", amount: 528_000 }]);
  });
  it("2 two unpaid absences (22 scheduled, 2 absent)", () => {
    const r = calculate(emp, { ...full, absentDays: 2 }, rates);
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_000_000, 480_000, 0, 3_520_000]);
  });
  it("3 overtime only: 10 h at 1.5x", () => {
    const r = calculate(emp, { ...full, overtimeHours: 10 }, rates);
    expect([r.gross, r.tax, r.net]).toEqual([4_775_000, 573_000, 4_202_000]);
  });
  it("4 one fixed bonus", () => {
    const r = calculate({ ...emp, fixedBonus: 500_000 }, full, rates);
    expect([r.gross, r.tax, r.net]).toEqual([4_900_000, 588_000, 4_312_000]);
  });
  it("5 one fixed deduction", () => {
    const r = calculate({ ...emp, fixedDeduction: 200_000 }, full, rates);
    expect([r.gross, r.otherDeductions, r.net]).toEqual([4_400_000, 200_000, 3_672_000]);
  });
  it("6 bonus + absence", () => {
    const r = calculate({ ...emp, fixedBonus: 500_000 }, { ...full, absentDays: 1 }, rates);
    expect([r.gross, r.tax, r.net]).toEqual([4_700_000, 564_000, 4_136_000]);
  });
  it("7 zero work days", () => {
    const r = calculate({ ...emp, fixedDeduction: 200_000 }, { workDays: 0, absentDays: 0, overtimeHours: 0 }, rates);
    expect([r.gross, r.net]).toEqual([0, 0]);
    expect(r.breakdown[0].code).toBe("warning");
  });
  it("9 inputs are not mutated (basis for locked-run immutability)", () => {
    const e = { ...emp };
    const before = calculate(e, full, rates);
    e.baseSalary = 9_999_999; // later edit to the employee
    expect(before.net).toBe(3_872_000);
  });
  it("10 same inputs twice = same net", () => {
    expect(calculate(emp, full, rates)).toEqual(calculate(emp, full, rates));
  });
  it("breakdown sums to net", () => {
    const r = calculate({ ...emp, fixedBonus: 100_000, fixedDeduction: 50_000 }, { ...full, absentDays: 3, overtimeHours: 4, overtimeHours2: 2 }, rates);
    expect(r.breakdown.filter((l) => !["gross", "net"].includes(l.code)).reduce((s, l) => s + l.amount, 0)).toBe(r.net);
  });
});

describe("work days and norm days", () => {
  it("5 scheduled days, 0 absent: unpaid = norm - worked", () => {
    const r = calculate(emp, { workDays: 5, absentDays: 0, overtimeHours: 0 }, rates);
    expect([r.gross, r.net]).toEqual([1_000_000, 880_000]);
    expect(r.breakdown.find((b) => b.code === "absence")?.amount).toBe(-3_400_000);
  });
  it("22 scheduled days, 2 absent", () => {
    const r = calculate(emp, { workDays: 22, absentDays: 2, overtimeHours: 0 }, rates);
    expect([r.gross, r.net]).toEqual([4_000_000, 3_520_000]);
  });
  it("worked days above the norm never go below zero unpaid days", () => {
    const r = calculate(emp, { workDays: 23, absentDays: 0, overtimeHours: 0 }, rates);
    expect(r.gross).toBe(4_400_000);
  });
  it("all days absent gives gross 0, net 0 and a warning", () => {
    const r = calculate({ ...emp, fixedBonus: 100_000 }, { workDays: 22, absentDays: 22, overtimeHours: 0 }, rates);
    expect([r.gross, r.net, r.breakdown[0].code]).toEqual([0, 0, "warning"]);
  });
  it("norm_days of the month drives the daily rate (norm 20: 220 000 a day)", () => {
    const r = calculate(emp, { workDays: 20, absentDays: 2, overtimeHours: 0, normDays: 20 }, rates);
    expect(r.gross).toBe(4_400_000 - 2 * 220_000);
  });
  it("norm_days also drives the hourly rate (norm 20: 27 500 an hour)", () => {
    const r = calculate(emp, { workDays: 20, absentDays: 0, overtimeHours: 2, normDays: 20 }, rates);
    expect(r.gross).toBe(4_400_000 + 2 * 27_500 * 1.5);
  });
});

describe("overtime at two rates", () => {
  it("10 hours at 1.5x", () => {
    expect(calculate(emp, { ...full, overtimeHours: 10 }, rates).gross).toBe(4_775_000);
  });
  it("4 hours at 2x", () => {
    const r = calculate(emp, { ...full, overtimeHours2: 4 }, rates);
    expect(r.gross).toBe(4_600_000);
    expect(r.breakdown.find((b) => b.code === "overtime2")?.amount).toBe(200_000);
  });
  it("both rates together", () => {
    const r = calculate(emp, { ...full, overtimeHours: 2, overtimeHours2: 4 }, rates);
    expect(r.gross).toBe(4_400_000 + 75_000 + 200_000);
  });
  it("the 2x multiplier is a rule parameter", () => {
    const set: RuleSet = { ...calculateSet(), overtimeMultiplier2: 2.5 };
    expect(calculateWithRules(emp, { ...full, overtimeHours2: 4 }, set).gross).toBe(4_400_000 + 250_000);
  });
});

describe("employer social tax", () => {
  it("is a company cost: net is the same with or without it", () => {
    const withSocial = calculate(emp, full, rates);
    const without = calculate(emp, full, { ...rates, socialPct: 0 });
    expect(withSocial.net).toBe(without.net);
    expect(withSocial.employerCosts[0].amount).toBe(528_000);
  });
});

describe("INPS inside income tax", () => {
  it("the split always adds up to the tax and net is unchanged", () => {
    const r = calculate({ ...emp, baseSalary: 3_333_333 }, { ...full }, rates);
    expect(r.taxInps + r.taxBudget).toBe(r.tax);
    expect(r.net).toBe(r.gross - r.tax);
  });
  it("is shown in the tax breakdown line", () => {
    const note = calculate(emp, full, rates).breakdown.find((b) => b.code === "tax")?.note;
    expect(note).toContain("INPS 4400 + budget 523600");
  });
});

describe("deduction larger than the money left", () => {
  it("5 000 000 deduction: net 0 and 1 128 000 not deducted", () => {
    const r = calculate({ ...emp, fixedDeduction: 5_000_000 }, full, rates);
    expect([r.net, r.otherDeductions, r.notDeducted]).toEqual([0, 3_872_000, 1_128_000]);
    expect(r.breakdown.some((b) => b.code === "warning_deduction")).toBe(true);
  });
  it("a deduction that fits has no warning", () => {
    const r = calculate({ ...emp, fixedDeduction: 3_872_000 }, full, rates);
    expect([r.net, r.notDeducted]).toEqual([0, 0]);
    expect(r.breakdown.some((b) => b.code === "warning_deduction")).toBe(false);
  });
});

describe("old rule sets still load and calculate", () => {
  // A set saved before overtimeMultiplier2 existed, charging social to the employee at 1%.
  const old = {
    version: 1, standardDays: 22, hoursPerDay: 8, overtimeMultiplier: 1.5,
    rules: [
      { type: "withholding", code: "tax", label: "Income tax", pct: 12, payer: "employee", demo: true },
      { type: "withholding", code: "social", label: "Social", pct: 1, payer: "employee", demo: true },
    ],
  };
  it("validates without overtimeMultiplier2", () => expect(validateRuleSet(old).ok).toBe(true));
  it("keeps its own employee social 1% and uses 2x overtime by default", () => {
    const v = validateRuleSet(old);
    if (!v.ok) throw new Error("invalid");
    const r = calculateWithRules(emp, { ...full, overtimeHours2: 4 }, v.value);
    expect(r.social).toBe(46_000);
    expect(r.gross).toBe(4_600_000);
  });
});

function calculateSet(): RuleSet {
  const v = validateRuleSet({
    version: 1, standardDays: 22, hoursPerDay: 8, overtimeMultiplier: 1.5,
    rules: [{ type: "withholding", code: "tax", label: "Income tax", pct: 12, payer: "employee" }],
  });
  if (!v.ok) throw new Error("invalid");
  return v.value;
}
