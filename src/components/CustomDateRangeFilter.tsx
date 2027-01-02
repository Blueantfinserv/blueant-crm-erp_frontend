import { palette, fontTokens } from '../theme/designTokens';
import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from './ui/Button';
import { Icon } from 'react-native-paper';
import { InlineCalendar } from '../screens/salesCoordinator/components/CoordinatorCalendars';

export type CustomDateRange = { from: string; to: string };
// Extracted from DashboardListScreen: reuse the existing range calendar and actions.
export function CustomDateRangeFilter({ value, onChange, compact = false, dark = false, renderTrigger }: { compact?: boolean; dark?: boolean; value: CustomDateRange | null; onChange: (range: CustomDateRange | null) => void; renderTrigger?: (open: () => void) => ReactNode }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [draftRange, setDraftRange] = useState<CustomDateRange>({ from: '', to: '' });
  const [dateTarget, setDateTarget] = useState<'from' | 'to'>('from');
  const openCalendar = () => { setDraftRange(value ?? { from: '', to: '' }); setDateTarget('from'); setCalendarOpen(true); };
  return <>
    {renderTrigger ? renderTrigger(openCalendar) : <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={value ? `Custom Date Range: ${value.from} to ${value.to}` : 'Choose custom date range'} accessibilityState={{ selected: Boolean(value) }}
      onPress={openCalendar}
      style={[styles.periodButton, { minHeight: 36, backgroundColor: value ? palette.teal : '#F0FDFA', borderColor: palette.teal, maxWidth: '100%', flexShrink: 1 }, compact && { minWidth: 0, flex: 1, flexBasis: 0, paddingHorizontal: 2, paddingVertical: 6 }]}>
      <Icon source="calendar-month-outline" size={16} color={value ? palette.white : palette.teal} />
      <Text numberOfLines={1} style={[styles.periodText, { flexShrink: 1, color: value ? palette.white : palette.teal }, compact && { fontSize: 8, lineHeight: 10 }]}>{compact ? 'Custom' : value ? `${value.from} to ${value.to}` : 'Custom Date Range'}</Text>
    </Pressable>}
      <Modal transparent visible={calendarOpen} animationType="fade" onRequestClose={() => setCalendarOpen(false)}>
        <Pressable preserveLayout style={styles.rangeBackdrop} onPress={() => setCalendarOpen(false)}>
          <Pressable preserveLayout nativeID={dark ? 'blueant-pc-calendar-modal' : undefined} style={[styles.rangeCard, dark && styles.rangeCardDark]} onPress={(event) => event.stopPropagation()}>
            <ScrollView>
              <Text style={[styles.rangeTitle, dark && styles.rangeTitleDark]}>Custom Date Range</Text>
              <View style={styles.rangeFields}>
                {(['from', 'to'] as const).map((target) => (
                  <Pressable preserveLayout key={target} accessibilityRole="button" onPress={() => setDateTarget(target)}
                    style={[styles.rangeField, dark && styles.rangeFieldDark, dateTarget === target && (dark ? styles.rangeFieldActiveDark : styles.rangeFieldActive)]}>
                    <Text style={[styles.periodText, dark && styles.periodTextDark]}>{target === 'from' ? 'From date' : 'To date'}</Text>
                    <Text style={dark && styles.periodTextDark}>{draftRange[target] || 'Choose date'}</Text>
                  </Pressable>
                ))}
              </View>
              <InlineCalendar dark={dark} key={dateTarget} value={draftRange[dateTarget]} onSelect={(value) => {
                setDraftRange((current) => ({ ...current, [dateTarget]: value }));
                if (dateTarget === 'from') setDateTarget('to');
              }} />
              {draftRange.from && draftRange.to && draftRange.from > draftRange.to
                ? <Text style={styles.rangeError}>To date must be on or after From date.</Text> : null}
              <View style={styles.rangeActions}>
                <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Clear custom date range"
                  onPress={() => {
                    onChange(null);
                    setDraftRange({ from: '', to: '' });
                    setDateTarget('from');
                    setCalendarOpen(false);
                  }} style={[styles.periodButton, dark && styles.periodButtonDark]}>
                  <Text style={[styles.periodTextDark, !dark && { color: '#B91C1C' }, { fontWeight: '700' }]}>Clear</Text>
                </Pressable>
                <Pressable preserveLayout accessibilityRole="button" onPress={() => setCalendarOpen(false)} style={[styles.periodButton, dark && styles.periodButtonDark]}>
                  <Text style={dark && styles.periodTextDark}>Cancel</Text>
                </Pressable>
                <Pressable preserveLayout accessibilityRole="button" disabled={!draftRange.from || !draftRange.to || draftRange.from > draftRange.to}
                  onPress={() => { onChange(draftRange); setCalendarOpen(false); }}
                  style={[styles.rangeApply, (!draftRange.from || !draftRange.to || draftRange.from > draftRange.to) && { opacity: 0.4 }]}>
                  <Text style={styles.rangeApplyText}>Apply</Text>
                </Pressable>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
  </>;
}
const styles = StyleSheet.create({
  rangeBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: 'rgba(15,23,42,0.4)' },
  rangeCard: { width: '100%', maxWidth: 390, maxHeight: '90%', padding: 20, borderRadius: 18, backgroundColor: palette.white },
  rangeCardDark: { backgroundColor: '#0D1B2E', borderWidth: 1, borderColor: '#355275' },
  rangeTitle: { fontSize: fontTokens.heading, fontWeight: '800', color: palette.text, marginBottom: 16 },
  rangeTitleDark: { color: palette.white },
  rangeFields: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  rangeField: { flex: 1, gap: 6, padding: 10, borderWidth: 1, borderColor: palette.borderStrong, borderRadius: 10 },
  rangeFieldDark: { borderColor: '#355275', backgroundColor: '#10233D' },
  rangeFieldActive: { borderColor: palette.teal, backgroundColor: '#F0FDFA' },
  rangeFieldActiveDark: { borderColor: '#3BC5B4', backgroundColor: '#18365F' },
  rangeError: { color: '#B91C1C', marginTop: 10 },
  rangeActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 },
  rangeApply: { paddingVertical: 10, paddingHorizontal: 24, borderRadius: 8, backgroundColor: palette.teal },
  rangeApplyText: { color: palette.white, fontWeight: '700' },
  periodButton: { paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#DCE5F1', borderRadius: 9 },
  periodButtonDark: { borderColor: '#355275', backgroundColor: '#10233D' },
  periodText: { fontSize: fontTokens.small, lineHeight: 15, fontWeight: '800', color: '#475569' },
  periodTextDark: { color: palette.white },
});
