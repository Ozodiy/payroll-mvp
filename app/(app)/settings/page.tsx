import Link from "next/link";
import { Suspense } from "react";
import { getContext, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveSettings } from "./actions";

const fields = [
  ["standard_days", "Standart ish kunlari"],
  ["hours_per_day", "Kuniga ish soatlari"],
  ["overtime_multiplier", "Ish vaqtidan tashqari koeffitsiyenti"],
  ["income_tax_pct", "Daromad solig‘i % (namuna)"],
  ["social_pct", "Ijtimoiy soliq % — ish beruvchi to‘laydi (namuna)"],
] as const;

async function SettingsForm() {
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("*").single();
  const admin = isAdmin((await getContext(supabase)).role);
  return (
    <>
      {!c ? (
        <p className="callout-red mt-2">Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.</p>
      ) : (
        <form action={saveSettings} className="card mt-4 space-y-4 p-6">
          <label className="block text-sm font-medium text-slate-700">Kompaniya nomi
            <input name="name" defaultValue={c.name} required disabled={!admin} className="input mt-1" />
          </label>
          {fields.map(([k, label]) => (
            <label key={k} className="block text-sm font-medium text-slate-700">{label}
              <input name={k} type="number" step="any" min="0" defaultValue={c[k]} required disabled={!admin} className="input mt-1" />
            </label>
          ))}
          {admin ? <button className="btn btn-primary">Saqlash</button> : <p className="text-sm text-slate-500">Sozlamalarni faqat administrator o‘zgartiradi.</p>}
        </form>
      )}
    </>
  );
}

export default function SettingsPage() {
  return (
    <div className="max-w-lg">
      <h1 className="page-title">Sozlamalar</h1>
      <Suspense fallback={<p className="mt-2 text-slate-500">Yuklanmoqda…</p>}>
        <SettingsForm />
      </Suspense>
      <p className="callout-amber mt-4">Stavkalar namuna. Bu yuridik maslahat emas.</p>
      <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-slate-600">Kompaniya qoidalari (ushlamalar, mukofotlar, chegaralar) va AI yordamchi.<br />Tasdiqlangan qoidalar to‘plami bo‘lsa, ish haqi o‘shandan hisoblanadi.</p>
        <Link href="/settings/rules" className="btn btn-primary">Qoidalar →</Link>
      </div>
    </div>
  );
}
