import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import { Icon } from 'react-native-paper';
import { BUSINESS_CATEGORIES, type BusinessCategory, type BusinessPeriod } from './businessGenerated';
import type { BusinessGeneratedModel } from './useBusinessGenerated';

const money = (value: number) => `${value < 0 ? '-₹' : '₹'}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const labelDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function Status({ model }: { model: BusinessGeneratedModel }) {
  return model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null;
}
export function BusinessGeneratedSummary({ model }: { model: BusinessGeneratedModel }) {
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<BusinessPeriod | null>(null);
  const detail = model.periods.find(item => item.period === selected);
  return <View style={[styles.summary, width >= 768 && width < 1024 && { flex: 1 }]}>
    <View style={styles.heading}><View style={styles.identity}><View style={styles.businessIcon}><Icon source="briefcase-outline" color="#2563EB" size={20} /></View><Text accessibilityRole="header" style={styles.title}>Business Generated</Text></View></View>
    <Status model={model} />
    <View style={styles.amounts}>{model.periods.map((item, index) => <Pressable key={item.period} style={[styles.amountCell, index < model.periods.length - 1 && styles.cellDivider]} disabled={!model.ready} onPress={() => setSelected(item.period)} accessibilityRole="button" accessibilityLabel={`${item.period} net business, ${model.ready ? (item.complete ? money(item.amount) : 'unavailable') : 'loading'}. Open transactions.`}>
      <Text numberOfLines={1} style={styles.periodLabel}>{item.period}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.netAmount}>{model.ready && item.complete ? money(item.amount) : '—'}</Text>
      <Text numberOfLines={1} style={styles.netLabel}>Net Business</Text>
    </Pressable>)}</View>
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
export function BusinessGeneratedTrend({ model }: { model: BusinessGeneratedModel }) {
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState<BusinessCategory>('sip');
  const [open, setOpen] = useState(false);
  const selected = BUSINESS_CATEGORIES.find(item => item.key === category)!;
  const data = { growth: null, points: model.months.map(month => {
    const item = month.summary.find(summary => summary.key === category)!;
    return { month: month.month, label: month.label,
      count: model.ready && !(item.transactions > 0 && item.missingAmounts === item.transactions) ? item.amount : null };
  }) };
  const control = <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Business category: ${selected.label}`} onPress={() => setOpen(true)} style={styles.periodPicker}>
      <Text style={[styles.selectorText, { color: selected.color }]}>{selected.label}</Text><Icon source="chevron-down" size={16} color={selected.color} />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close category selector">
        <View style={[styles.dialog, { maxWidth: 280 }]}>{BUSINESS_CATEGORIES.map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: category === item.key }} style={styles.periodOption} onPress={() => { setCategory(item.key); setOpen(false); }}>
          <Text style={[styles.selectorOptionText, { color: item.color }]}>{item.label}</Text>{category === item.key ? <Icon source="check" size={20} color={item.color} /> : null}
        </Pressable>)}</View>
      </Pressable>
    </Modal>
  </>;
  return <View style={[styles.trend, width < 768 && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' }]}>
    <Trend title="Business Generated Trend" icon="briefcase-outline" color={selected.color} data={data} compact={width >= 768 && width < 1200} stacked={width < 768} formatValue={money} headerControl={control} />
    <Status model={model} />
  </View>;
}
const styles = StyleSheet.create({
  summary: { minWidth: 0, flexGrow: 1, paddingHorizontal: 8, paddingVertical: 6, borderWidth: 1, borderColor: '#BDD2FF', borderLeftWidth: 4, borderLeftColor: '#2563EB', borderRadius: 15, backgroundColor: '#F1F6FF', gap: 2 },
  identity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  businessIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#E3ECFF', alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 13, fontWeight: '800', color: '#10172B', flexShrink: 1 },
  refresh: { fontSize: 11, color: '#2563EB', fontWeight: '700', padding: 5 },
  periodPicker: { minHeight: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, paddingHorizontal: 5, borderWidth: 1, borderColor: '#D7E3FA', borderRadius: 6, backgroundColor: '#F4F7FF' },
  selectorText: { fontSize: 11, lineHeight: 15, fontWeight: '600', color: '#475569' },
  selectorOptionText: { fontSize: 12, lineHeight: 18, fontWeight: '600', color: '#17233C' },
  periodOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  netLabel: { fontSize: 10, fontWeight: '700', color: '#64748B' }, netAmount: { fontSize: 18, lineHeight: 23, fontWeight: '900', color: '#16A34A' },
  amounts: { flexDirection: 'row', paddingTop: 4 }, amountCell: { flex: 1, minWidth: 0, gap: 3, paddingVertical: 6, paddingHorizontal: 3, alignItems: 'center' },
  cellDivider: { borderRightWidth: 1, borderRightColor: '#CBD5E1', borderBottomRightRadius: 12, borderTopRightRadius: 12 },
  periodLabel: { fontSize: 11, fontWeight: '700', color: '#17233C' },
  category: { fontSize: 11, fontWeight: '700', color: '#17233C' },
  note: { fontSize: 9, lineHeight: 14, color: '#64748B' }, error: { color: '#B91C1C', fontSize: 11 },
  trend: { flex: 1, minWidth: 0, gap: 7 },
  backdrop: { flex: 1, backgroundColor: '#0F172A66', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 620, maxHeight: '85%', padding: 18, gap: 12, borderRadius: 18, backgroundColor: '#FFFFFF' },
  transaction: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
});
