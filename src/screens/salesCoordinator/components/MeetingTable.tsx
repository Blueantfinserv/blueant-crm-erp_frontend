import { palette } from '../../../theme/designTokens';
import { MobileMeetingCards } from './MobileMeetingCards';
import { Fragment,memo,useMemo,useRef,useState } from 'react';
import { Modal, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { SearchField } from '../../../components/ui/SearchField';
import { Icon } from 'react-native-paper';
import type { MeetingResponse } from '../../../types/meeting';
import { styles } from '../../salesCoordinatorStyles';
import { FILTER_COLUMNS, SALES_PERSONS, VERIFIED_FILTER_OPTIONS } from '../coordinatorConstants';
import type { MeetingColumnFilter } from '../coordinatorTypes';
import { assignedEmployeeDisplayName, maskedMobile, meetingFilterOptionValues, meetingRole, show } from '../coordinatorUtils';
import { CustomDateRangeFilter } from '../../../components/CustomDateRangeFilter';
import { State } from './CoordinatorControls';
import { useAppTheme } from '../../../theme/ThemeProvider';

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

export function ClearMeetingFiltersButton({onPress}: {onPress: () => void}) {
  return <Pressable preserveLayout hitSlop={6} accessibilityRole="button" accessibilityLabel="Clear search and filters" onPress={onPress}
    style={({pressed}) => [styles.clearFilterButton, pressed && styles.clearFilterButtonPressed]}>
    <Icon source="filter-remove-outline" size={10} color={palette.white} />
    <Text style={styles.clearFiltersText}>Clear Filter</Text>
  </Pressable>;
}

export function MeetingTableHeader({ verified = false, taskOnly = false, hideMeetingDate = false, records, filters, onFiltersChange, onClear, employeeNamesByCode, loadAssignedEmployeeNames }: { verified?: boolean; taskOnly?: boolean; hideMeetingDate?: boolean; records: readonly MeetingResponse[]; filters: MeetingColumnFilter; onFiltersChange: React.Dispatch<React.SetStateAction<MeetingColumnFilter>>; onClear?: () => void; employeeNamesByCode?: ReadonlyMap<string, string>; loadAssignedEmployeeNames?: (onDirectoryNames?: (names: string[]) => void) => Promise<string[]> }) {
  const { isDark } = useAppTheme();
  const [openFilter, setOpenFilter] = useState<keyof MeetingColumnFilter | null>(null);
  const [draftChoices, setDraftChoices] = useState<string[]>([]);
  const [choiceSearch, setChoiceSearch] = useState('');
  const [directoryNames, setDirectoryNames] = useState<string[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const directoryLoaded = useRef(false);
  const directoryRequest = useRef<Promise<string[]> | null>(null);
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
      const currentValues = meetingFilterOptionValues(records, key, employeeNamesByCode);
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
  }, [columns, directoryNames, employeeNamesByCode, filters, records, taskOnly, verified]);
  const optionsFor = (key: keyof MeetingColumnFilter) => optionsByColumn.get(key) ?? [];
  const openChoices = (key: keyof MeetingColumnFilter) => {
    const selected = (filters[key] ?? '').split('|').filter(Boolean);
    const allowed = key === 'employeeName' ? selected.filter(name => !isTestEmployeeName(name)
      && !(verified && isRemovedVerifiedEmployeeName(name))) : selected;
    setDraftChoices(allowed);
    if (allowed.length !== selected.length) {
      onFiltersChange(current => ({ ...current, [key]: allowed.join('|') }));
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
    if (openFilter === 'employeeRole' || openFilter === 'aloneWith') return matching;
    if (openFilter === 'employeeName' && isRemovedVerifiedEmployeeQuery(query)) return matching;
    return options.some(option => option.toLowerCase() === query.toLowerCase())
      || (openFilter === 'employeeName' && isTestEmployeeName(query))
      ? matching
      : [...matching, query];
  })() : [];
  const [dateFrom = '', dateTo = ''] = (filters.meetingDate ?? '').replace(/^range:/, '').split(',');
  const clearFilters = () => {
    setOpenFilter(null); setDraftChoices([]); setChoiceSearch('');
    if (onClear) onClear();
    else if (taskOnly) onFiltersChange(current => ({...current, employeeName: '', employeeRole: ''}));
    else onFiltersChange({});
  };
  const filterTrigger = (key: keyof MeetingColumnFilter, label: string, onPress: () => void) => <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Filter ${label}`} onPress={onPress} style={styles.headerFilterButton}><Text numberOfLines={1} style={[styles.headerFilterText, filters[key] && styles.columnLabelFiltered, isDark && styles.pcDarkText]}>{label}</Text><View style={[styles.headerFilterIcon, isDark && styles.filterCheckboxDark, filters[key] && styles.headerFilterIconActive]}><Icon source="filter-variant" size={10} color={filters[key] || isDark ? palette.white : '#536B9F'} /></View></Pressable>;
  return <>
    <View style={[styles.listHeader, styles.verifiedListHeader, isDark && styles.listHeaderDark, styles.desktopRow]}>
      {columns.map((column, index) => <Fragment key={column.key}><View style={[styles.headerColumn, styles.fluidColumn, index === 0 && styles.clientColumn, column.key === 'leadStatus' && styles.leadStatusColumn, verified && column.key === 'meetingConducted' && styles.verifiedConductedColumn]}>
        {dropdownKeys.includes(column.key)
          ? <View style={styles.headerFilterWrap}>{verified && column.key === 'meetingDate' ? <CustomDateRangeFilter dark={isDark} value={dateFrom || dateTo ? { from: dateFrom, to: dateTo } : null} onChange={range => onFiltersChange(current => ({ ...current, meetingDate: range ? `range:${range.from},${range.to}` : '' }))} renderTrigger={open => filterTrigger(column.key, column.label, open)} /> : filterTrigger(column.key, column.label, () => openChoices(column.key))}</View>
          : <Text numberOfLines={1} style={[styles.columnLabel, isDark && styles.pcDarkText]}>{column.label}</Text>}
      </View>{verified && column.key === 'aloneWith' ? <View style={[styles.headerColumn, styles.fluidColumn]}><Text numberOfLines={1} style={[styles.columnLabel, isDark && styles.pcDarkText]}>MEETING MODE</Text></View> : null}</Fragment>)}
      {taskOnly && (onClear || filters.employeeName || filters.employeeRole) ? <View style={styles.taskFilterClear}><ClearMeetingFiltersButton onPress={clearFilters} /></View> : null}
      {!taskOnly ? <View style={[styles.clearFilters, verified && styles.verifiedActionColumn]}><ClearMeetingFiltersButton onPress={clearFilters} /></View> : null}
    </View>
    {openFilter ? <Modal transparent visible animationType="fade" onRequestClose={() => setOpenFilter(null)}><Pressable preserveLayout style={styles.filterBackdrop} onPress={() => setOpenFilter(null)}><Pressable preserveLayout style={[styles.filterPopover, isDark && styles.filterPopoverDark]} onPress={() => undefined}>
      <View style={styles.filterPopoverTitle}><View><Text style={[styles.filterPopoverTitleText, isDark && styles.pcDarkText]}>{columns.find((column) => column.key === openFilter)?.label}</Text><Text style={[styles.filterPopoverHint, isDark && styles.pcDarkText]}>{openFilter === 'aloneWith' ? 'Select Self or Someone' : verified ? 'Select values or type any value' : 'Select one or more values'}</Text></View><Pressable preserveLayout onPress={() => setOpenFilter(null)}><Icon source="close" size={18} color={isDark ? palette.white : palette.muted} /></Pressable></View>
      <>{verified && openFilter !== 'aloneWith' ? <SearchField value={choiceSearch} onChangeText={setChoiceSearch} placeholder="Search or type a value" placeholderTextColor={isDark ? palette.white : palette.subtle} autoCapitalize="words" autoCorrect={false} inputStyle={[styles.filterSearchInput, isDark && styles.pcDarkInput]} /> : null}{openFilter === 'employeeName' && directoryLoading ? <Text style={[styles.filterPopoverHint, isDark && styles.pcDarkText]}>Loading verified assigned employee names...</Text> : null}{openFilter === 'employeeName' && directoryError ? <Text accessibilityRole="alert" style={styles.error}>{directoryError}</Text> : null}<ScrollView style={styles.filterChoices}>{visibleChoices.map((option) => { const checked = draftChoices.includes(option); const custom = verified && !optionsFor(openFilter).some(value => value.toLowerCase() === option.toLowerCase()); return <Pressable preserveLayout key={option} onPress={() => setDraftChoices((items) => checked ? items.filter((item) => item !== option) : [...items, option])} style={[styles.filterChoice, isDark && styles.filterChoiceDark, checked && styles.filterChoiceSelected, checked && isDark && styles.filterChoiceSelectedDark]}><View style={[styles.filterCheckbox, isDark && styles.filterCheckboxDark, checked && styles.filterCheckboxSelected]}>{checked ? <Icon source="check" size={13} color={palette.white} /> : null}</View><Text style={[styles.filterChoiceText, isDark && styles.pcDarkText, checked && styles.filterChoiceTextSelected, isDark && checked && styles.pcDarkText]}>{custom ? `Use "${option}"` : option.replace(/_/g, ' ')}</Text></Pressable>; })}</ScrollView></>
      <View style={[styles.filterActions, isDark && styles.filterActionsDark]}>
        <Pressable preserveLayout onPress={() => setDraftChoices([])} style={[styles.filterReset, isDark && styles.filterResetDark]}><Text style={[styles.filterResetText, isDark && styles.pcDarkText]}>Clear</Text></Pressable>
        <Pressable preserveLayout onPress={() => { onFiltersChange((current) => ({ ...current, [openFilter]: draftChoices.join('|') })); setOpenFilter(null); }} style={styles.filterApply}><Text style={styles.filterApplyText}>Apply</Text></Pressable>
      </View>
    </Pressable></Pressable></Modal> : null}
  </>;
}

export const Cards = memo(function Cards({ items, empty, action, onOpen, verified = false, taskOnly = false, hideMeetingDate = false, employeeNamesByCode }: { items: readonly MeetingResponse[]; empty: string; action?: string; onOpen?: (m: MeetingResponse) => void; verified?: boolean; taskOnly?: boolean; hideMeetingDate?: boolean; employeeNamesByCode?: ReadonlyMap<string, string> }) {
  const compact = useWindowDimensions().width < 760;
  const { isDark } = useAppTheme();
  if (!items.length) return <State message={empty} />;
  if (compact) return <MobileMeetingCards hideMobileNumber={taskOnly} items={items} action={action} onOpen={onOpen} verified={verified} employeeNamesByCode={employeeNamesByCode} />;
  const columns = (taskOnly ? [
    ['MEETING TYPE', (m: MeetingResponse) => m.meetingTitle ?? m.meetingType],
    ['ASSIGNED TO', (m: MeetingResponse) => assignedEmployeeDisplayName(m, employeeNamesByCode)],
    ['ROLE', (m: MeetingResponse) => meetingRole(m)],
    ['MEETING DATE', (m: MeetingResponse) => m.meetingDate],
  ] : [
    ['MEETING TYPE', (m: MeetingResponse) => m.meetingTitle ?? m.meetingType],
    ['ASSIGNED TO', (m: MeetingResponse) => assignedEmployeeDisplayName(m, employeeNamesByCode)],
    ['ROLE', (m: MeetingResponse) => meetingRole(m)],
    ...(verified ? [] : [['LEAD STATUS', (m: MeetingResponse) => m.leadStatus] as const]),
    ['MEETING DATE', (m: MeetingResponse) => m.meetingDate],
    ['NEXT PLAN DATE', (m: MeetingResponse) => m.nextMeetingDate ?? m.nextFollowupDate],
    ['JOINED', (m: MeetingResponse) => m.aloneWith ?? m.meetingWith],
    ...(verified ? [['MEETING MODE', (m: MeetingResponse) => m.meetingMode] as const] : []),
    ['CONDUCTED', (m: MeetingResponse) => m.meetingConducted],
  ]).filter(([label]) => !hideMeetingDate || label !== 'MEETING DATE') as unknown as readonly [string, (m: MeetingResponse) => unknown][];
  return <View style={styles.desktopTable}>{items.map((m, i) => <View key={m.meetingCode ?? m.id ?? i} style={[styles.listRow, isDark && styles.listRowDark, styles.desktopRow, i % 2 === 1 && styles.listRowAlternate, i % 2 === 1 && isDark && styles.listRowAlternateDark]}>
     <View style={[styles.personCell, styles.fluidColumn, styles.clientColumn]}><View style={styles.cellCopy}><Text numberOfLines={1} style={[styles.client, isDark && styles.pcDarkText]}>{show(m.clientName)}</Text></View></View>
    {columns.map(([label, value]) => {
      const notConducted = label === 'CONDUCTED' && m.meetingConducted === 'NOT_CONDUCTED';
      const converted = label === 'LEAD STATUS' && m.leadStatus === 'CONVERTED_CLIENT';
      return <View key={label} style={[styles.cell, styles.fluidColumn, label === 'LEAD STATUS' && styles.leadStatusColumn, verified && label === 'CONDUCTED' && styles.verifiedConductedColumn]}>
        <Text numberOfLines={1} style={[
          styles.cellMain,
          label === 'LEAD STATUS' && styles.status,
          label === 'LEAD STATUS' && isDark && styles.statusDark,
          label === 'LEAD STATUS' && styles.leadStatusValue,
          converted && styles.statusVerified,
          converted && isDark && styles.statusVerifiedDark,
          label === 'JOINED' && styles.joinedBadge,
          label === 'JOINED' && isDark && styles.joinedBadgeDark,
          label === 'CONDUCTED' && styles.conductedBadge,
          label === 'CONDUCTED' && isDark && styles.conductedBadgeDark,
          notConducted && styles.notConductedBadge,
          notConducted && isDark && styles.notConductedBadgeDark,
          label === 'ROLE' && styles.roleBadge,
          label === 'ROLE' && meetingRole(m) === 'RM' && styles.roleBadgeRm,
          label === 'ROLE' && meetingRole(m) === 'SC' && styles.roleBadgeSc,
          label === 'ROLE' && isDark && styles.roleBadgeDark,
          ['ROLE', 'LEAD STATUS', 'JOINED', 'CONDUCTED'].includes(label) && styles.tableBadgeFloating,
          isDark && styles.pcDarkText,
        ]}>{label === 'LEAD STATUS' || label === 'CONDUCTED' ? show(value(m)).replace(/_/g, ' ') : show(value(m))}</Text>
      </View>;
    })}
    {onOpen ? <View style={[styles.desktopActionColumn, verified && styles.verifiedActionColumn, styles.rowActionCell]}><Pressable preserveLayout hitSlop={5} accessibilityRole="button" accessibilityLabel={`${action ?? 'View details'} for ${show(m.clientName)}`} onPress={() => onOpen(m)} style={({ pressed }) => [styles.rowAction, verified && styles.verifiedRowAction, pressed && styles.rowActionPressed]}><Text numberOfLines={1} style={styles.rowActionText}>{action}</Text><Icon source="chevron-right" size={9} color={palette.white} /></Pressable></View> : taskOnly ? null : <View style={styles.desktopActionColumn} />}
  </View>)}</View>;
});
