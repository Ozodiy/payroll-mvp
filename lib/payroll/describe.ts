// Human-readable (Uzbek) descriptions of rules, for the rules screen.
import { labelFor } from "./labels";
import { PARAM_BOUNDS, paramValue, type ParamKey, type Rule, type RuleSet } from "./rules";

export const paramLabel = (k: ParamKey) => PARAM_BOUNDS[k].label;

export function describeRule(r: Rule): string {
  if (r.type === "deduction_cap") return `Qat’iy ushlama chegarasi — yalpi summaning ${r.maxPctOfGross}% gacha`;
  const name = labelFor({ code: r.code, label: r.label });
  if (r.type === "bonus_pct") return `${name} — oylik maoshning ${r.pct}% (mukofot)`;
  const who = r.payer === "employee" ? "xodimdan ushlanadi" : "ish beruvchi to‘laydi, qo‘lga tegadiganga ta’sir qilmaydi";
  const after = r.baseAfter?.length ? `; baza: yalpi summa − ${r.baseAfter.join(", ")}` : "";
  return `${name} — ${r.pct}% (${who}${after})${r.demo ? " · namuna" : ""}`;
}

export const paramLines = (s: RuleSet) =>
  (Object.keys(PARAM_BOUNDS) as ParamKey[]).map((k) => `${paramLabel(k)}: ${paramValue(s, k)}`);
