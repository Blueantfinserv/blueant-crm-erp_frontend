import { memo, useId, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from 'react-native-paper';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import type { MeetingStatusCategory, MeetingTrends, MonthlyTrend } from '../meetingTrends';

const dash = '\u2014';
export function Trend({ title, icon, color, data, compact, stacked = false, formatValue, headerControl }: {
  title: string; icon: string; color: string; data: MonthlyTrend; compact: boolean; stacked?: boolean;
  formatValue?: (value: number) => string;
  headerControl?: ReactNode;
}) {
  const id = `trend-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const ready = data.points.every(point => point.count !== null);
  const maximum = Math.max(1, ...data.points.map(point => point.count ?? 0));
  const hasNegative = data.points.some(point => (point.count ?? 0) < 0);
  const minimum = Math.min(0, ...data.points.map(point => point.count ?? 0));
  const signedMaximum = Math.max(0, ...data.points.map(point => point.count ?? 0));
  const signedRange = Math.max(1, signedMaximum - minimum);
  const ys = data.points.map(point => hasNegative
    ? 20 + (signedMaximum - (point.count ?? 0)) / signedRange * 60
    : 72 - (point.count ?? 0) / maximum * 44);
  const fillBaseline = hasNegative ? 20 + signedMaximum / signedRange * 60 : 98;
  const xs = ys.map((_, index) => (index + 0.5) * 300 / ys.length);
  const line = ys.length ? `M 6 ${ys[0] + 2} L ${xs[0]} ${ys[0]}${ys.slice(1).map((y, index) => {
    const middle = (xs[index] + xs[index + 1]) / 2;
    return ` C ${middle} ${ys[index]} ${middle} ${y} ${xs[index + 1]} ${y}`;
  }).join('')} L 294 ${ys[ys.length - 1] - 2}` : '';
  return <View style={[styles.trend, stacked && styles.stackedTrend]}>
    <View style={[styles.trendHeader, compact && styles.trendHeaderCompact]}>
      <View style={styles.headingCopy}><Icon source={icon} size={18} color={color} /><Text style={styles.trendTitle}>{title}</Text></View>
      {headerControl}
    </View>
    <View style={styles.monthLabels}>{data.points.map(point => <View key={point.month} style={styles.monthCell}>
      <Text numberOfLines={1} style={styles.month}>{point.label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.monthCount}>{point.count === null ? dash : formatValue ? formatValue(point.count) : point.count.toLocaleString('en-IN')}</Text>
    </View>)}</View>
    <View accessible accessibilityLabel={data.points.map(point => `${point.label}: ${point.count ?? 'unavailable'}`).join(', ')} style={[styles.chart, stacked && styles.mobileChart]}>
      {ready ? <><Svg width="100%" height="100%" viewBox="0 0 300 100" preserveAspectRatio="none">
        <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity={0.35} /><Stop offset="1" stopColor={color} stopOpacity={0.04} /></LinearGradient></Defs>
        <Path d={`${line} L 294 ${fillBaseline} L 6 ${fillBaseline} Z`} fill={`url(#${id})`} />
        <Path d={line} fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
      </Svg>
        {ys.map((y, index) => <View testID="trend-point" pointerEvents="none" key={index} style={[styles.point, { left: `${xs[index] / 3}%`, top: `${y}%`, borderColor: color }]} />)}
      </> : null}
    </View>
  </View>;
}

export const MeetingStatusTrendsSection = memo(function MeetingStatusTrendsSection({
  data,
  onSelectStatus,
  clientStatusLayout = false,
  statusError,
  businessTrend,
}: {
  data: MeetingTrends;
  onSelectStatus?: (category: MeetingStatusCategory) => void;
  clientStatusLayout?: boolean;
  statusError?: string | null;
  businessTrend?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const stacked = width < 1024, mobile = width < 768, compact = width < 1200;
  const tiles: { key: MeetingStatusCategory; label: string; value: number | null; icon: string; color: string; background: string; border: string; wave: string }[] = [
    { key: 'twice', label: 'Twice + Met', value: data.status.twice, icon: 'check-circle', color: '#1266F1', background: '#F0F6FF', border: '#C6DAFF', wave: '#77AEFF' },
    { key: 'once', label: 'Once Met', value: data.status.once, icon: 'calendar-check-outline', color: '#8754F7', background: '#F5F0FF', border: '#DFD1FF', wave: '#BB97FF' },
    { key: 'notMet', label: 'Not Met', value: data.status.notMet, icon: 'close-circle', color: '#EF4444', background: '#FFF3F3', border: '#FFD6D9', wave: '#FFA5AC' },
  ];
  const visibleTiles = clientStatusLayout ? tiles.filter(tile => tile.key !== 'twice') : tiles;
  const periodLabel = clientStatusLayout ? 'Last 2 Months' : 'Last 30 Days';
  const statusReady = tiles.every(tile => tile.value !== null);
  const statusTotal = statusReady ? tiles.reduce((total, tile) => total + (tile.value ?? 0), 0) : 0;
  const positiveTiles = tiles.filter(tile => (tile.value ?? 0) > 0);
  let startAngle = -Math.PI / 2;
  const pieSegments = positiveTiles.map(tile => {
    const segmentAngle = ((tile.value ?? 0) / statusTotal) * Math.PI * 2;
    const endAngle = startAngle + segmentAngle;
    const startX = 60 + 56 * Math.cos(startAngle);
    const startY = 60 + 56 * Math.sin(startAngle);
    const endX = 60 + 56 * Math.cos(endAngle);
    const endY = 60 + 56 * Math.sin(endAngle);
    const path = `M 60 60 L ${startX} ${startY} A 56 56 0 ${segmentAngle > Math.PI ? 1 : 0} 1 ${endX} ${endY} Z`;
    startAngle = endAngle;
    return { key: tile.key, color: tile.color, path };
  });
  return <View style={[styles.row, stacked && styles.stacked]}>
    <View style={[styles.card, stacked ? styles.fullCard : clientStatusLayout ? styles.statusCard : styles.smStatusCard, compact && styles.compactCard]}>
      <View style={styles.parentHeading}><Icon source="clock-outline" size={21} color="#1245B9" /><Text accessibilityRole="header" style={styles.parentTitle}>{periodLabel} {dash} Meeting Status</Text></View>
      {statusError ? <Text accessibilityRole="alert" style={{ color: '#DC2626', fontSize: 12 }}>{statusError}</Text> : null}
      {clientStatusLayout ? <View style={[styles.tiles, mobile && styles.mobileTiles]}>{visibleTiles.map(tile => {
        return <View key={tile.label} style={styles.tileSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${tile.label}: ${tile.value ?? 'unavailable'} ${clientStatusLayout ? (tile.value === 1 ? 'client' : 'clients') : (tile.value === 1 ? 'lead' : 'leads')} in the ${periodLabel.toLowerCase()}`}
          accessibilityState={{ disabled: !onSelectStatus || tile.value === null }}
          disabled={!onSelectStatus || tile.value === null}
          onPress={() => onSelectStatus?.(tile.key)}
          style={({ pressed }) => [
            styles.tile,
            mobile && styles.mobileTile,
            { backgroundColor: tile.background, borderColor: tile.border },
            pressed && styles.tilePressed,
          ]}
        >
            <Svg pointerEvents="none" style={styles.wave} width="100%" height={27} viewBox="0 0 100 27" preserveAspectRatio="none"><Path d="M0 13 Q25 2 50 14 T100 12 L100 27 H0 Z" fill={tile.wave} /></Svg>
            <View style={[styles.tileCopy, mobile && styles.mobileTileCopy]}><Icon source={tile.icon} size={mobile ? 18 : 21} color={tile.color} />
              <Text style={styles.tileLabel}>{tile.label}</Text>
              <Text style={[styles.tileCount, mobile && styles.mobileTileCount]}>{tile.value === null ? dash : tile.value.toLocaleString('en-IN')}</Text>
            </View>
        </Pressable>
        </View>;
      })}</View> : <View style={styles.statusOverview}>
        <View accessible accessibilityLabel={`Meeting status pie chart: ${tiles.map(tile => `${tile.label} ${tile.value ?? 'unavailable'}`).join(', ')}`} style={[styles.pieChart, { width: mobile ? 112 : 128, height: mobile ? 112 : 128 }]}>
          <Svg testID="meeting-status-pie" width={mobile ? 112 : 128} height={mobile ? 112 : 128} viewBox="0 0 120 120">
            {!statusReady || statusTotal === 0 ? <Circle cx="60" cy="60" r="56" fill="#E2E8F0" /> : positiveTiles.length === 1
              ? <Circle cx="60" cy="60" r="56" fill={positiveTiles[0].color} />
              : pieSegments.map(segment => <Path key={segment.key} testID="meeting-status-pie-slice" d={segment.path} fill={segment.color} stroke="#FFFFFF" strokeWidth="1.5" />)}
          </Svg>
        </View>
        <View style={styles.statusActions}>{tiles.map(tile => (
          <Pressable
            key={tile.key}
            accessibilityRole="button"
            accessibilityLabel={`${tile.label}: ${tile.value ?? 'unavailable'} ${tile.value === 1 ? 'lead' : 'leads'} in the last 30 days. Open list.`}
            accessibilityState={{ disabled: !onSelectStatus || tile.value === null }}
            disabled={!onSelectStatus || tile.value === null}
            onPress={() => onSelectStatus?.(tile.key)}
            style={({ pressed }) => [styles.statusAction, { backgroundColor: tile.background, borderColor: tile.border }, pressed && styles.tilePressed]}
          >
            <Icon source={tile.icon} size={15} color={tile.color} />
            <Text numberOfLines={1} style={[styles.statusActionLabel, { color: tile.color }]}>{tile.label}</Text>
            <Text style={[styles.statusActionCount, { color: tile.color }]}>{tile.value === null ? dash : tile.value.toLocaleString('en-IN')}</Text>
          </Pressable>
        ))}</View>
      </View>}
    </View>
    <View style={[styles.card, stacked ? styles.fullCard : clientStatusLayout ? styles.trendsCard : styles.smTrendsCard, compact && styles.compactCard]}>
      <View style={[styles.trendsRow, mobile && styles.trendsStack]}>
        {businessTrend ?? <Trend title={clientStatusLayout ? 'Business Generated Trend' : 'Client Created Trend'} icon={clientStatusLayout ? 'briefcase-outline' : 'account-multiple-plus-outline'} color="#0865F9" data={data.clients} compact={compact && !mobile} stacked={mobile} />}
        <View style={[styles.divider, mobile && styles.horizontalDivider]} />
        <Trend title="Meeting Conducted Trend" icon="calendar-check-outline" color="#14852A" data={data.meetings} compact={compact && !mobile} stacked={mobile} />
      </View>
    </View>
  </View>;
});

const styles = StyleSheet.create({
  row: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  stacked: { flexDirection: 'column' },
  card: { minWidth: 0, padding: 14, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF', shadowColor: '#365DA8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 7, elevation: 2 },
  compactCard: { padding: 10 }, statusCard: { flex: 37 }, trendsCard: { flex: 63 },
  smStatusCard: { flex: 30 }, smTrendsCard: { flex: 70 }, fullCard: { width: '100%' },
  parentHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 27, marginBottom: 10 },
  parentTitle: { flexShrink: 1, minWidth: 0, color: '#0F1734', fontSize: 14, lineHeight: 19, fontWeight: '800' },
  tiles: { flexDirection: 'row', gap: 10, paddingHorizontal: 8, paddingTop: 3, paddingBottom: 5, flex: 1, alignItems: 'center' },
  statusOverview: { flex: 1, minHeight: 104, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', gap: 8, paddingHorizontal: 8 },
  pieChart: { flexShrink: 0, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  statusActions: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 4 },
  statusAction: { width: 142, minHeight: 25, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderRadius: 999 },
  statusActionLabel: { flex: 1, minWidth: 0, fontSize: 9, fontWeight: '800' },
  statusActionCount: { fontSize: 11, fontWeight: '900' },
  mobileTiles: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  tileSlot: { flex: 1, minWidth: 0 },
  tile: { width: '100%', height: 112, borderWidth: 1, borderRadius: 15, overflow: 'hidden', transform: [{ skewX: '-8deg' }], shadowColor: '#7391CD', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 3 },
  mobileTile: { height: 87 },
  tilePressed: { opacity: 0.82, transform: [{ skewX: '-8deg' }, { scale: 0.98 }] },
  mobileTileCopy: { gap: 0, paddingBottom: 9 },
  mobileTileCount: { fontSize: 22, lineHeight: 25 },
  tileCopy: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingBottom: 13, transform: [{ skewX: '8deg' }] },
  wave: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  tileLabel: { color: '#10172B', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  tileCount: { color: '#11182E', fontSize: 24, lineHeight: 29, fontWeight: '900', textAlign: 'center' },
  trendsRow: { flexDirection: 'row', flex: 1, minWidth: 0, gap: 12 }, trendsStack: { flexDirection: 'column', gap: 10, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  divider: { width: 1, backgroundColor: '#C0CCE9', marginVertical: 3 }, horizontalDivider: { width: '100%', height: 1, marginVertical: 0 },
  trend: { flex: 1, minWidth: 0 },
  stackedTrend: { width: '100%', flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  trendHeader: { minHeight: 24, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 5 },
  trendHeaderCompact: { flexDirection: 'column', gap: 5, minHeight: 24 },
  headingCopy: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, flexShrink: 1 },
  trendTitle: { color: '#10172B', fontSize: 11, lineHeight: 15, fontWeight: '800', flexShrink: 1 },
  monthLabels: { flexDirection: 'row', marginTop: 5 }, monthCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  month: { color: '#25324A', fontSize: 10, lineHeight: 15, fontWeight: '600' },
  monthCount: { color: '#10172B', fontSize: 20, lineHeight: 26, fontWeight: '900' },
  chart: { width: '100%', height: 64, marginTop: -2 },
  mobileChart: { height: 56 },
  point: { position: 'absolute', width: 9, height: 9, borderRadius: 5, borderWidth: 2, backgroundColor: '#FFFFFF', transform: [{ translateX: -4.5 }, { translateY: -4.5 }] },
});
