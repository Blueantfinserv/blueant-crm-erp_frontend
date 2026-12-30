import { platformShadow } from '../../../../theme/shadow';
import { Surface } from '../../../../components/ui/Surface';
import { palette, fontTokens } from '../../../../theme/designTokens';
import { memo, useEffect, useRef, type ReactNode } from 'react';
import { MeetingStatusTrendsSection } from './MeetingStatusTrendsSection';
import type { MeetingStatusCategory, MeetingTrends } from '../meetingTrends';
import { Animated, Easing, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button as Pressable } from '../../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../../../../theme/theme';
import { ClientContactCycleChart } from './ClientContactCycleChart';
import type { ContactCycle } from '../../../../screens/dashboard/clientContactCycles';
import { DashboardListCard, DashboardListPeriod, DashboardListSelection } from '../types/dashboard';

type Metric = {
  label: string;
  value: number | string;
  target?: number | string;
  period?: DashboardListPeriod;
  disabled?: boolean;
  onPress?: () => void;
};

type MetricCardProps = {
  height?: number;
  title: string;
  subtitle?: string;
  icon: string;
  accent: string;
  background: string;
  metrics: readonly Metric[];
  compact?: boolean;
  error?: string | null;
  onSelect?: (period: DashboardListPeriod) => void;
};

type Props = {
  chartOnly?: boolean;
  chartTitle?: string;
  animateBars?: boolean;
  contactCycles?: readonly ContactCycle[];
  showSecondCoverageGraph?: boolean;
  cycleError?: string | null;
  onSelectContactCyclePeriod?: (periodIndex: number) => void;
  onRetryContactCycle?: () => void;
  clientMetrics: readonly Metric[];
  meetingMetrics: readonly Metric[];
  meetingCounts: readonly (number | null)[];
  exactMeetingCounts?: readonly (number | null)[];
  totalMeetingCount?: number | null;
  meetingEntityLabel?: string;
  businessGeneratedLayout?: boolean;
  businessSummary?: ReactNode;
  clientMetricTitle?: string;
  rmTlLayout?: boolean;
  weekMeetingBifurcation?: ReactNode;
  showOtherMeetings?: boolean;
  otherMeetingCount?: number | null;
  otherMeetingError?: string | null;
  onOpenOtherMeetings?: () => void;
  clientMeetingTrends?: MeetingTrends;
  clientStatusError?: string | null;
  onSelectStatus?: (category: MeetingStatusCategory) => void;
  clientError?: string | null;
  meetingError?: string | null;
  onOpenList?: (listId: DashboardListCard['id'], selection?: DashboardListSelection) => void;
};

const meetingLabels = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const barColors = ['#1D4ED8', palette.primary, '#3070EB', '#3778EC', '#4080ED', '#4887EE', '#508EEF', '#5995EF', '#629CF0', '#6BA3F1'];

const MetricCard = memo(function MetricCard({
  height,
  title,
  subtitle,
  icon,
  accent,
  background,
  metrics,
  compact = false,
  error,
  onSelect,
}: MetricCardProps) {
  return (
    <Surface preserveLayout style={[styles.metricCard, compact && styles.mobileMetricCard, { height, backgroundColor: background, borderColor: `${accent}30`, borderLeftColor: accent }]}>
      <View style={[styles.metricHeader, compact && styles.mobileMetricHeader]}>
        <View style={styles.metricIdentity}>
          <View style={[styles.metricIcon, compact && styles.mobileMetricIcon, { backgroundColor: `${accent}13` }]}>
            <Icon source={icon} size={compact ? 16 : 22} color={accent} />
          </View>
          <View style={styles.metricTitleCopy}>
            <Text numberOfLines={1} style={[styles.metricTitle, compact && styles.mobileMetricTitle]}>{title}</Text>
            {subtitle ? <Text numberOfLines={1} style={styles.metricSubtitle}>{subtitle}</Text> : null}
          </View>
        </View>
        {onSelect ? <Icon source="chevron-right" size={18} color={theme.colors.text} /> : null}
      </View>
      <View style={[styles.metricsRow, height !== undefined && { flex: 1 }]}>
        {metrics.map((metric, index) => (
          <Pressable preserveLayout
            key={metric.label}
            accessibilityRole="button"
            accessibilityLabel={`${metric.label}: ${metric.value}${onSelect && !metric.disabled && metric.period ? `. Open ${title.toLowerCase()} list.` : ''}`}
            disabled={!onSelect || metric.disabled || !metric.period}
            onPress={() => { if (!metric.disabled) { if (metric.onPress) metric.onPress(); else if (metric.period) onSelect?.(metric.period); } }}
            style={({ pressed }) => [
              styles.metric,
              compact && styles.mobileMetric,
              index < metrics.length - 1 && styles.metricDivider,
              pressed && styles.metricPressed,
            ]}
          >
            <Text numberOfLines={1} style={[styles.metricLabel, compact && styles.mobileMetricLabel]}>{metric.label}</Text>
            <View style={styles.metricValueRow}>
              <Text numberOfLines={1} style={[styles.metricValue, height !== undefined && { fontSize: fontTokens.heading, lineHeight: 21 }, compact && styles.mobileMetricValue, { color: accent }]}>{metric.value}</Text>
              {metric.target !== undefined ? (
                <Text style={[styles.metricTarget, {
                  ...(compact ? styles.mobileMetricTarget : {}),
                  color: typeof metric.value !== 'number'
                    ? palette.muted
                    : Number(metric.target) === 0 ? palette.muted : metric.value >= Number(metric.target) ? palette.success : palette.danger,
                }]}>
                  / {metric.target}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ))}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
    </Surface>
  );
});

type MeetingBarProps = {
  animate: boolean;
  delay: number;
  height: number;
  colors: readonly [string, string];
  style: StyleProp<ViewStyle>;
  testID?: string;
};

function AnimatedMeetingBar({ delay, height, colors, style, testID }: Omit<MeetingBarProps, 'animate'>) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 650,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, height, progress]);
  const animatedHeight = progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] });
  const barStyles = Array.isArray(style) ? style : [style];
  return <Animated.View style={[...barStyles, { height: animatedHeight }]}>
    <LinearGradient testID={testID} colors={colors} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFillObject} />
    <BarShine />
  </Animated.View>;
}

function BarShine() {
  return <View  style={[StyleSheet.absoluteFillObject, { pointerEvents: "none" }]}>
    <LinearGradient colors={['rgba(255,255,255,0.48)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.barShine} />
    <View style={styles.barFoot} />
  </View>;
}

function MeetingBar({ animate, delay, height, colors, style, testID }: MeetingBarProps) {
  const barStyles = Array.isArray(style) ? style : [style];
  return animate
    ? <AnimatedMeetingBar delay={delay} height={height} colors={colors} style={style} testID={testID} />
    : <LinearGradient testID={testID} colors={colors} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[...barStyles, { height }]}><BarShine /></LinearGradient>;
}

export const LeadMeetingPerformanceSection = memo(function LeadMeetingPerformanceSection({
  chartOnly = false,
  chartTitle,
  animateBars = false,
  contactCycles,
  showSecondCoverageGraph = false,
  cycleError,
  onSelectContactCyclePeriod,
  onRetryContactCycle,
  clientMetrics,
  meetingMetrics,
  meetingCounts,
  exactMeetingCounts,
  totalMeetingCount = null,
  meetingEntityLabel = 'leads',
  businessGeneratedLayout = false,
  businessSummary,
  clientMetricTitle,
  rmTlLayout = false,
  weekMeetingBifurcation,
  showOtherMeetings = false,
  otherMeetingCount = null,
  otherMeetingError,
  onOpenOtherMeetings,
  clientMeetingTrends,
  clientStatusError,
  onSelectStatus,
  clientError,
  meetingError,
  onOpenList,
}: Props) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isMobile = width < 768;
  const isTablet = !isDesktop && !isMobile;
  const graphHeight = chartOnly ? 130 : isMobile ? 100 : 120;
  const countStep = chartOnly ? 70 : 20;
  const maxCount = chartOnly
    ? 420
    : Math.max(100, Math.ceil(Math.max(0, ...meetingCounts.filter((value): value is number => value !== null)) / countStep) * countStep);
  const ticks = Array.from({ length: maxCount / countStep + 1 }, (_, index) => maxCount - index * countStep);

  return (
    <View style={[styles.section, chartOnly && styles.chartOnlySection]}>
      {!chartOnly ? <View style={styles.sectionHeading}>
        <Icon source="chart-bar" size={23} color={palette.primary} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>{businessGeneratedLayout ? 'Lead & Meeting Performance' : 'Sales Scorecard'}</Text>
      </View> : null}
      <View style={[styles.content, chartOnly && styles.chartOnlyContent, !chartOnly && isDesktop && styles.desktopContent, !chartOnly && isDesktop && rmTlLayout && styles.rmTlContent]}>
        {!chartOnly ? <View style={[styles.metricCards, isDesktop && styles.desktopMetricCards, isDesktop && clientMeetingTrends && { flex: 1, flexBasis: 80 / 3 }, isTablet && !rmTlLayout && styles.tabletMetricCards, rmTlLayout && styles.rmTlMetricCards]}>
          {businessSummary ?? <MetricCard
            title={businessGeneratedLayout ? 'Business Generated' : 'Client Created'}
            icon={businessGeneratedLayout ? 'briefcase-outline' : 'account-plus-outline'}
            accent={palette.primary}
            background="#F1F6FF"
            metrics={clientMetrics}
            compact={isMobile}
            error={clientError}
            onSelect={(period) => onOpenList?.('client-created-list', { period })}
          />}
          <MetricCard
            title="Meeting Conducted"
            height={rmTlLayout ? (228 - 8) / 3 : clientMeetingTrends ? 112 : undefined}
            icon="calendar-check-outline"
            accent={palette.success}
            background="#F1FAF3"
            metrics={showOtherMeetings ? [...meetingMetrics, { label: 'Other', value: otherMeetingCount ?? '—', period: 'today', disabled: otherMeetingCount === null || !onOpenOtherMeetings, onPress: onOpenOtherMeetings }] : meetingMetrics}
            compact={isMobile || rmTlLayout}
            error={otherMeetingError}
            onSelect={(period) => onOpenList?.('meeting-done-list', { period })}
          />
          {rmTlLayout ? <MetricCard title={clientMetricTitle ?? 'Client Created'} icon="account-plus-outline" accent={palette.primary} background="#F1F6FF"
            height={(228 - 8) / 3} metrics={clientMetrics} compact error={clientError} /> : null}
        </View> : null}
        <View style={[styles.chartColumn, chartOnly && styles.chartOnlyChartColumn, !chartOnly && isDesktop && styles.desktopChartColumn, !chartOnly && isDesktop && clientMeetingTrends && { flex: 2 }]}>
          <View style={styles.chartHeader}>
            <View style={styles.chartIdentity}>
              <Icon source="account-group-outline" size={22} color={palette.primary} />
              <Text style={styles.chartTitle}>{chartTitle ?? (businessGeneratedLayout ? 'Client Contact Coverage' : 'Prospect Meeting Count')}</Text>
            </View>
            {exactMeetingCounts ? <View style={styles.frequencyLegend}>
              <View style={styles.legendEntry}><View style={[styles.legendDot, { backgroundColor: palette.primary }]} /><Text style={styles.legendText}>N+ meetings</Text></View>
              <View style={styles.legendEntry}><View style={[styles.legendDot, { backgroundColor: '#0D9488' }]} /><Text style={styles.legendText}>Exactly N</Text></View>
            </View> : null}
            {businessGeneratedLayout && contactCycles ? <View style={styles.totalBadge}><Text style={styles.totalBadgeLabel}>{new Date().getFullYear()}</Text></View> : <View testID="total-meeting-count" accessible accessibilityLabel={`${chartTitle ?? (businessGeneratedLayout ? 'Total Meeting Count' : 'Prospect Meeting Count')}: ${totalMeetingCount === null ? 'loading' : totalMeetingCount}`} style={styles.totalBadge}>
              <Text style={styles.totalBadgeValue}>{totalMeetingCount === null ? '—' : totalMeetingCount.toLocaleString('en-IN')}</Text>
            </View>}
          </View>
          {meetingError ? <Text accessibilityRole="alert" style={styles.errorText}>{meetingError}</Text> : null}
          {cycleError && !meetingError ? <View style={styles.cycleError}><Text accessibilityRole="alert" style={styles.errorText}>{cycleError}</Text>{onRetryContactCycle ? <Pressable label="Retry" onPress={onRetryContactCycle} /> : null}</View> : null}
          {businessGeneratedLayout && contactCycles ? <ClientContactCycleChart showSecondCoverageGraph={showSecondCoverageGraph} cycles={contactCycles} height={graphHeight} onSelectPeriod={onSelectContactCyclePeriod} onSelectMetric={(metric, periodIndex, year) => onOpenList?.('client-contact-cycle-list', { contactCycle: { metric, periodIndex, year } })} /> : <View style={[styles.chartBody, chartOnly && styles.chartOnlyChartBody, isMobile && styles.mobileChartBody]}>
            <View style={[styles.yAxis, { height: graphHeight }]}>
              {ticks.map((tick) => (
                <Text
                  key={tick}
                  style={[styles.yAxisLabel, {
                    bottom: (graphHeight * tick) / maxCount - 7,
                  }]}
                >
                  {tick}
                </Text>
              ))}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={isMobile}
              style={[styles.chartScroll, isMobile && { minHeight: graphHeight + 36 }]}
              contentContainerStyle={styles.chartScrollContent}
            >
              <View style={[
                styles.plot,
                isMobile && styles.mobilePlot,
                isMobile && { width: Math.max(exactMeetingCounts ? 640 : 0, width - 48), flexBasis: Math.max(exactMeetingCounts ? 640 : 0, width - 48) },
              ]}>
                <View style={[styles.plotGraph, { height: graphHeight }]}>
                  <LinearGradient  colors={[palette.white, '#F1F6FF']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[StyleSheet.absoluteFillObject, styles.plotBackdrop, { pointerEvents: "none" }]} />
                  {ticks.map((tick) => (
                    <View
                      key={tick}

                      style={[styles.gridLine, { bottom: (graphHeight * tick) / maxCount }, { pointerEvents: "none" }]}
                    />
                  ))}
                  <View style={styles.barsRow}>
                    {meetingLabels.map((label, index) => {
                      const count = meetingCounts[index] ?? 0;
                      const isPending = meetingCounts[index] === null;
                      const isDisabled = isPending || count === 0 || !onOpenList;
                      const barHeight = (graphHeight - 24) * count / maxCount;
                      const primaryBar = (
                        <Pressable preserveLayout
                          key={label}
                          accessibilityRole="button"
                          accessibilityLabel={`${label} meeting, ${isPending ? 'loading' : `${count} ${meetingEntityLabel}`}${count === 0 ? `, no ${meetingEntityLabel} to open` : ''}`}
                          accessibilityState={{ disabled: isDisabled }}
                          disabled={isDisabled}
                          onPress={isDisabled ? undefined : () => onOpenList?.('meeting-number-list', { meetingNumber: index + 1 })}
                          style={[styles.barColumn, exactMeetingCounts && styles.frequencyPrimaryColumn]}
                        >
                          {({ pressed }) => (
                            <>
                              <Text testID={`meeting-active-count-${index + 1}`} style={[styles.barCount, index === 0 && styles.featuredBarCount, isMobile && styles.mobileBarCount, count === 0 && styles.emptyBarCount, { bottom: barHeight + 5 }]}>{isPending ? '—' : count}</Text>
                              <View style={styles.barBase}>
                                <MeetingBar
                                  animate={animateBars}
                                  delay={index * 75}
                                  testID={`meeting-active-bar-${index + 1}`}
                                  colors={index === 0 ? ['#60A5FA', barColors[index]] : ['#9EC8FF', barColors[index]]}
                                  style={[
                                    styles.bar,
                                    !!exactMeetingCounts && styles.thinBar,
                                    isMobile && styles.mobileBar,
                                    isMobile && !!exactMeetingCounts && styles.mobileThinBar,
                                    pressed && !isDisabled && styles.barGlow,
                                    { backgroundColor: barColors[index] },
                                  ]}
                                  height={barHeight}
                                />
                              </View>
                            </>
                          )}
                        </Pressable>
                      );
                      if (!exactMeetingCounts) return primaryBar;
                      const exact = exactMeetingCounts[index] ?? 0;
                      const exactPending = exactMeetingCounts[index] == null;
                      const exactDisabled = exactPending || exact === 0 || !onOpenList;
                      const exactHeight = (graphHeight - 24) * exact / maxCount;
                      return <View key={label} style={styles.frequencyGroup}>
                        {primaryBar}
                        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Exactly ${index + 1} meetings, ${exactPending ? 'loading' : `${exact} ${meetingEntityLabel}`}`} accessibilityState={{ disabled: exactDisabled }} disabled={exactDisabled}
                          onPress={exactDisabled ? undefined : () => onOpenList?.('meeting-number-list', { meetingNumber: index + 1, meetingCountMode: 'exact' })} style={[styles.barColumn, styles.frequencyExactColumn]}>
                          {({ pressed }) => <>
                            <Text testID={`meeting-exact-count-${index + 1}`} style={[styles.barCount, styles.exactCount, isMobile && styles.mobileBarCount, exact === 0 && styles.emptyBarCount, { bottom: exactHeight + 5 }]}>{exactPending ? '\u2014' : exact}</Text>
                            <View style={styles.barBase}><MeetingBar animate={animateBars} delay={index * 75} testID={`meeting-exact-bar-${index + 1}`} colors={['#5EEAD4', '#0D9488']} style={[styles.bar, styles.thinBar, isMobile && styles.mobileThinBar, pressed && !exactDisabled && styles.barGlow]} height={exactHeight} /></View>
                          </>}
                        </Pressable>
                      </View>;
                    })}
                  </View>
                </View>
                <View style={styles.xAxis}>
                  {meetingLabels.map((label) => <Text key={label} style={styles.xAxisLabel}>{label}</Text>)}
                </View>
              </View>
            </ScrollView>
          </View>}
        </View>
        {clientMeetingTrends && !chartOnly ? <View style={[styles.clientSideColumn, isDesktop && styles.desktopClientSideColumn]}>
          {rmTlLayout ? <Surface preserveLayout style={styles.weekBifurcationCard}>
            <Text accessibilityRole="header" style={styles.metricTitle}>Last Week Meeting Bifurcation</Text>
            {weekMeetingBifurcation}
          </Surface> : <MeetingStatusTrendsSection data={clientMeetingTrends} clientStatusLayout statusOnly statusHeight={112} statusError={clientStatusError} onSelectStatus={onSelectStatus} />}
          {!rmTlLayout ? <MetricCard title={clientMetricTitle ?? 'Client Created'} icon="account-plus-outline" accent={palette.primary} background="#F1F6FF"
            height={112} metrics={clientMetrics} compact={isMobile} error={clientError} /> : null}
        </View> : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // Three equal cards plus two 4px gaps fit the previous 228px column.
  rmTlContent: { height: 228 },
  rmTlMetricCards: { gap: 4, justifyContent: 'flex-start' },
  weekBifurcationCard: { height: 228, padding: 10, borderWidth: 1, borderLeftWidth: 4, borderColor: '#DCE7FA', borderLeftColor: palette.primary, borderRadius: theme.radius.md, backgroundColor: '#F1F6FF' },
  section: {
    width: '100%',
    padding: theme.spacing.sm,
    gap: theme.spacing.xs,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: '#DCE7FA',
    borderRadius: theme.radius.lg,
    ...theme.shadow.card,
  },
  chartOnlySection: {
      height: '100%',
      padding: 0,
      gap: 0,
      borderWidth: 0,
      borderRadius: 0,
      backgroundColor: 'transparent',
      elevation: 0,
      ...platformShadow({ shadowOpacity: 0,
          shadowRadius: 0 })
  },
  sectionHeading: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF8',
  },
  sectionTitle: {
    color: palette.text,
    fontSize: fontTokens.bodyLarge,
    lineHeight: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  content: {
    width: '100%',
    gap: theme.spacing.sm,
  },
  chartOnlyContent: {
    flex: 1,
  },
  desktopContent: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  metricCards: {
    minWidth: 0,
    gap: theme.spacing.xs,
  },
  desktopMetricCards: {
    flexBasis: '36%',
    justifyContent: 'space-between',
  },
  tabletMetricCards: {
    flexDirection: 'row',
  },
  metricCard: {
    minWidth: 0,
    flexGrow: 1,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
    gap: 2,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: theme.radius.md,
  },
  mobileMetricCard: {
    paddingVertical: 2,
    gap: 0,
  },
  metricHeader: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.xs,
  },
  mobileMetricHeader: {
    minHeight: 18,
  },
  metricIdentity: {
    minWidth: 0,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  metricIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileMetricIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  metricTitleCopy: {
    minWidth: 0,
    flex: 1,
  },
  metricTitle: {
    color: '#111827',
    fontSize: fontTokens.bodySmall,
    lineHeight: 15,
    fontWeight: '900',
  },
  mobileMetricTitle: {
    fontSize: fontTokens.small,
    lineHeight: 14,
  },
  metricSubtitle: {
    color: palette.textBody,
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  metric: {
    minWidth: 0,
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 3,
    borderRadius: theme.radius.sm,
  },
  mobileMetric: {
    minHeight: 34,
    gap: 1,
    paddingHorizontal: 2,
  },
  metricDivider: {
    borderRightWidth: 1,
    borderRightColor: 'rgba(100, 116, 139, 0.32)',
  },
  metricPressed: {
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  metricLabel: {
    color: palette.textBody,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
  },
  mobileMetricLabel: {
    fontSize: 7,
    lineHeight: 9,
  },
  metricValue: {
    fontSize: fontTokens.headingLarge,
    lineHeight: 23,
    fontWeight: '900',
  },
  mobileMetricValue: {
    fontSize: fontTokens.bodyLarge,
    lineHeight: 18,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  metricTarget: {
    fontSize: fontTokens.bodySmall,
    lineHeight: 16,
    fontWeight: '700',
  },
  mobileMetricTarget: {
    fontSize: 8,
    lineHeight: 10,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: fontTokens.caption,
    lineHeight: 14,
    fontWeight: '600',
  },
  cycleError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chartColumn: {
    minWidth: 0,
    gap: theme.spacing.xs,
  },
  chartOnlyChartColumn: {
    flex: 1,
  },
  desktopChartColumn: {
    flex: 1,
    paddingLeft: theme.spacing.md,
    borderLeftWidth: 1,
    borderLeftColor: '#B9C9E8',
  },
  clientSideColumn: { minWidth: 0, gap: 5 },
  desktopClientSideColumn: { flex: 1, paddingLeft: 8, borderLeftWidth: 1, borderLeftColor: '#DCE7FA' },
  chartHeader: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    flexWrap: 'wrap',
  },
  chartIdentity: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  totalBadge: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: '#BED3FC', borderRadius: 16, backgroundColor: '#EAF2FF', ...platformShadow({ shadowColor: palette.primary, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } }) },
  totalBadgeLabel: { fontSize: fontTokens.caption, lineHeight: 14, fontWeight: '600', color: '#365A91' },
  totalBadgeValue: { fontSize: fontTokens.bodySmall, lineHeight: 16, fontWeight: '900', color: palette.primary },
  chartTitle: {
    color: '#14284B',
    fontSize: fontTokens.bodySmall,
    lineHeight: 15,
    fontWeight: '900',
  },
  chartBody: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    transform: [{ translateY: 24 }],
  },
  chartOnlyChartBody: {
    transform: [{ translateY: 0 }],
  },
  mobileChartBody: {
    marginTop: 20,
    paddingBottom: 6,
    transform: [{ translateY: 0 }],
  },
  yAxis: {
    width: 26,
    position: 'relative',
  },
  yAxisLabel: {
    position: 'absolute',
    right: 3,
    color: palette.textBody,
    fontSize: 9,
    lineHeight: 14,
  },
  chartScroll: {
    minWidth: 0,
    flex: 1,
  },
  chartScrollContent: {
    flexGrow: 1,
  },
  plot: {
    flex: 1,
    minWidth: 0,
  },
  mobilePlot: {
    minWidth: 0,
    flexGrow: 0,
    flexShrink: 0,
  },
  plotGraph: {
    width: '100%',
    position: 'relative',
    justifyContent: 'flex-end',
  },
  plotBackdrop: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 0,
    borderTopWidth: 0.5,
    borderTopColor: '#DBE6F6',
    borderStyle: 'dashed',
  },
  barsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  barColumn: {
    minWidth: 0,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 2,
  },
  frequencyPrimaryColumn: { transform: [{ translateX: 6 }] },
  frequencyExactColumn: { transform: [{ translateX: -6 }] },
  barGlow: {
      elevation: 5,
      ...platformShadow({ shadowColor: palette.primary,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.55,
          shadowRadius: 8 })
  },
  barCount: {
      position: 'absolute',
      color: '#1D4ED8',
      backgroundColor: palette.white,
      paddingHorizontal: 7,
      paddingVertical: 1,
      borderRadius: 7,
      borderWidth: 1,
      borderColor: '#D5E4FC',
      fontSize: fontTokens.small,
      lineHeight: 15,
      fontWeight: '800',
      overflow: 'hidden',
      ...platformShadow({ shadowColor: palette.primary,
          shadowOpacity: 0.08,
          shadowRadius: 3,
          shadowOffset: { width: 0, height: 2 } })
  },
  mobileBarCount: { fontSize: 9, lineHeight: 12, paddingHorizontal: 5 },
  featuredBarCount: { backgroundColor: palette.primary, borderColor: palette.primary, color: palette.white },
  emptyBarCount: {
    color: palette.subtle,
    backgroundColor: palette.background,
  },
  barBase: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '56%',
    maxWidth: 54,
    minHeight: 1,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    overflow: 'hidden',
  },
  barShine: { position: 'absolute', left: 2, top: 1, bottom: 0, width: '32%', borderTopLeftRadius: 9 },
  barFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: 'rgba(29,78,216,0.16)' },
  frequencyGroup: { flex: 1, minWidth: 0, flexDirection: 'row' },
  thinBar: { maxWidth: 27 },
  mobileThinBar: { width: '52%', maxWidth: 27 },
  exactCount: { color: palette.teal, backgroundColor: '#F0FDFA', borderColor: '#B5EAE0', paddingHorizontal: 4 },
  frequencyLegend: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 5 },
  legendEntry: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendText: { color: palette.muted, fontSize: 9, lineHeight: 12 },
  mobileBar: {
    width: '52%',
  },
  xAxis: {
    width: '100%',
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#BDCEEA',
  },
  xAxisLabel: {
    minWidth: 0,
    flex: 1,
    color: '#1E293B',
    textAlign: 'center',
    fontSize: fontTokens.caption,
    lineHeight: 14,
    fontWeight: '600',
  },
});
