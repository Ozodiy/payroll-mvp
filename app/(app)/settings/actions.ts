"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveSettings(form: FormData) {
  const num = (k: string) => Number(form.get(k));
  const supabase = await createClient();
  const { data: u } = await supabase.from("users").select("company_id").single();
  if (!u) return;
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
