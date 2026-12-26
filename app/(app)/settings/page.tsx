import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { saveSettings } from "./actions";

const fields = [
  ["standard_days", "Standart ish kunlari"],
  ["hours_per_day", "Kuniga ish soatlari"],
  ["overtime_multiplier", "Ish vaqtidan tashqari koeffitsiyenti"],
  ["income_tax_pct", "Daromad solig‘i % (namuna)"],
  ["social_pct", "Ijtimoiy % (namuna)"],
] as const;

async function SettingsForm() {
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("*").single();
  return (
    <>
      {!c ? (
        <p className="mt-2 text-red-600">Bu foydalanuvchiga kompaniya bog‘lanmagan. Avval demo ma’lumotni yuklang.</p>
      ) : (
        <form action={saveSettings} className="mt-4 space-y-3">
          <label className="block text-sm">Kompaniya nomi
            <input name="name" defaultValue={c.name} required className="mt-1 w-full rounded border p-2" />
          </label>
          {fields.map(([k, label]) => (
            <label key={k} className="block text-sm">{label}
              <input name={k} type="number" step="any" min="0" defaultValue={c[k]} required className="mt-1 w-full rounded border p-2" />
            </label>
          ))}
          <button className="rounded bg-slate-900 px-4 py-2 text-white">Saqlash</button>
        </form>
      )}
    </>
  );
}

export default function SettingsPage() {
  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold">Sozlamalar</h1>
      <Suspense fallback={<p className="mt-2 text-slate-500">Yuklanmoqda…</p>}>
        <SettingsForm />
      </Suspense>
      <p className="mt-4 text-sm text-amber-700">Stavkalar namuna. Bu yuridik maslahat emas.</p>
    </div>
  );
}
