import { Surface } from '../../components/ui/Surface';
import { palette, fontTokens } from '../../theme/designTokens';
import { useMemo, useState } from 'react';
import { Picker } from '@react-native-picker/picker';
import { Icon } from 'react-native-paper';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from '../../components/ui/Button';
import { DatePickerField } from '../salesCoordinator/components/CoordinatorCalendars';
import { BUSINESS_CATEGORIES, businessDateKey, businessPeriodDates, summarizeNetBusiness, type BusinessEntry, type BusinessPeriod } from './businessGenerated';

const tones = [
  { ink: palette.primary, border: '#D6E5FF', background: '#F5F9FF', badge: '#E7F0FF' },
  { ink: '#8754F7', border: '#E9DFFF', background: '#FAF7FF', badge: '#F0E9FF' },
  { ink: '#F97316', border: '#FFE3CB', background: '#FFF9F3', badge: '#FFF0E2' },
  { ink: palette.success, border: '#CDF3DD', background: '#F4FCF7', badge: '#E3F7EB' },
];
const money = (amount: number) => `${amount < 0 ? '-' : ''}\u20B9${Math.abs(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export function BusinessGeneratedListScreen({ period, entries, onBack }: {
  period: BusinessPeriod; entries: BusinessEntry[]; onBack: () => void;
}) {
  const initial = businessPeriodDates(period);
  const today = businessDateKey(new Date());
  const [from, setFrom] = useState(initial[0] ?? today);
  const [to, setTo] = useState(today);
  const [custom, setCustom] = useState(false);
  const choosePeriod = (next: BusinessPeriod) => { setFrom(businessPeriodDates(next)[0] ?? today); setTo(today); setCustom(false); };
  const [businessType, setBusinessType] = useState<'all' | 'sip' | 'lumpsum'>('all');
  const invalid = from > to;
  const rows = useMemo(() => invalid ? [] : entries.filter(row => row.date >= from && row.date <= to
      && (businessType === 'all' || (businessType === 'sip' ? row.category === 'sip' || row.category === 'sipStop' : ['lumpsum', 'broker', 'redeem'].includes(row.category))))
    .sort((a, b) => b.date.localeCompare(a.date) || a.client.localeCompare(b.client)), [entries, from, to, invalid, businessType]);
  const total = summarizeNetBusiness(rows);
  const groups = useMemo(() => {
    const meetings = new Map<string, { id: string; client: string; date: string; meetingCode: string; entries: BusinessEntry[] }>();
    for (const row of rows) {
      const id = JSON.stringify([row.clientCode ?? row.client, row.meetingCode, row.date]);
      const group = meetings.get(id) ?? { id, client: row.client, date: row.date, meetingCode: row.meetingCode, entries: [] };
      group.entries.push(row);
      meetings.set(id, group);
    }
    return [...meetings.values()];
  }, [rows]);
  return <View style={styles.page}>
    <View style={styles.header}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Back to dashboard" onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && { backgroundColor: '#E6EEFF', transform: [{ scale: 0.96 }] }]}><Icon source="arrow-left" size={23} color="#172B50" /></Pressable>
      <View style={styles.headingIcon}><Text style={{ fontSize: 23, color: palette.primary, fontWeight: '800' }}>{'\u20B9'}</Text></View>
      <Text style={styles.title}>Business Generated</Text>
      <View style={styles.periods}>
        <View style={styles.typeDropdown}>
          <Icon source="filter-variant" size={18} color={palette.primary} />
          <Picker accessibilityLabel="Business type" selectedValue={businessType} onValueChange={value => setBusinessType(value as 'all' | 'sip' | 'lumpsum')} style={styles.typePicker}>
            <Picker.Item label="Select business type" value="all" enabled={false} />
            <Picker.Item label="SIP" value="sip" />
            <Picker.Item label="Lumpsum + Change of Broker" value="lumpsum" />
          </Picker>
        </View>
        <Pressable preserveLayout accessibilityRole="button" onPress={() => { setCustom(!custom); }} style={[styles.button, styles.customButton]}><Text style={styles.customText}>Custom Date Range</Text></Pressable>
      </View>
    </View>
    <Surface preserveLayout style={styles.panel}>
    {custom ?     <View style={styles.filters}>
      <DatePickerField label="From date" value={from} placeholder="Choose date" maxDate={today} onSelect={value => { setFrom(value); }} style={styles.date} />
      <DatePickerField label="To date" value={to} placeholder="Choose date" maxDate={today} onSelect={value => { setTo(value); }} style={styles.date} />
      <Pressable preserveLayout accessibilityRole="button" onPress={() => choosePeriod(period)} style={styles.button}><Text style={styles.back}>Reset</Text></Pressable>
    </View> : null}
    {invalid ? <Text accessibilityRole="alert" style={styles.error}>From date must be on or before To date.</Text> : null}
    <View style={styles.listHeading}><View style={styles.headingBar} /><View style={{ flex: 1 }}><Text style={styles.listTitle}>Business transactions</Text><Text style={styles.rangeText}>{from} to {to}</Text></View><View style={{ alignItems: 'flex-end', gap: 3 }}><Text style={styles.total}>{total.complete ? money(total.amount) : 'Amount unavailable'}</Text><Text style={styles.rangeText}>{groups.length} meetings / {rows.length} transactions</Text></View></View>
    <FlatList data={groups} keyExtractor={row => row.id} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }} initialNumToRender={20} maxToRenderPerBatch={20}
      ListEmptyComponent={<Text style={styles.hint}>No transactions in this date range.</Text>}
      renderItem={({ item, index = 0 }) => {
        const net = summarizeNetBusiness(item.entries);
        const tone = tones[index % tones.length];
        return <Surface preserveLayout style={[styles.card, { borderColor: tone.border, backgroundColor: tone.background }]}>
          <View style={[styles.numberBadge, { backgroundColor: tone.badge }]}><Text style={{ color: tone.ink, fontWeight: '800', fontSize: fontTokens.body }}>{index + 1}</Text></View>
          <View style={styles.clientCopy}>
            <Text style={styles.client}>{item.client}</Text>
            <Text selectable style={styles.code}>{item.meetingCode}</Text>
          <View style={styles.transactions}>{item.entries.map(entry => {
            const category = BUSINESS_CATEGORIES.find(category => category.key === entry.category);
            const deduction = entry.category === 'sipStop' || entry.category === 'redeem';
            return <View key={entry.id} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: category?.color ?? palette.muted }]} />
              <Text style={styles.transactionLabel}>{category?.label ?? entry.category}</Text>
              <Text style={[styles.amount, deduction && styles.error]}>{entry.amount === null ? 'Amount not provided' : money(entry.amount)}</Text>
            </View>;
          })}</View>
          </View>
          <View style={styles.netBox}>
            <Text style={[styles.dateBadge, { color: tone.ink, backgroundColor: tone.badge }]}>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
            <Text style={[styles.netValue, net.complete && net.amount < 0 && styles.error]}>{net.complete ? money(net.amount) : 'Unavailable'}<Text style={styles.netLabel}> net</Text></Text>
          </View>
        </Surface>;
      }} />
    </Surface>
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, margin: 12, gap: 18 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#F4F8FF', borderRadius: 26, borderWidth: 1, borderColor: '#D6E5FF' },
  backButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DFE6F2' },
  back: { color: '#172B50', fontSize: 23 },
  headingIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E5EEFF', alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 160, fontSize: fontTokens.headingLarge, fontWeight: '800', color: '#101C36' },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, padding: 4, borderRadius: 13, backgroundColor: palette.white },
  button: { minHeight: 36, paddingHorizontal: 13, justifyContent: 'center', borderRadius: 10, backgroundColor: '#F3F6FF', borderWidth: 1, borderColor: '#DCE5FF' },
  activeButton: { backgroundColor: palette.primary, borderColor: palette.primary },
  periodText: { fontSize: fontTokens.bodySmall, fontWeight: '800', color: palette.primary },
  activeText: { color: palette.white },
  customButton: { borderColor: '#0F9A93', backgroundColor: '#F3FCFA' },
  customText: { color: '#087E79', fontSize: fontTokens.bodySmall, fontWeight: '800' },
  panel: { flex: 1, minHeight: 0, borderRadius: 18, borderWidth: 1, borderTopWidth: 4, borderColor: '#DCE5F4', borderTopColor: palette.primary, backgroundColor: palette.white, overflow: 'hidden' },
  typeDropdown: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, maxWidth: '100%', paddingLeft: 10, backgroundColor: '#F3F6FF', borderWidth: 1, borderColor: '#DCE5FF', borderRadius: 10, overflow: 'hidden' },
  typePicker: { width: 250, maxWidth: '100%', minHeight: 38, color: palette.primary, fontSize: fontTokens.bodySmall, fontWeight: '700', backgroundColor: 'transparent', borderWidth: 0 },
  typeFilters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: '#E6ECF5' },
  typeButton: { minHeight: 34, paddingHorizontal: 12, paddingVertical: 7, justifyContent: 'center', borderRadius: 9, backgroundColor: '#F2F6FD' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, alignItems: 'flex-end', borderBottomWidth: 1, borderColor: palette.border },
  date: { flex: 1, minWidth: 140, maxWidth: 260 },
  listHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#F5F8FD', borderBottomWidth: 1, borderBottomColor: '#E0E8F3' },
  headingBar: { width: 4, height: 20, borderRadius: 2, backgroundColor: palette.primary },
  listTitle: { fontSize: fontTokens.body, fontWeight: '800', color: '#172B50' },
  rangeText: { fontSize: fontTokens.caption, color: '#71809A', marginTop: 3 },
  total: { fontSize: fontTokens.heading, fontWeight: '800', color: palette.success },
  card: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 13, padding: 12 },
  numberBadge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  clientCopy: { flex: 1, minWidth: 150 },
  client: { fontSize: fontTokens.body, fontWeight: '800', color: '#14213B' },
  code: { fontSize: 9, color: '#7A8AA4', marginTop: 3 },
  transactions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 5, marginTop: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  transactionLabel: { fontSize: fontTokens.caption, color: '#53637D', fontWeight: '500' },
  amount: { fontSize: fontTokens.small, fontWeight: '800', color: '#172B50' },
  netBox: { alignItems: 'flex-end', gap: 6, marginLeft: 'auto' },
  dateBadge: { fontSize: fontTokens.caption, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9 },
  netValue: { fontSize: 15, fontWeight: '800', color: '#172B50' },
  netLabel: { fontSize: fontTokens.caption, fontWeight: '500', color: '#71809A' },
  hint: { padding: 16, fontSize: fontTokens.bodySmall, color: palette.muted },
  error: { color: palette.danger },
});
