"use server";
import { revalidatePath } from "next/cache";
import { canEdit, getContext, isAdmin, NO_EDIT } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { resolveRuleSet } from "@/lib/payroll/ruleset";
import { validateRuleSet } from "@/lib/payroll/rules";
import { applySelection, checkSelection, MODEL, proposeFromText, type Proposal } from "@/lib/ai/rules";

export type RulesState = { error?: string; ok?: string } | undefined;
export type ProposeState = { error?: string; proposal?: Proposal; policy?: string; effectiveFrom?: string; stamp?: number } | undefined;

const NO_COMPANY = "Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.";
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

async function who() {
  const supabase = await createClient();
  const ctx = await getContext(supabase);
  return { supabase, companyId: ctx.companyId, userId: ctx.userId, role: ctx.role };
}
const refresh = () => revalidatePath("/settings/rules");

// Manual draft from the editor.
export async function createDraft(_p: RulesState, form: FormData): Promise<RulesState> {
  let payload: { ruleSet?: unknown; effectiveFrom?: unknown; note?: unknown };
  try { payload = JSON.parse(String(form.get("payload") ?? "")); } catch { return { error: "Shakl noto‘g‘ri." }; }
  if (!isDate(payload.effectiveFrom)) return { error: "Kuchga kirish sanasini tanlang." };
  const v = validateRuleSet(payload.ruleSet);
  if (!v.ok) return { error: v.errors.join(" ") };
  const { supabase, companyId, userId, role } = await who();
  if (!companyId) return { error: NO_COMPANY };
  if (!canEdit(role)) return { error: NO_EDIT };
  const { error } = await supabase.from("rule_sets").insert({
    company_id: companyId, effective_from: payload.effectiveFrom, status: "draft", rules: v.value, source: "manual",
    note: typeof payload.note === "string" ? payload.note.slice(0, 200) : null, created_by: userId,
  });
  if (error) return { error: "Qoralama saqlanmadi. Qayta urinib ko‘ring." };
  refresh();
  return { ok: "Qoralama saqlandi. Uni quyida tasdiqlang." };
}

// A human approves a draft. Only then does the calculator use it.
// Only an admin can approve; the database stamps who and when.
export async function approveRuleSet(id: string) {
  const { supabase, role } = await who();
  if (!isAdmin(role)) return;
  await supabase.from("rule_sets").update({ status: "approved" }).eq("id", id).eq("status", "draft");
  refresh();
}

export async function deleteDraft(id: string) {
  const { supabase, role } = await who();
  if (!canEdit(role)) return;
  await supabase.from("rule_sets").delete().eq("id", id).eq("status", "draft");
  refresh();
}

// AI: propose changes from policy text. Saves nothing.
export async function proposeRules(_p: ProposeState, form: FormData): Promise<ProposeState> {
  const policy = String(form.get("policy") ?? "");
  const effectiveFrom = String(form.get("effectiveFrom") ?? "");
  if (!isDate(effectiveFrom)) return { error: "Kuchga kirish sanasini tanlang." };
  const { supabase, companyId, role } = await who();
  if (!companyId) return { error: NO_COMPANY };
  if (!canEdit(role)) return { error: NO_EDIT };
  const { ruleSet } = await resolveRuleSet(supabase, companyId, effectiveFrom);
  const r = await proposeFromText(policy, ruleSet);
  if (!r.ok) return { error: r.error, policy, effectiveFrom };
  return { proposal: r.proposal, policy, effectiveFrom, stamp: Date.now() };
}

// AI: save the items a person ticked as a DRAFT (still needs approval).
export async function saveProposal(_p: RulesState, form: FormData): Promise<RulesState> {
  let payload: { policy?: string; effectiveFrom?: string; params?: never[]; rules?: never[] };
  try { payload = JSON.parse(String(form.get("payload") ?? "")); } catch { return { error: "Shakl noto‘g‘ri." }; }
  if (!isDate(payload.effectiveFrom) || typeof payload.policy !== "string") return { error: "Shakl noto‘g‘ri." };
  const { supabase, companyId, userId, role } = await who();
  if (!companyId) return { error: NO_COMPANY };
  if (!canEdit(role)) return { error: NO_EDIT };
  const { ruleSet: current } = await resolveRuleSet(supabase, companyId, payload.effectiveFrom);
  const sel = checkSelection({ params: payload.params ?? [], rules: payload.rules ?? [] }, payload.policy, current);
  if (!sel.ok) return { error: sel.error };
  const next = applySelection(current, sel.params, sel.rules);
  if (!next.ok) return { error: next.errors.join(" ") };
  const { error } = await supabase.from("rule_sets").insert({
    company_id: companyId, effective_from: payload.effectiveFrom, status: "draft", rules: next.value, source: "ai",
    note: "AI taklifi (inson tasdig‘i kutilmoqda)", created_by: userId,
    evidence: {
      model: MODEL,
      policy: payload.policy,
      items: [
        ...sel.params.map((p) => ({ kind: "param", key: p.key, from: p.from, to: p.to, quote: p.quote })),
        ...sel.rules.map((r) => ({ kind: "rule", rule: r.rule, quote: r.quote })),
      ],
    },
  });
  if (error) return { error: "Qoralama saqlanmadi. Qayta urinib ko‘ring." };
  refresh();
  return { ok: "Qoralama saqlandi. Uni quyidagi ro‘yxatdan tekshirib tasdiqlang." };
}
