import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { createClient } from "@/lib/supabase/server";
import { RegisterDoc } from "@/lib/pdf/register";

const notFound = () => new Response("Topilmadi", { status: 404 });

// Reads the saved lines of a LOCKED run. Never recalculates.
export async function GET(_req: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return notFound();
  const supabase = await createClient();
  const { data: run } = await supabase.from("payroll_runs").select("id, status, period").eq("id", runId).maybeSingle();
  if (!run || run.status !== "locked") return notFound();
  const [{ data: company }, { data: lines }] = await Promise.all([
    supabase.from("companies").select("name").single(),
    supabase.from("payroll_lines").select("employee_snapshot, gross, tax, social, other_deductions, net, employer_costs").eq("run_id", run.id),
  ]);
  const rows = (lines ?? [])
    .map((l) => ({
      name: (l.employee_snapshot as { full_name: string }).full_name,
      gross: Number(l.gross), tax: Number(l.tax), social: Number(l.social), other: Number(l.other_deductions), net: Number(l.net),
      employer: ((l.employer_costs ?? []) as { amount: number }[]).reduce((t, c) => t + Number(c.amount), 0),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const period = String(run.period).slice(0, 7);
  const buf = await renderToBuffer(
    createElement(RegisterDoc, { company: company?.name ?? "", period, rows }) as Parameters<typeof renderToBuffer>[0],
  );
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="register-${period}.pdf"` },
  });
}
