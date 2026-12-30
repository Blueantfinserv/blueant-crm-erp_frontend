import { platformShadow } from '../../../../theme/shadow';
import { Surface } from '../../../../components/ui/Surface';
import { palette, fontTokens } from '../../../../theme/designTokens';
import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Platform, Animated, Easing, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from '../../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import type { MeetingStatusCategory, MeetingTrends, MonthlyTrend, TrendPoint } from '../meetingTrends';

const dash = '\u2014';
export type TrendTooltipData = {
  title: string;
  dateRange: string;
  label: 'Clients' | 'Meetings' | 'Amount';
  value: string;
};
function AnimatedTrendChart({ animationKey, accessibilityLabel, style, initialChartWidth, onChartLayout, children }: {
  animationKey: string;
  accessibilityLabel: string;
  style: object;
  initialChartWidth?: number;
  onChartLayout?: (width: number) => void;
  children: ReactNode;
}) {
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const chartWidth = initialChartWidth ?? measuredWidth;
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!chartWidth) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 1100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [animationKey, chartWidth, progress]);
  const revealWidth = progress.interpolate({ inputRange: [0, 1], outputRange: [0, chartWidth] });
  return <View
    accessible
    accessibilityLabel={accessibilityLabel}
    onLayout={({ nativeEvent }) => {
      setMeasuredWidth(nativeEvent.layout.width);
      onChartLayout?.(nativeEvent.layout.width);
    }}
    style={style}
  >
    <Animated.View testID="trend-reveal" style={[styles.chartReveal, { width: revealWidth }]}>
      <View style={{ width: chartWidth, height: '100%' }}>{children}</View>
    </Animated.View>
  </View>;
}

export function Trend({ title, icon, color, data, compact, stacked = false, formatValue, headerControl, titleSuffix, showEmptyLine = false, dense = false, animate = false, chartHeight, headerMinHeight, alignZeroBaseline = false, horizontalScroll = false, showPointLabels = true, showValues = true, showChartDetails = false, allowMissingPoints = false, flatMissingPoints = false, dropMissingPointsToBaseline = false, showYAxisValues = true, pointUnit = 'week', monthStartMarkersOnly = false, valueFontSize, selectedPointMonth, selectedPointDetail, hoveredPointMonth, hoveredPointDetail, tooltip, emptyMessage, onSelectPoint, onHoverPoint }: {
  title: string; icon: string; color: string; data: MonthlyTrend; compact: boolean; stacked?: boolean;
  formatValue?: (value: number) => string;
  headerControl?: ReactNode;
  titleSuffix?: ReactNode;
  showEmptyLine?: boolean;
  dense?: boolean;
  animate?: boolean;
  chartHeight?: number;
  headerMinHeight?: number;
  alignZeroBaseline?: boolean;
  horizontalScroll?: boolean;
  showPointLabels?: boolean;
  showValues?: boolean;
  showChartDetails?: boolean;
  allowMissingPoints?: boolean;
  flatMissingPoints?: boolean;
  dropMissingPointsToBaseline?: boolean;
  showYAxisValues?: boolean;
  pointUnit?: 'week' | 'month';
  monthStartMarkersOnly?: boolean;
  valueFontSize?: number;
  selectedPointMonth?: string | null;
  selectedPointDetail?: string;
  hoveredPointMonth?: string | null;
  hoveredPointDetail?: string;
  tooltip?: TrendTooltipData | null;
  emptyMessage?: string;
  onSelectPoint?: (point: TrendPoint) => void;
  onHoverPoint?: (point: TrendPoint | null) => void;
}) {
  const width = useWindowDimensions().width;
  const [chartWidth, setChartWidth] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const id = `trend-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const ready = flatMissingPoints ? data.points.length > 0 : allowMissingPoints ? data.points.some(point => point.count !== null) : data.points.every(point => point.count !== null);
  const selectedPointIndex = data.points.findIndex(point => point.month === selectedPointMonth);
  const externalHoveredIndex = data.points.findIndex(point => point.month === hoveredPointMonth);
  const activeHoveredIndex = hoveredPointMonth !== undefined ? externalHoveredIndex : hoveredIndex;
  const activePointIndex = activeHoveredIndex != null && activeHoveredIndex >= 0 ? activeHoveredIndex : selectedPointIndex;
  const eventX = (event: { nativeEvent: { locationX?: number; offsetX?: number; clientX?: number }; currentTarget?: unknown }) => {
    const target = event.currentTarget as { getBoundingClientRect?: () => { left: number } } | undefined;
    const bounds = target?.getBoundingClientRect?.();
    if (bounds && Number.isFinite(event.nativeEvent.clientX)) return event.nativeEvent.clientX! - bounds.left;
    return event.nativeEvent.locationX ?? event.nativeEvent.offsetX ?? 0;
  };
  const selectPointAtIndex = (index: number) => {
    if (data.points.length) onSelectPoint?.(data.points[Math.max(0, Math.min(data.points.length - 1, index))]);
  };
  const indexFromLocation = (locationX: number) => {
    const position = Number.isFinite(locationX) ? Math.max(0, locationX) : 0;
    const index = chartWidth > 0
      ? Math.round(position / chartWidth * data.points.length - 0.5)
      : 0;
    return Math.max(0, Math.min(data.points.length - 1, index));
  };
  const selectPointAt = (locationX: number) => {
    const index = indexFromLocation(locationX);
    selectPointAtIndex(index);
  };
  const hoverPointAt = (locationX: number) => {
    if (!data.points.length) return;
    const index = indexFromLocation(locationX);
    setHoveredIndex(index);
    onHoverPoint?.(data.points[index]);
  };
  const clearHover = () => {
    setHoveredIndex(null);
    onHoverPoint?.(null);
  };
  const maximum = Math.max(1, ...data.points.map(point => point.count ?? 0));
  const hasNegative = data.points.some(point => (point.count ?? 0) < 0);
  const minimum = Math.min(0, ...data.points.map(point => point.count ?? 0));
  const signedMaximum = Math.max(0, ...data.points.map(point => point.count ?? 0));
  const signedRange = Math.max(1, signedMaximum - minimum);
  const tickStep = Math.max(1, Math.ceil(maximum / 4));
  const scaleMaximum = showChartDetails ? tickStep * 4 : maximum;
  const plotHeight = Math.max(32, (chartHeight ?? (stacked ? 56 : 64)) - (onSelectPoint ? 24 : 0));
  const axisTicks = plotHeight < 52 ? [0, 2, 4] : [0, 1, 2, 3, 4];
  const tickY = (tick: number) => hasNegative && !alignZeroBaseline ? 20 + tick * 15 : 12 + tick * 19;
  // Keep drawn values independent of source counts so unavailable tooltips remain null.
  let previousPlotValue = 0;
  const plotValues = data.points.map(point => {
    if (point.count !== null) previousPlotValue = point.count;
    return point.count ?? (dropMissingPointsToBaseline ? 0 : flatMissingPoints ? previousPlotValue : 0);
  });
  const ys = plotValues.map(value => alignZeroBaseline && hasNegative
    ? value < 0
      ? 88 + Math.abs(value) / Math.max(1, Math.abs(minimum)) * 6
      : 88 - value / Math.max(1, signedMaximum) * 76
    : hasNegative
      ? 20 + (signedMaximum - value) / signedRange * 60
      : showChartDetails ? 88 - value / scaleMaximum * 76 : 72 - value / maximum * 44);
  const fillBaseline = alignZeroBaseline && hasNegative ? 88 : hasNegative ? 20 + signedMaximum / signedRange * 60 : showChartDetails ? 88 : 98;
  const xs = ys.map((_, index) => (index + 0.5) * 300 / ys.length);
  const monthlyMarkers: { date: string; x: number; y: number; visible: boolean }[] = [];
  const dates = data.points.map(point => /^\d{4}-\d{2}(?:-\d{2})?$/.test(point.month) ? Date.parse(`${point.month.length === 7 ? `${point.month}-01` : point.month}T00:00:00Z`) : NaN);
  if (showChartDetails && dates.length && dates.every(Number.isFinite) && dates.every((date, index) => index === 0 || date > dates[index - 1])) {
    const first = new Date(dates[0]);
    const month = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1));
    if (month.getTime() < dates[0]) month.setUTCMonth(month.getUTCMonth() + 1);
    while (month.getTime() <= dates[dates.length - 1]) {
      const date = month.getTime();
      const right = dates.findIndex(value => value >= date);
      const left = Math.max(0, right - 1);
      const fraction = right === left ? 0 : (date - dates[left]) / (dates[right] - dates[left]);
      // Match the existing Bezier curve at the calendar date, including its easing.
      let low = 0, high = 1;
      for (let iteration = 0; iteration < 24; iteration++) {
        const t = (low + high) / 2;
        const curveX = 1.5 * t * (1 - t) + t * t * t;
        if (curveX < fraction) low = t; else high = t;
      }
      const t = (low + high) / 2;
      const curveY = t * t * (3 - 2 * t);
      const visible = monthStartMarkersOnly || flatMissingPoints || !allowMissingPoints || (date === dates[right]
        ? data.points[right].count !== null
        : data.points[left].count !== null && data.points[right].count !== null);
      monthlyMarkers.push({ date: month.toISOString().slice(0, 10), x: xs[left] + (xs[right] - xs[left]) * fraction, y: ys[left] + (ys[right] - ys[left]) * curveY, visible });
      month.setUTCMonth(month.getUTCMonth() + 1);
    }
  }
  const line = ys.length ? `M 6 ${ys[0] + (flatMissingPoints ? 0 : 2)} L ${xs[0]} ${ys[0]}${ys.slice(1).map((y, index) => {
    const middle = (xs[index] + xs[index + 1]) / 2;
    return ` C ${middle} ${ys[index]} ${middle} ${y} ${xs[index + 1]} ${y}`;
  }).join('')} L 294 ${ys[ys.length - 1] - (flatMissingPoints ? 0 : 2)}` : '';
  const segments: { line: string; from: number; to: number }[] = [];
  if (allowMissingPoints && !flatMissingPoints && !dropMissingPointsToBaseline) {
    let start = -1;
    for (let index = 0; index <= data.points.length; index++) {
      if (index < data.points.length && data.points[index].count !== null) {
        if (start < 0) start = index;
      } else if (start >= 0) {
        const end = index - 1;
        let path = `M ${xs[start]} ${ys[start]}`;
        for (let point = start + 1; point <= end; point++) {
          const middle = (xs[point - 1] + xs[point]) / 2;
          path += ` C ${middle} ${ys[point - 1]} ${middle} ${ys[point]} ${xs[point]} ${ys[point]}`;
        }
        segments.push({ line: path, from: xs[start], to: xs[end] });
        start = -1;
      }
    }
  } else segments.push({ line, from: 6, to: 294 });
  const chartContent = ready || (showEmptyLine && data.points.every(point => point.count === null)) ? <>
    <Svg width="100%" height="100%" viewBox="0 0 300 100" preserveAspectRatio="none">
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity={0.48} /><Stop offset="0.55" stopColor={color} stopOpacity={0.20} /><Stop offset="1" stopColor={color} stopOpacity={0.08} /></LinearGradient></Defs>
      {showChartDetails ? <>
        {axisTicks.map(tick => <Path key={`grid-${tick}`} d={`M 0 ${tickY(tick)} H 300`} fill="none" stroke="#DCE5F1" strokeWidth={0.6} strokeDasharray={tick === 4 ? undefined : '3 3'} />)}
        {monthlyMarkers.map(marker => <Path key={marker.date} d={`M ${marker.x} 12 V 88`} fill="none" stroke="#E8EEF7" strokeWidth={0.5} strokeDasharray="2 4" />)}
      </> : null}
      {segments.map((segment, index) => <Path key={`fill-${index}`} d={`${segment.line} L ${segment.to} ${fillBaseline} L ${segment.from} ${fillBaseline} Z`} fill={`url(#${id})`} />)}
      {segments.map((segment, index) => <Path key={`line-${index}`} d={segment.line} fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" />)}
      {activePointIndex >= 0 ? <Path testID="trend-active-cursor" d={`M ${xs[activePointIndex]} 12 V 88`} fill="none" stroke={color} strokeWidth={0.8} strokeOpacity={0.55} strokeDasharray="3 3" /> : null}
    </Svg>
    {!monthStartMarkersOnly ? ys.map((y, index) => allowMissingPoints && !flatMissingPoints && !dropMissingPointsToBaseline && data.points[index].count === null ? null : <View testID="trend-point"  key={index} style={[styles.point,
    data.points[index].month === selectedPointMonth && styles.selectedPoint,
    index !== selectedPointIndex && index !== activeHoveredIndex && styles.hiddenPoint,
    { left: `${xs[index] / 3}%`, top: `${y}%`, borderColor: color }, { pointerEvents: "none" }]} />) : null}
    {monthlyMarkers.filter(marker => monthStartMarkersOnly || marker.visible).map(marker => <View key={marker.date} testID="trend-month-marker" accessibilityLabel={marker.date}  style={[styles.point, { left: `${marker.x / 3}%`, top: `${marker.y}%`, borderColor: color }, { pointerEvents: "none" }]} />)}
    {monthStartMarkersOnly && activePointIndex >= 0 ? <View testID="trend-active-point" style={[styles.point, styles.selectedPoint, { left: `${xs[activePointIndex] / 3}%`, top: `${ys[activePointIndex]}%`, borderColor: color }, { pointerEvents: "none" }]} /> : null}
    {onSelectPoint && data.points.length ? <Pressable
      preserveLayout
      testID="trend-point-selector"
      accessibilityRole="adjustable"
      accessibilityLabel={`${title} trend. Select a ${pointUnit} to show client and meeting counts.`}
      accessibilityValue={{
        min: 0,
        max: data.points.length - 1,
        now: selectedPointIndex < 0 ? 0 : selectedPointIndex,
        text: selectedPointIndex < 0 ? `No ${pointUnit} selected` : data.points[selectedPointIndex].label,
      }}
      accessibilityActions={[{ name: 'increment', label: `Next ${pointUnit}` }, { name: 'decrement', label: `Previous ${pointUnit}` }]}
      onAccessibilityAction={event => {
        const index = selectedPointIndex < 0 ? 0 : selectedPointIndex;
        if (event.nativeEvent.actionName === 'increment') selectPointAtIndex(index + 1);
        if (event.nativeEvent.actionName === 'decrement') selectPointAtIndex(index - 1);
      }}
      onHoverIn={event => hoverPointAt(eventX(event))}
      onPointerMove={event => {
        if (event.nativeEvent.pointerType === 'touch') return;
        hoverPointAt(eventX(event));
      }}
      onHoverOut={clearHover}
      onPressIn={event => { clearHover(); selectPointAt(eventX(event)); }}
      onTouchMove={event => selectPointAt(eventX(event))}
      onPress={event => selectPointAt(eventX(event))}
      style={styles.pointTouchTarget}
    /> : null}
  </> : null;
  const tooltipContent = ready ? <>
    {tooltip ? <View  style={[styles.trendTooltip, onSelectPoint && styles.compactTooltip, { borderColor: color }, { pointerEvents: "none" }]}>
      <View style={onSelectPoint && styles.compactTooltipCopy}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.trendTooltipTitle}>{tooltip.title}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.trendTooltipDate}>{tooltip.dateRange}</Text>
      </View>
      <View style={styles.trendTooltipMetrics}>
        <View style={styles.trendTooltipMetric}><View style={[styles.trendTooltipDot, { backgroundColor: color }]} /><Text style={styles.trendTooltipMetricLabel}>{tooltip.label}</Text><Text style={styles.trendTooltipMetricValue}>{tooltip.value}</Text></View>
      </View>
    </View> : (hoveredPointDetail || selectedPointDetail || (activeHoveredIndex ?? -1) >= 0) ? <View  style={[styles.trendTooltip, { borderColor: color }, { pointerEvents: "none" }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.trendTooltipText}>{hoveredPointDetail ?? selectedPointDetail ?? (() => {
        const point = activeHoveredIndex == null ? undefined : data.points[activeHoveredIndex];
        return point ? `${point.label}: ${point.count === null ? dash : formatValue ? formatValue(point.count) : point.count.toLocaleString('en-IN')}` : '';
      })()}</Text>
    </View> : null}
  </> : null;
  const chartStyle = [styles.chart, stacked && styles.mobileChart, { height: plotHeight }];
  const accessibilityLabel = data.points.map(point => `${point.label}: ${point.count ?? 'unavailable'}`).join(', ');
  const animationKey = data.points.map(point => `${point.month}:${point.count}`).join('|');
  const scrollContentWidth = Math.max(width - 48, data.points.length * 52);
  const trendData = <>
    {showPointLabels || showValues ? <View style={[styles.monthLabels, horizontalScroll && { width: scrollContentWidth }]}>{data.points.map(point => <View key={point.month} style={styles.monthCell}>
      {showPointLabels ? <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.month, dense && styles.denseMonth]}>{point.label}</Text> : null}
      {showValues ? <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.monthCount, dense && styles.denseMonthCount, stacked && styles.mobileMonthCount, valueFontSize !== undefined && { fontSize: valueFontSize, lineHeight: valueFontSize + 4 }]}>{point.count === null ? dash : formatValue ? formatValue(point.count) : point.count.toLocaleString('en-IN')}</Text> : null}
    </View>)}</View> : null}
    {onSelectPoint ? <View  style={[styles.tooltipRow, { pointerEvents: "none" }]}>{tooltipContent}</View> : tooltipContent}
    <View style={showChartDetails && [styles.detailedPlot, !showYAxisValues && { marginLeft: 0 }]}>
    {showChartDetails && showYAxisValues && ready ? <View  style={[styles.yAxis, { height: plotHeight }, { pointerEvents: "none" }]}>{axisTicks.map(tick => <Text testID="trend-axis-label" key={tick} style={[styles.axisLabel, { position: 'absolute', right: 0, top: `${tickY(tick)}%`, transform: [{ translateY: -5.5 }] }]}>{hasNegative ? (signedMaximum - (signedRange * tick / 4)).toLocaleString('en-IN', { maximumFractionDigits: 1 }) : ((4 - tick) * tickStep).toLocaleString('en-IN')}</Text>)}</View> : null}
    {!ready && emptyMessage
      ? <View style={[chartStyle, { alignItems: 'center', justifyContent: 'center' }]}><Text accessibilityRole="alert" style={{ color: '#718096', fontSize: 11, lineHeight: 16, textAlign: 'center' }}>{emptyMessage}</Text></View>
      : animate && ready
      ? <AnimatedTrendChart animationKey={animationKey} accessibilityLabel={accessibilityLabel} style={horizontalScroll ? [...chartStyle, { width: scrollContentWidth }] : chartStyle} initialChartWidth={horizontalScroll ? scrollContentWidth : undefined} onChartLayout={setChartWidth}>{chartContent}</AnimatedTrendChart>
      : <View accessible accessibilityLabel={accessibilityLabel} onLayout={({ nativeEvent }) => setChartWidth(nativeEvent.layout.width)} style={horizontalScroll ? [...chartStyle, { width: scrollContentWidth }] : chartStyle}>{chartContent}</View>}
    </View>
  </>;
  return <View style={[styles.trend, stacked && styles.stackedTrend]}>
    <View style={[styles.trendHeader, compact && styles.trendHeaderCompact, headerMinHeight !== undefined && { minHeight: headerMinHeight }]}>
      <View style={styles.headingCopy}><Icon source={icon} size={18} color={color} /><Text style={styles.trendTitle}>{title}</Text>{titleSuffix}</View>
      {headerControl}
    </View>
    {horizontalScroll
      ? <ScrollView horizontal showsHorizontalScrollIndicator style={styles.trendScroll} contentContainerStyle={{ width: scrollContentWidth }}><View style={{ width: scrollContentWidth }}>{trendData}</View></ScrollView>
      : trendData}
  </View>;
}

export const MeetingStatusTrendsSection = memo(function MeetingStatusTrendsSection({
  data,
  onSelectStatus,
  clientStatusLayout = false,
  statusError,
  businessTrend,
  sipTrend,
  clientTrend,
  meetingTrend,
  individualTrendCards = false,
  statusOnly = false,
  hideStatus = false,
  statusHeight,
  extraTrendBottomPadding = 0,
}: {
  data: MeetingTrends;
  onSelectStatus?: (category: MeetingStatusCategory) => void;
  clientStatusLayout?: boolean;
  statusError?: string | null;
  businessTrend?: ReactNode;
  sipTrend?: ReactNode;
  clientTrend?: ReactNode;
  meetingTrend?: ReactNode;
  individualTrendCards?: boolean;
  statusOnly?: boolean;
  hideStatus?: boolean;
  statusHeight?: number;
  extraTrendBottomPadding?: number;
}) {
  const { width } = useWindowDimensions();
  const [hoveredStatus, setHoveredStatus] = useState<MeetingStatusCategory | null>(null);
  const stacked = width < 1024, mobile = width < 768, compact = width < 1200;
  const tiles: { key: MeetingStatusCategory; label: string; value: number | null; icon: string; color: string; background: string; border: string; wave: string }[] = [
    { key: 'twice', label: 'Twice + Met', value: data.status.twice, icon: 'check-circle', color: '#1266F1', background: '#F0F6FF', border: '#C6DAFF', wave: '#77AEFF' },
    { key: 'once', label: 'Once Met', value: data.status.once, icon: 'calendar-check-outline', color: '#8754F7', background: '#F5F0FF', border: '#DFD1FF', wave: '#BB97FF' },
    { key: 'visitedNotMet', label: 'Visited but not met', value: data.status.visitedNotMet ?? null, icon: 'account-clock-outline', color: '#D97706', background: palette.warningSoft, border: '#FDE68A', wave: '#FBBF24' },
    { key: 'notMet', label: 'Not Met', value: data.status.notMet, icon: 'close-circle', color: palette.dangerBright, background: '#FFF3F3', border: '#FFD6D9', wave: '#FFA5AC' },
  ];
  const visibleTiles = clientStatusLayout ? tiles.filter(tile => tile.key !== 'twice' && tile.key !== 'visitedNotMet') : tiles;
  const periodLabel = clientStatusLayout ? 'Last 2 Months' : 'Last 30 Days';
  const statusReady = visibleTiles.every(tile => tile.value !== null);
  const statusTotal = statusReady ? visibleTiles.reduce((total, tile) => total + (tile.value ?? 0), 0) : 0;
  const positiveTiles = visibleTiles.filter(tile => (tile.value ?? 0) > 0);
  const activeTile = statusReady && statusTotal > 0 ? positiveTiles.find(tile => tile.key === hoveredStatus) : undefined;
  const pieSize = statusOnly ? 64 : mobile ? 96 : 108;
  const pieAnimationKey = visibleTiles.map(tile => `${tile.key}:${tile.value}`).join('|');
  const pieProgress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!statusReady) return;
    pieProgress.setValue(0);
    const animation = Animated.timing(pieProgress, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform?.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [pieAnimationKey, pieProgress, statusReady]);
  const pieScale = pieProgress.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const sliceEvents = (key: MeetingStatusCategory) => ({
    onMouseEnter: () => setHoveredStatus(key),
    onMouseLeave: () => setHoveredStatus(null),
    ...(Platform?.OS === 'web'
      ? { onClick: () => setHoveredStatus(current => current === key ? null : key) }
      : { onPress: () => setHoveredStatus(current => current === key ? null : key) }),
  });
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
  if (individualTrendCards) return <View style={[styles.row, { flexWrap: 'wrap' }]}>
    {[clientTrend, sipTrend, businessTrend, meetingTrend].map((card, index) => card ? <View key={index} style={{ minWidth: 0, flexGrow: 1, flexBasis: mobile ? '100%' : width < 1200 ? '48%' : '23%' }}>{card}</View> : null)}
  </View>;
  return <View style={[styles.row, stacked && styles.stacked]}>
    {!hideStatus ? <Surface preserveLayout style={[styles.card, statusOnly || stacked ? styles.fullCard : clientStatusLayout ? styles.statusCard : styles.smStatusCard, compact && styles.compactCard, clientStatusLayout && styles.clientStatusAccent, statusOnly && { height: statusHeight ?? 112, padding: 8 }]}>
      <View style={[styles.parentHeading, statusOnly && { minHeight: 20, marginBottom: 4 }]}><Icon source="clock-outline" size={statusOnly ? 17 : 21} color="#1245B9" /><Text accessibilityRole="header" style={[styles.parentTitle, statusOnly && { fontSize: fontTokens.bodySmall, lineHeight: 16 }]}>{periodLabel} {dash} Meeting Status</Text></View>
      {statusError ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontSize: fontTokens.bodySmall }}>{statusError}</Text> : null}
      {<View style={[styles.statusOverview, statusOnly && { minHeight: 0, paddingHorizontal: 0 }]}>
        <Animated.View style={[styles.pieEntrance, { width: pieSize, height: pieSize }, statusReady && { opacity: pieProgress, transform: [{ scale: pieScale }] }]}>
          <View accessible accessibilityLabel={`Meeting status pie chart: ${visibleTiles.map(tile => `${tile.label} ${tile.value ?? 'unavailable'}`).join(', ')}`} style={[styles.pieChart, { width: pieSize, height: pieSize }]}>
          <Svg testID="meeting-status-pie" width={pieSize} height={pieSize} viewBox="0 0 120 120">
            {!statusReady || statusTotal === 0 ? <Circle cx="60" cy="60" r="56" fill={palette.border} /> : positiveTiles.length === 1
              ? <Circle {...sliceEvents(positiveTiles[0].key)} cx="60" cy="60" r="56" fill={positiveTiles[0].color} />
              : pieSegments.map(segment => <Path {...sliceEvents(segment.key)} key={segment.key} testID="meeting-status-pie-slice" d={segment.path} fill={segment.color} stroke={palette.white} strokeWidth="1.5" />)}
          </Svg>
          {activeTile ? <View  style={[styles.pieTooltip, { pointerEvents: "none" }]}><Text style={styles.pieTooltipText}>{activeTile.label}: {((activeTile.value ?? 0) / statusTotal * 100).toFixed(1)}%</Text></View> : null}
          </View>
        </Animated.View>
        <View style={styles.statusActions}>{visibleTiles.map(tile => (
          <Pressable preserveLayout
            key={tile.key}
            accessibilityRole="button"
            accessibilityLabel={`${tile.label}: ${tile.value ?? 'unavailable'} ${clientStatusLayout ? 'clients' : tile.value === 1 ? 'lead' : 'leads'} in the ${periodLabel.toLowerCase()}. Open list.`}
            accessibilityState={{ disabled: !onSelectStatus || tile.value === null }}
            disabled={!onSelectStatus || tile.value === null}
            onPress={() => onSelectStatus?.(tile.key)}
            style={({ pressed }) => [styles.statusAction, !clientStatusLayout && { width: 178, maxWidth: '100%' }, statusOnly && { width: '100%', maxWidth: clientStatusLayout ? 142 : 178 }, { backgroundColor: tile.background, borderColor: tile.border }, pressed && styles.tilePressed]}
          >
            <Icon source={tile.icon} size={15} color={tile.color} />
            <Text numberOfLines={1} style={[styles.statusActionLabel, { color: tile.color }]}>{tile.label}</Text>
            <Text style={[styles.statusActionCount, { color: tile.color }]}>{tile.value === null ? dash : tile.value.toLocaleString('en-IN')}</Text>
          </Pressable>
        ))}</View>
      </View>}
    </Surface> : null}
    {!statusOnly ? <Surface preserveLayout style={[styles.card, hideStatus || stacked ? styles.fullCard : clientStatusLayout ? styles.trendsCard : styles.smTrendsCard, compact && styles.compactCard, extraTrendBottomPadding > 0 && { paddingBottom: (compact ? 10 : 14) + extraTrendBottomPadding }]}>
      <View style={[styles.trendsRow, mobile && styles.trendsStack]}>
        {clientStatusLayout && businessTrend ? <>{clientTrend ?? <Trend title="Client Created Trend" icon="account-multiple-plus-outline" color="#0865F9" data={data.clients} compact={compact && !mobile} stacked={mobile} showEmptyLine animate />}<View style={[styles.divider, mobile && styles.horizontalDivider]} /></> : null}
        {sipTrend ? <>{sipTrend}<View style={[styles.divider, mobile && styles.horizontalDivider]} /></> : null}
        {businessTrend ?? <Trend title={clientStatusLayout ? 'Business Generated Trend' : 'Client Created Trend'} icon={clientStatusLayout ? 'briefcase-outline' : 'account-multiple-plus-outline'} color="#0865F9" data={data.clients} compact={compact && !mobile} stacked={mobile} animate />}
        <View style={[styles.divider, mobile && styles.horizontalDivider]} />
        {meetingTrend ?? <Trend title="Meeting Conducted Trend" icon="calendar-check-outline" color="#14852A" data={data.meetings} compact={compact && !mobile} stacked={mobile} animate />}
      </View>
    </Surface> : null}
  </View>;
});

const styles = StyleSheet.create({
  row: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  stacked: { flexDirection: 'column' },
  card: { minWidth: 0, padding: 14, paddingVertical: 10, borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 17, backgroundColor: '#FCFDFF', elevation: 2, ...platformShadow({ shadowColor: '#365DA8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 7 }) },
  clientStatusAccent: { backgroundColor: '#FFF7ED', borderColor: '#FED7AA', borderLeftWidth: 4, borderLeftColor: '#F97316' },
  compactCard: { padding: 10 }, statusCard: { flex: 37 }, trendsCard: { flex: 63 },
  smStatusCard: { flex: 30 }, smTrendsCard: { flex: 70 }, fullCard: { width: '100%' },
  parentHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 27, marginBottom: 6 },
  parentTitle: { flexShrink: 1, minWidth: 0, color: '#0F1734', fontSize: fontTokens.bodyMedium, lineHeight: 19, fontWeight: '800' },
  tiles: { flexDirection: 'row', gap: 10, paddingHorizontal: 8, paddingTop: 3, paddingBottom: 5, flex: 1, alignItems: 'center' },
  statusOverview: { flex: 1, minHeight: 96, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', gap: 8, paddingHorizontal: 8 },
  pieEntrance: { flexShrink: 0 },
  pieChart: { flexShrink: 0, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  pieTooltip: { position: 'absolute', bottom: '100%', backgroundColor: '#172B50', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, minWidth: 135, zIndex: 10 },
  pieTooltipText: { color: palette.white, fontSize: fontTokens.small, textAlign: 'center' },
  statusActions: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 4 },
  statusAction: { width: 142, minHeight: 25, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderRadius: 999 },
  statusActionLabel: { flex: 1, minWidth: 0, fontSize: 9, fontWeight: '800' },
  statusActionCount: { fontSize: fontTokens.small, fontWeight: '900' },
  mobileTiles: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  tileSlot: { flex: 1, minWidth: 0 },
  tile: { width: '100%', height: 112, borderWidth: 1, borderRadius: 15, overflow: 'hidden', transform: [{ skewX: '-8deg' }], ...platformShadow({ shadowColor: '#7391CD', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 3 }) },
  mobileTile: { height: 87 },
  tilePressed: { opacity: 0.82, transform: [{ skewX: '-8deg' }, { scale: 0.98 }] },
  mobileTileCopy: { gap: 0, paddingBottom: 9 },
  mobileTileCount: { fontSize: 22, lineHeight: 25 },
  tileCopy: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingBottom: 13, transform: [{ skewX: '8deg' }] },
  wave: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  tileLabel: { color: '#10172B', fontSize: fontTokens.small, fontWeight: '800', textAlign: 'center' },
  tileCount: { color: '#11182E', fontSize: fontTokens.title, lineHeight: 29, fontWeight: '900', textAlign: 'center' },
  trendsRow: { flexDirection: 'row', flex: 1, minWidth: 0, gap: 12 }, trendsStack: { flexDirection: 'column', gap: 10, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  divider: { width: 1, backgroundColor: '#C0CCE9', marginVertical: 3 }, horizontalDivider: { width: '100%', height: 1, marginVertical: 0 },
  trend: { flex: 1, minWidth: 0 },
  stackedTrend: { width: '100%', flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  trendHeader: { minHeight: 24, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 5 },
  trendHeaderCompact: { flexDirection: 'column', gap: 5, minHeight: 24 },
  headingCopy: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, flexShrink: 1 },
  trendTitle: { color: '#10172B', fontSize: fontTokens.small, lineHeight: 15, fontWeight: '800', flexShrink: 1 },
  monthLabels: { flexDirection: 'row', marginTop: 5 }, monthCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  month: { color: '#25324A', fontSize: fontTokens.caption, lineHeight: 15, fontWeight: '600' },
  denseMonth: { fontSize: 8, lineHeight: 12 },
  monthCount: { color: '#10172B', fontSize: fontTokens.headingLarge, lineHeight: 26, fontWeight: '900' },
  denseMonthCount: { fontSize: fontTokens.body, lineHeight: 17 },
  mobileMonthCount: { fontSize: 15, lineHeight: 19 },
  chart: { width: '100%', height: 64, marginTop: -2, position: 'relative' },
  detailedPlot: { marginLeft: 30, marginTop: 5 },
  yAxis: { position: 'absolute', left: -30, top: -2, width: 24 },
  axisLabel: { color: '#8492A8', fontSize: 8, lineHeight: 11, fontWeight: '600' },
  trendScroll: { width: '100%' },
  chartReveal: { height: '100%', overflow: 'hidden' },
  mobileChart: { height: 56 },
  point: { position: 'absolute', width: 9, height: 9, borderRadius: 5, borderWidth: 2, backgroundColor: palette.white, transform: [{ translateX: -4.5 }, { translateY: -4.5 }] },
  hiddenPoint: { opacity: 0 },
  selectedPoint: { width: 13, height: 13, borderRadius: 7, borderWidth: 3, transform: [{ translateX: -6.5 }, { translateY: -6.5 }] },
  pointTouchTarget: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'transparent' },
  tooltipRow: { height: 40, position: 'relative', marginBottom: 4 },
  compactTooltip: { height: 36, width: 180, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  compactTooltipCopy: { flex: 1, minWidth: 0 },
  trendTooltip: { position: 'absolute', top: 2, right: 2, width: 96, height: 58, zIndex: 2, borderWidth: 1, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 5, backgroundColor: palette.white, elevation: 3, ...platformShadow({ shadowColor: '#365DA8', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.14, shadowRadius: 5 }) },
  trendTooltipText: { color: '#10172B', fontSize: 9, lineHeight: 13, fontWeight: '800', textAlign: 'center' },
  trendTooltipTitle: { color: '#10172B', fontSize: 10, lineHeight: 13, fontWeight: '900', textAlign: 'center' },
  trendTooltipDate: { marginTop: 1, color: '#718096', fontSize: 7.5, lineHeight: 10, fontWeight: '700', textAlign: 'center' },
  trendTooltipMetrics: { marginTop: 5, gap: 3 },
  trendTooltipMetric: { height: 18, flexDirection: 'row', alignItems: 'center', gap: 4, borderTopWidth: 0.5, borderTopColor: '#E8EEF8' },
  trendTooltipDot: { width: 5, height: 5, borderRadius: 3 },
  trendTooltipMetricLabel: { flex: 1, color: '#526179', fontSize: 8, lineHeight: 10, fontWeight: '700' },
  trendTooltipMetricValue: { color: '#10172B', fontSize: 9, lineHeight: 11, fontWeight: '900' },
});
