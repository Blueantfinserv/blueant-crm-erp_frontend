import { palette, fontTokens } from '../../theme/designTokens';
import { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from '../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { LoadingSkeleton, SkeletonBlock } from '../../components/LoadingSkeleton';
import type { TeamJoinedLeadMetric } from './teamJoinedLeadSelectors';

const memberColors = [
  { accent: palette.primary, soft: palette.blueSoft, border: '#DBEAFE' },
  { accent: '#7C3AED', soft: '#F5F3FF', border: '#EDE9FE' },
  { accent: '#059669', soft: palette.successSoft, border: '#D1FAE5' },
  { accent: '#D97706', soft: palette.warningSoft, border: '#FEF3C7' },
  { accent: '#DB2777', soft: '#FDF2F8', border: '#FCE7F3' },
  { accent: '#0891B2', soft: '#ECFEFF', border: '#CFFAFE' },
] as const;

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase();

function AnimatedLeadProgress({ ratio, color, delay }: { ratio: number; color: string; delay: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 700,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, progress, ratio]);
  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${ratio}%`] });
  return <Animated.View style={[styles.fill, { width, backgroundColor: color }]} />;
}

export function TeamJoinedLeadsGraph({ data, loading, error, onSelectMember, mobile = false }: {
  data: readonly TeamJoinedLeadMetric[] | null;
  loading: boolean;
  error: string | null;
  onSelectMember?: (member: TeamJoinedLeadMetric) => void;
  mobile?: boolean;
}) {
  return <View style={[styles.container, mobile && styles.mobileContainer]}>
    <View style={[styles.heading, mobile && styles.mobileHeading]}>
      <View style={styles.headingIcon}><Icon source="account-group-outline" size={17} color={palette.primary} /></View>
      <View style={styles.headingCopy}>
        <Text numberOfLines={1} style={styles.title}>Leads Met with TL</Text>
      </View>
    </View>
    {error ? <Text accessibilityRole="alert" style={[styles.error, mobile && styles.mobileError]}>{error}</Text>
      : loading ? <View style={[styles.rows, mobile && styles.mobileRows]}>{Array.from({ length: 5 }, (_, index) =>
        <View key={index} style={styles.skeletonRow}>
          <LoadingSkeleton accessibilityLabel="Loading team joined-lead graph" style={styles.skeleton}><SkeletonBlock style={styles.skeletonBlock} /></LoadingSkeleton>
          <SkeletonBlock style={styles.skeletonBar} />
        </View>
      )}</View>
        : data?.length ? <ScrollView nativeID="team-joined-leads-scroll" nestedScrollEnabled showsVerticalScrollIndicator style={styles.memberScroll} contentContainerStyle={[styles.rows, mobile && styles.mobileRows]}>{data.map((member, index) => {
          const colors = memberColors[index % memberColors.length];
          const ratio = member.activeLeadCount > 0
            ? Math.min(100, member.joinedLeadCount / member.activeLeadCount * 100)
            : 0;
          const percentage = Math.round(ratio);
          return <Pressable preserveLayout
            key={member.employeeId}
            accessibilityRole="button"
            accessibilityLabel={`View ${member.employeeName}'s ${member.joinedLeadCount} TL-joined leads out of ${member.activeLeadCount} active leads`}
            disabled={!onSelectMember}
            onPress={() => onSelectMember?.(member)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: colors.soft, borderColor: colors.border },
              pressed && styles.rowPressed,
            ]}
          >
            <View style={styles.rowHeading}>
              <View style={[styles.avatar, { backgroundColor: colors.accent }]}><Text style={styles.avatarText}>{initials(member.employeeName)}</Text></View>
              <View style={styles.nameBlock}>
                <Text numberOfLines={1} style={styles.name}>{member.employeeName}</Text>
              </View>
              <View style={[styles.countPill, { backgroundColor: colors.border }]}>
                <Text style={[styles.count, { color: colors.accent }]}>{member.joinedLeadCount.toLocaleString('en-IN')}</Text>
                <Text style={styles.countDivider}>/</Text>
                <Text style={styles.activeCount}>{member.activeLeadCount.toLocaleString('en-IN')}</Text>
              </View>
              <View style={[styles.percentagePill, { backgroundColor: colors.accent }]}><Text style={styles.percentage}>{percentage}%</Text></View>
              <Icon source="chevron-right" size={16} color={colors.accent} />
            </View>
            <View style={styles.track}><AnimatedLeadProgress ratio={ratio} color={colors.accent} delay={index * 75} /></View>
          </Pressable>;
        })}</ScrollView>
          : <Text style={[styles.empty, mobile && styles.mobileEmpty]}>No Sales Managers found in this team.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0, minHeight: 0, maxHeight: 326, overflow: 'hidden' },
  heading: { flexShrink: 0, minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 7, borderBottomWidth: 1, borderBottomColor: '#E6ECF5' },
  mobileContainer: { flex: 1, minHeight: 0 },
  mobileHeading: { minHeight: 30, paddingBottom: 6, paddingTop: 0 },
  headingIcon: { flexShrink: 0, width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: palette.blueSoft },
  headingCopy: { flex: 1, minWidth: 0, gap: 1 },
  title: { color: '#10172B', fontSize: fontTokens.bodySmall, lineHeight: 15, fontWeight: '900' },
  memberScroll: { flex: 1, minHeight: 0 },
  rows: { flexGrow: 1, justifyContent: 'space-between', gap: 5, paddingTop: 7, paddingBottom: 0 },
  mobileRows: { flexGrow: 0, justifyContent: 'flex-start', gap: 6 },
  row: { gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1, borderRadius: 10 },
  rowPressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  rowHeading: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  avatarText: { color: palette.white, fontSize: 8, fontWeight: '900' },
  nameBlock: { flex: 1, minWidth: 0, gap: 1 },
  name: { color: '#26364F', fontSize: 9, lineHeight: 12, fontWeight: '900' },
  countPill: { minWidth: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 7 },
  count: { fontSize: 9, fontWeight: '900' },
  countDivider: { color: palette.muted, fontSize: 8, fontWeight: '700' },
  activeCount: { color: '#53647D', fontSize: 8, fontWeight: '800' },
  percentagePill: { minWidth: 34, alignItems: 'center', paddingHorizontal: 5, paddingVertical: 4, borderRadius: 7 },
  percentage: { color: palette.white, fontSize: 8, fontWeight: '900' },
  track: { height: 5, overflow: 'hidden', borderRadius: 3, backgroundColor: palette.white },
  fill: { height: '100%', borderRadius: 3 },
  skeletonRow: { gap: 4 },
  skeleton: { height: 18, justifyContent: 'center' },
  skeletonBlock: { width: '40%', height: 8 },
  skeletonBar: { width: '100%', height: 5, borderRadius: 3 },
  empty: { flex: 1, color: '#718096', fontSize: 9, textAlign: 'center', textAlignVertical: 'center' },
  mobileEmpty: { flex: 0, paddingVertical: 8 },
  error: { flex: 1, color: '#B91C1C', fontSize: 9, textAlign: 'center', textAlignVertical: 'center' },
  mobileError: { flex: 0, paddingVertical: 8 },
});
