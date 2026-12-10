import { useId, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Stop, Text as SvgText, TSpan } from 'react-native-svg';
import type { ContactCycle, ContactCycleMetric } from '../../../../screens/dashboard/clientContactCycles';

const metrics = [
  { key: 'total', label: 'Total Meeting', icon: 'calendar-check-outline', color: '#008CB8', background: '#ECFAFF' },
  { key: 'unique', label: 'Unique Meeting', icon: 'account-check-outline', color: '#008CB8', background: '#ECFAFF' },
  { key: 'notMet', label: 'Not met', icon: 'account-clock-outline', color: '#EF3340', background: '#FFF1F2' },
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

export function ClientContactCycleChart({ cycles, height, onSelectMetric }: { cycles: readonly ContactCycle[]; height: number; onSelectMetric?: (metric: ContactCycleMetric, periodIndex: number, year: number) => void }) {
  const gradientId = useId().replace(/:/g, '');
  const currentPeriod = Math.floor(new Date().getMonth() / 2);
  const [selectedPeriod, setSelectedPeriod] = useState(currentPeriod);
  const pickerRef = useRef<ScrollView>(null);
  const cycle = cycles[selectedPeriod];
  const ready = cycle != null && cycle.total !== null && cycle.unique !== null && cycle.notMet !== null;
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
  return <View style={[styles.dashboard, { minHeight: height + 36 }]}>
    <View style={styles.metrics}>
      {metrics.map(metric => <Pressable key={metric.key} accessibilityRole="button"
        accessibilityLabel={`${metric.label}: ${cycle?.[metric.key] ?? 'unavailable'}. Open list for ${periodLabels[selectedPeriod]}.`}
        disabled={!ready || !onSelectMetric} onPress={() => onSelectMetric?.(metric.key, selectedPeriod, new Date().getFullYear())}
        style={({ pressed }) => [styles.metric, { backgroundColor: metric.background }, pressed && styles.pressedTab]}>
        <View style={styles.metricHeading}>
          <Icon source={metric.icon} size={14} color={metric.color} />
          <Text style={styles.metricLabel}>{metric.label}</Text>
        </View>
        <Text style={[styles.metricValue, { color: metric.color }]}>{cycle?.[metric.key]?.toLocaleString('en-IN') ?? '—'}</Text>
      </Pressable>)}
    </View>
    <View style={styles.coverage}>
      <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.decoration}>
        <Svg width="100%" height="100%" viewBox="0 0 800 160" preserveAspectRatio="none" accessible={false}>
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
      <View style={styles.progressArea}>
      <View accessibilityRole="progressbar" accessibilityLabel="Client contact coverage"
        accessibilityHint={showExpected ? `${cycle?.unique} clients contacted. Expected by today: ${expectedClients} of ${totalClients} clients.` : undefined}
        accessibilityValue={ready && totalClients > 0 ? { min: 0, max: totalClients, now: cycle.unique! } : { text: future ? 'Upcoming period' : ready ? 'No assigned clients' : 'Unavailable' }}
        style={styles.progressChart}>
        <Svg width="100%" height="100%" viewBox="0 -20 200 120" accessible={false}>
          <Defs>
            {[{ key: 'track', color: '#E4D4BC' }, { key: 'expected', color: '#A78BFA' }, { key: 'actual', color: '#0D9488' }].map(gradient => (
              <RadialGradient key={gradient.key} id={`${gradientId}-${gradient.key}`} gradientUnits="userSpaceOnUse" cx={100} cy={84} r={80}>
                <Stop offset="0%" stopColor={gradient.color} stopOpacity={0} />
                <Stop offset="45%" stopColor={gradient.color} stopOpacity={0} />
                <Stop offset="70%" stopColor={gradient.color} stopOpacity={0.18} />
                <Stop offset="100%" stopColor={gradient.color} stopOpacity={0.9} />
              </RadialGradient>
            ))}
          </Defs>
          <Path d={sector(1)} fill={`url(#${gradientId}-track)`} />
          {showExpected && pace.fraction > 0 ? <Path d={sector(pace.fraction)} fill={`url(#${gradientId}-expected)`} /> : null}
          {ready && totalClients > 0 && cycle.unique! > 0 ? <Path d={sector(cycle.unique! / totalClients)} fill={`url(#${gradientId}-actual)`} /> : null}
          {showExpected ? <Circle cx={expectedX} cy={expectedY} r={4.5} fill="#7C3AED" stroke="#FFFFFF" strokeWidth={2} /> : null}
          {Array.from({ length: 11 }, (_, index) => {
            const angle = Math.PI * index / 10;
            return <Line key={`tick-${index}`} x1={100 - 83 * Math.cos(angle)} y1={84 - 83 * Math.sin(angle)}
              x2={100 - 87 * Math.cos(angle)} y2={84 - 87 * Math.sin(angle)} stroke="#94A3B8" strokeWidth={0.8} />;
          })}
          {[0, 20, 40, 60, 80, 100].map(value => {
            const angle = Math.PI * value / 100;
            return <SvgText key={`scale-${value}`} x={100 - 94 * Math.cos(angle)} y={87 - 94 * Math.sin(angle)}
              textAnchor="middle" fontSize={6} fontWeight="600" fill="#64748B">{showExpected ? Math.round(totalClients * value / 100) : '\u2014'}</SvgText>;
          })}
          <SvgText x={100} y={81} textAnchor="middle" fontWeight="800" fill="#172B4D">
            <TSpan fontSize={24}>{ready && totalClients > 0 ? String(cycle.unique) : '\u2014'}</TSpan>
            {showExpected ? <TSpan fontSize={11} fill="#7C3AED">{`/${expectedClients}`}</TSpan> : null}
          </SvgText>
          <SvgText x={100} y={96} textAnchor="middle" fontSize={7} fontWeight="600" letterSpacing={1} fill="#64748B">CLIENTS COVERED</SvgText>
        </Svg>
      </View>
      </View>
      <View style={styles.picker}>
        <View style={styles.wheel}>
          <View pointerEvents="none" style={styles.selectionBand} />
          <ScrollView ref={pickerRef} showsVerticalScrollIndicator={false} nestedScrollEnabled
            snapToInterval={32} decelerationRate="fast" scrollEventThrottle={32}
            contentOffset={{ x: 0, y: currentPeriod * 32 }}
            onContentSizeChange={() => pickerRef.current?.scrollTo({ y: selectedPeriod * 32, animated: false })}
            onScroll={event => {
              const index = Math.max(0, Math.min(cycles.length - 1, Math.round(event.nativeEvent.contentOffset.y / 32)));
              if (index !== selectedPeriod) setSelectedPeriod(index);
            }}
            style={styles.tabScroll} contentContainerStyle={styles.tabs}>
            {cycles.map((period, index) => <Pressable key={period.label} accessibilityRole="tab"
              accessibilityLabel={`${periodLabels[index] ?? period.label}${index === currentPeriod ? ', current period' : ''}`}
              accessibilityState={{ selected: index === selectedPeriod }}
              onPress={() => { setSelectedPeriod(index); pickerRef.current?.scrollTo({ y: index * 32, animated: true }); }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressedTab]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.tabText, index === selectedPeriod && styles.selectedTabText]}>{periodLabels[index] ?? period.label}</Text>
              {index === currentPeriod ? <View style={[styles.currentDot, index === selectedPeriod && styles.selectedDot]} /> : null}
            </Pressable>)}
          </ScrollView>
        </View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dashboard: { width: '100%', flexGrow: 1, flexBasis: 0, gap: 6, paddingTop: 2 },
  metrics: { flexDirection: 'row', gap: 7 },
  metric: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5, gap: 5 },
  metricHeading: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metricLabel: { fontSize: 10, lineHeight: 12, fontWeight: '600', color: '#52627C', flexShrink: 1 },
  metricValue: { fontSize: 20, lineHeight: 24, fontWeight: '800', letterSpacing: -0.7 },
  coverage: { flexGrow: 1, flexBasis: 74, minHeight: 74, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F9FC', borderWidth: 1, borderColor: '#DFE7F1', borderLeftWidth: 4, borderLeftColor: '#0D9488', borderRightWidth: 4, borderRightColor: '#8754F7', borderRadius: 11, overflow: 'hidden' },
  decoration: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  progressArea: { position: 'absolute', left: 0, right: '50%', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  progressChart: { width: '100%', maxWidth: 340, height: '100%', maxHeight: 190, transform: [{ translateY: -6 }] },
  picker: { position: 'absolute', right: 12, top: 8, bottom: 8, width: '28%', maxWidth: 176, alignItems: 'center', justifyContent: 'center', gap: 5 },
  wheel: { height: 96, width: '100%', borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E1E8F0', overflow: 'hidden' },
  selectionBand: { position: 'absolute', left: 5, right: 5, top: 32, height: 32, borderRadius: 10, backgroundColor: '#172B4D' },
  tabScroll: { flex: 1, width: '100%' },
  tabs: { paddingVertical: 32 },
  tab: { height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 7 },
  pressedTab: { opacity: 0.75 },
  tabText: { fontSize: 10, lineHeight: 16, includeFontPadding: true, fontWeight: '600', color: '#64748B', flexShrink: 1 },
  selectedTabText: { color: '#FFFFFF' },
  currentDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#00B5E2' },
  selectedDot: { backgroundColor: '#EF3340' },
});
