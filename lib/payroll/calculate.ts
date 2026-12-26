// Pure payroll engine. No React, no I/O. All rates are DEMO assumptions.
// calculate() keeps the original signature; it runs the rule-set pipeline with the default rules.
import { defaultRuleSet, type RuleSet } from "./rules";

export type Rates = {
  standardDays: number;
  hoursPerDay: number;
  overtimeMultiplier: number;
  incomeTaxPct: number;
  socialPct: number;
};

export type EmployeeInput = {
  baseSalary: number;
  fixedBonus: number;
  fixedDeduction: number;
};

export type AttendanceInput = {
  workDays: number;
  absentDays: number;
  overtimeHours: number;
};

export type BreakdownLine = { code: string; label: string; amount: number; note?: string };

export type PayrollResult = {
  gross: number;
  tax: number;
  social: number;
  otherDeductions: number;
  net: number;
  breakdown: BreakdownLine[];
  // Costs the company carries on top of gross. They never reduce the employee's net.
  employerCosts: { code: string; label: string; amount: number }[];
};

const round = (n: number) => Math.round(n); // half up for positive values

export function calculate(emp: EmployeeInput, att: AttendanceInput, rates: Rates): PayrollResult {
  return calculateWithRules(emp, att, defaultRuleSet(rates));
}

// Stages: earnings -> employee withholdings -> deduction (capped) -> net. Employer costs are separate.
export function calculateWithRules(emp: EmployeeInput, att: AttendanceInput, set: RuleSet): PayrollResult {
  const breakdown: BreakdownLine[] = [];
  const employerCosts: PayrollResult["employerCosts"] = [];

  if (att.workDays <= 0) {
    breakdown.push({
      code: "warning",
      label: "No work days",
      amount: 0,
      note: "Gross and net are 0; fixed bonus and deduction skipped",
    });
    return { gross: 0, tax: 0, social: 0, otherDeductions: 0, net: 0, breakdown, employerCosts };
  }

  // --- earnings ---
  const daily = emp.baseSalary / set.standardDays;
  const hourly = daily / set.hoursPerDay;

  breakdown.push({ code: "base", label: "Base salary", amount: emp.baseSalary });

  const absence = round(att.absentDays * daily);
  if (absence > 0) {
    breakdown.push({
      code: "absence",
      label: "Unpaid absence",
      amount: -absence,
      note: `${att.absentDays} d × ${round(daily)} (base ÷ ${set.standardDays})`,
    });
  }

  const overtime = round(att.overtimeHours * hourly * set.overtimeMultiplier);
  if (overtime > 0) {
    breakdown.push({
      code: "overtime",
      label: "Overtime",
      amount: overtime,
      note: `${att.overtimeHours} h × ${round(hourly)} × ${set.overtimeMultiplier}`,
    });
  }

  if (emp.fixedBonus > 0) breakdown.push({ code: "bonus", label: "Fixed bonus", amount: emp.fixedBonus });

  let bonusPct = 0;
  for (const r of set.rules) {
    if (r.type !== "bonus_pct") continue;
    const amount = round((emp.baseSalary * r.pct) / 100);
    if (amount <= 0) continue;
    bonusPct += amount;
    breakdown.push({ code: `bonus_pct:${r.code}`, label: r.label, amount, note: `${r.pct}% (oylik maoshdan)` });
  }

  const gross = emp.baseSalary - absence + overtime + emp.fixedBonus + bonusPct;
  breakdown.push({ code: "gross", label: "Gross", amount: gross });

  // --- withholdings, in rule order ---
  const taken = new Map<string, number>(); // employee withholdings already computed, by code
  let tax = 0;
  let social = 0;
  let otherWithholdings = 0;
  for (const r of set.rules) {
    if (r.type !== "withholding") continue;
    const base = gross - (r.baseAfter ?? []).reduce((s, c) => s + (taken.get(c) ?? 0), 0);
    const amount = round((base * r.pct) / 100);
    if (r.payer === "employer") {
      employerCosts.push({ code: r.code, label: r.label, amount });
      continue;
    }
    taken.set(r.code, amount);
    if (r.code === "tax") tax += amount;
    else if (r.code === "social") social += amount;
    else otherWithholdings += amount;
    breakdown.push({
      code: r.code,
      label: r.label,
      amount: -amount,
      note: `${r.pct}%${r.baseAfter?.length ? ` (${r.baseAfter.join(", ")} dan keyin)` : ""}${r.demo ? " (demo)" : ""}`,
    });
  }

  // --- fixed deduction, optionally capped ---
  let fixedDeduction = emp.fixedDeduction;
  const cap = set.rules.find((r) => r.type === "deduction_cap");
  let capNote: string | undefined;
  if (cap && cap.type === "deduction_cap") {
    const max = round((gross * cap.maxPctOfGross) / 100);
    if (fixedDeduction > max) {
      fixedDeduction = max;
      capNote = `chegara: yalpi summaning ${cap.maxPctOfGross}%`;
    }
  }
  if (fixedDeduction > 0)
    breakdown.push({ code: "deduction", label: "Fixed deduction", amount: -fixedDeduction, ...(capNote ? { note: capNote } : {}) });

  const otherDeductions = fixedDeduction + otherWithholdings;
  const net = gross - tax - social - otherDeductions;
  breakdown.push({ code: "net", label: "Net", amount: net });

  return { gross, tax, social, otherDeductions, net, breakdown, employerCosts };
}
