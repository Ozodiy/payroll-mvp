import { describe, expect, it } from "vitest";
import { isEmployedInMonth, type EmploymentFacts } from "./employment";

const e = (o: Partial<EmploymentFacts>): EmploymentFacts => ({ hire_date: "2020-01-01", termination_date: null, status: "active", ...o });

describe("isEmployedInMonth", () => {
  it("an active employee hired earlier is included", () => expect(isEmployedInMonth(e({}), "2026-11")).toBe(true));
  it("a joiner on the last day of the month is included", () => expect(isEmployedInMonth(e({ hire_date: "2026-11-30" }), "2026-11")).toBe(true));
  it("a joiner next month is not", () => expect(isEmployedInMonth(e({ hire_date: "2026-12-01" }), "2026-11")).toBe(false));
  it("a leaver in the month is included even though archived now", () =>
    expect(isEmployedInMonth(e({ status: "archived", termination_date: "2026-11-12" }), "2026-11")).toBe(true));
  it("a leaver on the first day is included", () =>
    expect(isEmployedInMonth(e({ status: "archived", termination_date: "2026-11-01" }), "2026-11")).toBe(true));
  it("a leaver before the month is not", () =>
    expect(isEmployedInMonth(e({ status: "archived", termination_date: "2026-10-31" }), "2026-11")).toBe(false));
  it("archived with no termination date is excluded", () => expect(isEmployedInMonth(e({ status: "archived" }), "2026-11")).toBe(false));
  it("a leaver still counts for earlier months they worked", () =>
    expect(isEmployedInMonth(e({ status: "archived", termination_date: "2026-11-12" }), "2026-09")).toBe(true));
  it("no hire date means employed from the start", () => expect(isEmployedInMonth(e({ hire_date: null }), "2019-05")).toBe(true));
  it("February in a leap year ends on the 29th", () => expect(isEmployedInMonth(e({ hire_date: "2028-02-29" }), "2028-02")).toBe(true));
});
