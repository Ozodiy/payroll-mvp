import "./font";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatSom } from "@/lib/format";
import { DEMO_SENTENCE, labelFor, noteFor } from "@/lib/payroll/labels";
import type { BreakdownLine } from "@/lib/payroll/calculate";

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 11, fontFamily: "Noto Sans" },
  company: { fontSize: 16, fontFamily: "Noto Sans", fontWeight: 700 },
  demo: { marginTop: 4, color: "#b45309", fontSize: 10 },
  meta: { marginTop: 14, lineHeight: 1.5 },
  table: { marginTop: 16, borderTopWidth: 1, borderColor: "#cbd5e1" },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 1, borderColor: "#e2e8f0" },
  label: { flex: 1, paddingRight: 10 },
  note: { color: "#64748b", fontSize: 9 },
  amount: { width: 110, textAlign: "right" },
  net: { flexDirection: "row", justifyContent: "space-between", marginTop: 14, fontFamily: "Noto Sans", fontWeight: 700, fontSize: 14 },
  footer: { position: "absolute", bottom: 28, left: 40, right: 40, color: "#64748b", fontSize: 9 },
});

export type PayslipData = {
  company: string;
  period: string;
  fullName: string;
  position: string | null;
  net: number;
  breakdown: BreakdownLine[];
};

export function PayslipDoc({ d }: { d: PayslipData }) {
  // The final "net" breakdown line is shown in bold below, not in the list.
  const lines = d.breakdown.filter((b) => b.code !== "net");
  return (
    <Document title={`${d.fullName} — ${d.period}`}>
      <Page size="A4" style={s.page}>
        <Text style={s.company}>{d.company}</Text>
        <Text style={s.demo}>NAMUNA — {DEMO_SENTENCE}</Text>
        <View style={s.meta}>
          <Text>Davr: {d.period}</Text>
          <Text>Xodim: {d.fullName}</Text>
          {d.position ? <Text>Lavozim: {d.position}</Text> : null}
        </View>
        <View style={s.table}>
          {lines.map((b, i) => (
            <View key={i} style={s.row} wrap={false}>
              <View style={s.label}>
                <Text>{labelFor(b)}</Text>
                {noteFor(b) ? <Text style={s.note}>{noteFor(b)}</Text> : null}
              </View>
              <Text style={s.amount}>{formatSom(b.amount)}</Text>
            </View>
          ))}
        </View>
        <View style={s.net}>
          <Text>Qo‘lga tegadigan (so‘m)</Text>
          <Text>{formatSom(d.net)}</Text>
        </View>
        <Text style={s.footer}>{DEMO_SENTENCE}</Text>
      </Page>
    </Document>
  );
}
