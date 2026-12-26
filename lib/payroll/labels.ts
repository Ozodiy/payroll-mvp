// Display-only Uzbek labels for breakdown lines. calculate.ts and the stored data stay unchanged.
import type { BreakdownLine } from "./calculate";

const LABELS: Record<string, string> = {
  base: "Oylik maosh",
  absence: "To‘lanmagan kelmaslik",
  overtime: "Ish vaqtidan tashqari",
  bonus: "Qat’iy mukofot",
  gross: "Hisoblangan",
  tax: "Daromad solig‘i",
  social: "Ijtimoiy",
  deduction: "Qat’iy ushlama",
  net: "Qo‘lga tegadigan",
  warning: "Ish kunlari yo‘q",
};

export const labelFor = (b: Pick<BreakdownLine, "code" | "label">) => LABELS[b.code] ?? b.label;

export function noteFor(b: Pick<BreakdownLine, "code" | "note">): string | undefined {
  if (!b.note) return undefined;
  if (b.code === "warning") return "Hisoblangan va qo‘lga tegadigan summa 0; qat’iy mukofot va ushlama hisobga olinmadi";
  return b.note
    .replace(" d ×", " kun ×")
    .replace(" h ×", " soat ×")
    .replace("base ÷", "oylik ÷")
    .replace("(demo)", "(namuna)");
}

export const DEMO_SENTENCE = "Stavkalar namuna. Bu yuridik maslahat emas.";
