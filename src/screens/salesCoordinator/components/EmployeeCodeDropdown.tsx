import { platformShadow } from '../../../theme/shadow';
import { createElement, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { DropdownOption, DropdownTrigger } from '../../../components/ui/DropdownControls';
import { SearchField } from '../../../components/ui/SearchField';
import { useAppTheme } from '../../../theme/ThemeProvider';

type Option = { value: string; label: string };

export function employeeDropdownPosition(rect: { left: number; top: number; bottom: number; width: number }, width: number, height: number, bounds?: { left: number; right: number; top: number; bottom: number }, desired = 180) {
  const leftEdge = Math.max(8, (bounds?.left ?? 2) + 6);
  const rightEdge = Math.min(width - 8, (bounds?.right ?? width - 2) - 6);
  const topEdge = Math.max(8, (bounds?.top ?? 2) + 6);
  const bottomEdge = Math.min(height - 8, (bounds?.bottom ?? height - 2) - 6);
  const below = Math.max(0, bottomEdge - rect.bottom - 4);
  const above = Math.max(0, rect.top - topEdge - 4);
  const opensAbove = below < desired && above > below;
  const menuWidth = Math.min(rect.width, Math.max(0, rightEdge - leftEdge));
  return {
    left: Math.max(leftEdge, Math.min(rect.left, rightEdge - menuWidth)),
    top: opensAbove ? rect.top - 4 : rect.bottom + 4,
    width: menuWidth,
    maxHeight: Math.min(desired, opensAbove ? above : below),
    opensAbove,
  };
}

export function EmployeeCodeDropdown({ value, options, onChange, compact = false, disabled = false, label = 'Select employee code', placeholder = label, searchable = true }: {
  value: string; options: readonly Option[]; onChange: (value: string) => void; compact?: boolean; disabled?: boolean; label?: string; placeholder?: string; searchable?: boolean;
}) {
  const { isDark } = useAppTheme();
  const anchor = useRef<View>(null);
  const menuRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<ReturnType<typeof employeeDropdownPosition> | null>(null);
  const close = () => { setOpen(false); setQuery(''); setPosition(null); };
  const selected = options.find(option => option.value === value);
  const search = query.trim().toLowerCase();
  const filtered = options.filter(option => `${option.value} ${option.label}`.toLowerCase().includes(search));

  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const reposition = (event?: Event) => {
      const menuNode = menuRef.current as unknown as HTMLElement | null;
      if (event?.target instanceof Node && menuNode?.contains(event.target)) return;
      const node = anchor.current as unknown as HTMLElement | null;
      if (node) {
        const bounds = node.closest('#pc-assignment-viewport')?.getBoundingClientRect();
        setPosition(employeeDropdownPosition(node.getBoundingClientRect(), window.innerWidth, window.innerHeight, bounds, searchable ? 180 : Math.min(180, options.length * 26 + 2)));
      }
    };
    reposition();
    const dismiss = (event: PointerEvent) => {
      const node = anchor.current as unknown as HTMLElement | null;
      const menuNode = menuRef.current as unknown as HTMLElement | null;
      if (node && !node.contains(event.target as Node) && !menuNode?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', reposition); window.removeEventListener('scroll', reposition, true);
    };
  }, [open, searchable, options.length]);
  useEffect(() => { if (disabled) close(); }, [disabled]);

  const choose = (code: string) => { onChange(code); close(); };
  const menu = <View ref={menuRef} style={[styles.menu, isDark && styles.menuDark, Platform.OS === 'web' && position ? { maxHeight: position.maxHeight } : styles.nativeMenu]}>
    {searchable ? <View style={[styles.search, isDark && styles.searchDark]}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search name or code" accessibilityLabel="Search employee name or code"
        autoFocus autoCorrect={false} autoCapitalize="none" returnKeyType="done" leadingIcon="magnify" leadingIconSize={16} leadingIconColor={isDark ? '#FFFFFF' : '#64748B'}
        placeholderTextColor={isDark ? '#FFFFFF' : undefined}
        onClear={() => setQuery('')} inputStyle={[styles.searchInput, isDark && styles.searchInputDark]}
        onSubmitEditing={() => { if (filtered.length === 1) choose(filtered[0].value); }} />
    </View> : null}
    <ScrollView testID="pc-employee-dropdown-list" nestedScrollEnabled keyboardShouldPersistTaps="handled" style={[styles.list, Platform.OS === 'web' && position && { maxHeight: Math.max(0, position.maxHeight - (searchable ? 32 : 2)) }]}>
      {filtered.map(option => <DropdownOption preserveLayout key={option.value} accessibilityRole="button" accessibilityLabel={option.label} selected={option.value === value}
        onPress={() => choose(option.value)} style={[styles.option, isDark && styles.optionDark, option.value === value && styles.selectedOption, isDark && option.value === value && styles.selectedOptionDark]}>
        <Text numberOfLines={2} style={[styles.optionText, isDark && styles.darkText]}>{option.label}</Text>
        {option.value === value ? <Icon source="check" size={13} color={isDark ? '#FFFFFF' : '#4F46E5'} /> : null}
      </DropdownOption>)}
      {!filtered.length ? <Text style={[styles.empty, isDark && styles.darkText]}>No matching employees</Text> : null}
    </ScrollView>
  </View>;
  return <View ref={anchor} style={styles.container}>
    <DropdownTrigger preserveLayout disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open, disabled }}
      onPress={() => { if (open) close(); else { setQuery(''); setPosition(null); setOpen(true); } }} style={[styles.trigger, compact && styles.compact, isDark && styles.triggerDark, open && styles.active]}>
      <Text numberOfLines={1} style={[styles.selected, isDark && styles.darkText]}>{selected?.label ?? placeholder}</Text>
      <Icon source={open ? 'chevron-up' : 'chevron-down'} size={16} color={isDark ? '#FFFFFF' : '#64748B'} />
    </DropdownTrigger>
    {open && !disabled ? Platform.OS === 'web'
      ? position ? createPortal(createElement('div', { 'data-employee-dropdown': true, style: { position: 'fixed', left: position.left, top: position.top, width: position.width, transform: position.opensAbove ? 'translateY(-100%)' : undefined, zIndex: 10000 } },
        createElement('style', null, '[data-employee-dropdown] input { outline: none !important; border: 0 !important; box-shadow: none !important; } [data-employee-dropdown] [data-testid="pc-employee-dropdown-list"] { overscroll-behavior: contain; scrollbar-width: thin; }'), menu), document.body) : null
      : menu : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { width: '100%', minWidth: 0, position: 'relative', zIndex: 5 },
  trigger: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: '#D9DFE9', borderRadius: 9, backgroundColor: '#FFF' },
  compact: { height: 32, borderRadius: 8, backgroundColor: '#F7FAFF' },
  triggerDark: { borderColor: '#355275', backgroundColor: '#10233D' },
  active: { borderColor: '#818CF8' },
  selected: { flex: 1, color: '#172033', fontSize: 11, fontWeight: '700' },
  menu: { maxHeight: 180, borderWidth: 1, borderColor: '#D9DFE9', borderRadius: 9, backgroundColor: '#FFF', overflow: 'hidden', elevation: 5, ...platformShadow({ shadowColor: '#172033', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }) },
  menuDark: { borderColor: '#355275', backgroundColor: '#0D1B2E' },
  nativeMenu: { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: 4, zIndex: 10 },
  search: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, borderBottomWidth: 1, borderBottomColor: '#E8EDF5' },
  searchDark: { borderBottomColor: '#29415F' },
  searchInput: { flex: 1, minWidth: 0, height: 28, padding: 0, color: '#172033', fontSize: 10 },
  searchInputDark: { color: '#FFFFFF', backgroundColor: '#0D1B2E' },
  list: { maxHeight: 148, flexShrink: 1 },
  option: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  optionDark: { backgroundColor: '#0D1B2E' },
  optionText: { flex: 1, color: '#334155', fontSize: 10, lineHeight: 14 },
  darkText: { color: '#FFFFFF' },
  selectedOption: { backgroundColor: '#EEF2FF' },
  selectedOptionDark: { backgroundColor: '#1A3760' },
  empty: { padding: 8, color: '#64748B', fontSize: 10 },
});
