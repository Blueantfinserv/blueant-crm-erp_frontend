import { palette } from '../../../theme/designTokens';
import { useEffect,useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { styles,verificationStyles } from '../../salesCoordinatorStyles';
import { calendarDate } from '../coordinatorUtils';

export function InlineCalendar({ value, onSelect, dark = false }: { value: string; onSelect: (value: string) => void; dark?: boolean }) {
  const initial = value ? new Date(`${value}T00:00:00`) : new Date();
  const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const days = Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, index) => index + 1);
  const empty = Array.from({ length: (month.getDay() + 6) % 7 });
  const iso = (day: number) => `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const arrowColor = dark ? palette.white : '#3156C8';
  return <View style={[styles.inlineCalendar, dark && styles.inlineCalendarDark]}><View style={styles.calendarHeader}><Pressable preserveLayout onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><Icon source="chevron-left" size={18} color={arrowColor} /></Pressable><Text style={[styles.calendarMonth, dark && styles.calendarMonthDark]}>{month.toLocaleString('en-US', { month: 'long', year: 'numeric' })}</Text><Pressable preserveLayout onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><Icon source="chevron-right" size={18} color={arrowColor} /></Pressable></View><View style={styles.calendarGrid}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <Text key={`${day}${index}`} style={[styles.calendarWeekday, dark && styles.calendarWeekdayDark]}>{day}</Text>)}{empty.map((_, index) => <View key={`empty${index}`} style={styles.calendarDay} />)}{days.map((day) => <Pressable preserveLayout key={day} onPress={() => onSelect(iso(day))} style={[styles.calendarDay, value === iso(day) && styles.calendarDaySelected]}><Text style={[styles.calendarDayText, dark && styles.calendarDayTextDark, value === iso(day) && styles.calendarDayTextSelected]}>{day}</Text></Pressable>)}</View></View>;
}

export function CompactAssignmentCalendar({ visible, value, maxDate, onDismiss, onSelect, dark = false }: { visible: boolean; value: string; maxDate?: string; onDismiss: () => void; onSelect: (value: string) => void; dark?: boolean }) {
  const selected = value ? new Date(`${value}T12:00:00`) : new Date();
  const [cursor, setCursor] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));
  useEffect(() => { if (visible) { const next = value ? new Date(`${value}T12:00:00`) : new Date(); setCursor(new Date(next.getFullYear(), next.getMonth(), 1)); } }, [value, visible]);
  const firstDay = (new Date(cursor.getFullYear(), cursor.getMonth(), 1).getDay() + 6) % 7;
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: firstDay + days }, (_, index) => index < firstDay ? null : index - firstDay + 1);
  const iconColor = dark ? palette.white : '#3156C8';
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onDismiss}><View style={styles.dateBackdrop}><View nativeID={dark ? 'blueant-pc-calendar-modal' : undefined} style={[styles.datePopover, dark && styles.datePopoverDark]}>
    <View style={styles.datePopoverHeader}>
      <Pressable preserveLayout onPress={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} style={[styles.dateNav, dark && styles.dateNavDark]}><Icon source="chevron-left" size={19} color={iconColor} /></Pressable>
      <Text style={[styles.datePopoverTitle, dark && styles.datePopoverTitleDark]}>{cursor.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</Text>
      <View style={styles.datePopoverActions}><Pressable preserveLayout onPress={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} style={[styles.dateNav, dark && styles.dateNavDark]}><Icon source="chevron-right" size={19} color={iconColor} /></Pressable><Pressable preserveLayout accessibilityLabel="Close calendar" onPress={onDismiss} style={[styles.dateClose, dark && styles.dateCloseDark]}><Icon source="close" size={17} color={dark ? palette.white : palette.muted} /></Pressable></View>
    </View>
    <View style={styles.dateWeekRow}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <Text key={day} style={[styles.dateWeekday, dark && styles.dateWeekdayDark]}>{day}</Text>)}</View>
    <View style={styles.dateGrid}>{cells.map((day, index) => {
      if (day === null) return <View key={`blank-${index}`} style={styles.dateCell} />;
      const date = calendarDate(new Date(cursor.getFullYear(), cursor.getMonth(), day));
      const disabled = Boolean(maxDate && date > maxDate);
      return <Pressable preserveLayout key={day} disabled={disabled} onPress={() => { onSelect(date); onDismiss(); }} style={({ pressed }) => [styles.dateCell, value === date && styles.dateCellSelected, disabled && (dark ? styles.dateCellDisabledDark : styles.dateCellDisabled), pressed && !disabled && styles.pressed]}><Text style={[styles.dateCellText, dark && styles.dateCellTextDark, value === date && styles.dateCellTextSelected, disabled && (dark ? styles.dateCellTextDisabledDark : styles.dateCellTextDisabled)]}>{day}</Text></Pressable>;
    })}</View>
  </View></View></Modal>;
}

export function DatePickerField({ label, value, placeholder, maxDate, onSelect, style, tone, controlStyle, dark = false }: { label: string; value: string; placeholder: string; maxDate?: string; onSelect: (value: string) => void; style?: object; tone?: object; controlStyle?: object; dark?: boolean }) {
  const [visible, setVisible] = useState(false);
  return <View style={[styles.field, tone, style]}><Text style={[styles.fieldLabel, dark && styles.pcDarkText]}>{label}</Text><Pressable preserveLayout onPress={() => setVisible(true)} style={[styles.assignDatePicker, verificationStyles.control, controlStyle, dark && styles.assignDatePickerDark]}><Icon source="calendar-month-outline" size={18} color={dark ? palette.white : '#3156C8'} /><Text style={[styles.assignDatePickerText, dark && styles.assignDatePickerTextDark]}>{value || placeholder}</Text><Icon source="chevron-down" size={18} color={dark ? palette.white : palette.muted} /></Pressable><CompactAssignmentCalendar visible={visible} value={value} maxDate={maxDate} onDismiss={() => setVisible(false)} onSelect={onSelect} dark={dark} /></View>;
}
