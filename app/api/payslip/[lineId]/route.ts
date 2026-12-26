import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { createClient } from "@/lib/supabase/server";
import { PayslipDoc } from "@/lib/pdf/payslip";
import type { BreakdownLine } from "@/lib/payroll/calculate";

const notFound = () => new Response("Topilmadi", { status: 404 });

// Reads the saved line of a LOCKED run. Never recalculates.
export async function GET(_req: Request, { params }: { params: Promise<{ lineId: string }> }) {
  const { lineId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lineId)) return notFound();
  const supabase = await createClient();
  const { data: line } = await supabase
    .from("payroll_lines")
    .select("net, breakdown, employee_snapshot, payroll_runs(status, period)")
    .eq("id", lineId)
    .maybeSingle();
  const run = line?.payroll_runs as unknown as { status: string; period: string } | null;
  if (!line || !run || run.status !== "locked") return notFound();
  const { data: company } = await supabase.from("companies").select("name").single();

  const snap = line.employee_snapshot as { full_name: string; position: string | null };
  const period = String(run.period).slice(0, 7);
  const buf = await renderToBuffer(
    createElement(PayslipDoc, {
      d: { company: company?.name ?? "", period, fullName: snap.full_name, position: snap.position, net: Number(line.net), breakdown: line.breakdown as BreakdownLine[] },
    }) as Parameters<typeof renderToBuffer>[0],
  );
  const slug = snap.full_name.normalize("NFKD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="payslip-${period}-${slug}.pdf"` },
  });
}
