import "./font";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatSom } from "@/lib/format";
import { DEMO_SENTENCE } from "@/lib/payroll/labels";

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Noto Sans" },
  title: { fontSize: 15, fontFamily: "Noto Sans", fontWeight: 700 },
  demo: { marginTop: 3, color: "#b45309" },
  head: { flexDirection: "row", marginTop: 14, borderBottomWidth: 1, borderColor: "#94a3b8", paddingBottom: 4, fontFamily: "Noto Sans", fontWeight: 700 },
  row: { flexDirection: "row", paddingVertical: 3, borderBottomWidth: 1, borderColor: "#e2e8f0" },
  total: { flexDirection: "row", paddingTop: 5, fontFamily: "Noto Sans", fontWeight: 700 },
  name: { flex: 2 },
  num: { flex: 1.2, textAlign: "right" },
  numMuted: { flex: 1.2, textAlign: "right", color: "#64748b" },
  note: { marginTop: 8, color: "#64748b" },
  footer: { position: "absolute", bottom: 22, left: 36, right: 36, color: "#64748b" },
});

export type RegisterRow = { name: string; gross: number; tax: number; social: number; other: number; net: number; employer: number };

export function RegisterDoc({ company, period, rows }: { company: string; period: string; rows: RegisterRow[] }) {
  const sum = (k: Exclude<keyof RegisterRow, "name">) => rows.reduce((t, r) => t + r[k], 0);
  return (
    <Document title={`Reyestr ${period}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.title}>{company} — Ish haqi reyestri</Text>
        <Text>Davr: {period}</Text>
        <Text style={s.demo}>NAMUNA — {DEMO_SENTENCE}</Text>
        <View style={s.head} fixed>
          <Text style={s.name}>Xodim</Text>
          <Text style={s.num}>Hisoblangan</Text>
          <Text style={s.num}>Daromad solig‘i</Text>
          <Text style={s.num}>Ijtimoiy</Text>
          <Text style={s.num}>Boshqa ushlamalar</Text>
          <Text style={s.num}>Qo‘lga tegadigan</Text>
          <Text style={s.numMuted}>Ish beruvchi xarajati</Text>
        </View>
        {rows.map((r, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={s.name}>{r.name}</Text>
            <Text style={s.num}>{formatSom(r.gross)}</Text>
            <Text style={s.num}>{formatSom(r.tax)}</Text>
            <Text style={s.num}>{formatSom(r.social)}</Text>
            <Text style={s.num}>{formatSom(r.other)}</Text>
            <Text style={s.num}>{formatSom(r.net)}</Text>
            <Text style={s.numMuted}>{formatSom(r.employer)}</Text>
          </View>
        ))}
        <View style={s.total} wrap={false}>
          <Text style={s.name}>Jami ({rows.length})</Text>
          <Text style={s.num}>{formatSom(sum("gross"))}</Text>
          <Text style={s.num}>{formatSom(sum("tax"))}</Text>
          <Text style={s.num}>{formatSom(sum("social"))}</Text>
          <Text style={s.num}>{formatSom(sum("other"))}</Text>
          <Text style={s.num}>{formatSom(sum("net"))}</Text>
          <Text style={s.numMuted}>{formatSom(sum("employer"))}</Text>
        </View>
        <Text style={s.note}>Ish beruvchi xarajati ish beruvchi tomonidan to‘lanadi va qo‘lga tegadigan summaga kirmaydi.</Text>
        <Text style={s.footer} fixed>{DEMO_SENTENCE}</Text>
      </Page>
    </Document>
  );
}
