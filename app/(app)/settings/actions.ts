"use server";
import { revalidatePath } from "next/cache";
import { getContext, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function saveSettings(form: FormData) {
  const num = (k: string) => Number(form.get(k));
  const supabase = await createClient();
  const ctx = await getContext(supabase);
  if (!ctx.companyId || !isAdmin(ctx.role)) return; // only an admin changes Settings (RLS enforces it too)
  const u = { company_id: ctx.companyId };
  await supabase
    .from("companies")
    .update({
      name: String(form.get("name") ?? "").trim(),
      standard_days: num("standard_days"),
      hours_per_day: num("hours_per_day"),
      overtime_multiplier: num("overtime_multiplier"),
      income_tax_pct: num("income_tax_pct"),
      social_pct: num("social_pct"),
    })
    .eq("id", u.company_id);
  revalidatePath("/settings");
}
