import { useEffect, useState } from 'react';
import { Text, useWindowDimensions } from 'react-native';
import { Surface } from '../../components/ui/Surface';
import { yearlyTrendCardStyles } from './yearlyTrendCardStyles';
import { Trend } from '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection';
import type { MonthlyTrend, TrendPoint } from '../../modules/salesManager/dashboard/meetingTrends';

export function AnnualHoverTrend({ title, icon, color, data, amount = false, unavailableMessage, warningMessage, loading = false, flatMissingPoints = true }: {
  title: string; icon: string; color: string; data: MonthlyTrend; amount?: boolean; unavailableMessage?: string;
  warningMessage?: string; loading?: boolean; flatMissingPoints?: boolean;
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
  const dateRange = active ? `01 ${active.label} - ${new Date(Number(activeYear), Number(activeMonth), 0).getDate()} ${active.label}, ${activeYear}` : '';
  const format = (value: number) => `${amount ? '\u20B9' : ''}${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const year = data.points[0]?.month.slice(0, 4);
  return <Surface preserveLayout style={[yearlyTrendCardStyles.card, yearlyTrendCardStyles.compactTrendCard]}>
    {warningMessage ? <Text accessibilityRole="alert" numberOfLines={2} style={yearlyTrendCardStyles.warning}>{warningMessage}</Text> : null}
    <Trend title={title} icon={icon} color={color} data={data} compact={width < 1200 && !mobile}
      stacked={mobile} dense={!mobile} animate showChartDetails showValues={false} showPointLabels={false} allowMissingPoints={!unavailableMessage} flatMissingPoints={unavailableMessage ? false : flatMissingPoints} emptyMessage={unavailableMessage ?? (loading ? 'Loading trend...' : undefined)} showYAxisValues={false} pointUnit="month" chartHeight={mobile ? 100 : 96} valueFontSize={10}
      titleSuffix={year ? <Text numberOfLines={1} style={yearlyTrendCardStyles.dateRange}>{`(01 Jan ${year} to 31 Dec ${year})`}</Text> : null}
      selectedPointMonth={selected?.month} hoveredPointMonth={hovered?.month ?? null}
      onSelectPoint={setSelected} onHoverPoint={setHovered} formatValue={format}
      tooltip={active ? {
        title: `${active.label} ${active.month.slice(0, 4)}`, dateRange,
        label: amount ? 'Amount' : title.startsWith('Client') ? 'Clients' : 'Meetings',
        value: active.count === null ? 'Unavailable' : format(active.count),
      } : null} />
  </Surface>;
}
