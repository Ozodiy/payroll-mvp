// Pure payroll engine. No React, no I/O. All rates are DEMO assumptions.
// calculate() keeps the original signature; it runs the rule-set pipeline with the default rules.
import { DEFAULT_OVERTIME_MULTIPLIER_2, defaultRuleSet, type RuleSet } from "./rules";

export type Rates = {
  standardDays: number;
  hoursPerDay: number;
  overtimeMultiplier: number;
  overtimeMultiplier2?: number;
  incomeTaxPct: number;
  socialPct: number;
};

export type EmployeeInput = {
  baseSalary: number;
  fixedBonus: number;
  fixedDeduction: number;
};

export type AttendanceInput = {
  // Scheduled work days for the employee this month. Worked days = workDays - absentDays.
  workDays: number;
  absentDays: number;
  // Overtime hours paid at the first multiplier (1.5x: the first 2 hours of a day).
  overtimeHours: number;
  // Overtime hours paid at the second multiplier (2x: hours after that).
  overtimeHours2?: number;
  // Working days in the month's norm. Defaults to the rule set's standardDays.
  normDays?: number;
};

export type BreakdownLine = { code: string; label: string; amount: number; note?: string };
export type EmployerCost = { code: string; label: string; amount: number };

export type PayrollResult = {
  gross: number;
  tax: number;
  // INPS (0.1% of taxable pay) is counted INSIDE the income tax. taxInps + taxBudget = tax.
  taxInps: number;
  taxBudget: number;
  social: number;
  otherDeductions: number;
  net: number;
  // Part of the fixed deduction that could not be taken because the money left after tax ran out.
  notDeducted: number;
  breakdown: BreakdownLine[];
  // Costs the company carries on top of gross. They never reduce the employee's net.
  employerCosts: EmployerCost[];
};

export const INPS_PCT = 0.1;

const round = (n: number) => Math.round(n); // half up for positive values

export function calculate(emp: EmployeeInput, att: AttendanceInput, rates: Rates): PayrollResult {
  return calculateWithRules(emp, att, defaultRuleSet(rates));
}

// Stages: earnings -> employee withholdings -> deduction (capped, then limited to what is left) -> net.
// Employer costs are separate and never touch net.
export function calculateWithRules(emp: EmployeeInput, att: AttendanceInput, set: RuleSet): PayrollResult {
  const breakdown: BreakdownLine[] = [];
  const employerCosts: EmployerCost[] = [];
  const zero = (): PayrollResult => ({ gross: 0, tax: 0, taxInps: 0, taxBudget: 0, social: 0, otherDeductions: 0, net: 0, notDeducted: 0, breakdown, employerCosts });

  const worked = att.workDays - att.absentDays;
  if (worked <= 0) {
    breakdown.push({
      code: "warning",
      label: "No work days",
      amount: 0,
      note: "Gross and net are 0; fixed bonus and deduction skipped",
    });
    return zero();
  }

  // --- earnings ---
  const norm = att.normDays && att.normDays > 0 ? att.normDays : set.standardDays;
  const daily = emp.baseSalary / norm;
  const hourly = daily / set.hoursPerDay;
  const mult2 = set.overtimeMultiplier2 ?? DEFAULT_OVERTIME_MULTIPLIER_2;

  breakdown.push({ code: "base", label: "Base salary", amount: emp.baseSalary });

  // Every norm day that was not worked is unpaid (scheduled-but-absent days and days not scheduled).
  const unpaidDays = Math.max(0, norm - worked);
  const absence = round(unpaidDays * daily);
  if (absence > 0) {
    breakdown.push({
      code: "absence",
      label: "Unpaid days",
      amount: -absence,
      note: `${unpaidDays} d × ${round(daily)} (base ÷ ${norm})`,
    });
  }

  const hours1 = att.overtimeHours;
  const overtime = round(hours1 * hourly * set.overtimeMultiplier);
  if (overtime > 0) {
    breakdown.push({
      code: "overtime",
      label: "Overtime",
      amount: overtime,
      note: `${hours1} h × ${round(hourly)} × ${set.overtimeMultiplier}`,
    });
  }
  const hours2 = att.overtimeHours2 ?? 0;
  const overtime2 = round(hours2 * hourly * mult2);
  if (overtime2 > 0) {
    breakdown.push({
      code: "overtime2",
      label: "Overtime (after 2 h)",
      amount: overtime2,
      note: `${hours2} h × ${round(hourly)} × ${mult2}`,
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

  const gross = emp.baseSalary - absence + overtime + overtime2 + emp.fixedBonus + bonusPct;
  breakdown.push({ code: "gross", label: "Gross", amount: gross });

  // --- withholdings, in rule order ---
  const taken = new Map<string, number>(); // employee withholdings already computed, by code
  let tax = 0;
  let taxInps = 0;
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
    let split = "";
    if (r.code === "tax") {
      tax += amount;
      const inps = Math.min(amount, round((base * INPS_PCT) / 100));
      taxInps += inps;
      split = ` · INPS ${inps} + budget ${amount - inps}`;
    } else if (r.code === "social") social += amount;
    else otherWithholdings += amount;
    breakdown.push({
      code: r.code,
      label: r.label,
      amount: -amount,
      note: `${r.pct}%${r.baseAfter?.length ? ` (${r.baseAfter.join(", ")} dan keyin)` : ""}${r.demo ? " (demo)" : ""}${split}`,
    });
  }

  // --- fixed deduction: capped by the rule, then limited to the money left after withholdings ---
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
  const available = Math.max(0, gross - tax - social - otherWithholdings);
  let notDeducted = 0;
  if (fixedDeduction > available) {
    notDeducted = fixedDeduction - available;
    fixedDeduction = available;
  }
  if (fixedDeduction > 0)
    breakdown.push({ code: "deduction", label: "Fixed deduction", amount: -fixedDeduction, ...(capNote ? { note: capNote } : {}) });
  if (notDeducted > 0)
    breakdown.push({ code: "warning_deduction", label: "Deduction not fully taken", amount: 0, note: `not deducted ${notDeducted}` });

  const otherDeductions = fixedDeduction + otherWithholdings;
  const net = gross - tax - social - otherDeductions;
  breakdown.push({ code: "net", label: "Net", amount: net });

  return { gross, tax, taxInps, taxBudget: tax - taxInps, social, otherDeductions, net, notDeducted, breakdown, employerCosts };
}
