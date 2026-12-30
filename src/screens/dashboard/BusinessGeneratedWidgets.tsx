import { palette, fontTokens } from '../../theme/designTokens';
import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../../components/ui/Button';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import { Icon } from 'react-native-paper';
import { BUSINESS_CATEGORIES, netTrendAmount, summarizeBusiness, type BusinessEntry, type BusinessPeriod } from './businessGenerated';
import type { BusinessGeneratedModel } from './useBusinessGenerated';
import { businessTargets, cumulativeBusinessTargets, type TargetRole } from './dashboardTargets';

const money = (value: number) => `${value < 0 ? '-₹' : '₹'}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const targetMoney = (value: number | null) => value === null ? 'Unavailable' : `\u20B9${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const labelDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function Status({ model }: { model: Pick<BusinessGeneratedModel, 'error'> }) {
  return model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null;
}
type BusinessGeneratedSummaryModel = Omit<Pick<BusinessGeneratedModel, 'periods' | 'entries' | 'ready' | 'error'>, 'periods'> & {
  periods: Array<BusinessGeneratedModel['periods'][number] & {
    actuals?: { sip: number | null; lumpsumAndBroker: number | null };
  }>;
};
export function BusinessGeneratedSummary({
  model,
  role,
  onOpen,
  showBreakdown = true,
  showYearToDate = true,
  targets,
  compact = false,
}: {
  model: BusinessGeneratedSummaryModel;
  role: TargetRole;
  onOpen?: (period: BusinessPeriod, entries: BusinessEntry[]) => void;
  showBreakdown?: boolean;
  showYearToDate?: boolean;
  targets?: Partial<Record<BusinessPeriod, { sip: number | null; lumpsum: number | null }>>;
  compact?: boolean;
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
  const actualBreakdown = (item: typeof model.periods[number]) => {
    if (item.actuals) return item.actuals;
    const summary = summarizeBusiness(item.entries);
    return {
      sip: netTrendAmount(summary, 'sip'),
      lumpsumAndBroker: netTrendAmount(summary, 'business'),
    };
  };
  const actualsByPeriod: Partial<Record<BusinessPeriod, ReturnType<typeof actualBreakdown>>> = {};
  if (compact && showBreakdown) {
    for (const item of periods) actualsByPeriod[item.period] = actualBreakdown(item);
  }
  const actualMoney = (value: number | null) => value === null ? 'unavailable' : money(value);
  return <View style={[styles.summary, !compact && width >= 768 && width < 1024 && { flex: 1 }, compact && styles.compactSummary]}>
    <View style={styles.heading}><View style={styles.identity}><View style={[styles.businessIcon, compact && styles.compactBusinessIcon]}><Icon source="briefcase-outline" color={palette.primary} size={compact ? 16 : 20} /></View><Text accessibilityRole="header" style={styles.title}>Business Generated</Text></View></View>
    <Status model={model} />
    <View style={[styles.amounts, compact && { paddingTop: 0 }]}>
      {periods.map(item => {
        const actuals = actualsByPeriod[item.period] ?? { sip: null, lumpsumAndBroker: null };
        const targetsForPeriod = targetFor(item.period);
        const accessibilityLabel = compact && showBreakdown
          ? `${item.label} target breakdown. SIP reported ${model.ready ? actualMoney(actuals.sip) : 'loading'}. Business reported ${model.ready ? actualMoney(actuals.lumpsumAndBroker) : 'loading'}. SIP target ${targetMoney(targetsForPeriod.sip)}. Lumpsum target ${targetMoney(targetsForPeriod.lumpsum)}.`
          : `${item.label} ${showBreakdown ? 'net business' : 'business generated'}, ${model.ready ? (item.complete ? money(item.amount) : 'unavailable') : 'loading'}.${showBreakdown ? ` SIP target ${targetMoney(targetsForPeriod.sip)}. Lumpsum target ${targetMoney(targetsForPeriod.lumpsum)}.` : ''}`;
        return <Pressable preserveLayout key={item.period}
        style={({ pressed }) => [styles.amountCell, singlePeriod && styles.singleAmountCell, compact && styles.compactAmountCell, pressed && styles.amountCellPressed]}
        onLayout={({ nativeEvent }) => setAmountCellWidth(nativeEvent.layout.width)}
        disabled={!model.ready || (!showBreakdown && !onOpen)} onPress={() => onOpen?.(item.period, model.entries)} accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}${showBreakdown || onOpen ? ' Open transactions.' : ''}`}>
        <View style={[styles.periodAmount, compact && styles.horizontalPeriodAmount]}>
          {compact && showBreakdown ? <>
            <View style={styles.actualGroup}>
              <Text numberOfLines={1} style={styles.actualLabel}>SIP Reported</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.netAmount, styles.actualAmount]}>
                {model.ready ? (actuals.sip === null ? '—' : money(actuals.sip)) : '—'}
              </Text>
            </View>
            <View style={styles.actualGroup}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.actualLabel}>Business Reported</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.netAmount, styles.actualAmount]}>
                {model.ready ? (actuals.lumpsumAndBroker === null ? '—' : money(actuals.lumpsumAndBroker)) : '—'}
              </Text>
            </View>
          </> : <>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.periodLabel, compact && styles.compactPeriodLabel]}>{item.label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.1} style={[styles.netAmount, styles.summaryAmount, compact && styles.compactAmount, compact && styles.horizontalAmount, {
              // Web does not resize Text through adjustsFontSizeToFit. Reserve enough
              // width per bold glyph, including Indian grouping commas and decimals.
              fontSize: Math.min(compact ? 18 : singlePeriod ? 21 : 16, (amountCellWidth ? Math.max(24, amountCellWidth - (compact ? 110 : 8)) : 90)
                / ((model.ready && item.complete ? money(item.amount) : '—').length * 0.72)),
            }]}>{model.ready && item.complete ? money(item.amount) : '—'}</Text>
          </>}
        </View>
        {showBreakdown ? <View style={styles.targetBreakdown}>
          <View style={styles.targetRow}>
            <Text numberOfLines={1} style={styles.targetLabel}>{compact ? 'SIP Target' : 'SIP'}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.targetValue}>{targetMoney(targetsForPeriod.sip)}</Text>
          </View>
          <View style={styles.targetRow}>
            <Text numberOfLines={1} style={styles.targetLabel}>{compact ? 'Lumpsum Target' : 'Lumpsum'}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.targetValue}>{targetMoney(targetsForPeriod.lumpsum)}</Text>
          </View>
        </View> : null}
      </Pressable>;
      })}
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
  periodAmount: { alignSelf: 'stretch', alignItems: 'center', gap: 1 },
  horizontalPeriodAmount: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  horizontalAmount: { width: 'auto', flexShrink: 1, textAlign: 'center' },
  compactAmountCell: { gap: 2, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 4 },
  compactSummary: { height: (228 - 8) / 3, flexGrow: 0, flexShrink: 0, paddingVertical: 2, gap: 0 },
  compactBusinessIcon: { width: 18, height: 18, borderRadius: 9 },
  actualGroup: { flex: 1, minWidth: 0, alignItems: 'center', gap: 0 },
  actualLabel: { maxWidth: '100%', fontSize: 8, lineHeight: 10, fontWeight: '700', color: palette.muted },
  actualAmount: { width: '100%', fontSize: 13, lineHeight: 16, textAlign: 'center' },
  compactPeriodLabel: { fontSize: 11, lineHeight: 18, fontWeight: '700', color: '#5B21B6', paddingHorizontal: 8, borderRadius: 4, backgroundColor: '#EDE9FE' },
  compactAmount: { lineHeight: 18 },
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
  targetBreakdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginHorizontal: 4, marginTop: 1, paddingTop: 2, gap: 8, borderTopWidth: 1, borderTopColor: '#E2EAF6' },
  targetRow: { minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 3 },
  targetLabel: { fontSize: 9.8, lineHeight: 13, fontWeight: '600', color: palette.muted },
  targetValue: { flexShrink: 1, minWidth: 0, fontSize: 11.2, lineHeight: 13, fontWeight: '700', color: palette.textBody },
  category: { fontSize: fontTokens.small, fontWeight: '700', color: '#17233C' },
  note: { fontSize: 9, lineHeight: 14, color: palette.muted }, error: { color: '#B91C1C', fontSize: fontTokens.small },
  trend: { flex: 1, minWidth: 0, gap: 7 },
  backdrop: { flex: 1, backgroundColor: '#0F172A66', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 620, maxHeight: '85%', padding: 18, gap: 12, borderRadius: 18, backgroundColor: palette.white },
  transaction: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.border },
});
