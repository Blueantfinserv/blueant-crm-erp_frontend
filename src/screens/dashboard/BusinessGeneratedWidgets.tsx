import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import { Icon } from 'react-native-paper';
import { BUSINESS_CATEGORIES, netTrendAmount, type BusinessPeriod } from './businessGenerated';
import type { BusinessGeneratedModel } from './useBusinessGenerated';
import { businessTargets, type TargetRole } from './dashboardTargets';

const money = (value: number) => `${value < 0 ? '-₹' : '₹'}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const targetMoney = (value: number) => `\u20B9${value >= 100000 ? `${value / 100000}L` : `${value / 1000}K`}`;
const labelDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function Status({ model }: { model: BusinessGeneratedModel }) {
  return model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null;
}
export function BusinessGeneratedSummary({ model, role }: { model: BusinessGeneratedModel; role: TargetRole }) {
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<BusinessPeriod | null>(null);
  const [amountCellWidth, setAmountCellWidth] = useState(0);
  const detail = model.periods.find(item => item.period === selected);
  return <View style={[styles.summary, width >= 768 && width < 1024 && { flex: 1 }]}>
    <View style={styles.heading}><View style={styles.identity}><View style={styles.businessIcon}><Icon source="briefcase-outline" color="#2563EB" size={20} /></View><Text accessibilityRole="header" style={styles.title}>Business Generated</Text></View></View>
    <Status model={model} />
    <View style={styles.amounts}>
      {model.periods.map(item => <Pressable key={item.period}
        style={({ pressed }) => [styles.amountCell, pressed && styles.amountCellPressed]}
        onLayout={({ nativeEvent }) => setAmountCellWidth(nativeEvent.layout.width)}
        disabled={!model.ready} onPress={() => setSelected(item.period)} accessibilityRole="button"
        accessibilityLabel={`${item.period} net business, ${model.ready ? (item.complete ? money(item.amount) : 'unavailable') : 'loading'}. SIP ${targetMoney(businessTargets(role, item.period).sip)}. Lumpsum ${targetMoney(businessTargets(role, item.period).lumpsum)}. Open transactions.`}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.periodLabel}>{item.period}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.1} style={[styles.netAmount, styles.summaryAmount, {
          // Web does not resize Text through adjustsFontSizeToFit. Reserve enough
          // width per bold glyph, including Indian grouping commas and decimals.
          fontSize: Math.min(18, (amountCellWidth ? amountCellWidth - 8 : 90)
            / ((model.ready && item.complete ? money(item.amount) : '—').length * 0.72)),
        }]}>{model.ready && item.complete ? money(item.amount) : '—'}</Text>
        <View style={styles.targetBreakdown}>
          <View style={styles.targetRow}>
            <Text numberOfLines={1} style={styles.targetLabel}>SIP</Text>
            <Text numberOfLines={1} style={styles.targetValue}>{targetMoney(businessTargets(role, item.period).sip)}</Text>
          </View>
          <View style={styles.targetRow}>
            <Text numberOfLines={1} style={styles.targetLabel}>Lumpsum</Text>
            <Text numberOfLines={1} style={styles.targetValue}>{targetMoney(businessTargets(role, item.period).lumpsum)}</Text>
          </View>
        </View>
      </Pressable>)}
    </View>
    <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={styles.backdrop}><View style={styles.dialog}>
        <View style={styles.heading}><View><Text style={styles.title}>{detail?.period} · Net Business</Text><Text style={styles.netAmount}>{detail?.complete ? money(detail.amount) : '—'}</Text></View><Pressable accessibilityRole="button" onPress={() => setSelected(null)}><Text style={styles.refresh}>Close</Text></Pressable></View>
        <ScrollView style={{ maxHeight: 430 }}>{detail?.entries.length ? detail.entries.map(row => {
          const category = BUSINESS_CATEGORIES.find(item => item.key === row.category);
          return <View key={row.id} style={styles.transaction}>
            <View style={{ flex: 1 }}><Text style={styles.category}>{row.client}</Text><Text style={styles.note}>{category?.label ?? row.category} · {labelDate(row.date)} · {row.meetingCode}</Text></View>
            <Text style={[styles.category, { color: row.amount !== null && row.amount < 0 ? '#DC2626' : '#17233C' }]}>{row.amount === null ? 'Amount not provided' : money(row.amount)}</Text>
          </View>;
        }) : <Text style={styles.note}>No transactions in this period.</Text>}</ScrollView>
      </View></View>
    </Modal>
  </View>;
}
export function BusinessGeneratedTrend({ model, kind = 'business' }: { model: BusinessGeneratedModel; kind?: 'business' | 'sip' }) {
  const { width } = useWindowDimensions();
  const data = { growth: null, points: model.months.map(month => ({
    month: month.month, label: month.label,
    count: model.ready ? netTrendAmount(month.summary, kind) : null,
  })) };
  return <View style={[styles.trend, width < 768 && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' }]}>
    <Trend title={kind === 'sip' ? 'SIP Trend' : 'Business Generated Trend'} icon={kind === 'sip' ? 'chart-line' : 'briefcase-outline'} color={kind === 'sip' ? '#8754F7' : '#EA580C'} data={data} compact={width >= 768 && width < 1200} stacked={width < 768} formatValue={money} />
    <Status model={model} />
  </View>;
}
const styles = StyleSheet.create({
  summaryAmount: { width: '100%', minWidth: 0, fontSize: 18, lineHeight: 23, textAlign: 'center' },
  amountCellPressed: { backgroundColor: '#E3ECFF' },
  summary: { minWidth: 0, height: 112, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#BDD2FF', borderLeftWidth: 4, borderLeftColor: '#2563EB', borderRadius: 15, backgroundColor: '#F1F6FF', gap: 2 },
  identity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  businessIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#E3ECFF', alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 13, fontWeight: '800', color: '#10172B', flexShrink: 1 },
  refresh: { fontSize: 11, color: '#2563EB', fontWeight: '700', padding: 5 },
  netLabel: { fontSize: 10, fontWeight: '700', color: '#64748B' }, netAmount: { fontSize: 18, lineHeight: 23, fontWeight: '900', color: '#16A34A' },
  amounts: { flex: 1, flexDirection: 'row', gap: 5, paddingTop: 2 },
  amountCell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 2, borderWidth: 1, borderColor: '#DCE7F8', borderRadius: 9, backgroundColor: '#FFFFFF' },
  periodLabel: { fontSize: 11, lineHeight: 16, fontWeight: '700', color: '#17233C' },
  targetBreakdown: { alignSelf: 'stretch', marginHorizontal: 4, marginTop: 1, paddingTop: 2, gap: 1, borderTopWidth: 1, borderTopColor: '#E2EAF6' },
  targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  targetLabel: { flex: 1, minWidth: 0, fontSize: 7, lineHeight: 9, fontWeight: '600', color: '#64748B' },
  targetValue: { fontSize: 8, lineHeight: 9, fontWeight: '700', color: '#334155' },
  category: { fontSize: 11, fontWeight: '700', color: '#17233C' },
  note: { fontSize: 9, lineHeight: 14, color: '#64748B' }, error: { color: '#B91C1C', fontSize: 11 },
  trend: { flex: 1, minWidth: 0, gap: 7 },
  backdrop: { flex: 1, backgroundColor: '#0F172A66', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 620, maxHeight: '85%', padding: 18, gap: 12, borderRadius: 18, backgroundColor: '#FFFFFF' },
  transaction: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
});
