import { calculateWithRules, type PayrollResult } from "./calculate";
import { resolveRuleSet } from "./ruleset";
import { isEmployedInMonth } from "./employment";
import type { RuleSet } from "./rules";
import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export type RunEmployee = {
  employeeId: string;
  fullName: string;
  snapshot: {
    full_name: string;
    position: string | null;
    base_salary: number;
    components: { kind: string; label: string; amount: number }[];
  };
  result: PayrollResult;
};

export type MonthCompute =
  | { ok: false; error: string; companyId?: string }
  | {
      ok: true;
      companyId: string;
      ruleSet: RuleSet;
      ruleSetId: string | null;
      rows: RunEmployee[];
      blockers: string[];
    };

export const isMonth = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

// Loads data and runs calculate() per employee. The only maths is calculate().
export async function computeMonth(supabase: Db, month: string): Promise<MonthCompute> {
  const { data: u } = await supabase.from("users").select("company_id").single();
  if (!u) return { ok: false, error: "Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang." };
  const { data: c } = await supabase.from("companies").select("id").eq("id", u.company_id).single();
  if (!c) return { ok: false, error: "Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang." };

  const { ruleSet, ruleSetId } = await resolveRuleSet(supabase, u.company_id, `${month}-01`);

  const { data: am } = await supabase.from("attendance_months").select("id, norm_days").eq("period", `${month}-01`).maybeSingle();
  if (!am) return { ok: false, companyId: u.company_id, error: "Ish haqidan oldin shu oy davomatini saqlang." };

  const [{ data: emps }, { data: lines }] = await Promise.all([
    supabase.from("employees").select("id, full_name, position, base_salary, hire_date, termination_date, status, pay_components(kind, label, amount)").order("full_name"),
    supabase.from("attendance_lines").select("*").eq("attendance_month_id", am.id),
  ]);
  const byEmp = new Map((lines ?? []).map((l) => [l.employee_id, l]));

  const rows: RunEmployee[] = [];
  const blockers: string[] = [];
  for (const e of (emps ?? []).filter((x) => isEmployedInMonth(x, month))) {
    const l = byEmp.get(e.id);
    if (!l) { blockers.push(e.full_name); continue; }
    const comps = (e.pay_components as { kind: string; label: string; amount: number }[]).map((p) => ({ ...p, amount: Number(p.amount) }));
    const sum = (k: string) => comps.filter((p) => p.kind === k).reduce((s, p) => s + p.amount, 0);
    const result = calculateWithRules(
      { baseSalary: Number(e.base_salary), fixedBonus: sum("bonus"), fixedDeduction: sum("deduction") },
      { workDays: Number(l.work_days), absentDays: Number(l.absent_days), overtimeHours: Number(l.overtime_hours), overtimeHours2: Number(l.overtime_hours_2x ?? 0), normDays: Number(am.norm_days) },
      ruleSet,
    );
    rows.push({
      employeeId: e.id,
      fullName: e.full_name,
      snapshot: { full_name: e.full_name, position: e.position, base_salary: Number(e.base_salary), components: comps },
      result,
    });
  }
  return { ok: true, companyId: u.company_id, ruleSet, ruleSetId, rows, blockers };
}
