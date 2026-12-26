"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { computeMonth, isMonth } from "@/lib/payroll/run";

export type RunState = { error?: string; ok?: string } | undefined;

function refresh() {
  revalidatePath("/payroll");
  revalidatePath("/dashboard");
}

// Creates the draft for a month, or recalculates the existing draft. Refuses if locked.
export async function saveDraft(month: string): Promise<RunState> {
  if (!isMonth(month)) return { error: "Oyni to‘g‘ri tanlang." };
  const supabase = await createClient();
  const calc = await computeMonth(supabase, month);
  if (!calc.ok) return { error: calc.error };
  if (calc.rows.length === 0) return { error: "Bu oy uchun hisoblanadigan, davomati bor xodim yo‘q." };

  const period = `${month}-01`;
  const { data: runs } = await supabase.from("payroll_runs").select("id, status").eq("period", period);
  if (runs?.some((r) => r.status === "locked")) return { error: "Bu oy qulflangan. Tuzatish hozircha yo‘q." };

  const totalNet = calc.rows.reduce((s, r) => s + r.result.net, 0);
  let runId = runs?.find((r) => r.status === "draft")?.id as string | undefined;

  if (runId) {
    const up = await supabase.from("payroll_runs").update({ rates_snapshot: calc.ruleSet, rule_set_id: calc.ruleSetId, total_net: totalNet }).eq("id", runId).eq("status", "draft");
    if (up.error) return { error: "Qoralamani yangilab bo‘lmadi. Qayta urinib ko‘ring." };
    const del = await supabase.from("payroll_lines").delete().eq("run_id", runId);
    if (del.error) return { error: "Qoralama qatorlarini almashtirib bo‘lmadi. Qayta urinib ko‘ring." };
  } else {
    const ins = await supabase
      .from("payroll_runs")
      .insert({ company_id: calc.companyId, period, status: "draft", rates_snapshot: calc.ruleSet, rule_set_id: calc.ruleSetId, total_net: totalNet })
      .select("id")
      .single();
    if (ins.error || !ins.data) return { error: "Qoralama yaratib bo‘lmadi. Qayta urinib ko‘ring." };
    runId = ins.data.id;
  }

  const lines = await supabase.from("payroll_lines").insert(
    calc.rows.map((r) => ({
      company_id: calc.companyId,
      run_id: runId,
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
  );
  if (lines.error) return { error: "Ish haqi qatorlari saqlanmadi. Qayta urinib ko‘ring." };
  refresh();
  return { ok: `Qoralama saqlandi: ${calc.rows.length} xodim.` };
}

export async function lockRun(month: string): Promise<RunState> {
  if (!isMonth(month)) return { error: "Oyni to‘g‘ri tanlang." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_runs")
    .update({ status: "locked", locked_at: new Date().toISOString() })
    .eq("period", `${month}-01`)
    .eq("status", "draft")
    .select("id");
  if (error) return { error: "Oyni qulflab bo‘lmadi. Qayta urinib ko‘ring." };
  if (!data?.length) return { error: "Bu oy uchun qulflanadigan qoralama yo‘q." };
  refresh();
  return { ok: "Oy qulflandi." };
}
