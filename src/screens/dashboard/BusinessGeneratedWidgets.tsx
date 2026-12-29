import { palette, fontTokens } from '../../theme/designTokens';
import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../../components/ui/Button';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import { Icon } from 'react-native-paper';
import { BUSINESS_CATEGORIES, netTrendAmount, type BusinessEntry, type BusinessPeriod } from './businessGenerated';
import type { BusinessGeneratedModel } from './useBusinessGenerated';
import { businessTargets, cumulativeBusinessTargets, type TargetRole } from './dashboardTargets';

const money = (value: number) => `${value < 0 ? '-₹' : '₹'}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const targetMoney = (value: number | null) => value === null ? 'Unavailable' : `\u20B9${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const labelDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function Status({ model }: { model: Pick<BusinessGeneratedModel, 'error'> }) {
  return model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null;
}
type BusinessGeneratedSummaryModel = Pick<BusinessGeneratedModel, 'periods' | 'entries' | 'ready' | 'error'>;
export function BusinessGeneratedSummary({
  model,
  role,
  onOpen,
  showBreakdown = true,
  showYearToDate = true,
  targets,
}: {
  model: BusinessGeneratedSummaryModel;
  role: TargetRole;
  onOpen?: (period: BusinessPeriod, entries: BusinessEntry[]) => void;
  showBreakdown?: boolean;
  showYearToDate?: boolean;
  targets?: Partial<Record<BusinessPeriod, { sip: number | null; lumpsum: number | null }>>;
}) {
  const { width } = useWindowDimensions();
  const [amountCellWidth, setAmountCellWidth] = useState(0);
  const weekly = showBreakdown ? cumulativeBusinessTargets(role, model.entries) : { sip: null, lumpsum: null };
  const periods = model.periods.filter(item => showYearToDate || item.period !== 'YTD');
  const singlePeriod = periods.length === 1;
  const targetFor = (period: BusinessPeriod) => targets
    ? model.ready ? targets[period] ?? { sip: null, lumpsum: null } : { sip: null, lumpsum: null }
    : period === 'WTD'
      ? (model.ready ? weekly : { sip: null, lumpsum: null })
      : businessTargets(role, period);
  return <View style={[styles.summary, width >= 768 && width < 1024 && { flex: 1 }]}>
    <View style={styles.heading}><View style={styles.identity}><View style={styles.businessIcon}><Icon source="briefcase-outline" color={palette.primary} size={20} /></View><Text accessibilityRole="header" style={styles.title}>Business Generated</Text></View></View>
    <Status model={model} />
    <View style={styles.amounts}>
      {periods.map(item => <Pressable preserveLayout key={item.period}
        style={({ pressed }) => [styles.amountCell, singlePeriod && styles.singleAmountCell, pressed && styles.amountCellPressed]}
        onLayout={({ nativeEvent }) => setAmountCellWidth(nativeEvent.layout.width)}
        disabled={!model.ready || (!showBreakdown && !onOpen)} onPress={() => onOpen?.(item.period, model.entries)} accessibilityRole="button"
        accessibilityLabel={`${item.label} ${showBreakdown ? 'net business' : 'business generated'}, ${model.ready ? (item.complete ? money(item.amount) : 'unavailable') : 'loading'}.${showBreakdown ? ` SIP ${targetMoney(targetFor(item.period).sip)}. Lumpsum ${targetMoney(targetFor(item.period).lumpsum)}.` : ''}${showBreakdown || onOpen ? ' Open transactions.' : ''}`}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.periodLabel}>{item.label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.1} style={[styles.netAmount, styles.summaryAmount, {
          // Web does not resize Text through adjustsFontSizeToFit. Reserve enough
          // width per bold glyph, including Indian grouping commas and decimals.
          fontSize: Math.min(singlePeriod ? 24 : 18, (amountCellWidth ? amountCellWidth - 8 : 90)
            / ((model.ready && item.complete ? money(item.amount) : '—').length * 0.72)),
        }]}>{model.ready && item.complete ? money(item.amount) : '—'}</Text>
        {showBreakdown ? <View style={styles.targetBreakdown}>
          <View style={styles.targetRow}>
            <Text numberOfLines={1} style={styles.targetLabel}>SIP</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.targetValue}>{targetMoney(targetFor(item.period).sip)}</Text>
          </View>
          <View style={styles.targetRow}>
            <Text numberOfLines={1} style={styles.targetLabel}>Lumpsum</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.targetValue}>{targetMoney(targetFor(item.period).lumpsum)}</Text>
          </View>
        </View> : null}
      </Pressable>)}
    </View>

  </View>;
}
export function BusinessGeneratedTrend({ model, kind = 'business' }: { model: BusinessGeneratedModel; kind?: 'business' | 'sip' }) {
  const { width } = useWindowDimensions();
  const data = { growth: null, points: model.months.map(month => ({
    month: month.month, label: month.label,
    count: model.ready ? netTrendAmount(month.summary, kind) : null,
  })) };
  return <View style={[styles.trend, width < 768 && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' }]}>
    <Trend title={kind === 'sip' ? 'SIP Trend' : 'Business Generated Trend'} icon={kind === 'sip' ? 'chart-line' : 'briefcase-outline'} color={kind === 'sip' ? '#8754F7' : '#EA580C'} data={data} compact={width >= 768 && width < 1200} stacked={width < 768} formatValue={money} animate />
    <Status model={model} />
  </View>;
}
const styles = StyleSheet.create({
  summaryAmount: { width: '100%', minWidth: 0, fontSize: fontTokens.heading, lineHeight: 23, textAlign: 'center' },
  amountCellPressed: { backgroundColor: '#E3ECFF' },
  summary: { minWidth: 0, height: 112, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#BDD2FF', borderLeftWidth: 4, borderLeftColor: palette.primary, borderRadius: 15, backgroundColor: '#F1F6FF', gap: 2 },
  identity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  businessIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#E3ECFF', alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: fontTokens.body, fontWeight: '800', color: '#10172B', flexShrink: 1 },
  refresh: { fontSize: fontTokens.small, color: palette.primary, fontWeight: '700', padding: 5 },
  netLabel: { fontSize: fontTokens.caption, fontWeight: '700', color: palette.muted }, netAmount: { fontSize: fontTokens.heading, lineHeight: 23, fontWeight: '900', color: palette.success },
  amounts: { flex: 1, flexDirection: 'row', gap: 5, paddingTop: 2 },
  amountCell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 2, borderWidth: 1, borderColor: '#DCE7F8', borderRadius: 9, backgroundColor: palette.white },
  singleAmountCell: { width: '100%', paddingHorizontal: 8 },
  periodLabel: { fontSize: fontTokens.small, lineHeight: 16, fontWeight: '700', color: '#17233C' },
  targetBreakdown: { alignSelf: 'stretch', marginHorizontal: 4, marginTop: 1, paddingTop: 2, gap: 1, borderTopWidth: 1, borderTopColor: '#E2EAF6' },
  targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  targetLabel: { flex: 1, minWidth: 0, fontSize: 7, lineHeight: 9, fontWeight: '600', color: palette.muted },
  targetValue: { fontSize: 8, lineHeight: 9, fontWeight: '700', color: palette.textBody },
  category: { fontSize: fontTokens.small, fontWeight: '700', color: '#17233C' },
  note: { fontSize: 9, lineHeight: 14, color: palette.muted }, error: { color: '#B91C1C', fontSize: fontTokens.small },
  trend: { flex: 1, minWidth: 0, gap: 7 },
  backdrop: { flex: 1, backgroundColor: '#0F172A66', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 620, maxHeight: '85%', padding: 18, gap: 12, borderRadius: 18, backgroundColor: palette.white },
  transaction: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.border },
});
