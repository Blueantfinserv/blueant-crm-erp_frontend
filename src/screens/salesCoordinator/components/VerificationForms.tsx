import { PcPopupHeader } from './PcPopupHeader';
import { Badge } from '../../../components/ui/Badge';
import { Surface } from '../../../components/ui/Surface';
import { palette, fontTokens } from '../../../theme/designTokens';
import { NotVerifyButton } from './NotVerifyButton';
import { ClientVerificationWorkspace } from './ClientVerificationWorkspace';
import { MobileDetailSection } from './MobileDetailSection';
import { createElement,useEffect,useState } from 'react';
import { clientMeetingApi } from '../../../api/clientMeeting';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Input as TextInput } from '../../../components/ui/Input';
import { SearchField } from '../../../components/ui/SearchField';
import { Icon } from 'react-native-paper';
import { VerificationDropdown } from '../../../components/VerificationDropdown';
import type { MeetingResponse } from '../../../types/meeting';
import { popupStyles,styles,verificationStyles } from '../../salesCoordinatorStyles';
import { AGE_GROUP_LABELS,AGE_GROUP_OPTIONS,BEST_TIME_OPTIONS,CLIENT_POSITION_OPTIONS,clientBusinessDefinition,FIELDS,HOURS,JOINED_PERSON_NAMES,MEETING_WITH_OPTIONS,NOT_CONDUCTED_FIELDS,POPUP_MIN_HEIGHT_FOR_NO_SCROLL,POPUP_STACK_WIDTH,POSITION_OPTIONS,PRIOR_INVESTMENT_OPTIONS,PROFESSION_LABELS,PROFESSION_OPTIONS } from '../coordinatorConstants';
import type { ClientBusinessType,ClientVerificationForm,VerificationForm } from '../coordinatorTypes';
import { isNotConductedMeeting,isValidAmount,isVerificationFieldVisible,localToday } from '../coordinatorUtils';
import { DatePickerField } from './CoordinatorCalendars';
import { SubmitButton } from './CoordinatorControls';
import { Details } from './MeetingDetails';
import { PcAmbientLight } from './PcAmbientLight';
import { useAppTheme } from '../../../theme/ThemeProvider';

function JoinedPersonDropdown({ value, onChange, dark = false }: { value: string; onChange: (value: string) => void; dark?: boolean }) {
  const names: readonly string[] = JOINED_PERSON_NAMES;
  // Existing verification drafts may contain a name entered before this dropdown was introduced.
  const options = value && !names.includes(value) ? [...names, value] : names;
  return <VerificationDropdown label="Person Name" value={value} onChange={onChange}
    options={[{ label: 'Select person name', value: '' }, ...options.map(name => ({ label: name, value: name }))]} dark={dark} />;
}

export const verificationPopupCss = `
#blueant-verification-popup { box-sizing: border-box; }
#blueant-verification-popup #blueant-pc-pending-sidebar { background-color: #F3F6FC; border-color: #D7E5FC; }
#blueant-verification-popup #blueant-pc-pending-sidebar * { color: #172B50 !important; }
#blueant-verification-popup #blueant-pc-pending-sidebar div:not([role="button"]):not([role="link"]) { background-color: transparent !important; border-color: rgba(180,198,229,.72) !important; }
#blueant-verification-popup #blueant-pc-pending-sidebar #blueant-pc-sidebar-info-card,
#blueant-verification-popup #blueant-pc-pending-sidebar #blueant-pc-sidebar-location-card { background-color: #FFFFFF !important; border-color: #D8E6FB !important; }
#blueant-verification-popup #blueant-pc-pending-sidebar [role="link"] { background-color: #F8FAFF !important; border-color: #C8DFFA !important; }

html[data-blueant-theme="dark"] #blueant-pc-workflow-modal #blueant-pc-mobile-actions { background-color: transparent !important; }
html[data-blueant-theme="dark"] #blueant-pc-workflow-modal #blueant-pc-mobile-footer { background-color: #0D1B2E !important; }
#blueant-client-verification-body { scrollbar-width: thin; scrollbar-color: #BCC7DE transparent; }
#blueant-client-verification-body::-webkit-scrollbar { width: 5px; }
#blueant-client-verification-body::-webkit-scrollbar-thumb { border-radius: 99px; background: #BCC7DE; }
#blueant-client-verification-body::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
#blueant-client-verification input:focus-visible, #blueant-client-verification textarea:focus-visible {
  outline: none; border-color: #8EA9EA; box-shadow: 0 0 0 3px rgba(59, 100, 220, .08);
}
#blueant-business-category-list {
  scrollbar-width: thin;
  scrollbar-color: #BCC7DE transparent;
}
#blueant-business-category-list::-webkit-scrollbar { width: 5px; background: transparent; }
#blueant-business-category-list::-webkit-scrollbar-track { background: transparent; }
#blueant-business-category-list::-webkit-scrollbar-thumb { background: #BCC7DE; border-radius: 99px; }
#blueant-business-category-list::-webkit-scrollbar-thumb:hover { background: #8799BC; }
#blueant-business-category-list::-webkit-scrollbar-button { display: none; width: 0; height: 0; }

#blueant-verification-fields select {
  appearance: none !important; -webkit-appearance: none !important;
  width: 100%; min-width: 0; height: 40px !important; min-height: 40px !important;
  border: 1px solid #D5E1F1 !important; border-radius: 9px !important;
  padding: 0 32px 0 10px !important; background-color: #FFFFFF;
  color: #1E3353; font-size: 12px !important; line-height: normal;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23647793' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 9px center;
  cursor: pointer; transition: border-color .15s, box-shadow .15s;
}
#blueant-verification-fields select:hover { border-color: #9DB7E4 !important; }
#blueant-verification-fields select:focus-visible,
#blueant-verification-fields input:focus-visible {
  outline: 2px solid #2563EB; outline-offset: 1px;
  border-color: #2563EB !important;
}
#blueant-verification-fields select:disabled { background-color: #EFF3F8; color: #8693A8; cursor: not-allowed; }
#blueant-verification-fields input { min-width: 0; height: 40px !important; box-sizing: border-box; }
`;

export function LeadVerificationPopup({ meeting, form, setForm, submitError, autofillWarning, submitting, onSubmit, onClose, onReject, onHold }: {
  meeting: MeetingResponse; form: VerificationForm; setForm: React.Dispatch<React.SetStateAction<VerificationForm>>;
  submitError: string | null; autofillWarning?: string | null; submitting: boolean; onSubmit: () => void; onClose: () => void; onReject?: (reason: string) => Promise<void>; onHold?: () => void;
}) {
  const { isDark } = useAppTheme();
  const { width, height } = useWindowDimensions();
  // Browser zoom viewport ko chhota karta hai. Isliye layout sirf real mobile width par stack hota hai.
  // Height kam ho to 2 columns rahte hain, bas poora popup scroll hota hai.
  const stacked = width < POPUP_STACK_WIDTH;
  // Expanded meeting remarks can exceed even a tall desktop viewport.
  const scrollable = true;
  const Container = scrollable ? ScrollView : View;
  const visitOnly = isNotConductedMeeting(meeting);
  if (stacked) return <View nativeID="blueant-pc-mobile-verification" style={[{ maxHeight: Math.max(240, height - 40), flexShrink: 1, backgroundColor: isDark ? '#10233D' : '#F7FAFF' }]}>
    <PcPopupHeader title={meeting.clientName ?? meeting.meetingCode ?? 'Meeting details'} eyebrow="PENDING VERIFICATION" onClose={onClose} closeLabel="Close meeting verification" />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 10, gap: 10 }}>
      {Platform.OS === 'web' ? createElement('style', null, verificationPopupCss) : null}
      <MobileDetailSection title="Client information and location"><Details meeting={meeting} visitOnly={visitOnly} presentation="sidebar" /></MobileDetailSection>
      <Details meeting={meeting} visitOnly={visitOnly} presentation="summary" hideMeetingDate />
      <Surface preserveLayout style={[popupStyles.formCard, { padding: 10 }]}><Text style={{ fontSize: fontTokens.bodyMedium, fontWeight: '800', color: isDark ? '#FFFFFF' : '#172B50' }}>{visitOnly ? 'Verify Location Visit' : 'PC Additional Information'}</Text>{autofillWarning ? <Text style={styles.help}>{autofillWarning}</Text> : null}<View nativeID="blueant-verification-fields" style={[styles.formGrid, popupStyles.formGrid]}>{(visitOnly ? NOT_CONDUCTED_FIELDS : FIELDS).map(field => <VerificationFormField key={field.key} field={field} form={form} setForm={setForm} />)}</View>{submitError ? <Text style={styles.error}>{submitError}</Text> : null}</Surface>
    </ScrollView>
    <View nativeID="blueant-pc-mobile-footer" style={{ position: 'relative', overflow: 'hidden', padding: 10, borderTopWidth: 1, borderTopColor: isDark ? '#29415F' : '#DFE7F4', backgroundColor: isDark ? '#0D1B2E' : '#FFFFFF' }}>
      <PcAmbientLight variant="header" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: isDark ? 0.25 : 0.08 }} />
      <View nativeID="blueant-pc-mobile-actions" style={{ flexDirection: 'row', alignItems: 'stretch', gap: 6, zIndex: 1, backgroundColor: 'transparent' }}>
        {onHold ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Hold verification" disabled={submitting} onPress={onHold} style={[{ flex: 1, minWidth: 0, height: 40, paddingHorizontal: 4, borderRadius: 10, borderWidth: 1, borderColor: '#FCD34D', backgroundColor: palette.warningSoft, alignItems: 'center', justifyContent: 'center', opacity: submitting ? 0.5 : 1 }, isDark && popupStyles.holdDark]}><Text nativeID="blueant-pc-hold-label" numberOfLines={1} style={[{ color: palette.warning, fontWeight: '800', fontSize: 11, lineHeight: 14 }, isDark && popupStyles.actionTextDark]}>Hold</Text></Pressable> : null}
        {onReject ? <View style={{ flex: 1, minWidth: 0 }}><NotVerifyButton onReject={onReject} disabled={submitting} compact dark={isDark} /></View> : null}
        <View style={{ flex: 1.15, minWidth: 0, justifyContent: 'center' }}><SubmitButton submitting={submitting} onPress={onSubmit} label={visitOnly ? 'Verify Visit' : 'Verify Meeting'} blue compact dark={isDark} /></View>
      </View>
    </View>
  </View>;
  return <Container nativeID="blueant-verification-popup" style={scrollable ? popupStyles.scroll : popupStyles.layout} {...(scrollable ? { contentContainerStyle: [popupStyles.layout, stacked && popupStyles.stacked], keyboardShouldPersistTaps: 'handled' as const } : {})}>
    {Platform.OS === 'web' ? createElement('style', null, verificationPopupCss) : null}
    <View nativeID="blueant-pc-pending-sidebar" style={[popupStyles.sidebar, { backgroundColor: '#F3F6FC' }, stacked && popupStyles.sidebarStacked]}>
      <PcAmbientLight variant="sidebar" style={[popupStyles.sidebarGlow, { opacity: 0.18 }]} />
      <View style={popupStyles.status}><View style={popupStyles.statusDot} /><Text style={popupStyles.statusText}>PENDING VERIFICATION</Text></View>
      <Text style={popupStyles.clientName}>{meeting.clientName ?? meeting.meetingCode}</Text>
      <Details meeting={meeting} visitOnly={visitOnly} presentation="sidebar" />
    </View>
    <View style={popupStyles.main}>
      <View style={[popupStyles.heading, popupStyles.headingDark]}>
        <PcAmbientLight variant="header" style={popupStyles.headingGlow} />
        <View style={[popupStyles.headingIcon, popupStyles.headingIconDark]}><Icon source="calendar-check-outline" size={28} color={palette.white} /></View>
        <View nativeID="blueant-pc-meeting-heading-copy" style={popupStyles.headingCopy}><Text style={[popupStyles.title, popupStyles.titleDark]}>Meeting Details</Text></View>
        <Pressable preserveLayout accessibilityLabel="Close meeting verification" onPress={onClose} style={[popupStyles.close, popupStyles.closeDark]}><Icon source="close" size={23} color={palette.white} /></Pressable>
      </View>
      <View style={popupStyles.mainBody}>
        <Details meeting={meeting} visitOnly={visitOnly} presentation="summary" hideMeetingDate />
        <Surface preserveLayout style={popupStyles.formCard}>
          <View style={popupStyles.formHeading}><Icon source="file-document-outline" size={20} color={palette.primary} /><Text style={popupStyles.formTitle}>{visitOnly ? 'Verify Location Visit' : 'PC Additional Information'}</Text></View>
          {visitOnly ? <Text style={styles.help}>Confirm only the date and time of this visited-but-not-met record.</Text> : null}
          {autofillWarning ? <Text style={styles.help}>{autofillWarning}</Text> : null}
          <View nativeID="blueant-verification-fields" style={[styles.formGrid, popupStyles.formGrid]}>{(visitOnly ? NOT_CONDUCTED_FIELDS : FIELDS).map((field) => <VerificationFormField key={field.key} field={field} form={form} setForm={setForm} />)}</View>
          {submitError ? <Text style={styles.error}>{submitError}</Text> : null}
        </Surface>
        <View style={popupStyles.footer}>
          <View style={popupStyles.submitWrap}><View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10 }}>{onHold ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Hold verification" disabled={submitting} onPress={onHold} style={[{ flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 8, borderRadius: 11, borderWidth: 1, borderColor: '#FCD34D', backgroundColor: palette.warningSoft, alignItems: 'center', justifyContent: 'center', opacity: submitting ? 0.5 : 1 }, isDark && popupStyles.holdDark]}><Text nativeID="blueant-pc-hold-label" style={[{ color: palette.warning, fontWeight: '800' }, isDark && popupStyles.actionTextDark, isDark && { backgroundColor: '#493617' }]}>Hold</Text></Pressable> : null}{onReject ? <View style={{ flex: 1, minWidth: 0 }}><NotVerifyButton onReject={onReject} disabled={submitting} dark={isDark} /></View> : null}<View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}><SubmitButton submitting={submitting} onPress={onSubmit} label={visitOnly ? 'Verify Visit' : 'Verify Meeting'} blue dark={isDark} /></View></View></View>
        </View>
      </View>
    </View>
  </Container>;
}

export function ClientVerificationFields({ meeting, form, setForm, submitError, autofillWarning, submitting, onSubmit, onClose, onReject, onHold }: { onClose?: () => void; onReject?: (reason: string) => Promise<void>; onHold?: () => void; meeting: MeetingResponse; form: ClientVerificationForm; setForm: React.Dispatch<React.SetStateAction<ClientVerificationForm>>; submitError: string | null; autofillWarning?: string | null; submitting: boolean; onSubmit: () => void }) {
  const { isDark } = useAppTheme();
  const compact = useWindowDimensions().width < (onClose ? 1000 : POPUP_STACK_WIDTH);
  const notConducted = isNotConductedMeeting(meeting);
  const workspace = Boolean(onClose);
  const [businessOptions, setBusinessOptions] = useState<string[]>([]);
  const [businessOptionsLoading, setBusinessOptionsLoading] = useState(false);
  const [businessOptionsError, setBusinessOptionsError] = useState<string | null>(null);
  const [businessOptionsRetry, setBusinessOptionsRetry] = useState(0);
  const [businessSearch, setBusinessSearch] = useState('');
  useEffect(() => {
    if (notConducted || form.businessGenerated !== 'YES' || businessOptions.length) return;
    let cancelled = false;
    setBusinessOptionsLoading(true);
    setBusinessOptionsError(null);
    clientMeetingApi.getBusinessOptions().then(options => {
      if (!cancelled) setBusinessOptions(options);
    }).catch(error => {
      if (!cancelled) setBusinessOptionsError(error instanceof Error ? error.message : 'Business options could not be loaded.');
    }).finally(() => { if (!cancelled) setBusinessOptionsLoading(false); });
    return () => { cancelled = true; };
  }, [notConducted, form.businessGenerated, businessOptions.length, businessOptionsRetry]);
  const amountError = Boolean(submitError?.startsWith('Enter a valid amount'));
  const update = <K extends keyof ClientVerificationForm>(key: K, value: ClientVerificationForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  const dateField = (label: string, key: 'newMeetingDate' | 'meetingDate') => <DatePickerField key={key} label={label} value={form[key]} placeholder="Choose date" maxDate={localToday()} onSelect={(value) => update(key, value)} style={verificationStyles.field} controlStyle={workspace ? { height: 40 } : undefined} dark={isDark} />;
  const remarksField = <View style={[styles.field, verificationStyles.field, workspace && { width: '100%', minWidth: 0, flexGrow: 0 }]}><Text style={styles.fieldLabel}>Remarks</Text><TextInput preserveLayout value={form.remarks} onChangeText={(value) => update('remarks', value)} placeholder="Verification remarks" placeholderTextColor={palette.subtle} multiline style={[styles.input, verificationStyles.input, verificationStyles.textarea, workspace && { height: 40, minHeight: 40, borderColor: '#DFE6F2', backgroundColor: '#F8FAFF' }]} /></View>;
  const select = (label: string, key: 'aloneWith' | 'businessGenerated' | 'blueantAppUsed' | 'position', options: readonly string[]) => <View key={key} style={[styles.field, verificationStyles.field]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <VerificationDropdown hidePlaceholderOption label={label} value={form[key]} disabled={key === 'blueantAppUsed' && form.blueantAppLocked} dark={isDark}
      onChange={(next) => {
        if (key === 'aloneWith' && next === 'SELF') setForm((current) => ({ ...current, aloneWith: next, personName: '', position: '' }));
        else if (key === 'businessGenerated' && next !== 'YES') setForm((current) => ({ ...current, businessGenerated: next, businessItems: [] }));
        else update(key, next);
      }}
      options={[{ label: key === 'blueantAppUsed' ? 'Select Yes / No' : `Select ${label.toLowerCase()}`, value: '' }, ...options.map(option => ({ value: option,
        label: option === 'SOMEONE' ? 'Someone' : option === 'SELF' ? 'Alone' : option === 'SUPER_ADMIN' ? 'Super Admin' : option === 'TL' ? 'Team Leader' : option === 'SM' ? 'Sales Manager' : option,
      }))]} />
  </View>;
  const toggleBusinessItem = (businessType: ClientBusinessType) => setForm((current) => ({
    ...current,
    businessItems: current.businessItems.some((item) => item.businessType === businessType)
      ? current.businessItems.filter((item) => item.businessType !== businessType)
      : [...current.businessItems, { businessType, amount: '' }],
  }));
  const updateBusinessAmount = (businessType: ClientBusinessType, amount: string) => setForm((current) => ({
    ...current,
    businessItems: current.businessItems.map((item) => item.businessType === businessType ? { ...item, amount } : item),
  }));
  const amountItems = form.businessItems.filter(item => clientBusinessDefinition(item.businessType).requiresAmount);
  const selectedBusinessDetails = () => amountItems.length ? <View style={verificationStyles.investmentDetailsGrid}>{amountItems.map((item, index) => {
    const definition = clientBusinessDefinition(item.businessType);
    const invalid = amountError && (definition.requiresAmount || item.amount.trim()) && !isValidAmount(item.amount);
    return <View key={item.businessType} style={[verificationStyles.investmentDetailCard, workspace && { width: '15.8%' }, [verificationStyles.amountToneBlue, verificationStyles.amountToneTeal, verificationStyles.amountToneAmber][index % 3], compact && { minWidth: 0, width: '100%' }]}><View style={verificationStyles.investmentDetailHeading}><View style={verificationStyles.investmentDetailIcon}><Icon source={definition.icon} size={14} color="#3156C8" /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={verificationStyles.investmentDetailTitle}>{definition.label}</Text></View></View><View style={verificationStyles.investmentInputField}><TextInput preserveLayout value={item.amount} onChangeText={(amount) => updateBusinessAmount(item.businessType, amount)} accessibilityLabel={`${definition.label} amount (required)`} placeholder="Enter amount" placeholderTextColor={palette.subtle} keyboardType="numeric" style={[styles.input, verificationStyles.input, { height: 26, paddingVertical: 2 }, invalid && verificationStyles.investmentInputInvalid]} />{invalid ? <Text style={verificationStyles.investmentInputError}>Enter 0 or a positive number.</Text> : null}</View></View>;
  })}</View> : null;
  const [selectedHour = ''] = form.meetingTime.split(':');
  const meetingTime = <View style={[styles.field, verificationStyles.field]}><Text style={styles.fieldLabel}>Meeting Time</Text>
    <VerificationDropdown hidePlaceholderOption label="Meeting Time" value={selectedHour} dark={isDark} onChange={(hour) => update('meetingTime', hour ? `${hour}:00:00` : '')}
      options={[{ label: 'Select hour', value: '' }, ...HOURS.map(hour => ({ label: hour, value: hour }))]} />
  </View>;
  const categories = form.businessGenerated === 'YES' ? <View style={[verificationStyles.investmentPanel, workspace && { flex: 1, minHeight: 0, backgroundColor: '#F3F6FF', borderColor: '#DCE4F7', borderRadius: 14, padding: 12 }]}>
          <View style={verificationStyles.investmentPanelHeader}>
            <View style={verificationStyles.investmentPanelIcon}><Icon source="briefcase-outline" size={18} color={palette.violet} /></View>
            <View style={verificationStyles.investmentPanelCopy}><Text style={verificationStyles.investmentPanelTitle}>Business Details</Text></View>
            <Badge preserveLayout style={verificationStyles.businessCount}><Text style={verificationStyles.businessCountText}>{form.businessItems.length} selected</Text></Badge>
            <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Clear selected business categories" disabled={!form.businessItems.length} onPress={() => setForm(current => ({ ...current, businessItems: [] }))} style={({ pressed }) => ({ paddingVertical: 6, paddingHorizontal: 4, opacity: !form.businessItems.length ? 0.4 : pressed ? 0.6 : 1 })}><Text style={{ color: palette.danger, fontSize: fontTokens.caption, fontWeight: '700' }}>Clear</Text></Pressable>
          </View>
          <View style={verificationStyles.businessSearch}><SearchField leadingIcon="magnify" leadingIconSize={17} leadingIconColor={palette.subtle} value={businessSearch} onChangeText={setBusinessSearch} placeholder="Search categories" placeholderTextColor={palette.subtle} accessibilityLabel="Search business categories" inputStyle={verificationStyles.businessSearchInput} onClear={() => setBusinessSearch('')} clearAccessibilityLabel="Clear category search" clearIcon="close" clearIconColor={palette.muted} /></View>
          {businessOptionsLoading ? <Text style={styles.help}>Loading business options...</Text> : null}
          {businessOptionsError ? <View><Text style={styles.error}>{businessOptionsError}</Text><Pressable preserveLayout accessibilityRole="button" onPress={() => setBusinessOptionsRetry(value => value + 1)}><Text style={styles.help}>Retry business options</Text></Pressable></View> : null}
          <ScrollView nativeID="blueant-business-category-list" showsVerticalScrollIndicator={Platform.OS === 'web'} style={workspace ? (compact ? { maxHeight: 300 } : { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0 }) : verificationStyles.businessOptionsScroll} nestedScrollEnabled contentContainerStyle={verificationStyles.referenceTypes}>
            {businessOptions.filter(type => clientBusinessDefinition(type).label.toLowerCase().includes(businessSearch.trim().toLowerCase())).map((type) => {
              const definition = clientBusinessDefinition(type);
              const chosen = form.businessItems.some((item) => item.businessType === definition.type);
              return <Pressable preserveLayout key={definition.type} accessibilityRole="checkbox" accessibilityState={{ checked: chosen }} accessibilityLabel={definition.label} onPress={() => toggleBusinessItem(definition.type)} style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [verificationStyles.referenceType, compact && { width: '48%', minWidth: 0 }, workspace && { width: '100%', minHeight: 34 }, hovered && verificationStyles.businessOptionHovered, chosen && verificationStyles.referenceTypeSelected, pressed && { opacity: 0.8 }]}>
                <View style={[verificationStyles.businessCheckbox, chosen && verificationStyles.businessCheckboxSelected]}>{chosen ? <Icon source="check" size={12} color={palette.white} /> : null}</View><Text style={[verificationStyles.referenceTypeText, chosen && verificationStyles.referenceTypeTextSelected]}>{definition.label}</Text>
              </Pressable>;
            })}
          </ScrollView>
          {!businessOptionsLoading && !businessOptionsError && businessOptions.length > 0 && !businessOptions.some(type => clientBusinessDefinition(type).label.toLowerCase().includes(businessSearch.trim().toLowerCase())) ? <Text style={styles.help}>No matching categories</Text> : null}
          {!workspace ? selectedBusinessDetails() : null}
        </View> : null;
  const actions = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: 420, alignSelf: 'flex-end' }}>
    {onHold ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Hold verification" disabled={submitting} onPress={onHold} style={[{ flex: 1, minWidth: 0, height: 40, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: '#FCD34D', backgroundColor: palette.warningSoft, alignItems: 'center', justifyContent: 'center', opacity: submitting ? 0.5 : 1 }, isDark && popupStyles.holdDark]}><Text nativeID="blueant-pc-hold-label" numberOfLines={1} style={[{ color: palette.warning, fontWeight: '800', fontSize: fontTokens.body }, isDark && popupStyles.actionTextDark, isDark && { backgroundColor: '#493617' }]}>Hold</Text></Pressable> : null}
    {onReject ? <View style={{ flex: 1, minWidth: 0, height: 40 }}><NotVerifyButton onReject={onReject} disabled={submitting} compact dark={isDark} /></View> : null}
    <View style={{ flex: 1, minWidth: 0 }}><SubmitButton submitting={submitting} onPress={onSubmit} label="Verify" compact dark={isDark} /></View>
  </View>;
  if (onClose) {
    const fields = <>{autofillWarning ? <Text style={styles.help}>{autofillWarning}</Text> : null}<View style={styles.formGrid}>
      {notConducted ? dateField('Meeting Date', 'meetingDate') : <>
        {dateField('Meeting Date', 'newMeetingDate')}{meetingTime}{select('BlueAnt App Used', 'blueantAppUsed', ['YES', 'NO'])}
        {select('Along With', 'aloneWith', ['SELF', 'SOMEONE'])}{select('Business/Service Request', 'businessGenerated', ['YES', 'NO'])}
        {form.aloneWith === 'SOMEONE' ? <><View style={[styles.field, verificationStyles.field]}><Text style={styles.fieldLabel}>Person Name *</Text><JoinedPersonDropdown value={form.personName} onChange={value => update('personName', value)} dark={isDark} /></View>{select('Person Designation *', 'position', CLIENT_POSITION_OPTIONS)}</> : null}
      </>}
    </View></>;
    return <>{Platform.OS === 'web' ? createElement('style', null, verificationPopupCss) : null}<ClientVerificationWorkspace meeting={meeting} onClose={onClose} fields={fields}
      categories={!notConducted ? categories ?? <View style={verificationStyles.investmentPanel}><Text style={verificationStyles.investmentPanelTitle}>Business Details</Text><Text style={styles.help}>Select Yes under Business/Service Request to add categories.</Text></View> : null}
      amounts={!notConducted && form.businessGenerated === 'YES' && amountItems.length ? <View style={verificationStyles.investmentPanel}><View style={verificationStyles.investmentPanelHeader}><Icon source="layers-outline" size={20} color={palette.violet} /><Text style={verificationStyles.investmentPanelTitle}>Business Amounts</Text></View>{selectedBusinessDetails()}</View> : null}
      footer={<View>{submitError ? <Text style={styles.error}>{submitError}</Text> : null}<View style={{ flexDirection: compact ? 'column' : 'row', alignItems: 'flex-end', gap: 18 }}><View style={{ flex: compact ? undefined : 1, minWidth: 0, width: compact ? '100%' : undefined }}>{remarksField}</View><View style={{ flexShrink: 0, width: compact ? '100%' : 420, maxWidth: '100%' }}>{actions}</View></View></View>}
    /></>;
  }
  return <View style={[styles.formSection, verificationStyles.section]}>
    <Text style={styles.sectionTitle}>{notConducted ? 'Client Meeting Not Conducted' : 'Client PC Verification'}</Text>
    <Text style={styles.help}>{notConducted ? 'Confirm the meeting date, remarks and next follow-up plan.' : 'Complete the Client Meeting verification details.'}</Text>
    {autofillWarning ? <Text style={styles.help}>{autofillWarning}</Text> : null}
    <View style={styles.formGrid}>
      {notConducted ? <>{dateField('Meeting Date', 'meetingDate')}{remarksField}</> : <>
        {dateField('Meeting Date', 'newMeetingDate')}{meetingTime}{select('BlueAnt App Used', 'blueantAppUsed', ['YES', 'NO'])}
        {select('Along With', 'aloneWith', ['SELF', 'SOMEONE'])}
        {form.aloneWith === 'SOMEONE' ? <><View style={[styles.field, verificationStyles.field]}><Text style={styles.fieldLabel}>Person Name *</Text><JoinedPersonDropdown value={form.personName} onChange={value => update('personName', value)} /></View>{select('Person Designation *', 'position', CLIENT_POSITION_OPTIONS)}</> : null}
        {select('Business/Service Request', 'businessGenerated', ['YES', 'NO'])}
        {categories}
        {remarksField}
      </>}
    </View>
    {submitError ? <Text style={styles.error}>{submitError}</Text> : null}
    {actions}
  </View>;
}

export function VerificationFormField({ field, form, setForm }: { field: typeof FIELDS[number]; form: VerificationForm; setForm: React.Dispatch<React.SetStateAction<VerificationForm>> }) {
  const { isDark } = useAppTheme();
  const update = (value: string) => setForm((current) => ({
    ...current,
    [field.key]: value,
    ...(field.key === 'meetingWith' && value === 'SELF' ? { personName: '', position: '' } : {}),
  }));
  const tone = field.key === 'meetingTiming' || field.key === 'ageGroup' ? styles.fieldToneBlue : field.key === 'existingSip' || field.key === 'profession' ? styles.fieldToneTeal : field.key === 'professionDetail' || field.key === 'bestTimeForMeeting' ? styles.fieldToneViolet : styles.fieldToneAmber;
  const { width } = useWindowDimensions();
  const layoutStyle = [popupStyles.formField, width < POPUP_STACK_WIDTH && { flexBasis: '46%' as const }];

  if (!isVerificationFieldVisible(field.key, form.meetingWith)) return null;

  if (field.key === 'meetingDate') {
    return <DatePickerField label={field.label} value={form.meetingDate} placeholder={field.placeholder} maxDate={localToday()} onSelect={update} style={[verificationStyles.field, layoutStyle]} tone={tone} controlStyle={popupStyles.control} dark={isDark} />;
  }
  if (field.key === 'meetingTiming') {
    const [selectedHour = ''] = form.meetingTiming.split(':');
    return (
      <View style={[styles.field, tone, verificationStyles.field, layoutStyle]}>
        <Text style={styles.fieldLabel}>{field.label}</Text>
        <VerificationDropdown label={field.label} value={selectedHour} dark={isDark} onChange={(hour) => update(hour ? `${hour}:00:00` : '')} options={[{ label: 'Hour', value: '' }, ...HOURS.map((hour) => ({ label: hour, value: hour }))]} />
      </View>
    );
  }

  if (field.key === 'personName') {
    return <View style={[styles.field, tone, verificationStyles.field, layoutStyle]}><Text style={styles.fieldLabel}>{field.label}</Text>    <JoinedPersonDropdown value={form.personName} onChange={update} dark={isDark} /></View>;
  }

  const options = field.key === 'existingSip' ? PRIOR_INVESTMENT_OPTIONS
    : field.key === 'bestTimeForMeeting' ? BEST_TIME_OPTIONS
    : field.key === 'ageGroup' ? AGE_GROUP_OPTIONS
    : field.key === 'profession' ? PROFESSION_OPTIONS
    : field.key === 'meetingWith' ? MEETING_WITH_OPTIONS
    : field.key === 'position' ? POSITION_OPTIONS
    : null;
  const optionLabel = (option: string) => field.key === 'ageGroup' ? AGE_GROUP_LABELS[option] : field.key === 'profession' ? PROFESSION_LABELS[option] : field.key === 'meetingWith' ? option === 'SELF' ? 'Self' : 'With someone' : option;
  if (options) {
    return (
      <View style={[styles.field, tone, verificationStyles.field, layoutStyle]}>
        <Text style={styles.fieldLabel}>{field.label}</Text>
        <VerificationDropdown label={field.label} value={form[field.key]} dark={isDark} onChange={update} options={[{ label: 'Select an option', value: '' }, ...options.map((option) => ({ label: optionLabel(option), value: option }))]} />
      </View>
    );
  }
  return <View style={[styles.field, tone, verificationStyles.field, layoutStyle]}><Text style={styles.fieldLabel}>{field.label}</Text><TextInput preserveLayout value={form[field.key]} onChangeText={update} placeholder={field.placeholder} style={[styles.input, verificationStyles.input, popupStyles.control]} /></View>;
}
