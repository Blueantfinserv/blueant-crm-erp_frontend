import { palette } from '../../../theme/designTokens';
import { MobileMeetingCards } from './MobileMeetingCards';
import { Fragment,memo,useMemo,useRef,useState } from 'react';
import { Modal, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Input as TextInput } from '../../../components/ui/Input';
import { Icon } from 'react-native-paper';
import type { MeetingResponse } from '../../../types/meeting';
import { styles } from '../../salesCoordinatorStyles';
import { FILTER_COLUMNS,SALES_PERSONS,VERIFIED_FILTER_OPTIONS } from '../coordinatorConstants';
import type { MeetingColumnFilter } from '../coordinatorTypes';
import { maskedMobile,meetingRole,show } from '../coordinatorUtils';
import { InlineCalendar } from './CoordinatorCalendars';
import { State } from './CoordinatorControls';

const isTestEmployeeName = (name: string) => ['test rm', 'test sc'].includes(name.trim().toLowerCase());
const isRemovedVerifiedEmployeeName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase() === 'monika soni';
const isRemovedVerifiedEmployeeQuery = (query: string) => {
  const normalizedQuery = query.trim().replace(/\s+/g, ' ').toLowerCase();
  return normalizedQuery.length >= 3 && 'monika soni'.startsWith(normalizedQuery);
};
const joinedOption = (value: string) => {
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (normalized === 'SELF') return 'Self';
  if (['SOMEONE', 'SOMEONE_ELSE', 'WITH_SOMEONE'].includes(normalized)) return 'Someone';
  return '';
};

export function MeetingTableHeader({ verified = false, taskOnly = false, hideMeetingDate = false, records, filters, onFiltersChange, loadAssignedEmployeeNames }: { verified?: boolean; taskOnly?: boolean; hideMeetingDate?: boolean; records: readonly MeetingResponse[]; filters: MeetingColumnFilter; onFiltersChange: React.Dispatch<React.SetStateAction<MeetingColumnFilter>>; loadAssignedEmployeeNames?: (onDirectoryNames?: (names: string[]) => void) => Promise<string[]> }) {
  const [openFilter, setOpenFilter] = useState<keyof MeetingColumnFilter | null>(null);
  const [draftChoices, setDraftChoices] = useState<string[]>([]);
  const [choiceSearch, setChoiceSearch] = useState('');
  const [directoryNames, setDirectoryNames] = useState<string[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const directoryLoaded = useRef(false);
  const directoryRequest = useRef<Promise<string[]> | null>(null);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [dateTarget, setDateTarget] = useState<'from' | 'to' | null>(null);
  const columns = useMemo(() => (taskOnly
    ? FILTER_COLUMNS.filter((column) => ['clientName', 'meetingTitle', 'employeeName', 'employeeRole', 'meetingDate'].includes(column.key))
    : verified ? FILTER_COLUMNS.filter((column) => column.key !== 'leadStatus') : FILTER_COLUMNS)
    .filter((column) => !hideMeetingDate || column.key !== 'meetingDate'), [hideMeetingDate, taskOnly, verified]);
  const dropdownKeys: (keyof MeetingColumnFilter)[] = taskOnly ? ['employeeName', 'employeeRole'] : verified
    ? ['employeeName', 'employeeRole', 'meetingTitle', 'meetingConducted', 'meetingDate', 'aloneWith']
    : ['employeeName', 'employeeRole', 'meetingTitle', 'leadStatus', 'meetingConducted'];
  const optionsByColumn = useMemo(() => {
    const options = new Map<keyof MeetingColumnFilter, string[]>();
    for (const column of columns) {
      const key = column.key;
      const currentValues = records.map(record => String(
        key === 'meetingTitle' ? record.isClientMeeting ? 'Client Meeting' : record.meetingTitle ?? record.meetingType ?? ''
          : key === 'employeeRole' ? meetingRole(record)
            : key === 'aloneWith' ? record.aloneWith ?? record.meetingWith ?? ''
            : record[key as keyof MeetingResponse] ?? '',
      )).map(value => key === 'aloneWith' ? joinedOption(value) : value).filter(Boolean);
      const selectedValues = (filters[key] ?? '').split('|').map(value => key === 'aloneWith' ? joinedOption(value) : value).filter(value => Boolean(value)
        && !(key === 'employeeName' && isTestEmployeeName(value))
        && !(verified && key === 'employeeName' && isRemovedVerifiedEmployeeName(value))
        && !(key === 'employeeName' && !verified && !taskOnly));
      const knownValues = verified ? [
        ...(VERIFIED_FILTER_OPTIONS[key as keyof typeof VERIFIED_FILTER_OPTIONS] ?? []),
        ...(key === 'employeeName' ? SALES_PERSONS.map(employee => employee.name) : []),
        ...(key === 'employeeName' ? directoryNames : []),
      ] : [];
      const values = [...new Set([...knownValues, ...currentValues, ...selectedValues])]
        .filter(value => key !== 'employeeName' || (!isTestEmployeeName(value)
          && !(verified && isRemovedVerifiedEmployeeName(value))))
        .sort((left, right) => {
          if (key !== 'meetingTitle') return left.localeCompare(right);
          const order = (value: string) => value === 'Intro Meeting' ? 0 : value === 'Client Meeting' ? Number.MAX_SAFE_INTEGER : Number(value.match(/^(\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER - 1);
          return order(left) - order(right) || left.localeCompare(right);
        });
      if (key !== 'employeeName') { options.set(key, values); continue; }
      const prefixes = new Set<string>();
      for (const name of values) {
        const normalized = name.toLowerCase();
        for (let position = normalized.indexOf(' '); position >= 0; position = normalized.indexOf(' ', position + 1)) prefixes.add(normalized.slice(0, position));
      }
      options.set(key, values.filter(name => !prefixes.has(name.toLowerCase())));
    }
    return options;
  }, [columns, directoryNames, filters, records, verified]);
  const optionsFor = (key: keyof MeetingColumnFilter) => optionsByColumn.get(key) ?? [];
  const openChoices = (key: keyof MeetingColumnFilter) => {
    if (key === 'meetingDate' && verified) { const [from = '', to = ''] = (filters[key] ?? '').replace('range:', '').split(','); setDateRange({ from, to }); }
    else {
      const selected = (filters[key] ?? '').split('|').filter(Boolean);
      const allowed = key === 'employeeName' ? selected.filter(name => !isTestEmployeeName(name)
        && !(verified && isRemovedVerifiedEmployeeName(name))) : selected;
      setDraftChoices(allowed);
      if (allowed.length !== selected.length) {
        onFiltersChange(current => ({ ...current, [key]: allowed.join('|') }));
      }
    }
    setChoiceSearch('');
    setOpenFilter(key);
    if (verified && key === 'employeeName' && loadAssignedEmployeeNames && !directoryLoaded.current && !directoryRequest.current) {
      setDirectoryLoading(true);
      setDirectoryError(null);
      const request = loadAssignedEmployeeNames(names => {
        setDirectoryNames(current => [...new Set([...current, ...names])]);
      });
      directoryRequest.current = request;
      void request.then(names => {
        setDirectoryNames([...new Set(names.map(name => name.trim()).filter(Boolean))]);
        directoryLoaded.current = true;
      }).catch(error => {
        setDirectoryError(error instanceof Error ? error.message : 'Assigned employee names could not be loaded.');
      }).finally(() => {
        if (directoryRequest.current === request) directoryRequest.current = null;
        setDirectoryLoading(false);
      });
    }
  };
  const visibleChoices = openFilter ? (() => {
    const options = optionsFor(openFilter);
    if (!verified || !choiceSearch.trim()) return options;
    const query = choiceSearch.trim();
    const matching = options.filter(option => option.toLowerCase().includes(query.toLowerCase()));
    // Role is an enum, unlike an employee-name search. Do not submit free text.
    if (openFilter === 'employeeRole' || openFilter === 'aloneWith') return matching;
    if (verified && openFilter === 'employeeName' && isRemovedVerifiedEmployeeQuery(query)) return matching;
    return options.some(option => option.toLowerCase() === query.toLowerCase())
      || (openFilter === 'employeeName' && isTestEmployeeName(query))
      ? matching
      : [...matching, query];
  })() : [];
  const dateFilterOpen = openFilter === 'meetingDate' && verified;
  return <>
    <View style={[styles.listHeader, styles.verifiedListHeader, styles.desktopRow]}>
      {columns.map((column, index) => <Fragment key={column.key}><View style={[styles.headerColumn, styles.fluidColumn, index === 0 && styles.clientColumn, column.key === 'leadStatus' && styles.leadStatusColumn, verified && column.key === 'meetingConducted' && styles.verifiedConductedColumn]}>
        {dropdownKeys.includes(column.key)
          ? <View style={styles.headerFilterWrap}><Pressable preserveLayout onPress={() => openChoices(column.key)} style={styles.headerFilterButton}><Text numberOfLines={1} style={[styles.headerFilterText, filters[column.key] && styles.columnLabelFiltered]}>{column.label}</Text><View style={[styles.headerFilterIcon, filters[column.key] && styles.headerFilterIconActive]}><Icon source="filter-variant" size={10} color={filters[column.key] ? palette.white : '#536B9F'} /></View></Pressable></View>
          : <Text numberOfLines={1} style={styles.columnLabel}>{column.label}</Text>}
      </View>{verified && column.key === 'aloneWith' ? <View style={[styles.headerColumn, styles.fluidColumn]}><Text numberOfLines={1} style={styles.columnLabel}>MEETING MODE</Text></View> : null}</Fragment>)}
      {taskOnly && (filters.employeeName || filters.employeeRole) ? <Pressable preserveLayout accessibilityLabel="Clear assignment filters" onPress={() => onFiltersChange((current) => ({ ...current, employeeName: '', employeeRole: '' }))} style={styles.taskFilterClear}><Text style={styles.clearFiltersText}>Clear</Text></Pressable> : null}
      {!taskOnly ? <Pressable preserveLayout onPress={() => onFiltersChange({})} style={[styles.clearFilters, verified && styles.verifiedActionColumn]}><Text style={styles.clearFiltersText}>Clear</Text></Pressable> : null}
    </View>
    {openFilter ? <Modal transparent visible animationType="fade" onRequestClose={() => setOpenFilter(null)}><Pressable preserveLayout style={styles.filterBackdrop} onPress={() => setOpenFilter(null)}><Pressable preserveLayout style={styles.filterPopover} onPress={() => undefined}>
      <View style={styles.filterPopoverTitle}><View><Text style={styles.filterPopoverTitleText}>{dateFilterOpen ? 'MEETING DATE RANGE' : columns.find((column) => column.key === openFilter)?.label}</Text><Text style={styles.filterPopoverHint}>{dateFilterOpen ? 'Choose a start and end date' : openFilter === 'aloneWith' ? 'Select Self or Someone' : verified ? 'Select values or type any value' : 'Select one or more values'}</Text></View><Pressable preserveLayout onPress={() => setOpenFilter(null)}><Icon source="close" size={18} color={palette.muted} /></Pressable></View>
      {dateFilterOpen
        ? <View style={styles.dateRangeFields}>{(['from', 'to'] as const).map((target) => <View key={target}><Text style={styles.dateRangeLabel}>{target === 'from' ? 'From date' : 'To date'}</Text><Pressable preserveLayout onPress={() => setDateTarget(target)} style={styles.datePickerButton}><Icon source="calendar-outline" size={16} color="#3156C8" /><Text style={styles.datePickerText}>{dateRange[target] || 'Choose date'}</Text></Pressable></View>)}{dateTarget ? <InlineCalendar value={dateRange[dateTarget]} onSelect={(value) => { setDateRange((current) => ({ ...current, [dateTarget]: value })); setDateTarget(null); }} /> : null}</View>
        : <>{verified && openFilter !== 'aloneWith' ? <TextInput preserveLayout value={choiceSearch} onChangeText={setChoiceSearch} placeholder="Search or type a value" placeholderTextColor={palette.subtle} autoCapitalize="words" autoCorrect={false} style={styles.filterSearchInput} /> : null}{openFilter === 'employeeName' && directoryLoading ? <Text style={styles.filterPopoverHint}>Loading verified assigned employee names...</Text> : null}{openFilter === 'employeeName' && directoryError ? <Text accessibilityRole="alert" style={styles.error}>{directoryError}</Text> : null}<ScrollView style={styles.filterChoices}>{visibleChoices.map((option) => { const checked = draftChoices.includes(option); const custom = verified && !optionsFor(openFilter).some(value => value.toLowerCase() === option.toLowerCase()); return <Pressable preserveLayout key={option} onPress={() => setDraftChoices((items) => checked ? items.filter((item) => item !== option) : [...items, option])} style={[styles.filterChoice, checked && styles.filterChoiceSelected]}><View style={[styles.filterCheckbox, checked && styles.filterCheckboxSelected]}>{checked ? <Icon source="check" size={13} color={palette.white} /> : null}</View><Text style={[styles.filterChoiceText, checked && styles.filterChoiceTextSelected]}>{custom ? `Use "${option}"` : option.replace(/_/g, ' ')}</Text></Pressable>; })}</ScrollView></>}
      <View style={styles.filterActions}>
        <Pressable preserveLayout onPress={() => dateFilterOpen ? setDateRange({ from: '', to: '' }) : setDraftChoices([])} style={styles.filterReset}><Text style={styles.filterResetText}>Clear</Text></Pressable>
        <Pressable preserveLayout onPress={() => { onFiltersChange((current) => ({ ...current, [openFilter]: dateFilterOpen ? (dateRange.from || dateRange.to ? `range:${dateRange.from},${dateRange.to}` : '') : draftChoices.join('|') })); setOpenFilter(null); }} style={styles.filterApply}><Text style={styles.filterApplyText}>Apply</Text></Pressable>
      </View>
    </Pressable></Pressable></Modal> : null}
  </>;
}

export const Cards = memo(function Cards({ items, empty, action, onOpen, verified = false, taskOnly = false, hideMeetingDate = false }: { items: readonly MeetingResponse[]; empty: string; action?: string; onOpen?: (m: MeetingResponse) => void; verified?: boolean; taskOnly?: boolean; hideMeetingDate?: boolean }) {
  const compact = useWindowDimensions().width < 760;
  if (!items.length) return <State message={empty} />;
  if (compact) return <MobileMeetingCards hideMobileNumber={taskOnly} items={items} action={action} onOpen={onOpen} verified={verified} />;
  const columns = (taskOnly ? [
    ['MEETING TYPE', (m: MeetingResponse) => m.meetingTitle ?? m.meetingType],
    ['ASSIGNED TO', (m: MeetingResponse) => m.employeeName],
    ['ROLE', (m: MeetingResponse) => meetingRole(m)],
    ['MEETING DATE', (m: MeetingResponse) => m.meetingDate],
  ] : [
    ['MEETING TYPE', (m: MeetingResponse) => m.meetingTitle ?? m.meetingType],
    ['ASSIGNED TO', (m: MeetingResponse) => m.employeeName],
    ['ROLE', (m: MeetingResponse) => meetingRole(m)],
    ...(verified ? [] : [['LEAD STATUS', (m: MeetingResponse) => m.leadStatus] as const]),
    ['MEETING DATE', (m: MeetingResponse) => m.meetingDate],
    ['NEXT PLAN DATE', (m: MeetingResponse) => m.nextMeetingDate ?? m.nextFollowupDate],
    ['JOINED', (m: MeetingResponse) => m.aloneWith ?? m.meetingWith],
    ...(verified ? [['MEETING MODE', (m: MeetingResponse) => m.meetingMode] as const] : []),
    ['CONDUCTED', (m: MeetingResponse) => m.meetingConducted],
  ]).filter(([label]) => !hideMeetingDate || label !== 'MEETING DATE') as unknown as readonly [string, (m: MeetingResponse) => unknown][];
  return <View style={styles.desktopTable}>{items.map((m, i) => <View key={m.meetingCode ?? m.id ?? i} style={[styles.listRow, styles.desktopRow, i % 2 === 1 && styles.listRowAlternate]}>
     <View style={[styles.personCell, styles.fluidColumn, styles.clientColumn]}><View style={styles.cellCopy}><Text numberOfLines={1} style={styles.client}>{show(m.clientName)}</Text></View></View>
    {columns.map(([label, value]) => <View key={label} style={[styles.cell, styles.fluidColumn, label === 'LEAD STATUS' && styles.leadStatusColumn, verified && label === 'CONDUCTED' && styles.verifiedConductedColumn]}><Text numberOfLines={1} style={[styles.cellMain, label === 'LEAD STATUS' && styles.status, label === 'LEAD STATUS' && styles.leadStatusValue, label === 'LEAD STATUS' && m.leadStatus === 'CONVERTED_CLIENT' && styles.statusVerified, label === 'JOINED' && styles.joinedBadge, label === 'CONDUCTED' && styles.conductedBadge, label === 'CONDUCTED' && m.meetingConducted === 'NOT_CONDUCTED' && styles.notConductedBadge, label === 'ROLE' && styles.roleBadge, label === 'ROLE' && meetingRole(m) === 'RM' && styles.roleBadgeRm, label === 'ROLE' && meetingRole(m) === 'SC' && styles.roleBadgeSc]}>{label === 'LEAD STATUS' || label === 'CONDUCTED' ? show(value(m)).replace(/_/g, ' ') : show(value(m))}</Text></View>)}
    {onOpen ? <Pressable preserveLayout onPress={() => onOpen(m)} style={({ pressed }) => [styles.rowAction, styles.desktopActionColumn, verified && styles.verifiedActionColumn, verified && styles.verifiedRowAction, pressed && styles.rowActionPressed]}><Text numberOfLines={1} style={styles.rowActionText}>{action}</Text><Icon source="chevron-right" size={13} color="#3156C8" /></Pressable> : taskOnly ? null : <View style={styles.desktopActionColumn} />}
  </View>)}</View>;
});
