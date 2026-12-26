import { defaultRuleSet, validateRuleSet, type RuleSet } from "./rules";
import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export type Resolved = { ruleSet: RuleSet; ruleSetId: string | null; source: "default" | "approved"; effectiveFrom?: string };

// The rule set for a period (YYYY-MM-01): the latest APPROVED set effective on or before it,
// otherwise the default demo rates stored on the company (Settings).
export async function resolveRuleSet(supabase: Db, companyId: string, period: string): Promise<Resolved> {
  const { data: approved } = await supabase
    .from("rule_sets")
    .select("id, rules, effective_from")
    .eq("company_id", companyId)
    .eq("status", "approved")
    .lte("effective_from", period)
    .order("effective_from", { ascending: false })
    .order("approved_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (approved) {
    const v = validateRuleSet(approved.rules);
    if (v.ok) return { ruleSet: v.value, ruleSetId: approved.id, source: "approved", effectiveFrom: approved.effective_from };
  }
  const { data: c } = await supabase.from("companies").select("*").eq("id", companyId).single();
  const ruleSet = defaultRuleSet({
    standardDays: Number(c?.standard_days ?? 22),
    hoursPerDay: Number(c?.hours_per_day ?? 8),
    overtimeMultiplier: Number(c?.overtime_multiplier ?? 1.5),
    incomeTaxPct: Number(c?.income_tax_pct ?? 12),
    socialPct: Number(c?.social_pct ?? 12),
  });
  return { ruleSet, ruleSetId: null, source: "default" };
}
