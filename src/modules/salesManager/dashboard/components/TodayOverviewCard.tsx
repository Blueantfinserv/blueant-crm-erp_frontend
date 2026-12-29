import { platformShadow } from '../../../../theme/shadow';
import { palette, fontTokens } from '../../../../theme/designTokens';
import { memo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { Path, Svg } from 'react-native-svg';
import { theme } from '../../../../theme/theme';
import { TodayOverviewCard as TodayOverviewCardData } from '../types/dashboard';

type Props = {
  card: TodayOverviewCardData;
  columns: 2 | 3 | 6;
  showRankCircle?: boolean;
  notchPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  onPress?: () => void;
  dashboardLayout?: boolean;
};

const columnBasis: Record<Props['columns'], `${number}%`> = {
  2: '45%',
  3: '31%',
  6: '15%',
};

const featuredColumnBasis: Record<Props['columns'], `${number}%`> = {
  2: '100%',
  3: '65%',
  6: '25%',
};

export const TodayOverviewCard = memo(function TodayOverviewCard({
  card,
  columns,
  showRankCircle = true,
  notchPosition,
  onPress,
  dashboardLayout = false,
}: Props) {
  const { width } = useWindowDimensions();
  const isCompactDashboard = dashboardLayout && width < 768;
  const flexBasis = dashboardLayout ? 'auto' : columns === 6
    ? card.featured
      ? width * 0.25 + 60
      : width * 0.15 - 15
    : card.featured
      ? featuredColumnBasis[columns]
      : columnBasis[columns];
  const scorePoints = card.scoreDetails?.points;
  const previousWeekPoints = card.scoreDetails?.previousWeekPoints;
  const pointsChange = scorePoints != null && previousWeekPoints != null
    ? scorePoints - previousWeekPoints
    : null;
  const pointsChangeLabel = pointsChange === null ? '-' : `${pointsChange >= 0 ? '+' : ''}${pointsChange} pts`;

  if (card.scoreDetails) {
    return (
      <View style={[styles.scoreGroup, !showRankCircle && styles.scoreGroupWithoutRank, { flexBasis }, dashboardLayout && styles.smCardShell]}>
        <View
          accessible
          accessibilityLabel={dashboardLayout
            ? `${card.title}: ${card.scoreDetails.points ?? 'unavailable'} points`
            : `${card.title}: ${card.scoreDetails.points} points, rank ${card.scoreDetails.rank}`}
          style={[
            styles.scoreCard,
            {
              backgroundColor: card.cardBackgroundColor,
              borderColor: `${card.accentColor}24`,
            },
            dashboardLayout && styles.smScoreCard,
          ]}
        >
          <View style={[styles.iconContainer, { backgroundColor: card.iconBackgroundColor }]}>
            <Icon source={card.icon} size={18} color={card.accentColor} />
          </View>
          <View style={styles.scorePrimary}>
            <Text numberOfLines={dashboardLayout ? 2 : 1} style={[styles.scoreTitle, dashboardLayout && styles.smScoreTitle]}>{card.title}</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.scoreValue, dashboardLayout && styles.smValue, { color: card.accentColor }]}>
              {card.scoreDetails.points == null ? (dashboardLayout ? '—' : '-') : dashboardLayout ? card.scoreDetails.points : `${card.scoreDetails.points} Points`}
            </Text>
          </View>
          <View style={[styles.changeBadge, (pointsChange ?? 0) >= 0 ? styles.positiveBadge : styles.negativeBadge, dashboardLayout && pointsChange === null && styles.smNeutralBadge]}>
            <Icon
              source={dashboardLayout && pointsChange === null ? 'minus' : (pointsChange ?? 0) >= 0 ? 'trending-up' : 'trending-down'}
              size={13}
              color={(pointsChange ?? 0) >= 0 ? '#15803D' : palette.danger}
            />
            <View>
              <Text style={styles.badgeLabel}>Last Week</Text>
              <Text style={[styles.changeValue, (pointsChange ?? 0) >= 0 ? styles.positiveChange : styles.negativeChange]}>
                {dashboardLayout && pointsChange === null ? '—' : pointsChangeLabel}
              </Text>
            </View>
          </View>
        </View>

        {showRankCircle ? <RankingCircle rank={card.scoreDetails.rank} /> : null}
      </View>
    );
  }

  return (
    <Pressable preserveLayout
      disabled={!onPress}
      onPress={onPress}
      accessible
      accessibilityLabel={`${card.title}: ${card.value}`}
      style={[
        styles.card,
        card.featured && styles.featuredCard,
        notchPosition && styles.notchedCard,
        (notchPosition === 'top-left' || notchPosition === 'bottom-left') && styles.leftNotchedCard,
        (notchPosition === 'top-right' || notchPosition === 'bottom-right') && styles.rightNotchedCard,
        {
          flexBasis,
          backgroundColor: notchPosition ? 'transparent' : card.cardBackgroundColor,
          borderColor: notchPosition ? 'transparent' : `${card.accentColor}24`,
        },
        dashboardLayout && styles.smCard,
        isCompactDashboard && styles.smCardPhone,
      ]}
    >
      {notchPosition ? (
        <NotchedCardBackground
          position={notchPosition}
          fill={card.cardBackgroundColor}
          stroke={`${card.accentColor}30`}
        />
      ) : (
        <>
          <View

            style={[styles.decorativeCircleLarge, { backgroundColor: `${card.accentColor}0D` }, { pointerEvents: "none" }]}
          />
          <View

            style={[styles.decorativeCircleSmall, { backgroundColor: `${card.accentColor}14` }, { pointerEvents: "none" }]}
          />
        </>
      )}

      <View
        style={[
          styles.iconContainer,
          notchPosition && styles.notchedIconContainer,
          { backgroundColor: card.iconBackgroundColor },
          dashboardLayout && styles.smIcon,
          isCompactDashboard && styles.smIconPhone,
        ]}
      >
        <Icon source={card.icon} size={notchPosition ? 15 : isCompactDashboard ? 14 : 18} color={card.accentColor} />
      </View>

      {
        <View style={[styles.content, card.featured && styles.featuredContent, dashboardLayout && styles.smContent, isCompactDashboard && styles.smContentPhone]}>
          <Text
            numberOfLines={isCompactDashboard ? 2 : dashboardLayout ? 3 : card.featured ? 1 : 2}
            style={[styles.title, card.featured && styles.featuredTitle, notchPosition && styles.notchedTitle, dashboardLayout && styles.smCardTitle, isCompactDashboard && styles.smCardTitlePhone]}
          >
            {card.title}
          </Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[styles.value, notchPosition && styles.notchedValue, dashboardLayout && styles.smValue, isCompactDashboard && styles.smValuePhone, { color: card.accentColor }]}
          >
            {dashboardLayout && card.value === '-' ? '—' : card.value}
          </Text>
          {card.subtitle ? (
            <Text numberOfLines={1} style={styles.subtitle}>
              {card.subtitle}
            </Text>
          ) : null}
        </View>
      }
    </Pressable>
  );
});

export function RankBlock({ rank, compact = false, label = 'Your Rank', emptyValue = '\u2014' }: { rank: number | null; compact?: boolean; label?: string; emptyValue?: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${rank ?? 'unavailable'}`} style={[styles.rankBlock, compact && styles.rankBlockPhone]}>
      <View  style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
        <Svg width="100%" height="100%" viewBox="0 0 280 90" preserveAspectRatio="none">
          <Path d="M90 90 C190 94 252 76 280 43 L280 90 Z" fill="#F5B92F" />
          <Path d="M0 0 H280 V33 C190 4 90 50 0 30 Z" fill={palette.white} opacity="0.035" />
        </Svg>
      </View>
      <View style={styles.rankTrophy}><Icon source="trophy" size={compact ? 22 : 38} color="#FBBF24" /></View>
      <View style={styles.rankBlockCopy}>
        <Text style={[styles.rankBlockLabel, compact && styles.rankBlockLabelPhone]}>{label}</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.rankBlockValue, compact && styles.rankBlockValuePhone]}>{rank == null ? emptyValue : `#${rank}`}</Text>
      </View>
    </View>
  );
}

function NotchedCardBackground({
  position,
  fill,
  stroke,
}: {
  position: NonNullable<Props['notchPosition']>;
  fill: string;
  stroke: string;
}) {
  const paths: Record<NonNullable<Props['notchPosition']>, string> = {
    'top-left': 'M14 1 H146 Q159 1 159 14 V27 A45 45 0 0 0 114 71 H14 Q1 71 1 58 V14 Q1 1 14 1 Z',
    'top-right': 'M14 1 H146 Q159 1 159 14 V58 Q159 71 146 71 H46 A45 45 0 0 0 1 27 V14 Q1 1 14 1 Z',
    'bottom-left': 'M14 1 H114 A45 45 0 0 0 159 46 V58 Q159 71 146 71 H14 Q1 71 1 58 V14 Q1 1 14 1 Z',
    'bottom-right': 'M46 1 H146 Q159 1 159 14 V58 Q159 71 146 71 H14 Q1 71 1 58 V46 A45 45 0 0 0 46 1 Z',
  };

  return (
    <View  style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
      <Svg width="100%" height="100%" viewBox="0 0 160 72" preserveAspectRatio="none">
        <Path d={paths[position]} fill={fill} stroke={stroke} strokeWidth="1.3" />
      </Svg>
    </View>
  );
}

export function RankingCircle({ rank, compact = false, prominent = false }: { rank: number | null; compact?: boolean; prominent?: boolean }) {
  return (
    <View accessible accessibilityLabel={`Rank: ${rank ?? 'unavailable'}`} style={[styles.rankCircle, compact && styles.rankCircleCompact, prominent && styles.smRank, prominent && compact && styles.smRankCompact]}>
      <View  style={[styles.rankCircleGlow, compact && styles.rankCircleGlowCompact, { pointerEvents: "none" }]} />
      <Icon source="trophy-outline" size={prominent ? 30 : compact ? 20 : 24} color={palette.white} />
      <Text style={[styles.rankCircleLabel, compact && styles.rankCircleLabelCompact, prominent && styles.smRankLabel]}>RANK</Text>
      <Text style={[styles.rankCircleValue, compact && styles.rankCircleValueCompact, prominent && styles.smRankValue]}>{rank == null ? (prominent ? '—' : '-') : `#${rank}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  smCardShell: { width: '100%', minHeight: 112 },
  smCard: { width: '100%', minHeight: 88, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 14, ...platformShadow({ shadowOpacity: 0.09, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }) },
  smCardPhone: { minHeight: 46, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 10 },
  smIcon: { position: 'absolute', top: 11, left: 7, width: 20, height: 22, backgroundColor: 'transparent' },
  smIconPhone: { top: 7, left: 4, width: 17, height: 18 },
  smContent: { alignItems: 'center', gap: 5 },
  smContentPhone: { gap: 1 },
  smCardTitle: { width: '100%', paddingLeft: 22, minHeight: 26, color: theme.colors.text, fontSize: fontTokens.caption, lineHeight: 13, fontWeight: '700' },
  smCardTitlePhone: { paddingLeft: 18, minHeight: 14, fontSize: 8, lineHeight: 9 },
  smValue: { fontSize: 26, lineHeight: 32, fontWeight: '800' },
  smValuePhone: { fontSize: fontTokens.bodyLarge, lineHeight: 19 },
  rankBlock: { flex: 1, width: '100%', minWidth: 0, minHeight: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: '#112041', overflow: 'hidden', elevation: 3, ...platformShadow({ shadowColor: palette.text, shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }) },
  rankBlockPhone: { minHeight: 46, gap: 4, padding: 3, borderRadius: 10 },
  rankTrophy: { flexShrink: 1 },
  rankBlockCopy: { minWidth: 0, flexShrink: 1 },
  rankBlockLabel: { color: '#F1F5FF', fontSize: fontTokens.small, lineHeight: 15, fontWeight: '600' },
  rankBlockLabelPhone: { fontSize: 8, lineHeight: 10 },
  rankBlockValue: { color: '#FBBF24', fontSize: 32, lineHeight: 36, fontWeight: '800' },
  rankBlockValuePhone: { fontSize: fontTokens.headingLarge, lineHeight: 22 },
  smScoreCard: { minHeight: 112, paddingHorizontal: 14, borderRadius: 18, ...platformShadow({ shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }) },
  smScoreTitle: { fontSize: fontTokens.caption, lineHeight: 14 },
  smNeutralBadge: { borderColor: '#DCE7E0', backgroundColor: '#F8FAF9' },
  smRank: { width: 128, height: 128, borderRadius: 64 },
  smRankCompact: { width: 112, height: 112, borderRadius: 56 },
  smRankLabel: { fontSize: fontTokens.caption, lineHeight: 14 },
  smRankValue: { fontSize: fontTokens.display, lineHeight: 32 },
  card: {
    minWidth: 0,
    minHeight: 60,
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    ...theme.shadow.card,
    overflow: 'hidden',
  },
  scoreGroup: {
    minWidth: 0,
    minHeight: 108,
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scoreGroupWithoutRank: {
    minHeight: 64,
  },
  scoreCard: {
    minWidth: 0,
    minHeight: 64,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderRadius: theme.radius.md,
    ...theme.shadow.card,
  },
  rankCircle: {
      position: 'relative',
      width: 108,
      height: 108,
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderWidth: 4,
      borderColor: '#BBF7D0',
      borderRadius: 54,
      backgroundColor: palette.success,
      elevation: 10,
      ...platformShadow({ shadowColor: palette.success,
          shadowOpacity: 0.38,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 } })
  },
  rankCircleGlow: {
    position: 'absolute',
    width: 78,
    height: 78,
    right: -27,
    top: -25,
    borderRadius: 39,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  rankCircleLabel: {
    marginTop: 2,
    color: '#D1FAE5',
    fontSize: 8,
    lineHeight: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  rankCircleValue: {
    color: palette.white,
    fontSize: 23,
    lineHeight: 26,
    fontWeight: '900',
  },
  rankCircleCompact: {
      width: 88,
      height: 88,
      borderWidth: 4,
      borderRadius: 44,
      ...platformShadow({ shadowRadius: 15,
          shadowOffset: { width: 0, height: 7 } })
  },
  rankCircleGlowCompact: {
    width: 64,
    height: 64,
    right: -22,
    top: -21,
    borderRadius: 32,
  },
  rankCircleLabelCompact: {
    marginTop: 1,
    fontSize: 7,
    lineHeight: 8,
  },
  rankCircleValueCompact: {
    fontSize: 19,
    lineHeight: 21,
  },
  featuredCard: {
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: 64,
    paddingHorizontal: theme.spacing.md,
  },
  notchedCard: {
      minHeight: 72,
      borderWidth: 0,
      borderRadius: 0,
      ...platformShadow({ shadowOpacity: 0.08 })
  },
  leftNotchedCard: {
    paddingRight: 48,
  },
  rightNotchedCard: {
    paddingLeft: 48,
  },
  notchedIconContainer: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  notchedTitle: {
    fontSize: fontTokens.caption,
    lineHeight: 12,
  },
  notchedValue: {
    fontSize: fontTokens.heading,
    lineHeight: 21,
  },
  iconContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    zIndex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: 1,
    zIndex: 1,
  },
  featuredContent: {
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  scorePrimary: {
    minWidth: 0,
    flex: 1,
    gap: 1,
  },
  scoreTitle: {
    color: theme.colors.muted,
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.45,
  },
  scoreValue: {
    fontSize: fontTokens.heading,
    lineHeight: 22,
    fontWeight: '900',
  },
  badgeLabel: {
    color: theme.colors.muted,
    fontSize: 7,
    lineHeight: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.25,
  },
  changeBadge: {
    minWidth: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 5,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
  },
  positiveBadge: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  negativeBadge: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  changeValue: {
    fontSize: fontTokens.bodySmall,
    lineHeight: 15,
    fontWeight: '900',
  },
  positiveChange: {
    color: palette.success,
  },
  negativeChange: {
    color: palette.danger,
  },
  title: {
    color: theme.colors.muted,
    fontSize: fontTokens.caption,
    lineHeight: 12,
    fontWeight: '700',
  },
  featuredTitle: {
    fontSize: fontTokens.bodySmall,
    lineHeight: 18,
  },
  value: {
    color: theme.colors.text,
    fontSize: 17,
    lineHeight: 20,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  subtitle: {
    color: theme.colors.subtle,
    fontSize: fontTokens.bodySmall,
    lineHeight: 16,
    fontWeight: '600',
  },
  decorativeCircleLarge: {
    position: 'absolute',
    width: 70,
    height: 70,
    borderRadius: 35,
    right: -24,
    top: -34,
  },
  decorativeCircleSmall: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    right: 28,
    bottom: -10,
  },
});
