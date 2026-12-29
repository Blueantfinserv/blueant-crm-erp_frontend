import { fontTokens } from '../../../../theme/designTokens';
import { memo, useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { theme } from '../../../../theme/theme';
import { DashboardTaskFilter, TodayOverviewCard as TodayOverviewCardData } from '../types/dashboard';
import { RankingCircle, RankBlock, TodayOverviewCard } from './TodayOverviewCard';

type Props = {
  cards: readonly TodayOverviewCardData[];
  onOpenTaskFilter?: (filter: DashboardTaskFilter) => void;
  dashboardLayout?: boolean;
  onOpenCard?: (id: string) => void;
};

export const TodayOverviewSection = memo(function TodayOverviewSection({ cards, onOpenTaskFilter, onOpenCard, dashboardLayout = false }: Props) {
  const { width } = useWindowDimensions();
  const columns = useMemo<2 | 3 | 6>(() => {
    if (width >= 1200) return 6;
    if (width >= 768) return 3;
    return 2;
  }, [width]);
  const isMobile = width < 768;
  const scoreCard = cards.find((card) => card.scoreDetails);
  const standardCards = cards.filter((card) => !card.scoreDetails);

  if (dashboardLayout) {
    const desktop = width >= 1024;
    return (
      <View style={[styles.smSection, !desktop && styles.smSectionStack]}>
        <View style={[styles.smGrid, isMobile && styles.smGridPhone]}>
          {standardCards.map(card => (
            <View key={card.id} style={desktop ? styles.smMetricDesktop : isMobile ? styles.smMetricPhone : styles.smMetricCompact}>
              <TodayOverviewCard card={card} columns={2} dashboardLayout showRankCircle={false}
                onPress={onOpenCard ? () => onOpenCard(card.id) : () => onOpenTaskFilter?.(card.id === 'todays-meetings' ? 'Today' : card.id === 'pending-meetings' ? 'Overdue' : card.id === 'normal-pending-tasks' ? 'Pending' : card.id === 'task-to-do' ? 'Task To Do' : card.id === 'future-3-days' ? 'Future 3 Days' : 'All Task')} />
            </View>
          ))}
          {scoreCard?.scoreDetails ? (
            <View style={[styles.smRankSlot, !desktop && (isMobile ? styles.smRankPhone : styles.smRankCompact)]}>
              <RankBlock rank={scoreCard.scoreDetails.rank} compact={isMobile} />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text style={styles.title}>Today&apos;s Overview</Text>
      </View>

      {isMobile ? (
        <View style={styles.mobileOverview}>
          <View style={styles.mobileCardsGrid}>
            {standardCards.map((card, index) => (
              <TodayOverviewCard
                key={card.id}
                card={card}
                columns={2}
                notchPosition={(
                  ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
                )[index]}
                onPress={card.id === 'todays-meetings' ? () => onOpenTaskFilter?.('Today') : card.id === 'pending-meetings' ? () => onOpenTaskFilter?.('Pending') : undefined}
              />
            ))}
            {scoreCard?.scoreDetails ? (
              <View  style={[styles.mobileRankOverlay, { pointerEvents: "none" }]}>
                <RankingCircle rank={scoreCard.scoreDetails.rank} compact />
              </View>
            ) : null}
          </View>
          {scoreCard ? (
            <View style={styles.mobileScoreRow}>
              <TodayOverviewCard card={scoreCard} columns={2} showRankCircle={false} />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.grid}>
          {cards.map((card) => (
            <TodayOverviewCard key={card.id} card={card} columns={columns} onPress={card.id === 'todays-meetings' ? () => onOpenTaskFilter?.('Today') : card.id === 'pending-meetings' ? () => onOpenTaskFilter?.('Pending') : undefined} />
          ))}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  smSection: { flex: 1, minWidth: 0 },
  smSectionStack: { width: '100%', flexBasis: 'auto' },
  smGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 8 },
  smGridPhone: { gap: 6 },
  smMetricDesktop: { flexBasis: 0, flexGrow: 1, minWidth: 0 },
  smMetricCompact: { flexBasis: '45%', flexGrow: 1, minWidth: 0 },
  smMetricPhone: { flexBasis: '30%', flexGrow: 1, minWidth: 0 },
  smRankSlot: { flexBasis: 0, flexGrow: 2.1, minWidth: 0 },
  smRankCompact: { flexBasis: '45%', flexGrow: 1 },
  smRankPhone: { flexBasis: '100%', width: '100%', flexGrow: 0 },
  section: {
    width: '100%',
    gap: theme.spacing.sm,
  },
  heading: {
    gap: theme.spacing.xs,
  },
  title: {
    color: theme.colors.text,
    fontSize: fontTokens.bodyMedium,
    lineHeight: 18,
    fontWeight: '900',
    letterSpacing: -0.1,
  },
  grid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  mobileOverview: {
    width: '100%',
    gap: 12,
  },
  mobileCardsGrid: {
    position: 'relative',
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: 0,
  },
  mobileRankOverlay: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    zIndex: 20,
    transform: [{ translateX: -44 }, { translateY: -44 }],
  },
  mobileScoreRow: {
    width: '100%',
    flexDirection: 'row',
  },
});
