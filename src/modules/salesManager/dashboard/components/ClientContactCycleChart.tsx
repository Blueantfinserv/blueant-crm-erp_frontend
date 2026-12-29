import { palette, fontTokens } from '../../../../theme/designTokens';
import { useEffect, useId, useRef, useState } from 'react';
import { Platform, Animated, Easing, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Stop, Text as SvgText, TSpan } from 'react-native-svg';
import type { ContactCycle, ContactCycleMetric } from '../../../../screens/dashboard/clientContactCycles';

const metrics = [
  { key: 'total', label: 'Total Meeting', icon: 'calendar-check-outline', color: '#008CB8', background: '#ECFAFF' },
  { key: 'unique', label: 'Unique Meeting', icon: 'account-check-outline', color: '#008CB8', background: '#ECFAFF' },
  { key: 'notMet', label: 'Not met', icon: 'account-clock-outline', color: '#EF3340', background: palette.dangerSoft },
] as const;

const periodLabels = ['January – February', 'March – April', 'May – June', 'July – August', 'September – October', 'November – December'];

export function getContactCyclePace(periodIndex: number, now = new Date()) {
  // Use calendar dates in UTC for day arithmetic, so DST cannot change a day count.
  const year = now.getFullYear();
  const start = Date.UTC(year, periodIndex * 2, 1);
  const end = Date.UTC(year, periodIndex * 2 + 2, 1);
  const today = Date.UTC(year, now.getMonth(), now.getDate());
  const days = (end - start) / 86400000;
  const elapsed = Math.max(0, Math.min(days, (today - start) / 86400000 + 1));
  return { fraction: elapsed / days, expected: Math.round(elapsed / days * 100), remaining: days - elapsed };
}

export function ClientContactCycleChart({ cycles, height, onSelectMetric, onSelectPeriod, showSecondCoverageGraph = false }: { cycles: readonly ContactCycle[]; height: number; showSecondCoverageGraph?: boolean; onSelectMetric?: (metric: ContactCycleMetric, periodIndex: number, year: number) => void; onSelectPeriod?: (periodIndex: number) => void }) {
  const { width } = useWindowDimensions();
  const mobilePair = showSecondCoverageGraph && width < 768;
  const scrollPosition = (index: number) => ({ x: 0, y: index * 32 });
  const gradientId = useId().replace(/:/g, '');
  const currentPeriod = Math.floor(new Date().getMonth() / 2);
  const [selectedPeriod, setSelectedPeriod] = useState(currentPeriod);
  const pickerRef = useRef<ScrollView>(null);
  const cycle = cycles[selectedPeriod];
  const ready = cycle != null && cycle.total !== null && cycle.unique !== null && cycle.notMet !== null;
  const animationKey = [selectedPeriod, cycle?.total, cycle?.unique, cycle?.notMet, cycle?.physicalUnique, cycle?.phoneUnique].join(':');
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => { onSelectPeriod?.(selectedPeriod); }, [onSelectPeriod, selectedPeriod]);
  useEffect(() => {
    if (!ready) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform?.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [animationKey, progress, ready]);
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const totalClients = ready ? cycle.unique! + cycle.notMet! : 0;
  const future = selectedPeriod > currentPeriod;
  const pace = getContactCyclePace(selectedPeriod);
  const showExpected = ready && totalClients > 0;
  const expectedClients = Math.ceil(totalClients * pace.fraction);
  const sector = (fraction: number) => {
    const x = 100 - 80 * Math.cos(Math.PI * fraction);
    const y = 84 - 80 * Math.sin(Math.PI * fraction);
    return `M 100 84 L 20 84 A 80 80 0 0 1 ${x} ${y} Z`;
  };
  const expectedX = 100 - 80 * Math.cos(Math.PI * pace.fraction);
  const expectedY = 84 - 80 * Math.sin(Math.PI * pace.fraction);
  const renderGauge = (id: string, mode?: 'physical' | 'phone') => {
    const unique = mode === 'physical' ? cycle?.physicalUnique : mode === 'phone' ? cycle?.phoneUnique : cycle?.unique;
    const gaugeReady = ready && unique != null;
    const gaugeExpected = showExpected && gaugeReady;
    const label = mode === 'physical' ? 'Unique physical meetings' : mode === 'phone' ? 'Unique phone calls' : 'Client contact coverage';
    return (
      <View accessibilityRole="progressbar" accessibilityLabel={label}
        accessibilityHint={gaugeExpected ? `${unique} clients contacted. Expected by today: ${expectedClients} of ${totalClients} clients.` : undefined}
        accessibilityValue={gaugeReady && totalClients > 0 ? { min: 0, max: totalClients, now: unique! } : { text: future ? 'Upcoming period' : ready ? 'No assigned clients' : 'Unavailable' }}
        style={[styles.progressChart, showSecondCoverageGraph && styles.pairedProgressChart, mobilePair && styles.mobileProgressChart]}>
        <Animated.View style={[styles.gaugeEntrance, gaugeReady && { opacity: progress, transform: [{ scale }] }]}>
        <Svg width="100%" height="100%" viewBox="0 -20 200 120" {...(Platform?.OS === 'web' ? { 'aria-hidden': true } : { accessible: false })}>
          <Defs>
            {[{ key: 'track', color: palette.borderStrong }, { key: 'expected', color: '#A78BFA' }, { key: 'actual', color: '#F97316' }].map(gradient => (
              <RadialGradient key={gradient.key} id={`${id}-${gradient.key}`} gradientUnits="userSpaceOnUse" cx={100} cy={84} r={80}>
                <Stop offset="0%" stopColor={gradient.color} stopOpacity={0} />
                <Stop offset="45%" stopColor={gradient.color} stopOpacity={0} />
                <Stop offset="70%" stopColor={gradient.color} stopOpacity={gradient.key === 'track' ? 0.01 : gradient.key === 'expected' ? 0.14 : 0.16} />
                <Stop offset="100%" stopColor={gradient.color} stopOpacity={gradient.key === 'track' ? 0.05 : gradient.key === 'expected' ? 0.78 : 0.9} />
              </RadialGradient>
            ))}
          </Defs>
          <Path d={sector(1)} fill={`url(#${id}-track)`} />
          {gaugeExpected && pace.fraction > 0 ? <Path d={sector(pace.fraction)} fill={`url(#${id}-expected)`} /> : null}
          {gaugeReady && totalClients > 0 && unique! > 0 ? <Path d={sector(unique! / totalClients)} fill={`url(#${id}-actual)`} /> : null}
          {gaugeExpected ? <Circle cx={expectedX} cy={expectedY} r={4.5} fill="#7C3AED" stroke={palette.white} strokeWidth={2} /> : null}
          {Array.from({ length: 11 }, (_, index) => {
            const angle = Math.PI * index / 10;
            return <Line key={`tick-${index}`} x1={100 - 83 * Math.cos(angle)} y1={84 - 83 * Math.sin(angle)}
              x2={100 - 87 * Math.cos(angle)} y2={84 - 87 * Math.sin(angle)} stroke={palette.subtle} strokeWidth={0.8} />;
          })}
          {[0, 20, 40, 60, 80, 100].map(value => {
            const angle = Math.PI * value / 100;
            return <SvgText key={`scale-${value}`} x={100 - 94 * Math.cos(angle)} y={87 - 94 * Math.sin(angle)}
              textAnchor="middle" fontSize={6} fontWeight="600" fill={palette.muted}>{gaugeExpected ? Math.round(totalClients * value / 100) : '\u2014'}</SvgText>;
          })}
          <SvgText x={100} y={81} textAnchor="middle" fontWeight="800" fill="#172B4D">
            <TSpan fontSize={mobilePair ? 28 : 24}>{gaugeReady && totalClients > 0 ? String(unique) : '\u2014'}</TSpan>
            {gaugeExpected ? <TSpan fontSize={mobilePair ? 12 : 11} fill="#7C3AED">{`/${expectedClients}`}</TSpan> : null}
          </SvgText>
          <SvgText x={100} y={96} textAnchor="middle" fontSize={mobilePair ? 10 : 7} fontWeight="600" letterSpacing={mobilePair ? 0.3 : 1} fill={palette.muted}>{mode === 'physical' ? 'UNIQUE PHYSICAL' : mode === 'phone' ? 'UNIQUE PHONE CALLS' : 'CLIENTS COVERED'}</SvgText>
        </Svg>
        </Animated.View>
      </View>
  );
  };
  return <View style={[styles.dashboard, { minHeight: height + 36 }, mobilePair && styles.mobileDashboard]}>
    <View style={styles.metrics}>
      {metrics.map(metric => <Pressable preserveLayout key={metric.key} accessibilityRole="button"
        accessibilityLabel={`${metric.label}: ${cycle?.[metric.key] ?? 'unavailable'}. Open list for ${periodLabels[selectedPeriod]}.`}
        disabled={!ready || !onSelectMetric} onPress={() => onSelectMetric?.(metric.key, selectedPeriod, new Date().getFullYear())}
        style={({ pressed }) => [styles.metric, mobilePair && styles.mobileMetric, { backgroundColor: metric.background }, pressed && styles.pressedTab]}>
        <View style={styles.metricHeading}>
          <Icon source={metric.icon} size={14} color={metric.color} />
          <Text style={styles.metricLabel}>{metric.label}</Text>
        </View>
        <Text style={[styles.metricValue, { color: metric.color }]}>{cycle?.[metric.key]?.toLocaleString('en-IN') ?? '—'}</Text>
      </Pressable>)}
    </View>
    <View style={[styles.coverage, mobilePair && styles.mobileCoverage]}>
      <View  accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.decoration, { pointerEvents: "none" }]}>
        <Svg width="100%" height="100%" viewBox="0 0 800 160" preserveAspectRatio="none" {...(Platform?.OS === 'web' ? { 'aria-hidden': true } : { accessible: false })}>
          {[0, 1, 2].map(index => <Path key={`wave-${index}`}
            d={`M ${-70 + index * 24} -20 C ${180 + index * 24} 25, ${-90 + index * 24} 110, ${180 + index * 24} 180`}
            fill="none" stroke="#008CB8" strokeWidth={1.5} opacity={0.06} />)}
          {[0, 1, 2].map(index => <Path key={`accent-${index}`}
            d={`M ${680 + index * 24} -20 C ${900 + index * 24} 70, ${570 + index * 24} 100, ${820 + index * 24} 180`}
            fill="none" stroke={index === 1 ? '#EF3340' : '#008CB8'} strokeWidth={1.5} opacity={0.07} />)}
          {Array.from({ length: 15 }, (_, index) => <Circle key={`dot-${index}`} cx={105 + index % 5 * 12} cy={57 + Math.floor(index / 5) * 12} r={2} fill="#008CB8" opacity={0.10} />)}
          {Array.from({ length: 15 }, (_, index) => <Circle key={`right-dot-${index}`} cx={647 + index % 5 * 12} cy={72 + Math.floor(index / 5) * 12} r={2} fill="#008CB8" opacity={0.10} />)}
        </Svg>
      </View>
      <View style={[styles.progressArea, showSecondCoverageGraph && styles.firstPairedArea, mobilePair && styles.mobileFirstArea]}>
      {renderGauge(gradientId, showSecondCoverageGraph ? 'physical' : undefined)}
      </View>
      {showSecondCoverageGraph ? <View style={[styles.secondProgressArea, mobilePair && styles.mobileSecondArea]}>
        {renderGauge(`${gradientId}-second`, 'phone')}
      </View> : null}
      <View style={mobilePair ? styles.mobilePicker : showSecondCoverageGraph ? styles.centerPicker : styles.picker}>
        {showSecondCoverageGraph ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Previous period" disabled={selectedPeriod === 0}
          onPress={() => { const next = selectedPeriod - 1; setSelectedPeriod(next); pickerRef.current?.scrollTo({ y: next * 32, animated: true }); }}
          style={[styles.periodArrow, selectedPeriod === 0 && styles.unavailableArrow]}>
          <Icon source="chevron-up" size={16} color={palette.muted} />
        </Pressable> : null}
        <View style={[styles.wheel, showSecondCoverageGraph && styles.periodRail, mobilePair && styles.mobileWheel]}>
          <View  style={[styles.selectionBand, showSecondCoverageGraph && styles.railSelection, mobilePair && styles.mobileSelectionBand, { pointerEvents: "none" }]} />
          <ScrollView ref={pickerRef} horizontal={false} showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} nestedScrollEnabled
            snapToInterval={32} decelerationRate="fast" scrollEventThrottle={32}
            contentOffset={scrollPosition(currentPeriod)}
            onContentSizeChange={() => pickerRef.current?.scrollTo({ ...scrollPosition(selectedPeriod), animated: false })}
            onScroll={event => {
              const index = Math.max(0, Math.min(cycles.length - 1, Math.round(event.nativeEvent.contentOffset.y / 32)));
              if (index !== selectedPeriod) setSelectedPeriod(index);
            }}
            style={styles.tabScroll} contentContainerStyle={mobilePair ? styles.mobileVerticalTabs : styles.tabs}>
            {cycles.map((period, index) => <Pressable preserveLayout key={period.label} accessibilityRole="tab"
              accessibilityLabel={`${periodLabels[index] ?? period.label}${index === currentPeriod ? ', current period' : ''}`}
              accessibilityState={{ selected: index === selectedPeriod }}
              onPress={() => { setSelectedPeriod(index); pickerRef.current?.scrollTo({ ...scrollPosition(index), animated: true }); }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressedTab]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.tabText, showSecondCoverageGraph && styles.railText, index === selectedPeriod && (showSecondCoverageGraph ? styles.selectedRailText : styles.selectedTabText)]}>{showSecondCoverageGraph ? period.label : periodLabels[index] ?? period.label}</Text>
            </Pressable>)}
          </ScrollView>
        </View>
        {showSecondCoverageGraph ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Next period" disabled={selectedPeriod === cycles.length - 1}
          onPress={() => { const next = selectedPeriod + 1; setSelectedPeriod(next); pickerRef.current?.scrollTo({ y: next * 32, animated: true }); }}
          style={[styles.periodArrow, selectedPeriod === cycles.length - 1 && styles.unavailableArrow]}>
          <Icon source="chevron-down" size={16} color={palette.muted} />
        </Pressable> : null}
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dashboard: { width: '100%', flexGrow: 1, flexBasis: 0, gap: 6, paddingTop: 2 },
  metrics: { flexDirection: 'row', gap: 7 },
  metric: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5, gap: 5 },
  metricHeading: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metricLabel: { fontSize: fontTokens.caption, lineHeight: 12, fontWeight: '600', color: '#52627C', flexShrink: 1 },
  metricValue: { fontSize: fontTokens.headingLarge, lineHeight: 24, fontWeight: '800', letterSpacing: -0.7 },
  coverage: { flexGrow: 1, flexBasis: 74, minHeight: 74, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F9FC', borderWidth: 1, borderColor: '#DFE7F1', borderLeftWidth: 4, borderLeftColor: '#F97316', borderRightWidth: 4, borderRightColor: '#8B5CF6', borderRadius: 11, overflow: 'hidden' },
  decoration: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  progressArea: { position: 'absolute', left: 0, right: '50%', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  firstPairedArea: { left: '2%', right: '58%' },
  secondProgressArea: { position: 'absolute', left: '58%', right: '2%', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pairedProgressChart: { width: '84%', maxWidth: 270 },
  progressChart: { width: '100%', maxWidth: 340, height: '100%', maxHeight: 190, transform: [{ translateY: -6 }] },
  gaugeEntrance: { width: '100%', height: '100%' },
  mobileDashboard: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  mobileMetric: { flexDirection: 'column', alignItems: 'flex-start', paddingHorizontal: 7, paddingVertical: 6, gap: 3 },
  mobileCoverage: { height: 124, minHeight: 124, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  mobileFirstArea: { left: 0, right: '60%', top: 0, bottom: 0 },
  mobileSecondArea: { left: '60%', right: 0, top: 0, bottom: 0 },
  mobileProgressChart: { width: '100%', maxWidth: 150, transform: [{ translateY: 0 }] },
  mobilePicker: { position: 'absolute', left: '40%', width: '20%', top: 4, bottom: 4, alignItems: 'center', justifyContent: 'center' },
  mobileWheel: { width: '100%', height: 80 },
  mobileSelectionBand: { top: 24 },
  mobileVerticalTabs: { paddingVertical: 24 },
  centerPicker: { position: 'absolute', left: '40%', top: 8, bottom: 8, width: '20%', alignItems: 'center', justifyContent: 'center' },
  periodRail: { maxWidth: 128, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' },
  railSelection: { left: 2, right: 2, borderRadius: 7, backgroundColor: '#E8EDF6', borderLeftWidth: 3, borderLeftColor: '#F97316' },
  railText: { fontSize: 9, color: palette.subtle },
  selectedRailText: { color: '#172B4D', fontWeight: '800' },
  periodArrow: { width: '100%', maxWidth: 80, height: 16, alignItems: 'center', justifyContent: 'center' },
  unavailableArrow: { opacity: 0.25 },
  picker: { position: 'absolute', right: 12, top: 8, bottom: 8, width: '28%', maxWidth: 176, alignItems: 'center', justifyContent: 'center', gap: 5 },
  wheel: { height: 96, width: '100%', borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: '#E1E8F0', overflow: 'hidden' },
  selectionBand: { position: 'absolute', left: 5, right: 5, top: 32, height: 32, borderRadius: 10, backgroundColor: '#172B4D' },
  tabScroll: { flex: 1, width: '100%' },
  tabs: { paddingVertical: 32 },
  tab: { height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 7 },
  pressedTab: { opacity: 0.75 },
  tabText: { fontSize: fontTokens.caption, lineHeight: 16, includeFontPadding: true, fontWeight: '600', color: palette.muted, flexShrink: 1 },
  selectedTabText: { color: palette.white },
});
