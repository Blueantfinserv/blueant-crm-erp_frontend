import { useEffect, useState } from 'react';
import { Text, useWindowDimensions } from 'react-native';
import { Surface } from '../../components/ui/Surface';
import { yearlyTrendCardStyles } from './yearlyTrendCardStyles';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import { formatWeeklyTrendLabel, type MonthlyTrend, type TrendPoint } from '../../modules/salesManager/dashboard/meetingTrends';

export function AnnualHoverTrend({ title, icon, color, data, amount = false, unavailableMessage, warningMessage, loading = false, flatMissingPoints = true, dropMissingPointsToBaseline = false, weekly = false }: {
  title: string; icon: string; color: string; data: MonthlyTrend; amount?: boolean; unavailableMessage?: string;
  warningMessage?: string; loading?: boolean; flatMissingPoints?: boolean; dropMissingPointsToBaseline?: boolean;
  weekly?: boolean;
}) {
  const width = useWindowDimensions().width;
  const mobile = width < 768;
  const [selected, setSelected] = useState<TrendPoint | null>(null);
  const [hovered, setHovered] = useState<TrendPoint | null>(null);
  const signature = data.points.map(point => `${point.month}:${point.count}`).join('|');
  useEffect(() => { setSelected(null); setHovered(null); }, [signature]);
  const active = hovered ?? selected;
  const activeYear = active?.month.slice(0, 4);
  const activeMonth = active?.month.slice(5, 7);
  const displayDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'});
  const dateRange = active ? weekly && active.startDate && active.endDate
    ? `${displayDate(active.startDate)} - ${displayDate(active.endDate)}`
    : `01 ${active.label} - ${new Date(Number(activeYear), Number(activeMonth), 0).getDate()} ${active.label}, ${activeYear}` : '';
  const format = (value: number) => {
    const absolute = Math.abs(value);
    if (amount && absolute >= 10_000_000) return `\u20B9${(value / 10_000_000).toFixed(2)}Cr`;
    if (amount && absolute >= 100_000) return `\u20B9${(value / 100_000).toFixed(2)}L`;
    return `${amount ? '\u20B9' : ''}${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  };
  return <Surface preserveLayout style={[yearlyTrendCardStyles.card, yearlyTrendCardStyles.compactTrendCard]}>
    {warningMessage ? <Text accessibilityRole="alert" numberOfLines={2} style={yearlyTrendCardStyles.warning}>{warningMessage}</Text> : null}
    <Trend title={title} icon={icon} color={color} data={data} compact={width < 1200 && !mobile}
      stacked={mobile} dense={!mobile} animate showChartDetails showValues={false} showPointLabels={false} allowMissingPoints={!unavailableMessage} flatMissingPoints={unavailableMessage ? false : flatMissingPoints} dropMissingPointsToBaseline={dropMissingPointsToBaseline} emptyMessage={unavailableMessage ?? (loading ? 'Loading trend...' : warningMessage ? amount ? 'Amounts are unavailable in the analytics response.' : 'Trend data is unavailable in the analytics response.' : undefined)} showYAxisValues={false} pointUnit={weekly ? 'week' : 'month'} monthStartMarkersOnly={weekly} chartHeight={mobile ? 100 : 96} headerMinHeight={32} alignZeroBaseline valueFontSize={10}
      titleSuffix={data.points.length ? <Text numberOfLines={1} style={yearlyTrendCardStyles.dateRange}>Jan-Dec</Text> : null}
      selectedPointMonth={selected?.month} hoveredPointMonth={hovered?.month ?? null}
      onSelectPoint={setSelected} onHoverPoint={setHovered} formatValue={format}
      tooltip={active ? {
        title: weekly ? formatWeeklyTrendLabel(active.startDate ?? active.month) : `${active.label} ${active.month.slice(0, 4)}`, dateRange,
        label: amount ? 'Amount' : title.startsWith('Client') ? 'Clients' : 'Meetings',
        value: active.count === null ? 'Unavailable' : format(active.count),
      } : null} />
  </Surface>;
}
