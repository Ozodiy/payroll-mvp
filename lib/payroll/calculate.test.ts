import { describe, expect, it } from "vitest";
import { calculate, type Rates } from "./calculate";

const rates: Rates = { standardDays: 22, hoursPerDay: 8, overtimeMultiplier: 1.5, incomeTaxPct: 12, socialPct: 1 };
const emp = { baseSalary: 4_400_000, fixedBonus: 0, fixedDeduction: 0 };
const full = { workDays: 22, absentDays: 0, overtimeHours: 0 };

describe("payroll calculate (demo rates)", () => {
  it("1 full month", () => {
    const r = calculate(emp, full, rates);
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_400_000, 528_000, 44_000, 3_828_000]);
  });
  it("2 two unpaid absences", () => {
    const r = calculate(emp, { ...full, absentDays: 2 }, rates);
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_000_000, 480_000, 40_000, 3_480_000]);
  });
  it("3 overtime only", () => {
    const r = calculate(emp, { ...full, overtimeHours: 10 }, rates);
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_775_000, 573_000, 47_750, 4_154_250]);
  });
  it("4 one fixed bonus", () => {
    const r = calculate({ ...emp, fixedBonus: 500_000 }, full, rates);
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_900_000, 588_000, 49_000, 4_263_000]);
  });
  it("5 one fixed deduction", () => {
    const r = calculate({ ...emp, fixedDeduction: 200_000 }, full, rates);
    expect([r.gross, r.otherDeductions, r.net]).toEqual([4_400_000, 200_000, 3_628_000]);
  });
  it("6 bonus + absence", () => {
    const r = calculate({ ...emp, fixedBonus: 500_000 }, { ...full, absentDays: 1 }, rates);
    expect([r.gross, r.tax, r.social, r.net]).toEqual([4_700_000, 564_000, 47_000, 4_089_000]);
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
    expect(before.net).toBe(3_828_000);
  });
  it("10 same inputs twice = same net", () => {
    expect(calculate(emp, full, rates)).toEqual(calculate(emp, full, rates));
  });
  it("breakdown sums to net", () => {
    const r = calculate({ ...emp, fixedBonus: 100_000, fixedDeduction: 50_000 }, { ...full, absentDays: 3, overtimeHours: 4 }, rates);
    expect(r.breakdown.filter((l) => !["gross", "net"].includes(l.code)).reduce((s, l) => s + l.amount, 0)).toBe(r.net);
  });
});
