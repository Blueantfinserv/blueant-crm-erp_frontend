import { fontTokens } from '../theme/designTokens';
import { Surface } from './ui/Surface';
import { DropdownTrigger, DropdownOption } from './ui/DropdownControls';
import { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button as Pressable } from './ui/Button';
import { Icon } from 'react-native-paper';
import type { SalesHierarchyMember } from '../api/meeting';

export function SalesManagerFilter({ members, value, onChange, allLabel = 'All Sales Managers', memberLabel = 'Sales Manager' }: { memberLabel?: string; allLabel?: string; members: SalesHierarchyMember[]; value: string; onChange: (value: string) => void }) {
  const anchor = useRef<View>(null);
  const { width, height } = useWindowDimensions();
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const selected = members.find(member => String(member.employeeId) === value);
  const options = [{ id: '', label: allLabel }, ...members.map(member => ({ id: String(member.employeeId), label: member.employeeName || member.employeeCode || String(member.employeeId) }))];
  const close = () => setPosition(null);
  const open = () => anchor.current?.measureInWindow((x, y, w, h) => {
    const popupWidth = Math.min(Math.max(w, 250), width - 24);
    setPosition({ top: Math.max(12, Math.min(y + h + 6, height - 330)), left: Math.max(12, Math.min(x, width - popupWidth - 12)), width: popupWidth });
  });
  return <View ref={anchor} collapsable={false} style={styles.anchor}>
    <DropdownTrigger preserveLayout accessibilityRole="button" accessibilityLabel={`Filter by ${memberLabel.toLowerCase()}`} accessibilityState={{ expanded: !!position }} onPress={open} style={[styles.trigger, !!value && styles.activeTrigger]}>
      <Icon source="account-filter-outline" size={18} color="#15944A" /><Text numberOfLines={1} style={styles.label}>{selected?.employeeName || selected?.employeeCode || allLabel}</Text><Icon source={position ? 'chevron-up' : 'chevron-down'} size={19} color="#58718D" />
    </DropdownTrigger>
    <Modal transparent visible={!!position} animationType="none" onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Close ${memberLabel.toLowerCase()} filter`} style={StyleSheet.absoluteFill} onPress={close} />
        {position ? <Surface preserveLayout accessibilityViewIsModal style={[styles.menu, position, { maxHeight: Math.min(310, height - 24) }]}>
          <Text style={styles.heading}>{memberLabel}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.options}>
            {options.map(option => <DropdownOption preserveLayout key={option.id} accessibilityRole="button" accessibilityState={{ selected: option.id === value }} onPress={() => { onChange(option.id); close(); }} style={[styles.option, option.id === value && styles.selected]}>
              <Text style={[styles.optionText, option.id === value && styles.selectedText]}>{option.label}</Text>{option.id === value ? <Icon source="check" size={18} color="#15944A" /> : null}
            </DropdownOption>)}
            {!members.length ? <Text style={styles.empty}>{memberLabel === 'Sales Manager' ? 'No sales managers found' : 'No mapped RM / SC found'}</Text> : null}
          </ScrollView>
        </Surface> : null}
      </View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  anchor: { width: '100%' }, overlay: { flex: 1 },
  trigger: { height: 34, paddingHorizontal: 10, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#FFF', borderRadius: 10, borderWidth: 1, borderColor: '#D8E3F2' }, activeTrigger: { borderColor: '#86D5A4', backgroundColor: '#F4FCF7' },
  label: { flex: 1, color: '#203654', fontSize: fontTokens.body, fontWeight: '600' },
  menu: { position: 'absolute', padding: 8, borderWidth: 1, borderColor: '#DDE8E1', borderRadius: 14, backgroundColor: '#FFF', boxShadow: '0 8px 30px rgba(20,45,35,0.16)' },
  heading: { paddingHorizontal: 8, paddingVertical: 6, color: '#65788C', fontSize: fontTokens.small, fontWeight: '700' },
  options: { flexShrink: 1 },
  option: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 10, borderRadius: 8, marginBottom: 2 }, selected: { backgroundColor: '#EAF8EF' },
  optionText: { flex: 1, fontSize: fontTokens.body, color: '#34465B' }, selectedText: { color: '#128341', fontWeight: '700' }, empty: { padding: 14, fontSize: fontTokens.body, color: '#71849A' },
});
