// Who is signed in and what they may do. The database enforces the same roles with RLS;
// these checks only give a clear Uzbek message before a request is sent.
import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export type Role = "admin" | "accountant" | "viewer";
export const canEdit = (role?: string | null) => role === "admin" || role === "accountant";
export const isAdmin = (role?: string | null) => role === "admin";

export const NO_COMPANY = "Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.";
export const NO_EDIT = "Bu amal uchun ruxsatingiz yo‘q: sizda faqat o‘qish huquqi bor.";
export const NO_ADMIN = "Bu amalni faqat administrator bajara oladi.";

export async function getContext(supabase: Db) {
  const [{ data: u }, { data: auth }] = await Promise.all([
    supabase.from("users").select("company_id, role").single(),
    supabase.auth.getUser(),
  ]);
  return { companyId: u?.company_id as string | undefined, role: u?.role as Role | undefined, userId: auth.user?.id };
}
