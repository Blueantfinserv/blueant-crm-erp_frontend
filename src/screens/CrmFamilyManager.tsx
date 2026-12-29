import { Badge } from '../components/ui/Badge';
import { palette as uiPalette, fontTokens } from '../theme/designTokens';
import { Button as Pressable } from '../components/ui/Button';
import { Input as TextInput } from '../components/ui/Input';
import { SearchField } from '../components/ui/SearchField';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Icon } from 'react-native-paper';
import { LinearGradient } from 'expo-linear-gradient';
import { crmAssignmentApi } from '../api/crmAssignment';
import type { ClientProfileResponse, EligibleFamilyHeadResponse, FamilyDetailResponse, FamilyHeadHistoryResponse, FamilyRelationship } from '../types/crm';
import { darkPalette, useAppTheme } from '../theme/ThemeProvider';
import { theme } from '../theme/theme';
import { linkFamilyClients, loadFamilyClientDirectory } from './crmFamilyManagement';

const relationships: FamilyRelationship[] = ['SELF', 'MOTHER', 'FATHER', 'SPOUSE', 'CHILD', 'SIBLING', 'OTHER'];
const message = (error: unknown) => error instanceof Error ? error.message : 'Family request failed. Please retry.';
const api = { ...crmAssignmentApi, getAssignedClientProfile: crmAssignmentApi.getFamilyClientProfile };
const initials = (name?: string) => (name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?');
const formatDateTime = (value?: string) => {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
};

export function CrmFamilyManager({ clientCode, clientName, onClose, embedded = false, onDismiss, onBusyChange }: { clientCode?: string; clientName: string; onClose: () => void; embedded?: boolean; onDismiss?: () => void; onBusyChange?: (busy: boolean) => void }) {
  const { isDark } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const desktop = width >= 850;
  const palette = isDark ? {
    surface: darkPalette.surface,
    surfaceRaised: darkPalette.surfaceRaised,
    border: darkPalette.border,
    heading: darkPalette.heading,
    text: darkPalette.bodyText,
    muted: darkPalette.mutedText,
    accent: '#A9C6FF',
    accentWash: '#294F80',
    success: '#A7E6C1',
    successWash: '#285B52',
    warning: '#FFD18D',
    warningWash: '#5D482C',
    error: '#FFC0C0',
    errorWash: '#633C4A',
  } : {
    surface: theme.colors.surface,
    surfaceRaised: uiPalette.background,
    border: theme.colors.border,
    heading: '#172554',
    text: theme.colors.text,
    muted: theme.colors.muted,
    accent: '#3156C8',
    accentWash: '#EFF4FF',
    success: '#166534',
    successWash: '#ECFDF3',
    warning: '#92400E',
    warningWash: '#FFFAEB',
    error: '#B91C1C',
    errorWash: '#FEF2F2',
  };
  const [profile, setProfile] = useState<ClientProfileResponse | null>(null);
  const [family, setFamily] = useState<FamilyDetailResponse | null>(null);
  const [heads, setHeads] = useState<EligibleFamilyHeadResponse[]>([]);
  const [history, setHistory] = useState<FamilyHeadHistoryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  useEffect(() => { onBusyChange?.(working); }, [working, onBusyChange]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [eligibilityError, setEligibilityError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [query, setQuery] = useState('');
  const [clients, setClients] = useState<ClientProfileResponse[]>([]);
  const [complete, setComplete] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [directoryStarted, setDirectoryStarted] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selected, setSelected] = useState<ClientProfileResponse | null>(null);
  const [familyName, setFamilyName] = useState('');
  const [relationship, setRelationship] = useState<FamilyRelationship>('OTHER');
  const [currentRelationship, setCurrentRelationship] = useState<FamilyRelationship>('OTHER');
  const [headId, setHeadId] = useState('');
  const [headPickerOpen, setHeadPickerOpen] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<{ id?: number; name: string; code?: string } | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removeError, setRemoveError] = useState('');
  const memberRemoveSlides = useRef(new Map<string, Animated.Value>()).current;
  const memberHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reason, setReason] = useState('');
  const [focusedInput, setFocusedInput] = useState('');
  const busy = useRef(false);
  const searchInput = useRef<TextInput>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => () => {
    if (memberHoverTimer.current) clearTimeout(memberHoverTimer.current);
    memberRemoveSlides.forEach(slide => slide.stopAnimation());
  }, []);
  const searching = query.trim().length >= 2;

  const refresh = async (code: string) => {
    const detail = await api.getFamily(code);
    if (!mounted.current) return;
    setFamily(detail);
    setHeadId('');
    const [eligible, changes] = await Promise.allSettled([api.getEligibleFamilyHeads(code), api.getFamilyHeadHistory(code)]);
    if (!mounted.current) return;
    if (eligible.status === 'fulfilled') {
      setHeads(eligible.value);
      setEligibilityError('');
    } else {
      setEligibilityError(message(eligible.reason));
    }
    if (changes.status === 'fulfilled') {
      setHistory(changes.value);
      setHistoryError('');
    } else {
      setHistoryError(message(changes.reason));
    }
  };
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    void (async () => {
      try {
        if (!clientCode) throw new Error('Client profile is unavailable. Reopen this client from Assigned Clients.');
        const current = await api.getAssignedClientProfile(clientCode);
        if (!active) return;
        setProfile(current);
        if (current.familyCode) await refresh(current.familyCode);
        else setFamily(null);
      } catch (cause) { if (active) setError(message(cause)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [clientCode, loadAttempt]);

  useEffect(() => {
    if (!directoryStarted || complete) return;
    let active = true;
    setSearchLoading(true); setSearchError('');
    void loadFamilyClientDirectory(api.getFamilyClientsPage, () => active, (rows, finished) => {
      setClients(rows); setComplete(finished);
    }).catch(cause => { if (active) setSearchError(message(cause)); })
      .finally(() => { if (active) setSearchLoading(false); });
    return () => { active = false; };
  }, [directoryStarted, searchAttempt]);

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    return searching ? clients.filter(row => row.clientCode !== clientCode && row.id !== profile?.id
      && [row.clientName, row.clientCode].some(value => value?.toLowerCase().includes(text))) : [];
  }, [clients, query, searching, clientCode, profile?.id]);
  const targetCode = family?.familyCode || selected?.familyCode;
  const differentFamily = Boolean(family?.familyCode && selected?.familyCode && family.familyCode !== selected.familyCode);
  const alreadyMember = Boolean(selected && family?.members?.some(member => member.membershipStatus !== 'INACTIVE'
    && (member.clientId === selected.id || member.clientCode === selected.clientCode)));
  const canLink = Boolean(profile?.id && selected?.id && !loading && !working && !differentFamily && !alreadyMember
    && (targetCode || familyName.trim()));
  const currentHead = (head: EligibleFamilyHeadResponse) => Boolean(head.currentHead
    || (family?.familyHeadClientId !== undefined && head.clientId === family.familyHeadClientId)
    || (family?.familyHeadClientCode && head.clientCode === family.familyHeadClientCode));
  const eligibleHeads = heads.filter(head => head.eligible && head.clientId !== undefined && !currentHead(head));
  const selectedHead = eligibleHeads.find(head => String(head.clientId) === headId);
  const perform = async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true; setWorking(true); setError(''); setNotice('');
    try { await task(); } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { busy.current = false; if (mounted.current) setWorking(false); }
  };
  const link = () => void perform(async () => {
    if (!clientCode || !selected?.clientCode) return;
    const result = await linkFamilyClients({ currentCode: clientCode, selectedCode: selected.clientCode,
      familyName, knownFamilyCode: family?.familyCode, currentRelationship, selectedRelationship: relationship,
      selectedExpectedFamilyCode: selected.familyCode || '',
    }, api, partial => { if (mounted.current) setFamily(partial); });
    if (!mounted.current) return;
    setProfile(current => current ? { ...current, familyCode: result.familyCode } : current);
    setClients(rows => rows.map(row => row.id === selected.id ? { ...row, familyCode: result.familyCode, familyName: result.familyName } : row));
    setSelected(null); setQuery(''); setHeadId(''); setAddMemberOpen(false);
    setNotice('Both clients are confirmed members of this family.');
    await refresh(result.familyCode!);
  });
  const inputStyle = (name: string) => [s.input, { backgroundColor: palette.surface, borderColor: focusedInput === name ? palette.accent : palette.border, color: palette.text }, focusedInput === name && s.focusedInput];
  const relation = (label: string, value: FamilyRelationship, change: (value: FamilyRelationship) => void) => <View style={s.field}>
    <Text style={[s.label, { color: palette.muted }]}>{label}</Text>
    <View style={[s.pickerShell, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Picker accessibilityLabel={label} enabled={!working} selectedValue={value} onValueChange={v => change(v as FamilyRelationship)} style={[s.picker, { color: palette.text }]}>
        {relationships.map(item => <Picker.Item key={item} label={item} value={item} />)}
      </Picker>
    </View>
  </View>;
  const close = () => { if (!busy.current) onClose(); };
  const retryRefresh = () => {
    if (family?.familyCode) void perform(() => refresh(family.familyCode!));
    else setLoadAttempt(attempt => attempt + 1);
  };
  const cardStyle = [s.card, { backgroundColor: palette.surface, borderColor: palette.border }];
  const helperStyle = { color: palette.muted };

  const familyOverview = family ? <View style={[s.overview, desktop && s.topCard, { borderColor: palette.border, backgroundColor: palette.surface }]}>
    <LinearGradient colors={['#1766E8', '#0B347A', '#B21D48']} locations={[0, 0.56, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[s.overviewHero, desktop && s.topCard]}>
      <View  style={[s.heroArt, { pointerEvents: "none" }]}>
        <View style={s.heroArtCircleLarge} />
        <View style={s.heroArtCircleSmall} />
        <View style={s.heroArtIcon}><Icon source="account-group" size={104} color={uiPalette.white} /></View>
      </View>
      <View style={s.heroFamilyIdentity}>
        <Text style={s.heroFamilyName}>{family.familyName || 'Family'}</Text>
        <Text style={[s.heroClientCode, s.heroFamilyCode]}>{family.familyCode}</Text>
      </View>
      <View style={s.heroHeadRow}>
      <View style={s.heroAvatar}><Text style={s.heroInitials}>{initials(family.familyHeadClientName)}</Text></View>
      <View style={s.heroCopy}><Text style={s.heroName}>{family.familyHeadClientName || 'Head not selected'}</Text>
        <Text style={s.heroClientCode}>{family.familyHeadClientCode || 'Change Member'}</Text>
      </View>
      <View style={s.heroTags}>
        <View style={s.heroHeadBadge}><Icon source="crown" size={14} color={uiPalette.white} /><Text style={s.heroBadgeText}>Family Head</Text></View>
        <View style={[s.memberCount, s.heroMemberCount]}><Icon source="account-multiple-outline" size={15} color={uiPalette.white} /><Text style={s.heroBadgeText}>{family.members?.length ?? 0} Members</Text></View>
      </View>
      </View>
    </LinearGradient>
  </View> : null;
  const familyMemberItems = family?.members?.length ? family.members.map((member, index) => {
    const memberHead = member.isFamilyHead || (member.clientId !== undefined && member.clientId === family.familyHeadClientId)
      || Boolean(member.clientCode && member.clientCode === family.familyHeadClientCode);
    const memberKey = String(member.memberId ?? member.clientId ?? member.clientCode ?? index);
    let memberRemoveSlide = memberRemoveSlides.get(memberKey);
    if (!memberRemoveSlide) {
      memberRemoveSlide = new Animated.Value(0);
      memberRemoveSlides.set(memberKey, memberRemoveSlide);
    }
    const slide = memberRemoveSlide;
    const animateRemove = (value: Animated.Value, toValue: number) => {
      value.stopAnimation();
      Animated.timing(value, { toValue, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    };
    const showMemberRemove = () => {
      if (memberHoverTimer.current) clearTimeout(memberHoverTimer.current);
      memberRemoveSlides.forEach((value, key) => { if (key !== memberKey) animateRemove(value, 0); });
      animateRemove(slide, 78);
    };
    const hideMemberRemove = () => {
      if (memberHoverTimer.current) clearTimeout(memberHoverTimer.current);
      memberHoverTimer.current = setTimeout(() => {
        animateRemove(slide, 0);
      }, 100);
    };
    return <View key={memberKey}
      accessibilityLabel={`Family member ${member.clientName || 'Unnamed client'}`}
      onPointerEnter={showMemberRemove} onPointerLeave={hideMemberRemove}
      style={[s.memberCard, desktop && s.memberCardGrid, { backgroundColor: memberHead && !isDark ? '#FFF4F5' : palette.surface, borderColor: memberHead ? '#FF9CAA' : palette.border }, memberHead && s.memberCardHead]}>
      <View style={[s.avatar, { backgroundColor: isDark ? palette.accentWash : ['#FFE0E4', '#DDF0FF', '#D5F8EF', '#FFF0CA'][index % 4] }]}>
        <Text style={[s.avatarText, { color: isDark ? palette.accent : ['#A91D32', '#0759AE', '#087C68', '#AF6800'][index % 4] }]}>{initials(member.clientName)}</Text>
      </View>
      <View style={s.memberDetails}>
        <View style={s.memberNameRow}>
          <Text style={[s.bodyStrong, { color: palette.text, flexShrink: 1 }]} numberOfLines={1}>{member.clientName || 'Unnamed client'}</Text>
        </View>
      </View>
      <Badge preserveLayout style={[s.badge, { backgroundColor: memberHead && !isDark ? '#FFE0E4' : palette.surfaceRaised, borderColor: memberHead ? '#FF9CAA' : palette.border }]}><Icon source={memberHead ? 'account-outline' : 'account-group-outline'} size={14} color={memberHead ? '#E11D35' : palette.muted} /><Text style={[s.badgeText, { color: memberHead ? '#E11D35' : palette.muted }]}>{memberHead ? 'Self' : (member.relationshipToHead || 'OTHER').toLowerCase().replace(/^./, c => c.toUpperCase())}</Text></Badge>
      <Animated.View style={[s.memberRemoveReveal, desktop ? s.memberRemoveRevealed : s.memberRemoveMobile,
        desktop ? { transform: [{ translateX: slide.interpolate({ inputRange: [0, 78], outputRange: [78, 0] }) }]} : null]}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Remove ${member.clientName || 'member'} from ${family.familyName || 'family'}`}
        disabled={working}
        onFocus={showMemberRemove} onBlur={hideMemberRemove}
        onPressIn={() => { if (memberHoverTimer.current) clearTimeout(memberHoverTimer.current); }}
        onPress={event => {
          event.stopPropagation();
          if (memberHoverTimer.current) clearTimeout(memberHoverTimer.current);
          setRemoveMemberTarget({ id: member.clientId, code: member.clientCode, name: member.clientName || 'Unnamed client' });
          setRemoveReason(''); setRemoveError('');
        }}
        style={({ pressed }) => [s.memberRemoveButton, pressed && s.pressed]}>
        <Icon source="account-remove-outline" size={17} color={uiPalette.white} />
        <Text style={s.memberRemoveText}>Remove</Text>
      </Pressable>
      </Animated.View>
    </View>;
  }) : null;
  const addFamilyAction = <View style={s.memberActionRow}>
    <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Add a family member" disabled={working || !profile?.id} onPress={() => setAddMemberOpen(true)} style={({ pressed }) => [s.memberActionButton, (working || !profile?.id) && s.disabled, pressed && s.pressed]}>
      <LinearGradient  colors={['#6264F4', '#4334AA', '#292064']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.memberActionFace, { pointerEvents: "none" }]}>
        <Icon source="account-plus-outline" size={21} color={uiPalette.white} />
        <Text style={s.memberActionLabel}>Add Member</Text>
      </LinearGradient>
    </Pressable>
  </View>;
  const familyMembersCard = family ? <View style={[cardStyle, desktop ? s.desktopLowerCard : s.mobileHistoryPanel]}>
    <View style={s.sectionTitleRow}>
      <Icon source="account-multiple-plus-outline" size={23} color={palette.accent} />
      <Text style={[s.cardTitle, { color: palette.heading }]}>Family Members</Text>
    </View>
    {familyMemberItems ? <ScrollView style={s.memberListScroll} contentContainerStyle={[s.memberList, desktop && s.memberListGrid]} nestedScrollEnabled showsVerticalScrollIndicator>{familyMemberItems}</ScrollView>
      : <Text style={[s.emptyText, helperStyle]}>No family members are available to display.</Text>}
  </View> : null;
  const familyHeadCard = family?.familyCode ? <View style={[cardStyle, !isDark && { backgroundColor: '#FFF6F7', borderColor: '#FFD8DF' }]}>
    <View style={s.sectionHeading}>
      <View style={[s.sectionIcon, { backgroundColor: isDark ? palette.accentWash : '#FFE5E9' }]}><Icon source="crown-outline" size={22} color={isDark ? palette.accent : '#E11D35'} /></View>
      <View><Text style={[s.cardTitle, { color: palette.heading }]}>Change Family Head</Text><Text style={[s.caption, { color: palette.muted }]}></Text></View>
    </View>
    {eligibilityError ? <Text accessibilityRole="alert" style={[s.inlineAlert, { color: palette.warning, backgroundColor: palette.warningWash }]}>Eligibility could not be confirmed. Refresh before changing the head.</Text> : eligibleHeads.length ? <>
      <View style={s.headChangeControls}>
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Select eligible family head" accessibilityState={{ disabled: working, selected: Boolean(selectedHead) }}
          disabled={working} onPress={() => setHeadPickerOpen(true)}
          style={({ pressed }) => [s.headSelectControl, s.headSelectButton, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && s.pressed]}>
          <Text numberOfLines={1} style={[s.headSelectText, { color: selectedHead ? palette.text : palette.muted }]}>{selectedHead?.clientName || 'Select member'}</Text>
          <Icon source="chevron-down" size={18} color={palette.muted} />
        </Pressable>
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Update family head" accessibilityHint="Confirm the selected eligible family head" accessibilityState={{ disabled: working || !selectedHead, busy: working }}
          disabled={working || !selectedHead} onPress={() => void perform(async () => {
            await api.changeFamilyHead(family.familyCode!, Number(headId), reason);
            await refresh(family.familyCode!);
            setHeadId(''); setReason('');
            setNotice('Family head updated successfully.');
          })} style={({ pressed }) => [s.headChangeButton, { backgroundColor: isDark ? '#D94B70' : '#F32648' }, (working || !selectedHead) && s.disabled, pressed && selectedHead && s.pressed]}>
          {working ? <ActivityIndicator size="small" color={uiPalette.white} /> : <Icon source="check" size={21} color={uiPalette.white} />}
        </Pressable>
        <View style={s.headReasonControl}>
          <TextInput preserveLayout accessibilityLabel="Reason for changing family head (optional)" editable={!working} value={reason} onChangeText={setReason} maxLength={500}
            onFocus={() => setFocusedInput('head-reason')} onBlur={() => setFocusedInput('')}
            placeholder="Reason for change (optional)" placeholderTextColor={palette.muted} style={[inputStyle('head-reason'), s.headReasonInput]} />
        </View>
      </View>
    </> : <View style={[s.emptyNotice, { backgroundColor: palette.surfaceRaised, borderColor: palette.border }]}>
      <Icon source="account-alert-outline" size={19} color={palette.muted} />
      <Text style={[s.caption, { color: palette.muted }]}>No eligible replacement</Text>
    </View>}
  </View> : null;
  const familyHistoryCard = family?.familyCode ? <View style={[cardStyle, desktop && s.desktopLowerCard, !desktop && s.mobileHistoryPanel, !isDark && { backgroundColor: '#F5F9FF', borderColor: '#CCDDFF' }]}>
    <View style={s.sectionHeading}>
      <View style={[s.sectionIcon, { backgroundColor: palette.accentWash }]}><Icon source="history" size={22} color={palette.accent} /></View>
      <View><Text style={[s.cardTitle, { color: palette.heading }]}>Head Change History</Text><Text style={[s.caption, { color: palette.muted }]}></Text></View>
    </View>
    <ScrollView style={s.historyScroll} contentContainerStyle={s.historyScrollContent} nestedScrollEnabled showsVerticalScrollIndicator>
      {historyError ? <Text accessibilityRole="alert" style={[s.inlineAlert, { color: palette.warning, backgroundColor: palette.warningWash }]}>History could not be refreshed: {historyError}</Text> : null}
      {history.length ? <View style={s.timeline}>
        {history.map((item, index) => <View key={item.id ?? `history-${index}`} style={s.timelineRow}>
          <View style={s.timelineRail}><View style={[s.timelineDot, { backgroundColor: palette.accent }]} />{index < history.length - 1 ? <View style={[s.timelineLine, { backgroundColor: palette.border }]} /> : null}</View>
          <View style={[s.historyCard, { backgroundColor: palette.surfaceRaised, borderColor: palette.border }]}>
            <View style={s.actionRow}><View style={[s.sectionIcon, { backgroundColor: palette.accentWash }]}><Icon source="calendar-month-outline" size={21} color={palette.accent} /></View><View style={[s.grow, s.historyHeading]}>
              <Text style={[s.bodyStrong, s.grow, { color: palette.text }]}>{item.previousHeadClientName || 'None'} <Text style={{ color: palette.accent }}>→</Text> {item.newHeadClientName || 'Unknown head'}</Text>
              <Text style={[s.caption, s.historyDate, { color: palette.muted }]}>{formatDateTime(item.changedAt)}</Text>
            </View></View>
          </View>
        </View>)}
      </View> : <Text style={[s.emptyText, helperStyle]}>{historyError ? 'Head change history is unavailable until it can be loaded.' : 'No head changes recorded.'}</Text>}
    </ScrollView>
  </View> : null;

  const headPickerDialog = <Modal transparent visible={headPickerOpen} animationType="fade" onRequestClose={() => setHeadPickerOpen(false)}>
    <View style={s.headPickerBackdrop}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close family head options" style={StyleSheet.absoluteFillObject} onPress={() => setHeadPickerOpen(false)} />
      <View accessibilityViewIsModal style={[s.headPickerCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[s.cardTitle, { color: palette.heading }]}>Select eligible family head</Text>
        <ScrollView style={s.headPickerOptions} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
          {eligibleHeads.map(head => {
            const value = String(head.clientId);
            const isSelected = value === headId;
            return <Pressable preserveLayout key={head.clientId} accessibilityRole="button" accessibilityLabel={`Select ${head.clientName || 'client'} as family head`}
              accessibilityState={{ selected: isSelected }} onPress={() => { setHeadId(value); setHeadPickerOpen(false); }}
              style={({ pressed }) => [s.headPickerOption, { backgroundColor: isSelected ? palette.accentWash : palette.surface, borderColor: palette.border }, pressed && s.pressed]}>
              <Text style={[s.bodyStrong, { color: palette.text }]}>{head.clientName || 'Client'}</Text>
              {isSelected ? <Icon source="check" size={18} color={palette.accent} /> : null}
            </Pressable>;
          })}
        </ScrollView>
      </View>
    </View>
  </Modal>;

  const closeRemoveMember = () => { if (!busy.current) { setRemoveMemberTarget(null); setRemoveError(''); setRemoveReason(''); } };
  const confirmRemoveMember = async () => {
    if (busy.current || !removeMemberTarget || !family?.familyCode) return;
    const target = removeMemberTarget;
    const familyCode = family.familyCode;
    busy.current = true; setWorking(true); setRemoveError(''); setError(''); setNotice('');
    try {
      let targetId = target.id;
      if (!targetId && target.code) {
        const resolved = await api.getAssignedClientProfile(target.code);
        if (resolved.clientCode !== target.code) throw new Error('Client identity could not be confirmed. Refresh the family and retry.');
        targetId = resolved.id;
      }
      if (!targetId) throw new Error('Client ID is unavailable. Refresh family details and try again.');
      const updated = await api.removeFamilyMember(familyCode, targetId, removeReason);
      if (!mounted.current) return;
      setRemoveMemberTarget(null); setRemoveReason('');
      memberRemoveSlides.forEach(slide => slide.setValue(0));
      setClients(rows => rows.map(row => row.id === targetId ? { ...row, familyCode: undefined, familyName: undefined, isFamilyHead: false, relationshipToHead: undefined } : row));
      setSelected(row => row?.id === targetId ? null : row);
      setHeadId('');
      if (targetId === profile?.id || (target.code && target.code === clientCode)) {
        setProfile(current => current ? { ...current, familyCode: undefined, familyName: undefined, familyHeadName: undefined, relationshipToHead: undefined, isFamilyHead: false } : current);
        setFamily(null); setHeads([]); setHistory([]);
      } else {
        setFamily(updated);
        try { await refresh(familyCode); }
        catch { if (mounted.current) setError('Member removed, but family details could not be refreshed. Please use Refresh.'); }
      }
      if (mounted.current) setNotice(`${target.name} removed from the family. The client record has not been deleted.`);
    } catch (cause) { if (mounted.current) setRemoveError(message(cause)); }
    finally { busy.current = false; if (mounted.current) setWorking(false); }
  };
  const removeMemberDialog = <Modal transparent visible={Boolean(removeMemberTarget)} animationType="fade" onRequestClose={closeRemoveMember}>
    <View style={s.removeMemberBackdrop}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close remove member warning" disabled={working} style={StyleSheet.absoluteFillObject} onPress={closeRemoveMember} />
      <View accessibilityViewIsModal style={[s.removeMemberCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={[s.removeMemberIcon, { backgroundColor: palette.errorWash }]}>
          <Icon source="alert-outline" size={28} color={palette.error} />
        </View>
        <Text style={[s.removeMemberTitle, { color: palette.heading }]}>Remove family member?</Text>
        <Text style={[s.removeMemberText, { color: palette.muted }]}>Remove <Text style={{ fontWeight: '900', color: palette.text }}>{removeMemberTarget?.name}</Text> from <Text style={{ fontWeight: '900', color: palette.text }}>{family?.familyName || 'this family'}</Text>?</Text>
        <Text style={[s.caption, { color: palette.muted }]}>Only family membership will be removed. The client record will stay.</Text>
        <TextInput preserveLayout accessibilityLabel="Reason for removing member (optional)" editable={!working} value={removeReason} onChangeText={setRemoveReason} maxLength={500} placeholder="Reason (optional)" placeholderTextColor={palette.muted} style={[s.input, { color: palette.text, backgroundColor: palette.surface, borderColor: palette.border }]} />
        {removeError ? <Text accessibilityRole="alert" style={[s.inlineAlert, { color: palette.error, backgroundColor: palette.errorWash }]}>{removeError}</Text> : null}
        <View style={s.removeMemberActions}>
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Cancel removing family member" disabled={working} onPress={closeRemoveMember}
            style={({ pressed }) => [s.removeMemberCancel, { borderColor: palette.border, backgroundColor: palette.surface }, pressed && s.pressed]}>
            <Text style={[s.removeMemberCancelText, { color: palette.text }]}>Cancel</Text>
          </Pressable>
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Confirm remove family member" accessibilityState={{ disabled: working || !removeMemberTarget, busy: working }}
            disabled={working || !removeMemberTarget} onPress={() => void confirmRemoveMember()} style={({ pressed }) => [s.removeMemberConfirm, working && s.disabled, pressed && s.pressed]}>
            {working ? <ActivityIndicator size="small" color={uiPalette.white} /> : <Icon source="account-remove-outline" size={17} color={uiPalette.white} />}
            <Text style={s.removeMemberConfirmText}>{working ? 'Removing…' : 'Remove'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;

  const closeAddMember = () => {
    if (!busy.current) setAddMemberOpen(false);
  };
  const addModalHeight = Math.max(220, Math.min(height - 32, Math.round(height * 0.5)));
  const addMemberDialog = <Modal transparent visible={addMemberOpen} animationType="fade" onRequestClose={closeAddMember}>
    <View style={s.addModalBackdrop}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close add member dialog" style={StyleSheet.absoluteFillObject} onPress={closeAddMember} />
      <View accessibilityViewIsModal style={[s.addModal, { backgroundColor: palette.surface, borderColor: palette.border, width: Math.max(0, Math.min(width - 36, 560)), height: addModalHeight }]}>
        <LinearGradient
          colors={isDark ? [palette.surfaceRaised, palette.surface] : ['#F3F7FF', uiPalette.white]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={[s.addModalHeader, { borderColor: palette.border }]}
        >
          <View style={[s.addModalIcon, { backgroundColor: palette.accentWash }]}><Icon source="account-plus-outline" size={21} color={palette.accent} /></View>
          <View style={s.grow}>
            <Text style={[s.cardTitle, { color: palette.heading }]}>Add Existing Client</Text>
            <Text style={[s.caption, { color: palette.muted }]}>Search and add a client to this family</Text>
          </View>
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close add member dialog" onPress={closeAddMember} disabled={working}
            style={({ pressed }) => [s.iconButton, { borderColor: palette.border }, pressed && s.pressed]}>
            <Icon source="close" size={19} color={palette.muted} />
          </Pressable>
        </LinearGradient>
        <View style={[s.addModalSearch, { backgroundColor: palette.surfaceRaised, borderColor: palette.border }]}>
          <View style={s.actionRow}>
            <View style={[s.flexibleControl, s.searchBox, { backgroundColor: palette.surface, borderColor: focusedInput === 'search' ? palette.accent : palette.border }, focusedInput === 'search' && s.focusedInput]}>
              <SearchField ref={searchInput} leadingIcon="magnify" leadingIconSize={19} leadingIconColor={palette.accent} accessibilityLabel="Search family clients" editable={!working && Boolean(profile?.id)} value={query}
                onFocus={() => setFocusedInput('search')} onBlur={() => setFocusedInput('')}
                onChangeText={value => { setQuery(value); setSelected(null); if (value.trim().length >= 2) setDirectoryStarted(true); }}
                placeholder="Search by client name (2+ characters)" placeholderTextColor={palette.muted} inputStyle={[s.searchInput, { color: palette.text }]} />
            </View>
            <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Confirm family membership" accessibilityState={{ disabled: !canLink, busy: working }}
              disabled={!canLink} onPress={link}
              style={({ pressed }) => [s.primaryButton, { backgroundColor: palette.accent, minWidth: 76 }, (!canLink || working) && s.disabled, pressed && canLink && s.pressed]}>
              {working ? <ActivityIndicator size="small" color={isDark ? '#102D55' : uiPalette.white} /> : null}
              <Text style={[s.primaryButtonText, { color: isDark ? '#102D55' : uiPalette.white }]}>{working ? 'Adding…' : 'Add'}</Text>
            </Pressable>
          </View>
        </View>
        <ScrollView style={s.addModalScroll} contentContainerStyle={[s.addModalContent, !searching && !selected && s.addModalEmptyContent]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
          {searching && !selected ? <>
            {searchLoading ? <View style={s.inlineStatus}><ActivityIndicator size="small" color={palette.accent} /><Text style={[s.caption, { color: palette.muted }]}>Searching clients… {clients.length} loaded</Text></View> : null}
            {matches.slice(0, 20).map(row => <Pressable preserveLayout key={row.id} accessibilityRole="button" accessibilityLabel={`Select ${row.clientName || 'client'}`}
              onFocus={() => setFocusedInput(`result-${row.id}`)} onBlur={() => setFocusedInput('')}
              onPress={() => setSelected(row)} style={({ pressed }) => [s.resultRow, { backgroundColor: palette.surfaceRaised, borderColor: palette.border }, focusedInput === `result-${row.id}` && s.focusedInput, pressed && s.pressed]}>
              <View style={[s.resultAvatar, { backgroundColor: palette.accentWash }]}><Text style={[s.resultAvatarText, { color: palette.accent }]}>{initials(row.clientName)}</Text></View>
              <View style={s.grow}><Text style={[s.bodyStrong, { color: palette.text }]}>{row.clientName || 'Unnamed client'}</Text><Text style={[s.caption, { color: palette.muted }]}>{row.familyName || row.familyCode || 'No family'}</Text></View>
              <Icon source="chevron-right" size={19} color={palette.muted} />
            </Pressable>)}
            {matches.length > 20 ? <Text style={[s.caption, helperStyle]}>Showing 20 of {matches.length} matches. Type more to narrow the search.</Text> : null}
            {complete && !matches.length ? <View style={[s.searchEmptyState, { backgroundColor: palette.surfaceRaised, borderColor: palette.border }]}>
              <View style={[s.searchEmptyIcon, { backgroundColor: palette.accentWash }]}><Icon source="account-search-outline" size={23} color={palette.accent} /></View>
              <Text style={[s.bodyStrong, { color: palette.heading }]}>No clients found</Text>
              <Text style={[s.caption, { color: palette.muted, textAlign: 'center' }]}>Try a different client name.</Text>
            </View> : null}
            {searchError ? <View>
              <Text accessibilityRole="alert" style={[s.inlineAlert, { color: palette.error, backgroundColor: palette.errorWash }]}>{searchError} Search results may be incomplete.</Text>
              <Pressable preserveLayout accessibilityRole="button" onPress={() => setSearchAttempt(attempt => attempt + 1)} style={s.textAction}><Text style={[s.actionText, { color: palette.accent }]}>Retry client search</Text></Pressable>
            </View> : null}
          </> : null}
          {selected ? <View style={[s.selectedSummary, { backgroundColor: palette.accentWash, borderColor: palette.border }]}>
            <View style={s.selectedHeading}><Icon source="check-circle-outline" size={17} color={palette.accent} /><Text style={[s.eyebrow, { color: palette.accent }]}>SELECTED CLIENT</Text></View>
            <View style={s.selectedRow}>
              <View style={s.grow}><Text style={[s.bodyStrong, { color: palette.heading }]}>{selected.clientName}</Text><Text style={[s.caption, { color: palette.muted }]}>{selected.familyName || selected.familyCode || 'No family'}</Text></View>
              <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Change selected client" disabled={working} onPress={() => setSelected(null)} style={s.textAction}>
                <Icon source="pencil-outline" size={15} color={palette.accent} /><Text style={[s.actionText, { color: palette.accent }]}>Change</Text>
              </Pressable>
            </View>
            {differentFamily ? <Text style={[s.inlineAlert, { color: palette.error, backgroundColor: palette.errorWash }]}>This client belongs to another family. Transfer or merge is not available.</Text>
              : alreadyMember ? <Text style={[s.inlineAlert, { color: palette.warning, backgroundColor: palette.warningWash }]}>This client is already a member of this family.</Text> : <>
                {!targetCode ? <>
                  <TextInput preserveLayout accessibilityLabel="New family name" editable={!working} value={familyName} onChangeText={setFamilyName} maxLength={150}
                    onFocus={() => setFocusedInput('family-name')} onBlur={() => setFocusedInput('')}
                    placeholder="Family name" placeholderTextColor={palette.muted} style={inputStyle('family-name')} />
                  <Text style={[s.caption, { color: palette.muted }]}>Head selection is separate and requires backend eligibility.</Text>
                </> : !family ? <Text style={[s.caption, { color: palette.muted }]}>Add {clientName} to {selected.familyName || selected.familyCode}. The existing family head will stay unchanged.</Text> : null}
                {!family ? relation(`${clientName}: relationship to family head`, currentRelationship, setCurrentRelationship) : null}
                {!selected.familyCode || selected.familyCode !== targetCode ? relation(`${selected.clientName}: relationship to family head`, relationship, setRelationship) : null}
              </>}
          </View> : null}
          {!searching && !selected ? <View style={s.searchEmptyState}>
            <View style={[s.searchEmptyIcon, { backgroundColor: palette.accentWash }]}><Icon source="account-search-outline" size={24} color={palette.accent} /></View>
            <Text style={[s.bodyStrong, { color: palette.heading }]}>Find a client to add</Text>
            <Text style={[s.caption, { color: palette.muted, textAlign: 'center' }]}>Search by client name. Enter at least 2 characters to see matches.</Text>
          </View> : null}
          {!profile?.id && !loading ? <Text accessibilityRole="alert" style={[s.inlineAlert, { color: palette.warning, backgroundColor: palette.warningWash }]}>The current client profile is unavailable. Refresh before adding a member.</Text> : null}
          {error ? <Text accessibilityRole="alert" style={[s.globalAlert, { color: palette.error, backgroundColor: palette.errorWash }]}>{error}</Text> : null}
        </ScrollView>
      </View>
    </View>
  </Modal>;

  const content = <View style={embedded ? s.embeddedBackdrop : s.backdrop}>
      <View style={[s.dialog, embedded ? s.embeddedDialog : { maxWidth: desktop ? 1080 : 560, height: Math.max(0, Math.min(height - 32, desktop ? 636 : 736)) }]}>
        <LinearGradient colors={['#27256E', '#373486', '#51489C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.header}>
          <View  style={[s.headerGlowLarge, { pointerEvents: "none" }]} />
          <View  style={[s.headerGlowSmall, { pointerEvents: "none" }]} />
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Back to client details" accessibilityState={{ disabled: working }} disabled={working}
            onPress={() => { if (!working) { if (embedded) onClose(); else close(); } }}
            onFocus={() => setFocusedInput('header-back')} onBlur={() => setFocusedInput('')}
            style={({ pressed }) => [s.iconButton, s.headerCloseButton, focusedInput === 'header-back' && s.focusedHeaderAction, pressed && s.pressed]}>
            <Icon source="arrow-left" size={19} color={uiPalette.white} />
          </Pressable>
          <View style={[s.headerIcon, { borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.12)' }]}>
            <Icon source="account-group-outline" size={21} color={uiPalette.white} />
          </View>
          <View style={[s.grow, s.headerTitleGroup]}>
            <Text numberOfLines={1} style={[s.title, { color: uiPalette.white, textAlign: 'left' }]}>Manage Family</Text>
          </View>
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Refresh family details" accessibilityState={{ disabled: loading || working, busy: working }}
            disabled={loading || working} onFocus={() => setFocusedInput('header-refresh')} onBlur={() => setFocusedInput('')}
            onPress={retryRefresh} style={({ pressed }) => [s.headerAction, focusedInput === 'header-refresh' && s.focusedHeaderAction, pressed && s.pressed]}>
            {working ? <ActivityIndicator size="small" color={uiPalette.white} /> : <Icon source="refresh" size={17} color={uiPalette.white} />}
            <Text style={s.headerActionText}>{working ? 'Working' : 'Refresh'}</Text>
          </Pressable>
          <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close family manager" accessibilityState={{ disabled: working }} disabled={working} onPress={embedded && onDismiss ? onDismiss : close}
            onFocus={() => setFocusedInput('header-close')} onBlur={() => setFocusedInput('')}
            style={({ pressed }) => [s.iconButton, s.headerCloseButton, focusedInput === 'header-close' && s.focusedHeaderAction, pressed && s.pressed]}>
            <Icon source="close" size={20} color={uiPalette.white} />
          </Pressable>
        </LinearGradient>
        <ScrollView style={[s.scroll, { backgroundColor: palette.surface, borderColor: palette.border }]} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
          {loading ? <View style={s.loadingState}><ActivityIndicator color={palette.accent} /><Text style={[s.body, helperStyle]}>Loading family details…</Text></View> : <>
            {desktop ? <View style={s.desktopLayout}>
              <View style={s.desktopRow}>
                <View style={s.desktopCell}>{familyOverview}</View>
                <View style={[s.desktopCell, s.rightTopColumn]}>{addFamilyAction}{familyHeadCard}</View>
              </View>
              {family?.familyCode ? <View style={s.desktopBottomRow}>
                {familyMembersCard}
                {familyHistoryCard}
              </View> : null}
            </View> : null}
            {!desktop ? <View style={s.columns}>
              {addFamilyAction}
              <View style={s.column}>{familyOverview}{familyHeadCard}</View>
              <View style={s.column}>{familyMembersCard}{familyHistoryCard}</View>
            </View> : null}
            {error ? <Text accessibilityRole="alert" style={[s.globalAlert, { color: palette.error, backgroundColor: palette.errorWash }]}>{error}</Text> : null}
            {notice ? <Text accessibilityLiveRegion="polite" style={[s.globalAlert, { color: palette.success, backgroundColor: palette.successWash }]}>{notice}</Text> : null}
          </>}
        </ScrollView>
      </View>
    </View>;
  return <>{embedded ? content : <Modal transparent visible animationType="fade" onRequestClose={close}>{content}</Modal>}{headPickerDialog}{removeMemberDialog}{addMemberDialog}</>;
}

const s = StyleSheet.create({
  embeddedBackdrop: { flex: 1, minHeight: 0 },
  embeddedDialog: { flex: 1, minHeight: 0, borderRadius: 14 },
  backdrop: { flex: 1, padding: 12, backgroundColor: 'rgba(15,23,42,0.64)', alignItems: 'center', justifyContent: 'center' },
  addModalBackdrop: { flex: 1, padding: 18, backgroundColor: 'rgba(15,23,42,0.58)', alignItems: 'center', justifyContent: 'center' },
  addModal: { width: '100%', maxWidth: 560, borderWidth: 1, borderRadius: 18, overflow: 'hidden', ...theme.shadow.card },
  addModalHeader: { minHeight: 72, paddingHorizontal: 17, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1 },
  addModalIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  addModalSearch: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, borderBottomWidth: 1 },
  addModalScroll: { flex: 1, minHeight: 0 },
  addModalContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 10 },
  addModalEmptyContent: { flexGrow: 1, justifyContent: 'center' },
  dialog: { width: '100%', borderRadius: 18, overflow: 'hidden', flexShrink: 1, gap: 12 },
  header: { minHeight: 94, paddingHorizontal: 16, paddingVertical: 13, position: 'relative', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16 },
  headerGlowLarge: { position: 'absolute', width: 210, height: 210, right: -52, top: -132, borderRadius: 105, backgroundColor: 'rgba(167,139,250,0.2)' },
  headerGlowSmall: { position: 'absolute', width: 92, height: 92, left: 190, bottom: -72, borderRadius: 46, backgroundColor: 'rgba(255,255,255,0.08)' },
  headerIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 12 },
  headerEyebrow: { color: '#C4B5FD', fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
  grow: { flex: 1, minWidth: 0 },
  title: { marginTop: 1, fontSize: fontTokens.heading, fontWeight: '900', letterSpacing: -0.3 },
  headerSubtitle: { marginTop: 2, fontSize: fontTokens.small },
  headerAction: { minHeight: 40, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)' },
  headerActionText: { color: uiPalette.white, fontSize: fontTokens.small, fontWeight: '800' },
  iconButton: { width: 42, height: 42, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerCloseButton: { borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.12)' },
  focusedHeaderAction: { borderWidth: 2, borderColor: '#D8D6FF' },
  scroll: { flex: 1, minHeight: 0, borderWidth: 1, borderRadius: 16 },
  content: { padding: 18, paddingBottom: 24, gap: 18 },
  columns: { gap: 18 },
  column: { gap: 16, minHeight: 0 },
  desktopLayout: { gap: 18 },
  desktopRow: { flexDirection: 'row', alignItems: 'stretch', gap: 18 },
  topCard: { flexGrow: 1, flexShrink: 0 },
  headerFamilyInfo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 4 },
  headerTitleGroup: { alignItems: 'flex-start', justifyContent: 'center' },
  desktopBottomRow: { flexDirection: 'row', alignItems: 'stretch', gap: 18 },
  desktopCell: { flex: 1, minWidth: 0 },
  rightTopColumn: { gap: 18 },
  desktopLowerCard: { flex: 1, minWidth: 0, height: 250 },
  card: { padding: 15, gap: 13, borderWidth: 1, borderRadius: 16, ...theme.shadow.card },
  overview: { borderWidth: 1, borderRadius: 16, overflow: 'hidden', ...theme.shadow.card },
  overviewHero: { minHeight: 190, padding: 20, position: 'relative', justifyContent: 'center', gap: 18 },
  heroFamilyIdentity: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.14)', zIndex: 1 },
  heroFamilyCode: { textAlign: 'right', marginLeft: 'auto', fontSize: fontTokens.caption, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.07)' },
  heroFamilyName: { flexShrink: 1, fontSize: 17, fontWeight: '700', color: uiPalette.white },
  heroHeadRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, width: '100%' },
  heroTags: { marginLeft: 'auto', alignItems: 'flex-end', justifyContent: 'center', gap: 8, zIndex: 1 },
  heroMemberCount: { width: 110, minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(255,255,255,0.09)' },
  heroArt: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 142, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  heroArtCircleLarge: { position: 'absolute', width: 92, height: 92, top: -18, right: 7, borderRadius: 46, backgroundColor: 'rgba(255,255,255,0.05)' },
  heroArtCircleSmall: { position: 'absolute', width: 66, height: 66, bottom: -19, left: 3, borderRadius: 33, backgroundColor: 'rgba(255,255,255,0.04)' },
  heroArtIcon: { opacity: 0.045, transform: [{ translateX: 9 }, { translateY: 9 }] },
  heroAvatar: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', backgroundColor: '#F3F7FF', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  heroInitials: { fontSize: 25, fontWeight: '800', color: '#102D62' },
  heroCopy: { flex: 1, minWidth: 120, zIndex: 1 },
  heroName: { fontSize: 19, fontWeight: '800', marginBottom: 5, color: uiPalette.white },
  heroClientCode: { fontSize: fontTokens.small, color: '#DEE8FF' },
  heroHeadBadge: { width: 110, minHeight: 28, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#DF315B' },
  heroBadgeText: { fontSize: fontTokens.small, fontWeight: '800', color: uiPalette.white },
  memberCount: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 18 },
  addMemberAction: { minHeight: 34, borderWidth: 1, borderRadius: 11, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  memberActionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  memberActionButton: { borderRadius: 12, overflow: 'hidden', ...theme.shadow.card },
  memberActionFace: { minHeight: 44, paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  memberActionLabel: { fontSize: fontTokens.bodySmall, fontWeight: '800', color: uiPalette.white },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flexibleControl: { flex: 1, minWidth: 0 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: fontTokens.bodyLarge, fontWeight: '800', letterSpacing: -0.2 },
  caption: { fontSize: fontTokens.small, lineHeight: 16 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  sectionTitle: { fontSize: fontTokens.bodySmall, fontWeight: '800' },
  countPill: { minWidth: 24, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, textAlign: 'center', fontSize: fontTokens.caption, fontWeight: '800', overflow: 'hidden' },
  headSummary: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12 },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  bodyStrong: { fontSize: fontTokens.bodySmall, lineHeight: 17, fontWeight: '700' },
  body: { fontSize: fontTokens.bodySmall, lineHeight: 18 },
  memberList: { gap: 8 },
  memberListGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'flex-start', flexGrow: 1 },
  memberCard: { position: 'relative', width: '100%', minHeight: 64, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 13, overflow: 'hidden' },
  memberCardGrid: { width: '48%', marginBottom: 8, padding: 9, gap: 8 },
  memberRemoveReveal: { position: 'absolute', right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: '#C6283B', overflow: 'hidden' },
  memberRemoveRevealed: { width: 78, opacity: 1 },
  memberRemoveMobile: { width: 72, opacity: 1 },
  memberRemoveButton: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', gap: 3 },
  memberRemoveText: { color: uiPalette.white, fontSize: 9, fontWeight: '800' },
  memberListScroll: { flex: 1, minHeight: 0 },
  memberCardHead: { borderWidth: 1.5 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: fontTokens.bodyMedium, fontWeight: '800' },
  memberDetails: { flex: 1, minWidth: 0, gap: 4 },
  memberNameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  badge: { paddingHorizontal: 7, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: 20 },
  badgeText: { fontSize: 9, fontWeight: '700' },
  emptyText: { fontSize: fontTokens.bodySmall, lineHeight: 18 },
  inlineAlert: { padding: 9, borderRadius: 9, fontSize: fontTokens.small, lineHeight: 16, overflow: 'hidden' },
  timeline: { gap: 1 },
  timelineRow: { flexDirection: 'row', gap: 9, minHeight: 58 },
  timelineRail: { width: 14, alignItems: 'center' },
  timelineDot: { width: 9, height: 9, marginTop: 5, borderRadius: 5 },
  timelineLine: { width: 1, flex: 1, marginTop: 3 },
  historyCard: { flex: 1, marginBottom: 8, padding: 12, gap: 5, borderWidth: 1, borderRadius: 13 },
  historyHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  historyDate: { maxWidth: 125, flexShrink: 1, textAlign: 'right' },
  mobileHistoryPanel: { height: 300 },
  historyScroll: { flex: 1, minHeight: 0 },
  historyScrollContent: { gap: 4, paddingBottom: 4 },
  emptyIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  searchBox: { minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 12 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 8, paddingHorizontal: 0, borderWidth: 0, outlineWidth: 0, outlineColor: 'transparent', backgroundColor: 'transparent', fontSize: fontTokens.bodySmall },
  focusedInput: { borderWidth: 2 },
  inlineStatus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultRow: { minHeight: 54, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 10 },
  resultAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  resultAvatarText: { fontSize: fontTokens.caption, fontWeight: '800' },
  pressed: { opacity: 0.78 },
  selectedSummary: { padding: 11, gap: 10, borderWidth: 1, borderRadius: 11 },
  searchEmptyState: { flex: 1, minHeight: 140, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20, borderWidth: 1, borderRadius: 14 },
  searchEmptyIcon: { width: 48, height: 48, marginBottom: 3, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  selectedHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  textAction: { minHeight: 38, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionText: { fontSize: fontTokens.small, fontWeight: '700' },
  helperNote: { fontSize: fontTokens.small, lineHeight: 16 },
  field: { gap: 5 },
  headChangeControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headSelectControl: { flex: 3, minWidth: 0 },
  headSelectButton: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, borderWidth: 1, borderRadius: 9 },
  headSelectText: { flex: 1, minWidth: 0, fontSize: fontTokens.bodySmall },
  headChangeButton: { flex: 1, minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  headReasonControl: { flex: 6, minWidth: 0 },
  headReasonInput: { width: '100%', minWidth: 0, minHeight: 44 },
  headPickerBackdrop: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,23,42,0.58)' },
  headPickerCard: { width: '100%', maxWidth: 420, maxHeight: '70%', padding: 16, gap: 12, borderWidth: 1, borderRadius: 16, ...theme.shadow.card },
  headPickerOptions: { flexShrink: 1 },
  headPickerOption: { minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 10, marginBottom: 8 },
  removeMemberBackdrop: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,23,42,0.58)' },
  removeMemberCard: { width: '100%', maxWidth: 430, padding: 22, alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, ...theme.shadow.card },
  removeMemberIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  removeMemberTitle: { fontSize: fontTokens.heading, fontWeight: '900', textAlign: 'center' },
  removeMemberText: { fontSize: fontTokens.bodySmall, lineHeight: 18, textAlign: 'center' },
  removeMemberActions: { width: '100%', marginTop: 4, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  removeMemberCancel: { minHeight: 44, minWidth: 112, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 10 },
  removeMemberCancelText: { fontSize: fontTokens.bodySmall, fontWeight: '800' },
  removeMemberConfirm: { minHeight: 44, minWidth: 112, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, backgroundColor: '#C6283B' },
  removeMemberConfirmText: { fontSize: fontTokens.bodySmall, fontWeight: '800', color: uiPalette.white },
  label: { fontSize: fontTokens.small, fontWeight: '600' },
  input: { width: '100%', minHeight: 42, paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderRadius: 9, fontSize: fontTokens.bodySmall },
  pickerShell: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: 9, overflow: 'hidden' },
  picker: { minHeight: 42, width: '100%' },
  primaryButton: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 10 },
  primaryButtonText: { fontSize: fontTokens.bodySmall, fontWeight: '800', textAlign: 'center' },
  disabled: { opacity: 0.5 },
  emptyNotice: { padding: 11, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 10 },
  globalAlert: { padding: 11, borderRadius: 10, fontSize: fontTokens.bodySmall, lineHeight: 18, overflow: 'hidden' },
  loadingState: { flex: 1, minHeight: 230, alignItems: 'center', justifyContent: 'center', gap: 10 },
});
