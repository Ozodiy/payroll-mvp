"use server";
import { revalidatePath } from "next/cache";
import { canEdit, getContext, NO_EDIT } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { BreakdownLine, EmployerCost } from "@/lib/payroll/calculate";
import { canon, draftIsOutOfDate, type SavedLine } from "@/lib/payroll/lines";
import { computeMonth, isMonth } from "@/lib/payroll/run";

export type RunState = { error?: string; ok?: string } | undefined;

function refresh() {
  revalidatePath("/payroll");
  revalidatePath("/dashboard");
}

// Creates the draft for a month, or recalculates the existing draft. Refuses if locked.
// The run and all its lines are saved by one database function, in one transaction.
export async function saveDraft(month: string): Promise<RunState> {
  if (!isMonth(month)) return { error: "Oyni to‘g‘ri tanlang." };
  const supabase = await createClient();
  const ctx = await getContext(supabase);
  if (!canEdit(ctx.role)) return { error: NO_EDIT };
  const calc = await computeMonth(supabase, month);
  if (!calc.ok) return { error: calc.error };
  if (calc.rows.length === 0) return { error: "Bu oy uchun hisoblanadigan, davomati bor xodim yo‘q." };

  const period = `${month}-01`;
  const { data: existing } = await supabase.from("payroll_runs").select("status").eq("period", period).maybeSingle();
  if (existing?.status === "locked") return { error: "Bu oy qulflangan. Tuzatish hozircha yo‘q." };

  const { error } = await supabase.rpc("save_payroll_draft", {
    p_period: period,
    p_rules: calc.ruleSet,
    p_rule_set_id: calc.ruleSetId,
    p_lines: calc.rows.map((r) => ({
      employee_id: r.employeeId,
      employee_snapshot: r.snapshot,
      gross: r.result.gross,
      tax: r.result.tax,
      social: r.result.social,
      other_deductions: r.result.otherDeductions,
      net: r.result.net,
      breakdown: r.result.breakdown,
      employer_costs: r.result.employerCosts,
    })),
  });
  if (error) return { error: "Qoralama saqlanmadi. Hech narsa o‘zgarmadi, qayta urinib ko‘ring." };
  refresh();
  return { ok: `Qoralama saqlandi: ${calc.rows.length} xodim.` };
}

// Locks a month. The server recalculates first and refuses if the saved draft is out of date,
// if anyone on the payroll has no attendance, or if any amount differs (not only net).
export async function lockRun(month: string): Promise<RunState> {
  if (!isMonth(month)) return { error: "Oyni to‘g‘ri tanlang." };
  const supabase = await createClient();
  const ctx = await getContext(supabase);
  if (!canEdit(ctx.role)) return { error: NO_EDIT };
  const period = `${month}-01`;

  const { data: run } = await supabase.from("payroll_runs").select("id, status, rule_set_id, rates_snapshot").eq("period", period).maybeSingle();
  if (!run || run.status !== "draft") return { error: "Bu oy uchun qulflanadigan qoralama yo‘q." };

  // Fingerprint first: if the saved lines change after this point, the database refuses to lock.
  const { data: digest } = await supabase.rpc("payroll_lines_digest", { p_run_id: run.id });
  if (typeof digest !== "string") return { error: "Oyni qulflab bo‘lmadi. Qayta urinib ko‘ring." };

  const calc = await computeMonth(supabase, month);
  if (!calc.ok) return { error: calc.error };
  if (calc.blockers.length > 0) return { error: `Davomati yo‘q xodimlar bor: ${calc.blockers.join(", ")}. Avval davomatni to‘ldiring.` };

  const { data: lines } = await supabase
    .from("payroll_lines")
    .select("employee_id, gross, tax, social, other_deductions, net, breakdown, employer_costs")
    .eq("run_id", run.id);
  const saved: SavedLine[] = (lines ?? []).map((l) => ({
    employeeId: l.employee_id, gross: Number(l.gross), tax: Number(l.tax), social: Number(l.social), other: Number(l.other_deductions), net: Number(l.net),
    employerCosts: (l.employer_costs ?? []) as EmployerCost[], breakdown: l.breakdown as BreakdownLine[],
  }));
  const live: SavedLine[] = calc.rows.map((r) => ({
    employeeId: r.employeeId, gross: r.result.gross, tax: r.result.tax, social: r.result.social, other: r.result.otherDeductions, net: r.result.net,
    employerCosts: r.result.employerCosts, breakdown: r.result.breakdown,
  }));
  const rulesChanged = run.rule_set_id !== calc.ruleSetId || canon(run.rates_snapshot) !== canon(calc.ruleSet);
  if (rulesChanged || draftIsOutOfDate(saved, live)) {
    return { error: "Qoralama eskirgan: davomat, xodim ma’lumoti yoki qoidalar o‘zgargan. Qayta hisoblang, keyin qulflang." };
  }

  const { error } = await supabase.rpc("lock_payroll_run", { p_period: period, p_digest: digest });
  if (error) return { error: "Oyni qulflab bo‘lmadi. Qoralama o‘zgargan bo‘lishi mumkin; qayta hisoblab ko‘ring." };
  refresh();
  return { ok: "Oy qulflandi." };
}
