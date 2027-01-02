import { palette, fontTokens } from '../../../theme/designTokens';
import { VerificationDropdown } from '../../../components/VerificationDropdown';
import { EmployeeCodeDropdown } from './EmployeeCodeDropdown';
import { createElement, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Input as TextInput } from '../../../components/ui/Input';
import { SearchField } from '../../../components/ui/SearchField';
import { Icon } from 'react-native-paper';
import { useAppTheme } from '../../../theme/ThemeProvider';
import type { LeadResponse } from '../../../types/lead';
import { styles } from '../../salesCoordinatorStyles';
import { SALES_PERSON_CODES } from '../coordinatorConstants';
import { leadCardTone } from '../coordinatorFilters';
import { emptyAssignForm } from '../coordinatorForms';
import type { AssignedDateRange } from '../coordinatorTypes';
import { matchesCoordinatorAssignment,leadRole,show } from '../coordinatorUtils';
import { CompactAssignmentCalendar,InlineCalendar } from './CoordinatorCalendars';
import { State } from './CoordinatorControls';
import { installAssignmentPasteGuard } from '../assignmentManualEntry';

export function AssignLeadForm({ compact, form, setForm, assigning, message, salesPersonNamesByCode, onSubmit }: { compact: boolean; form: ReturnType<typeof emptyAssignForm>; setForm: (updater: (current: ReturnType<typeof emptyAssignForm>) => ReturnType<typeof emptyAssignForm>) => void; assigning: boolean; message: { type: 'success' | 'error'; text: string } | null; salesPersonNamesByCode: ReadonlyMap<string, string>; onSubmit: () => void }) {
  const entryRoot = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !entryRoot.current) return;
    return installAssignmentPasteGuard(entryRoot.current as unknown as HTMLElement);
  }, []);
  const { isDark } = useAppTheme();
  const desktop = useWindowDimensions().width >= 1024;
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const compactControl = { height: 32, paddingVertical: 0, backgroundColor: '#F7FAFF', borderColor: '#DCE5F4', borderRadius: 8 };
  const columnStyle = compact ? styles.assignFieldCompact : { width: desktop ? '23%' as const : '47%' as const, minWidth: 0, flexGrow: 1 };
  const buttonColor = palette.white;
  const fields = [['clientName', 'Client Name', 'e.g. Dr. Rajesh Kumar'], ['mobileNumber', 'Mobile Number', '10-digit mobile number'], ['location', 'Location', 'City or area'], ['clinicAddress', 'Clinic Address', 'Complete clinic address'], ['speciality', 'Speciality', 'e.g. Cardiologist'], ['bestTimeForMeeting', 'Best Time to Meet', 'Select best time'], ['salesPersonEmployeeCode', 'Employee Code', 'e.g. EMP000011']] as const;
  return <View ref={entryRoot} nativeID="pc-assign-lead" style={[styles.assignWrap, compact && { padding: 12, gap: 10 }]}>
    {compact && Platform.OS === 'web' ? createElement('style', null, '#pc-assign-lead select { border: 0; outline: none; background-color: transparent; padding: 0 9px; font-size: 11px; height: 32px; width: 100%; } #pc-assign-lead input:focus-visible { outline: none; } #pc-assign-lead select:focus-visible { outline: 2px solid #818CF8; outline-offset: -2px; border-radius: 7px; }') : null}
    <View style={[styles.assignIntro, compact && { padding: 8, gap: 8, borderBottomWidth: 0, borderWidth: 1, borderColor: '#DDE6FA', borderRadius: 10, backgroundColor: '#F1F5FF' }, isDark && styles.assignIntroDark, isDark && styles.pcDarkSurface]}><View style={[styles.assignIntroIcon, isDark && styles.assignIntroIconDark, compact && { width: 30, height: 30 }]}><Icon source="account-arrow-right-outline" size={24} color={isDark ? palette.white : '#3156C8'} /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={[styles.assignIntroTitle, compact && { fontSize: fontTokens.bodyMedium, color: '#28447F' }, isDark && styles.pcDarkText]}>Lead information</Text>{!compact ? <Text style={[styles.assignIntroText, isDark && styles.pcDarkText]}>Enter the client details, meeting preference, assignment date and employee code.</Text> : null}</View></View>
    <View style={[styles.assignGrid, { alignItems: 'flex-start' }, compact && { gap: 6 }]}>
      {fields.map(([key, label, placeholder]) => <View key={key} style={[styles.assignField, columnStyle, key === 'salesPersonEmployeeCode' && { zIndex: 5 }]}>
        <Text style={[styles.assignLabel, compact && { color: '#526685', fontSize: fontTokens.caption, fontWeight: '700' }, isDark && styles.pcDarkText]}>{label}</Text>
        {key === 'salesPersonEmployeeCode'
          ? <EmployeeCodeDropdown compact={compact} disabled={assigning} value={form.salesPersonEmployeeCode}
              options={SALES_PERSON_CODES.map(code => ({ value: code, label: `${code}${salesPersonNamesByCode.get(code) ? ` - ${salesPersonNamesByCode.get(code)}` : ''}` }))}
              onChange={code => setForm(current => ({ ...current, salesPersonEmployeeCode: code }))} />
          : key === 'bestTimeForMeeting'
            ? <EmployeeCodeDropdown compact={compact} disabled={assigning} label="Best Time to Meet" placeholder="Select best time" searchable={false} value={form.bestTimeForMeeting}
                options={[{ label: '9:00 AM - 12:00 PM', value: 'NINE_TO_TWELVE' }, { label: '12:00 PM - 3:00 PM', value: 'TWELVE_TO_THREE' }, { label: '3:00 PM - 6:00 PM', value: 'THREE_TO_SIX' }, { label: '6:00 PM - 9:00 PM', value: 'SIX_TO_NINE' }]}
                onChange={bestTimeForMeeting => setForm(current => ({ ...current, bestTimeForMeeting }))} />
            : <TextInput preserveLayout nativeID={`pc-assignment-entry-${key}`} contextMenuHidden={Platform.OS !== 'web'} autoComplete="off" importantForAutofill="no" accessibilityHint="Type this field manually. Pasting is disabled." onFocus={() => setFocusedField(key)} onBlur={() => setFocusedField(null)} value={form[key]} onChangeText={(text) => setForm((current) => ({ ...current, [key]: key === 'mobileNumber' ? text.replace(/\D/g, '').slice(0, 10) : text }))} placeholder={placeholder} placeholderTextColor={isDark ? palette.white : '#A1A9B7'} autoCapitalize="sentences" keyboardType={key === 'mobileNumber' ? 'phone-pad' : 'default'} style={[styles.assignInput, compact && compactControl, compact && focusedField === key && { borderColor: '#818CF8', backgroundColor: palette.white }, isDark && styles.pcDarkInput]} />}
      </View>)}
      <View style={[styles.assignField, columnStyle]}><Text style={[styles.assignLabel, compact && { color: '#526685', fontSize: fontTokens.caption, fontWeight: '700' }, isDark && styles.pcDarkText]}>Assigned Date</Text><Pressable preserveLayout onPress={() => setDatePickerVisible(true)} style={[styles.assignDatePicker, compact && compactControl, isDark && styles.assignDatePickerDark]}><Icon source="calendar-month-outline" size={18} color={isDark ? palette.white : '#3156C8'} /><Text style={[styles.assignDatePickerText, isDark && styles.pcDarkText]}>{form.assignedAt || 'Choose assigned date'}</Text><Icon source="chevron-down" size={18} color={isDark ? palette.white : palette.muted} /></Pressable></View>
      <View style={[styles.assignActionField, { width: '100%', minWidth: 0, flexGrow: 0, alignItems: 'flex-end' }]}><Pressable preserveLayout disabled={assigning} onPress={onSubmit} style={({ pressed }) => [styles.assignButton, !compact && { width: 220 }, compact && { minWidth: 0, width: '100%', height: 34, backgroundColor: palette.violet, borderRadius: 9, marginTop: 3 }, assigning && styles.disabled, pressed && styles.pressed]}>{assigning ? <ActivityIndicator size="small" color={buttonColor} /> : <Icon source="account-check-outline" size={18} color={buttonColor} />}<Text style={[styles.assignButtonText, isDark && styles.pcDarkText]}>{assigning ? 'Assigning...' : 'Assign Lead'}</Text></Pressable></View>
    </View>
    {message ? <View style={[styles.assignFeedback, message.type === 'success' ? styles.assignSuccess : styles.assignError]}><Icon source={message.type === 'success' ? 'check-circle-outline' : 'alert-circle-outline'} size={16} color={isDark ? palette.white : message.type === 'success' ? '#15803D' : '#B91C1C'} /><Text style={[styles.assignFeedbackText, message.type === 'error' && styles.assignErrorText, isDark && styles.pcDarkText]}>{message.text}</Text></View> : null}
    <CompactAssignmentCalendar visible={datePickerVisible} value={form.assignedAt} onDismiss={() => setDatePickerVisible(false)} onSelect={(assignedAt) => setForm((current) => ({ ...current, assignedAt }))} />
  </View>;
}

export function HeaderLeadFilters({ leads, coordinatorFilter, setCoordinatorFilter, salesPersonFilter, setSalesPersonFilter, dateRange, setDateRange, search, setSearch }: { leads: LeadResponse[]; coordinatorFilter: string; setCoordinatorFilter: (value: string) => void; salesPersonFilter: string; setSalesPersonFilter: (value: string) => void; dateRange: AssignedDateRange; setDateRange: (value: AssignedDateRange) => void; search: string; setSearch: (value: string) => void }) {
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const compact = useWindowDimensions().width < 760;
  const { isDark } = useAppTheme();
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [draftDateRange, setDraftDateRange] = useState<AssignedDateRange>(dateRange);
  const [dateTarget, setDateTarget] = useState<'from' | 'to' | null>(null);
  const coordinators = [...new Set(leads.map((lead) => lead.assignedByEmployeeName)
    .filter((name) => Boolean(name) && name?.trim().replace(/\s+/g, ' ').toLowerCase() !== 'paulmi sen'))] as string[];
  const salesPeople = [...new Set(leads
    .filter((lead) => matchesCoordinatorAssignment(coordinatorFilter, lead))
    .map((lead) => lead.assignedEmployeeName)
    .filter(Boolean))] as string[];
  const rangeLabel = dateRange.from || dateRange.to ? `${dateRange.from || '...'} to ${dateRange.to || '...'}` : 'All assigned dates';
  const openDateRange = () => { setDraftDateRange(dateRange); setDateTarget(null); setDatePickerVisible(true); };
  return <>
    <View style={[styles.headerLeadFilters, compact && styles.headerLeadFiltersCompact]}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search lead name or number" placeholderTextColor="#FFFFFF" inputStyle={[styles.headerSearch, styles.headerLeadSearch, compact && styles.headerSearchCompact, compact && assignedMobile.inlineSearch]} />
      {compact ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Toggle assigned lead filters" accessibilityState={{ expanded: filtersExpanded }} onPress={() => setFiltersExpanded(value => !value)} style={[assignedMobile.filterToggle, isDark && assignedMobile.filterToggleDark]}><Icon source="filter-variant" size={16} color={isDark ? palette.white : '#4338CA'} /><Text style={[assignedMobile.filterLabel, isDark && styles.pcDarkText]}>Filters{[Boolean(dateRange.from || dateRange.to), Boolean(coordinatorFilter), Boolean(salesPersonFilter)].filter(Boolean).length ? ` (${[Boolean(dateRange.from || dateRange.to), Boolean(coordinatorFilter), Boolean(salesPersonFilter)].filter(Boolean).length})` : ''}</Text><Icon source={filtersExpanded ? 'chevron-up' : 'chevron-down'} size={17} color={isDark ? palette.white : '#4338CA'} /></Pressable> : null}
      {compact && filtersExpanded ? <View style={assignedMobile.filtersRow}>
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Assigned date filter: ${rangeLabel}`} onPress={openDateRange} style={[assignedMobile.dateFilter, isDark && assignedMobile.dateFilterDark]}><Icon source="calendar-month-outline" size={14} color={isDark ? palette.white : '#6366F1'} /><Text numberOfLines={1} style={[assignedMobile.dateFilterText, isDark && styles.pcDarkText]}>{dateRange.from || dateRange.to ? 'Dates set' : 'Date'}</Text><Icon source="chevron-down" size={13} color={isDark ? palette.white : '#6366F1'} /></Pressable>
        <View style={assignedMobile.filterCell}><VerificationDropdown dark={isDark} label="Filter by coordinator" value={coordinatorFilter} onChange={(value) => { setCoordinatorFilter(value); setSalesPersonFilter(''); }} options={[{ label: 'Coord.', value: '' }, ...coordinators.map(name => ({ label: name, value: name }))]} /></View>
        <View style={assignedMobile.filterCell}><VerificationDropdown dark={isDark} label="Filter by salesperson" disabled={!coordinatorFilter} value={salesPersonFilter} onChange={setSalesPersonFilter} options={[{ label: 'Sales', value: '' }, ...salesPeople.map(name => ({ label: name, value: name }))]} /></View>
      </View> : null}
      {!compact ? <>
      <View style={[styles.headerLeadFilter, compact && styles.headerLeadFilterCompact]}><Pressable preserveLayout onPress={openDateRange} style={[styles.headerLeadDatePicker, isDark && styles.headerLeadDatePickerDark, compact && styles.headerLeadPickerCompact]}><Icon source="calendar-month-outline" size={13} color="#FFFFFF" /><Text numberOfLines={1} style={[styles.headerLeadDateText, isDark && styles.pcDarkText]}>{rangeLabel}</Text>{dateRange.from || dateRange.to ? <Pressable preserveLayout accessibilityLabel="Clear assigned date range" hitSlop={8} onPress={() => setDateRange({ from: '', to: '' })}><Icon source="close-circle" size={13} color="#FFFFFF" /></Pressable> : <Icon source="chevron-down" size={13} color="#FFFFFF" />}</Pressable></View>
      <View style={[styles.headerLeadFilter, compact && styles.headerLeadFilterCompact]}><Icon source="account-tie-outline" size={13} color="#FFFFFF" /><View style={[styles.headerLeadPicker, isDark && styles.headerLeadPickerDark, { borderWidth: 0 }]}><VerificationDropdown dark={isDark} compact dense label="Filter by coordinator" value={coordinatorFilter} onChange={(value) => { setCoordinatorFilter(value); setSalesPersonFilter(''); }} options={[{ label: 'All Coordinators', value: '' }, ...coordinators.map(name => ({ label: name, value: name }))]} /></View></View>
      <View style={[styles.headerLeadFilter, compact && styles.headerLeadFilterCompact, !coordinatorFilter && styles.headerLeadPickerDisabled, isDark && !coordinatorFilter && styles.headerLeadPickerDisabledDark]}><Icon source="account-outline" size={13} color="#FFFFFF" /><View style={[styles.headerLeadPicker, isDark && styles.headerLeadPickerDark, { borderWidth: 0 }]}><VerificationDropdown dark={isDark} compact dense label="Filter by salesperson" disabled={!coordinatorFilter} value={salesPersonFilter} onChange={setSalesPersonFilter} options={[{ label: coordinatorFilter ? 'All Sales Persons' : 'Choose salesperson', value: '' }, ...salesPeople.map(name => ({ label: name, value: name }))]} /></View></View>
      </> : null}
    </View>
    <Modal transparent visible={datePickerVisible} animationType="fade" onRequestClose={() => setDatePickerVisible(false)}><Pressable preserveLayout style={styles.filterBackdrop} onPress={() => setDatePickerVisible(false)}><Pressable preserveLayout style={[styles.filterPopover, isDark && styles.filterPopoverDark]} onPress={() => undefined}>
      <View style={styles.filterPopoverTitle}><View><Text style={[styles.filterPopoverTitleText, isDark && styles.pcDarkText]}>ASSIGNED DATE RANGE</Text><Text style={[styles.filterPopoverHint, isDark && styles.pcDarkText]}>Choose a start and end date</Text></View><Pressable preserveLayout onPress={() => setDatePickerVisible(false)}><Icon source="close" size={18} color={isDark ? palette.white : palette.muted} /></Pressable></View>
      <View style={[styles.dateRangeFields, isDark && styles.dateRangeFieldsDark]}>{(['from', 'to'] as const).map((target) => <View key={target}><Text style={[styles.dateRangeLabel, isDark && styles.pcDarkText]}>{target === 'from' ? 'From date' : 'To date'}</Text><Pressable preserveLayout onPress={() => setDateTarget(target)} style={[styles.datePickerButton, isDark && styles.pcDarkInput]}><Icon source="calendar-outline" size={16} color={isDark ? palette.white : '#3156C8'} /><Text style={[styles.datePickerText, isDark && styles.pcDarkText]}>{draftDateRange[target] || 'Choose date'}</Text></Pressable></View>)}{dateTarget ? <InlineCalendar key={`${dateTarget}-${draftDateRange[dateTarget]}`} value={draftDateRange[dateTarget]} onSelect={(value) => { setDraftDateRange((current) => ({ ...current, [dateTarget]: value })); setDateTarget(null); }} /> : null}</View>
      <View style={[styles.filterActions, isDark && styles.filterActionsDark]}><Pressable preserveLayout onPress={() => { setDraftDateRange({ from: '', to: '' }); setDateTarget(null); }} style={[styles.filterReset, isDark && styles.filterResetDark]}><Text style={[styles.filterResetText, isDark && styles.pcDarkText]}>Clear</Text></Pressable><Pressable preserveLayout onPress={() => { setDateRange(draftDateRange); setDatePickerVisible(false); }} style={styles.filterApply}><Text style={styles.filterApplyText}>Apply</Text></Pressable></View>
    </Pressable></Pressable></Modal>
  </>;
}

export function AssignedLeadCards({ leads, onOpen }: { leads: LeadResponse[]; onOpen: (lead: LeadResponse) => void }) {
  const compact = useWindowDimensions().width < 760;
  const { isDark } = useAppTheme();
  if (compact && leads.length) return <View>{leads.map((lead, index) => <View key={lead.uniqueLeadId ?? lead.leadId ?? lead.leadCode ?? index} style={[assignedMobile.row, index % 2 === 1 && assignedMobile.alternate, isDark && assignedMobile.rowDark, isDark && index % 2 === 1 && assignedMobile.alternateDark]}>
    <View style={assignedMobile.top}><Text numberOfLines={2} style={[assignedMobile.name, isDark && styles.pcDarkText]}>{show(lead.clientName)}</Text><Text numberOfLines={2} style={[assignedMobile.status, isDark && assignedMobile.statusDark]}>{show(lead.leadStatus).replace(/_/g, ' ')}</Text></View>
    <View style={assignedMobile.person}><Icon source="account-outline" size={13} color={isDark ? palette.white : palette.muted} /><Text numberOfLines={1} style={[assignedMobile.personName, isDark && styles.pcDarkText]}>{show(lead.assignedEmployeeName)}</Text><Text style={[assignedMobile.role, isDark && assignedMobile.roleDark]}>{leadRole(lead)}</Text></View>
    <View style={assignedMobile.bottom}><Text style={[assignedMobile.date, isDark && styles.pcDarkText]}>Assigned: {show(lead.assignedAt?.slice(0, 10))}</Text><Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`View details for ${show(lead.clientName)}`} onPress={() => onOpen(lead)} style={[assignedMobile.details, isDark && assignedMobile.detailsDark]}><Text style={[assignedMobile.detailsText, isDark && styles.pcDarkText]}>Details</Text><Icon source="chevron-right" size={14} color={isDark ? palette.white : '#4338CA'} /></Pressable></View>
  </View>)}</View>;

  const tones = [styles.leadToneBlue, styles.leadToneTeal, styles.leadToneViolet, styles.leadToneAmber];
  return <View style={[styles.assignedLeadWrap, compact && styles.assignedLeadWrapCompact]}><View style={[styles.assignedLeadGrid, compact && styles.assignedLeadGridCompact]}>{leads.length ? leads.map((lead) => <Pressable preserveLayout key={lead.leadId ?? lead.leadCode} onPress={() => onOpen(lead)} style={({ pressed }) => [styles.assignedLeadCard, compact && styles.assignedLeadCardCompact, tones[leadCardTone(lead)], isDark && styles.assignedLeadCardDark, pressed && styles.pressed]}>
    <View style={styles.assignedLeadTop}><View style={styles.assignedLeadCopy}><Text numberOfLines={1} style={[styles.assignedLeadName, isDark && styles.pcDarkText]}>{show(lead.clientName)}</Text><Text style={[styles.assignedLeadMeta, isDark && styles.pcDarkText]}>{leadRole(lead)}</Text></View><View style={[styles.leadStatusPill, isDark && styles.leadStatusPillDark]}><Text style={[styles.leadStatusPillText, isDark && styles.pcDarkText]}>{show(lead.leadStatus).replace(/_/g, ' ')}</Text></View></View>
    <View style={[styles.assignedLeadDivider, isDark && styles.assignedLeadDividerDark]} />
    <View style={[styles.assignedLeadDetails, compact && styles.assignedLeadDetailsCompact]}><View><Text style={[styles.assignLabel, isDark && styles.pcDarkText]}>ASSIGNED TO</Text><Text style={[styles.assignedLeadValue, isDark && styles.pcDarkText]}>{show(lead.assignedEmployeeName)}</Text></View><View><Text style={[styles.assignLabel, isDark && styles.pcDarkText]}>ASSIGNED DATE</Text><Text style={[styles.assignedLeadValue, isDark && styles.pcDarkText]}>{show(lead.assignedAt)}</Text></View><View><Text style={[styles.assignLabel, isDark && styles.pcDarkText]}>LAST MEETING / VERIFIED</Text><Text style={[styles.assignedLeadValue, isDark && styles.pcDarkText]}>{show(lead.audit?.updatedAt)}</Text></View></View>
  </Pressable>) : <State message="No assigned leads match these filters." />}</View></View>;
}

const assignedMobile = StyleSheet.create({
  inlineSearch: { flex: 1, flexBasis: 0, width: 0, minWidth: 0, height: 36 },
  filtersRow: { flexDirection: 'row', alignItems: 'center', gap: 5, width: '100%' },
  filterCell: { flex: 1, minWidth: 0 },
  dateFilter: { flex: 1, minWidth: 0, height: 40, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3, backgroundColor: '#F8FAFF', borderWidth: 1, borderColor: '#D5E1F1', borderRadius: 9 },
  dateFilterDark: { backgroundColor: '#10233D', borderColor: '#355275' },
  dateFilterText: { flex: 1, color: '#334766', fontSize: fontTokens.small, fontWeight: '600' },
  filterToggle: { height: 36, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 8, backgroundColor: palette.violetSoft, borderWidth: 1, borderColor: '#D7DFFF' },
  filterToggleDark: { backgroundColor: '#10233D', borderColor: '#355275' },
  filterLabel: { color: '#4338CA', fontSize: 11, fontWeight: '700' },
  row: { paddingHorizontal: 12, paddingVertical: 9, gap: 6, borderLeftWidth: 3, borderLeftColor: '#A5B4FC', borderBottomWidth: 1, borderBottomColor: '#E4EAF5', backgroundColor: '#FAFAFF' },
  alternate: { backgroundColor: palette.violetSoft },
  rowDark: { borderBottomColor: '#29415F', backgroundColor: '#0D1A2B' },
  alternateDark: { backgroundColor: '#112139' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  name: { flex: 1, minWidth: 0, color: '#172B50', fontSize: fontTokens.body, lineHeight: 18, fontWeight: '800' },
  status: { maxWidth: '38%', color: '#6366F1', fontSize: fontTokens.caption, lineHeight: 14, fontWeight: '700', textAlign: 'right' },
  statusDark: { color: '#FFFFFF', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: '#382A17' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  personName: { flexShrink: 1, color: '#52627C', fontSize: fontTokens.small },
  role: { color: '#4338CA', fontSize: fontTokens.caption, fontWeight: '700', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, backgroundColor: '#E0E7FF' },
  roleDark: { color: '#FFFFFF', backgroundColor: '#1A3A61' },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  date: { color: '#71809A', fontSize: fontTokens.caption },
  details: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, borderRadius: 7, backgroundColor: '#E0E7FF' },
  detailsDark: { backgroundColor: '#3156C8' },
  detailsText: { color: '#4338CA', fontSize: fontTokens.small, fontWeight: '700' },
});
