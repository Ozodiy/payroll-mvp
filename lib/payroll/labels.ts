// Display-only Uzbek labels for breakdown lines. calculate.ts and the stored data stay unchanged.
import type { BreakdownLine } from "./calculate";
import { formatSom } from "../format";

const LABELS: Record<string, string> = {
  base: "Oylik maosh",
  absence: "To‘lanmagan kunlar",
  overtime: "Ish vaqtidan tashqari (×1,5)",
  overtime2: "Ish vaqtidan tashqari (×2)",
  bonus: "Qat’iy mukofot",
  gross: "Hisoblangan",
  tax: "Daromad solig‘i",
  social: "Ijtimoiy",
  deduction: "Qat’iy ushlama",
  net: "Qo‘lga tegadigan",
  warning: "Ish kunlari yo‘q",
  warning_deduction: "Ushlama to‘liq ushlanmadi",
};

export const labelFor = (b: Pick<BreakdownLine, "code" | "label">) => LABELS[b.code] ?? b.label;

export function noteFor(b: Pick<BreakdownLine, "code" | "note">): string | undefined {
  if (!b.note) return undefined;
  if (b.code === "warning") return "Hisoblangan va qo‘lga tegadigan summa 0; qat’iy mukofot va ushlama hisobga olinmadi";
  if (b.code === "warning_deduction") {
    const m = /not deducted (\d+)/.exec(b.note);
    return m ? `Ushlanmadi: ${formatSom(Number(m[1]))} so‘m (soliqdan keyin qolgan pul yetmadi)` : b.note;
  }
  return b.note
    .replace(/INPS (\d+) \+ budget (\d+)/, (_, a, c) => `INPS ${formatSom(Number(a))} + byudjet ${formatSom(Number(c))}`)
    .replace(" d ×", " kun ×")
    .replace(" h ×", " soat ×")
    .replace("base ÷", "oylik ÷")
    .replace("(demo)", "(namuna)");
}

export const DEMO_SENTENCE = "Stavkalar namuna. Bu yuridik maslahat emas.";

// Employer-side costs get their own wording: they are paid by the company and do not reduce net pay.
export const employerLabel = (c: { code: string; label: string }) => (c.code === "social" ? "Ijtimoiy soliq (ish beruvchi)" : c.label);
