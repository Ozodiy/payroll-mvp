// Rule sets: data that the calculator interprets. All values are DEMO until an accountant signs them.
import type { Rates } from "./calculate";

export type Payer = "employee" | "employer";

// Percent withholding on gross (or on gross minus earlier employee withholdings listed in baseAfter).
export type WithholdingRule = {
  type: "withholding";
  code: string;
  label: string;
  pct: number;
  payer: Payer;
  baseAfter?: string[];
  demo?: boolean;
};
// Company-wide bonus as a percent of base salary.
export type BonusPctRule = { type: "bonus_pct"; code: string; label: string; pct: number };
// Caps an employee's fixed deduction at a percent of gross.
export type DeductionCapRule = { type: "deduction_cap"; maxPctOfGross: number };

export type Rule = WithholdingRule | BonusPctRule | DeductionCapRule;

export type RuleSet = {
  version: 1;
  standardDays: number;
  hoursPerDay: number;
  overtimeMultiplier: number;
  // Rate for overtime hours after the first 2 of a day. Optional: older rule sets do not have it.
  overtimeMultiplier2?: number;
  rules: Rule[];
};

export const DEFAULT_OVERTIME_MULTIPLIER_2 = 2;

export const RESERVED_CODES = ["base", "absence", "overtime", "overtime2", "bonus", "deduction", "gross", "net", "warning", "warning_deduction"];
export const MAX_RULES = 30;

export function defaultRuleSet(r: Rates): RuleSet {
  return {
    version: 1,
    standardDays: r.standardDays,
    hoursPerDay: r.hoursPerDay,
    overtimeMultiplier: r.overtimeMultiplier,
    overtimeMultiplier2: r.overtimeMultiplier2 ?? DEFAULT_OVERTIME_MULTIPLIER_2,
    rules: [
      { type: "withholding", code: "tax", label: "Income tax", pct: r.incomeTaxPct, payer: "employee", demo: true },
      // Social tax is paid by the employer: it is a company cost and never reduces the employee's net.
      { type: "withholding", code: "social", label: "Social", pct: r.socialPct, payer: "employer", demo: true },
    ],
  };
}

export type ParamKey = "standardDays" | "hoursPerDay" | "overtimeMultiplier" | "overtimeMultiplier2";
export const PARAM_BOUNDS: Record<ParamKey, { min: number; max: number; label: string }> = {
  standardDays: { min: 1, max: 31, label: "Standart ish kunlari" },
  hoursPerDay: { min: 1, max: 24, label: "Kuniga ish soatlari" },
  overtimeMultiplier: { min: 1, max: 5, label: "Ish vaqtidan tashqari koeffitsiyenti (kunning dastlabki 2 soati)" },
  overtimeMultiplier2: { min: 1, max: 5, label: "Ish vaqtidan tashqari koeffitsiyenti (undan keyingi soatlar)" },
};

// Value of a parameter, with the default for parameters older rule sets do not have.
export const paramValue = (s: RuleSet, k: ParamKey): number =>
  k === "overtimeMultiplier2" ? (s.overtimeMultiplier2 ?? DEFAULT_OVERTIME_MULTIPLIER_2) : s[k];

// Warnings about a rule set, shown to the user. An approved set is never rewritten.
export function ruleSetWarnings(s: RuleSet): string[] {
  const out: string[] = [];
  if (s.rules.some((r) => r.type === "withholding" && r.code === "social" && r.payer === "employee"))
    out.push("Bu qoidalar to‘plami ijtimoiy soliqni xodimdan ushlaydi. Odatda uni ish beruvchi to‘laydi (namuna: 12%). Buxgalter bilan tekshiring.");
  return out;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const CODE_RE = /^[a-z][a-z0-9_]{0,31}$/;

// Validates one rule. Returns an Uzbek error message or null.
export function validateRule(r: unknown): string | null {
  if (!r || typeof r !== "object") return "Qoida noto‘g‘ri shaklda.";
  const x = r as Record<string, unknown>;
  const named = () => {
    if (typeof x.code !== "string" || !CODE_RE.test(x.code)) return "Qoida kodi kichik lotin harf, raqam yoki _ bo‘lishi kerak.";
    if (RESERVED_CODES.includes(x.code)) return `“${x.code}” kodi band.`;
    if (typeof x.label !== "string" || !x.label.trim() || x.label.length > 60) return "Qoida nomi 1–60 belgi bo‘lishi kerak.";
    return null;
  };
  const pct = () => (isNum(x.pct) && x.pct >= 0 && x.pct <= 100 ? null : "Foiz 0 dan 100 gacha bo‘lishi kerak.");
  if (x.type === "withholding") {
    const e = named() ?? pct();
    if (e) return e;
    if (x.payer !== "employee" && x.payer !== "employer") return "To‘lovchi “employee” yoki “employer” bo‘lishi kerak.";
    if (x.baseAfter !== undefined && (!Array.isArray(x.baseAfter) || x.baseAfter.some((c) => typeof c !== "string"))) return "Baza ro‘yxati noto‘g‘ri.";
    return null;
  }
  if (x.type === "bonus_pct") return named() ?? pct();
  if (x.type === "deduction_cap") {
    return isNum(x.maxPctOfGross) && x.maxPctOfGross >= 0 && x.maxPctOfGross <= 100 ? null : "Chegara foizi 0 dan 100 gacha bo‘lishi kerak.";
  }
  return "Noma’lum qoida turi.";
}

export type Validation = { ok: true; value: RuleSet } | { ok: false; errors: string[] };

export function validateRuleSet(input: unknown): Validation {
  const errors: string[] = [];
  if (!input || typeof input !== "object") return { ok: false, errors: ["Qoidalar to‘plami noto‘g‘ri shaklda."] };
  const x = input as Record<string, unknown>;
  if (x.version !== 1) errors.push("Versiya 1 bo‘lishi kerak.");
  for (const k of Object.keys(PARAM_BOUNDS) as ParamKey[]) {
    const b = PARAM_BOUNDS[k];
    const v = x[k];
    if (v === undefined && k === "overtimeMultiplier2") continue; // older sets
    if (!isNum(v) || v < b.min || v > b.max) errors.push(`${b.label}: ${b.min} dan ${b.max} gacha bo‘lishi kerak.`);
  }
  if (!Array.isArray(x.rules)) {
    errors.push("Qoidalar ro‘yxati yo‘q.");
    return { ok: false, errors };
  }
  if (x.rules.length > MAX_RULES) errors.push(`Qoidalar ${MAX_RULES} tadan oshmasligi kerak.`);
  const seen = new Set<string>();
  const employeeCodes = new Set<string>();
  let caps = 0;
  x.rules.forEach((r, i) => {
    const e = validateRule(r);
    if (e) {
      errors.push(`${i + 1}-qoida: ${e}`);
      return;
    }
    const rule = r as Rule;
    if (rule.type === "deduction_cap") {
      if (++caps > 1) errors.push("Ushlama chegarasi faqat bitta bo‘lishi mumkin.");
      return;
    }
    if (seen.has(rule.code)) errors.push(`${i + 1}-qoida: “${rule.code}” kodi takrorlangan.`);
    seen.add(rule.code);
    if (rule.type === "withholding") {
      for (const c of rule.baseAfter ?? []) {
        if (!employeeCodes.has(c)) errors.push(`${i + 1}-qoida: baza “${c}” dan oldin hisoblangan xodim ushlamasi bo‘lishi kerak.`);
      }
      if (rule.payer === "employee") employeeCodes.add(rule.code);
    }
  });
  const employeePct = (x.rules as Rule[]).reduce((t, r) => t + (r.type === "withholding" && r.payer === "employee" ? r.pct : 0), 0);
  if (employeePct > 100) errors.push("Xodimdan ushlanadigan foizlar yig‘indisi 100 dan oshmasligi kerak.");
  return errors.length ? { ok: false, errors } : { ok: true, value: x as unknown as RuleSet };
}
