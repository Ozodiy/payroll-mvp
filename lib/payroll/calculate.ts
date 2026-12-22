// Pure payroll engine. No React, no I/O. All rates are DEMO assumptions.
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
};

const round = (n: number) => Math.round(n); // half up for positive values

export function calculate(emp: EmployeeInput, att: AttendanceInput, rates: Rates): PayrollResult {
  const breakdown: BreakdownLine[] = [];

  if (att.workDays <= 0) {
    breakdown.push({
      code: "warning",
      label: "No work days",
      amount: 0,
      note: "Gross and net are 0; fixed bonus and deduction skipped",
    });
    return { gross: 0, tax: 0, social: 0, otherDeductions: 0, net: 0, breakdown };
  }

  const daily = emp.baseSalary / rates.standardDays;
  const hourly = daily / rates.hoursPerDay;

  breakdown.push({ code: "base", label: "Base salary", amount: emp.baseSalary });

  const absence = round(att.absentDays * daily);
  if (absence > 0) {
    breakdown.push({
      code: "absence",
      label: "Unpaid absence",
      amount: -absence,
      note: `${att.absentDays} d × ${round(daily)} (base ÷ ${rates.standardDays})`,
    });
  }

  const overtime = round(att.overtimeHours * hourly * rates.overtimeMultiplier);
  if (overtime > 0) {
    breakdown.push({
      code: "overtime",
      label: "Overtime",
      amount: overtime,
      note: `${att.overtimeHours} h × ${round(hourly)} × ${rates.overtimeMultiplier}`,
    });
  }

  if (emp.fixedBonus > 0) breakdown.push({ code: "bonus", label: "Fixed bonus", amount: emp.fixedBonus });

  const gross = emp.baseSalary - absence + overtime + emp.fixedBonus;
  breakdown.push({ code: "gross", label: "Gross", amount: gross });

  const tax = round((gross * rates.incomeTaxPct) / 100);
  const social = round((gross * rates.socialPct) / 100);
  breakdown.push({ code: "tax", label: "Income tax", amount: -tax, note: `${rates.incomeTaxPct}% (demo)` });
  breakdown.push({ code: "social", label: "Social", amount: -social, note: `${rates.socialPct}% (demo)` });

  const otherDeductions = emp.fixedDeduction;
  if (otherDeductions > 0)
    breakdown.push({ code: "deduction", label: "Fixed deduction", amount: -otherDeductions });

  const net = gross - tax - social - otherDeductions;
  breakdown.push({ code: "net", label: "Net", amount: net });

  return { gross, tax, social, otherDeductions, net, breakdown };
}
