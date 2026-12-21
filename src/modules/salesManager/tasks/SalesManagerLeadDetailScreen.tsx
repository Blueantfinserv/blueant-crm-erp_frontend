import { Surface } from '../../../components/ui/Surface';
import { palette, fontTokens } from '../../../theme/designTokens';
import { getVerifiedConductedMeetingCount, meetingConductedDisplay, meetingStageLabelForCount, meetingVerificationDisplay } from './meetingVerificationDisplay';
import { sortedClientHistory } from '../../../utils/clientHistorySelectors';
import { useAuth } from '../../../context/AuthContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useClientHistory } from './hooks/useClientHistory';
import { hasPendingClientVerification } from '../../../services/ClientHistoryService';
import type { ClientHistorySnapshot } from '../../../services/ClientHistoryService';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Input as TextInput } from '../../../components/ui/Input';
import { Icon } from 'react-native-paper';
import { theme } from '../../../theme/theme';
import { meetingService } from '../../../services/MeetingService';
import { meetingApi } from '../../../api/meeting';
import { clientMeetingApi } from '../../../api/clientMeeting';
import { downloadClientDocument } from '../../../services/ClientDocumentService';
import type { ClientDocument } from '../../../api/clientDocuments';
import type { MeetingResponse, MeetingSummary } from '../../../types/meeting';
import type { ClientMeetingResponse, ClientProfileResponse } from '../../../types/crm';
import { leadApi } from '../../../api/lead';
import { getProspectMeetingTime, prospectInfoFields } from '../../../utils/prospectDetails';
import type { LeadResponse } from '../../../types/lead';
import type { SalesTask } from './types/tasks';

type Props = {
  lead: SalesTask;
  onBack: () => void;
  onUpdateMeeting?: (lead: SalesTask) => void;
  embedded?: boolean;
  headerAction?: ReactNode;
  crmEdit?: {
    draft: Record<string, string>;
    onChange: (key: string, value: string) => void;
  };
  clientDetails?: {
    profile: ClientProfileResponse | null;
    profileLoading: boolean;
    profileError: string | null;
    history: ClientHistorySnapshot;
  };
};

const clientInfoFields = (client: SalesTask, profile: ClientProfileResponse | null) => [
  { label: 'Client Code', value: profile?.clientCode ?? client.clientCode ?? 'Not provided', icon: 'identifier' },
  { label: 'Mobile Number', value: (profile?.mobileNumber ?? client.phone) || 'Not provided', icon: 'phone-outline' },
  { label: 'Alternate Mobile', value: profile?.alternateMobileNumber ?? 'Not provided', icon: 'phone-plus-outline' },
  { label: 'Email', value: profile?.email ?? client.email ?? 'Not provided', icon: 'email-outline' },
  { label: 'Speciality', value: profile?.speciality ?? 'Not provided', icon: 'stethoscope' },
  { label: 'Clinic Address', value: profile?.clinicAddress ?? client.clinicAddress ?? 'Not provided', icon: 'hospital-building' },
  { label: 'Best Time to Meet', value: profile?.bestTimeToMeet ?? 'Not provided', icon: 'calendar-clock-outline' },
  { label: 'Client Status', value: profile?.clientStatus ?? 'Not provided', icon: 'account-check-outline' },
] as const;

const displayProfileValue = (value: string | number | boolean | string[] | undefined) => {
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not provided';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value === undefined || value === null || value === '' ? 'Not provided' : String(value).replace(/_/g, ' ');
};

const clientProfileSections = (profile: ClientProfileResponse) => [
  {
    title: 'Personal & Address', icon: 'card-account-details-outline', fields: [
      { label: 'PAN Number', value: profile.panNumber?.trim() || 'Not provided' }, { label: 'Date of Birth', value: displayProfileValue(profile.dateOfBirth) },
      { label: 'Mother Name', value: displayProfileValue(profile.motherName) }, { label: 'Place of Birth', value: displayProfileValue(profile.placeOfBirth) },
      { label: 'Occupation', value: displayProfileValue(profile.occupation) }, { label: 'Residential Address', value: displayProfileValue(profile.residentialAddress) },
      { label: 'Correspondence Address', value: displayProfileValue(profile.correspondenceAddress) }, { label: 'Office Address', value: displayProfileValue(profile.officeAddress) },
      { label: 'City / State / PIN', value: [profile.city, profile.state, profile.pinCode].filter(Boolean).join(' · ') || 'Not provided' },
    ],
  },
  {
    title: 'Source & Application', icon: 'file-document-edit-outline', fields: [
      { label: 'Client Source', value: displayProfileValue(profile.clientSource) }, { label: 'Source Description', value: displayProfileValue(profile.sourceDescription) },
      { label: 'Application Received', value: displayProfileValue(profile.applicationReceivedDate) },
      { label: 'Client Report Date', value: displayProfileValue(profile.clientReportDate) },
    ],
  },
  {
    title: 'Investment Details', icon: 'chart-line', fields: [
      { label: 'Investment Type', value: displayProfileValue(profile.investmentType) }, { label: 'Investment Types', value: displayProfileValue(profile.investmentTypes) },
      { label: 'First Investment Amount', value: displayProfileValue(profile.firstInvestmentAmount) }, { label: 'Expected Max SIP', value: displayProfileValue(profile.expectedMaxSIP) },
      { label: 'Investwell ID', value: displayProfileValue(profile.investwellId) },
    ],
  },
  {
    title: 'Family & Assignment', icon: 'account-group-outline', fields: [
      { label: 'Family Name', value: displayProfileValue(profile.familyName) }, { label: 'Family Code', value: displayProfileValue(profile.familyCode) },
      { label: 'Family Head', value: displayProfileValue(profile.familyHeadName) }, { label: 'Family Details', value: displayProfileValue(profile.familyDetails) },
      { label: 'Relationship to Head', value: displayProfileValue(profile.relationshipToHead) }, { label: 'Is Family Head', value: displayProfileValue(profile.isFamilyHead) },
      { label: 'Assigned RM / SC', value: displayProfileValue(profile.assignedSalesPersonName) }, { label: 'Employee Code', value: displayProfileValue(profile.assignedSalesPersonCode) },
      { label: 'Assigned On', value: displayProfileValue(profile.assignmentDate ?? profile.assignedAt) }, { label: 'Created By', value: displayProfileValue(profile.createdBy ?? profile.assignedBy) },
    ],
  },
] as const;

const verificationFields = (meeting: MeetingResponse) => [
  { label: 'Meeting Date', value: meeting.meetingDate, icon: 'calendar-outline' },
  { label: 'Verified By', value: meeting.verifiedBy, icon: 'account-check-outline' },
  { label: 'Verification Date', value: meeting.meetingVerificationDate, icon: 'calendar-check-outline' },
  { label: 'Verification Remarks', value: meeting.verificationRemarks, icon: 'text-box-outline' },
  { label: 'Meeting Time', value: meeting.meetingTiming, icon: 'clock-outline' },
  { label: 'Age Group', value: meeting.ageGroup, icon: 'account-clock-outline' },
  { label: 'Prior Investment', value: meeting.existingSip, icon: 'chart-line' },
  { label: 'Profession', value: meeting.profession, icon: 'briefcase-outline' },
  { label: 'Clinic / Company / Firm', value: meeting.professionDetail, icon: 'office-building-outline' },
  { label: 'Best Meeting Time', value: meeting.bestTimeForMeeting, icon: 'calendar-clock-outline' },
  { label: 'Alone / Accompanied', value: meeting.aloneWith, icon: 'account-multiple-outline' },
  { label: 'Meeting With', value: meeting.meetingWith, icon: 'account-group-outline' },
  { label: 'Joined Person', value: meeting.personName, icon: 'account-outline' },
  { label: 'Position', value: meeting.position, icon: 'badge-account-outline' },
] as const;

const displayVerificationValue = (value?: string) => {
  if (!value?.trim()) return 'Not provided';
  return value
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const meetingTimeText = (time?: MeetingSummary['meetingTime'] | string) => {
  if (typeof time === 'string') return time.trim();
  return time?.hour === undefined ? '' : [time.hour, time.minute ?? 0].map((value) => String(value).padStart(2, '0')).join(':');
};

const crmEditKeyByLabel: Record<string, string> = {
  'Mobile Number': 'mobileNumber',
  'Alternate Mobile': 'alternateMobileNumber',
  'Email': 'email',
  'Speciality': 'speciality',
  'Clinic Address': 'clinicAddress',
  'Best Time to Meet': 'bestTimeToMeet',
  'Client Status': 'clientStatus',
  'PAN Number': 'panNumber',
  'Date of Birth': 'dateOfBirth',
  'Mother Name': 'motherName',
  'Place of Birth': 'placeOfBirth',
  'Occupation': 'occupation',
  'Residential Address': 'residentialAddress',
  'Correspondence Address': 'correspondenceAddress',
  'Office Address': 'officeAddress',
  'City / State / PIN': 'city',
  'Client Source': 'clientSource',
  'Source Description': 'sourceDescription',
  'Application Received': 'applicationReceivedDate',
  'Application Mode': 'applicationMode',
  'Client Report Date': 'clientReportDate',
  'Investment Type': 'investmentType',
  'Investment Types': 'investmentTypes',
  'First Investment Amount': 'firstInvestmentAmount',
  'Expected Max SIP': 'expectedMaxSIP',
  'Investwell ID': 'investwellId',
  'Family Code': 'familyCode',
  'Family Head': 'familyHeadName',
  'Family Details': 'familyDetails',
  'Assigned On': 'assignmentDate',
};

export function SalesManagerLeadDetailScreen({ lead, onBack, onUpdateMeeting, embedded = false, headerAction, crmEdit, clientDetails }: Props) {
  const { width } = useWindowDimensions();
  const isMobile = width < 600;
  const isClient = lead.taskKind === 'CLIENT';
  const { user } = useAuth();
  const splitClientRemarks = isClient && (Boolean(clientDetails) || user?.role === 'RELATIONSHIP_MANAGER' || user?.role === 'SALES_COORDINATOR');
  const hideCrmClientExtras = isClient && Boolean(clientDetails);
  const sharedClientHistory = useClientHistory(isClient && !clientDetails ? lead.clientCode : undefined);
  const clientHistory = clientDetails?.history ?? sharedClientHistory;
  const isVerificationPending = isClient
    ? clientHistory.history === undefined || clientHistory.stale || clientHistory.loading || Boolean(clientHistory.error) || hasPendingClientVerification(clientHistory.history)
    : lead.verificationPending === true;
  const [downloadingDocument, setDownloadingDocument] = useState<string | null>(null);
  const [documentError, setDocumentError] = useState<string | null>(null);
  const documentDownloadInFlight = useRef(false);
  const openDocument = async (document: ClientDocument) => {
    if (documentDownloadInFlight.current) return;
    documentDownloadInFlight.current = true;
    setDownloadingDocument(document.documentReference ?? String(document.id));
    setDocumentError(null);
    try {
      await downloadClientDocument(lead.clientCode ?? '', document);
    } catch (error) {
      setDocumentError(error instanceof Error ? error.message : 'Document could not be downloaded.');
    } finally {
      documentDownloadInFlight.current = false;
      setDownloadingDocument(null);
    }
  };
  const [verifiedMeeting, setVerifiedMeeting] = useState<MeetingResponse | null>(null);
  const [verificationLoading, setVerificationLoading] = useState(true);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [prospectHistory, setMeetingHistory] = useState<MeetingResponse[]>([]);
  const [prospectHistoryLoading, setHistoryLoading] = useState(true);
  const [prospectHistoryError, setHistoryError] = useState<string | null>(null);
  const [loadedClientProfile, setClientProfile] = useState<ClientProfileResponse | null>(null);
  const [profileLoading, setClientProfileLoading] = useState(false);
  const [profileError, setClientProfileError] = useState<string | null>(null);
  const clientProfile = clientDetails ? clientDetails.profile : loadedClientProfile;
  const clientProfileLoading = clientDetails ? clientDetails.profileLoading : profileLoading;
  const clientProfileError = clientDetails ? clientDetails.profileError : profileError;
  const [prospectProfile, setProspectProfile] = useState<LeadResponse | null>(null);
  const meetingHistory = useMemo(() => isClient
    ? sortedClientHistory(clientHistory.history ?? []) as unknown as MeetingResponse[]
    : prospectHistory, [isClient, clientHistory.history, prospectHistory]);
  const verifiedConductedMeetingCount = getVerifiedConductedMeetingCount(meetingHistory);
  const completedStageLabel = meetingStageLabelForCount(verifiedConductedMeetingCount);
  const rejectedMeeting = meetingHistory.find(meeting => meetingVerificationDisplay(meeting).status === 'REJECTED');
  const rejectedVerification = rejectedMeeting ? meetingVerificationDisplay(rejectedMeeting) : undefined;
  const historyLoading = isClient ? Boolean(lead.clientCode) && clientHistory.history === undefined && !clientHistory.error : prospectHistoryLoading;
  const historyError = isClient ? clientHistory.error : prospectHistoryError;
  useEffect(() => {
    setProspectProfile(null);
    if (isClient || !lead.uniqueLeadId) return;
    let active = true;
    void leadApi.getLeadDetails(lead.uniqueLeadId).then((response) => {
      if (active) setProspectProfile(response.data ?? null);
    }).catch(() => {
      // Keep the original list response visible if detail lookup is unavailable.
    });
    return () => { active = false; };
  }, [isClient, lead.uniqueLeadId]);
  const phone = lead.phone.replace(/[^\d+]/g, '');
  const whatsapp = lead.phone.replace(/\D/g, '');
  const hasCoordinates = Boolean(lead.hasLocationPin)
    && Number.isFinite(lead.coordinates.latitude)
    && Number.isFinite(lead.coordinates.longitude);
  const mapQuery = hasCoordinates
    ? `${lead.coordinates.latitude},${lead.coordinates.longitude}`
    : isClient ? clientProfile?.clinicAddress?.trim() || clientProfile?.residentialAddress?.trim() || lead.locationText : lead.locationText;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const hasClientLocation = hasCoordinates || Boolean(mapQuery?.trim() && !/^(no[t]?[ _]?(provided|captured)|location unavailable)$/i.test(mapQuery.trim()));

  useEffect(() => {
    if (isClient) {
      setVerifiedMeeting(null); setVerificationLoading(false); setVerificationError(null);
      return;
    }
    let active = true;
    const loadVerification = async () => {
      setVerificationLoading(true);
      setVerificationError(null);
      try {
        const meetings = await meetingService.getVerificationMeetings('VERIFIED');
        if (!active) return;
        const matching = meetings
          .filter((meeting) => (!meetingVerificationDisplay(meeting).status || meetingVerificationDisplay(meeting).status === 'VERIFIED') && (
            (lead.leadId !== undefined && meeting.leadId === lead.leadId)
            || (Boolean(lead.leadCode) && meeting.leadCode === lead.leadCode)
            || (Boolean(lead.meetingCode) && meeting.meetingCode === lead.meetingCode)
          ))
          .sort((a, b) => (
            b.meetingVerificationDate ?? b.updatedAt ?? b.meetingDate ?? ''
          ).localeCompare(
            a.meetingVerificationDate ?? a.updatedAt ?? a.meetingDate ?? ''
          ));
        setVerifiedMeeting(matching[0] ?? null);
      } catch (error) {
        if (!active) return;
        setVerifiedMeeting(null);
        setVerificationError(error instanceof Error ? error.message : 'Verified meeting information could not be loaded.');
      } finally {
        if (active) setVerificationLoading(false);
      }
    };
    void loadVerification();
    return () => {
      active = false;
    };
  }, [isClient, lead.leadCode, lead.leadId, lead.meetingCode]);

  useEffect(() => {
    if (clientDetails) return;
    if (!isClient || !lead.clientCode) {
      setClientProfile(null); setClientProfileLoading(false); setClientProfileError(null); return;
    }
    let active = true;
    const loadProfile = async () => {
      setClientProfileLoading(true); setClientProfileError(null);
      try {
        const profile = await clientMeetingApi.getProfile(lead.clientCode!);
        if (active) setClientProfile(profile);
      } catch (error) {
        if (active) { setClientProfile(null); setClientProfileError(error instanceof Error ? error.message : 'Client details could not be loaded.'); }
      } finally { if (active) setClientProfileLoading(false); }
    };
    void loadProfile();
    return () => { active = false; };
  }, [isClient, lead.clientCode, clientDetails]);

  useEffect(() => {
    if (isClient) return;
    const leadIdentifier = lead.uniqueLeadId ?? (lead.leadId !== undefined ? String(lead.leadId) : '');
    if (!leadIdentifier) {
      setMeetingHistory([]); setHistoryError(null); setHistoryLoading(false); return;
    }
    let active = true;
    const loadHistory = async () => {
      setHistoryLoading(true); setHistoryError(null);
      try {
        const response = await meetingApi.getHistory(leadIdentifier);
        const history = await Promise.all((response.data ?? []).map(async (meeting) => {
          if (!meeting.meetingCode) return meeting;
          try {
            const detail = await meetingApi.getMeeting(meeting.meetingCode);
            return detail.data ? { ...meeting, ...detail.data } : meeting;
          } catch {
            return meeting;
          }
        }));
        if (active) setMeetingHistory(history);
      } catch (error) {
        if (active) { setMeetingHistory([]); setHistoryError(error instanceof Error ? error.message : 'Meeting history could not be loaded.'); }
      } finally {
        if (active) setHistoryLoading(false);
      }
    };
    void loadHistory();
    return () => { active = false; };
  }, [isClient, lead.clientCode, lead.leadId, lead.uniqueLeadId]);

  const displayedInfoFields = isClient ? clientInfoFields(lead, clientProfile) : prospectInfoFields({
    leadId: lead.leadId, leadCode: lead.leadCode, uniqueLeadId: lead.uniqueLeadId,
    clientName: lead.name, mobileNumber: lead.phone, location: lead.locationText,
    clinicAddress: lead.clinicAddress, email: lead.email, leadSource: lead.leadSource as LeadResponse['leadSource'],
    assignedAt: lead.assignedAt, remarks: lead.remarks,
    ...lead.prospectDetails, ...prospectProfile,
    bestTimeToMeet: getProspectMeetingTime(prospectProfile, lead.prospectDetails),
  });

  return (
    <View style={[styles.screen, embedded && { borderRadius: 14, overflow: 'hidden' }]}>
      <View style={styles.fixedHeader}>
        <View style={[styles.hero, isMobile && styles.mobileHero]}>
          <View style={styles.heroGlowLarge} />
          <View style={styles.heroGlowSmall} />
          <View style={[styles.heroRow, isMobile && styles.mobileHeroRow]}>
            <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={embedded ? 'Close client details' : 'Back to tasks'} onPress={onBack} style={styles.backButton}>
              <Icon source={embedded ? 'close' : 'arrow-left'} size={19} color={palette.white} />
            </Pressable>
            <View style={[styles.heroIdentity, isMobile && styles.mobileHeroIdentity]}>
              <View style={styles.heroIcon}>
                <Icon source="account-outline" size={22} color={palette.white} />
              </View>
              <View style={styles.heroCopy}>
                <Text style={styles.eyebrow}>{isClient ? 'CLIENT DETAILS' : 'PROSPECT DETAILS'}</Text>
                <Text numberOfLines={1} style={styles.title}>{lead.name}</Text>
              </View>
            </View>

            <View style={[styles.stagePill, isMobile && styles.mobileStagePill]}>
              <View style={styles.stageDot} />
              <Text style={styles.stagePillText}>{!isClient && !historyLoading && !historyError && completedStageLabel ? completedStageLabel : lead.taskLabel}</Text>
            </View>

            <View style={[styles.heroActions, isMobile && styles.mobileHeroActions]}>
              {headerAction}
              <Pressable preserveLayout onPress={() => void Linking.openURL(`tel:${phone}`)} style={[styles.heroAction, isMobile && styles.mobileHeroAction]}>
                <Icon source="phone-outline" size={isMobile ? 12 : 15} color={palette.white} />
                <Text style={[styles.heroActionText, isMobile && styles.mobileHeroActionText]}>Call</Text>
              </Pressable>
              <Pressable preserveLayout onPress={() => void Linking.openURL(`https://wa.me/${whatsapp}`)} style={[styles.heroAction, isMobile && styles.mobileHeroAction]}>
                <Icon source="whatsapp" size={isMobile ? 12 : 15} color={palette.white} />
                <Text style={[styles.heroActionText, isMobile && styles.mobileHeroActionText]}>WhatsApp</Text>
              </Pressable>
              {isClient ? <Pressable preserveLayout accessibilityRole="link" accessibilityLabel={hasClientLocation ? `Open location for ${lead.name} in Google Maps` : 'Client location unavailable'} disabled={!hasClientLocation} onPress={() => { if (hasClientLocation) void Linking.openURL(mapUrl); }} style={[styles.heroAction, isMobile && styles.mobileHeroAction, !hasClientLocation && { opacity: 0.45 }]}><Icon source="map-marker-outline" size={isMobile ? 15 : 19} color={palette.white} /></Pressable> : null}
              {onUpdateMeeting ? <Pressable preserveLayout
                accessibilityRole="button"
                accessibilityLabel={isVerificationPending ? 'Verification pending' : `Update meeting for ${lead.name}`}
                accessibilityState={{ disabled: isVerificationPending }}
                disabled={isVerificationPending}
                onPress={() => { if (!isVerificationPending) onUpdateMeeting(isClient ? { ...lead, verificationPending: isVerificationPending } : lead); }}
                style={[
                  styles.heroAction,
                  styles.updateAction,
                  isMobile && styles.mobileHeroAction,
                  isMobile && styles.mobileUpdateAction,
                  isVerificationPending && styles.updateActionDisabled,
                ]}
              >
                <Icon source={isVerificationPending ? 'clock-alert-outline' : 'calendar-edit'} size={isMobile ? 12 : 15} color={isVerificationPending ? palette.subtle : '#4C1D95'} />
                <Text style={[styles.updateActionText, isMobile && styles.mobileHeroActionText, isVerificationPending && styles.updateActionTextDisabled]}>{isVerificationPending ? 'Verification Pending' : 'Update Meeting'}</Text>
              </Pressable> : null}
            </View>

          </View>
        </View>
      </View>

      <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, splitClientRemarks && styles.compactContent]}>
        <View style={[styles.grid, splitClientRemarks && styles.compactGrid]}>
          <Surface preserveLayout style={[styles.panel, styles.infoPanel, isMobile && styles.mobilePanel, splitClientRemarks && styles.compactPanel]}>
            <SectionHeading compact={splitClientRemarks} icon="account-details-outline" title={isClient ? 'Client Information' : 'Prospect Information'} subtitle={isClient ? 'Contact, clinic and account details' : 'Key contact and meeting details'} />
            {clientProfileLoading ? <View style={styles.inlineState}><ActivityIndicator size="small" color={palette.violet} /><Text style={styles.inlineStateText}>Loading client details...</Text></View> : null}
            {clientProfileError ? <View style={styles.inlineState}><Icon source="alert-circle-outline" size={16} color={palette.danger} /><Text style={[styles.inlineStateText, styles.verificationError]}>{clientProfileError}</Text></View> : null}
            <View style={[styles.infoGrid, isMobile && styles.mobileInfoGrid]}>
              {displayedInfoFields.map((field) => (
                <View
                  key={field.label}
                  style={[
                    styles.infoItem,
                    field.label === 'Clinic Address' && styles.infoAddressItem,
                    isMobile && styles.mobileInfoItem,
                    isMobile && field.label === 'Clinic Address' && styles.mobileInfoAddressItem,
                    isMobile && field.label === 'Email' && styles.mobileEmailItem,
                    splitClientRemarks && styles.compactInfoItem,
                    splitClientRemarks && !isMobile && styles.compactDesktopInfoItem,
                    !isMobile && field.label === 'Email' && styles.emailInfoItem,
                  ]}
                >
                  <View style={[styles.infoIcon, isMobile && styles.mobileInfoIcon, splitClientRemarks && styles.compactInfoIcon]}>
                    <Icon source={field.icon} size={isMobile ? 13 : 15} color="#6D28D9" />
                  </View>
                  <View style={styles.infoCopy}>
                    <Text style={styles.infoLabel}>{field.label}</Text>
                    {crmEdit && crmEditKeyByLabel[field.label] ? (
                      <TextInput preserveLayout
                        value={crmEdit.draft[crmEditKeyByLabel[field.label]] ?? ''}
                        onChangeText={value => crmEdit.onChange(crmEditKeyByLabel[field.label], value)}
                        style={[styles.infoValue, styles.inlineEditInput]}
                        multiline={field.label === 'Clinic Address'}
                        placeholder={field.label}
                        placeholderTextColor={palette.subtle}
                      />
                    ) : (
                      <ExpandableDetailText
                        value={field.value}
                        lines={isClient && field.label !== 'Clinic Address' && field.label !== 'Email' ? 1 : undefined}
                        style={[styles.infoValue, field.label === 'Clinic Address' && styles.infoAddressValue]}
                      />
                    )}
                  </View>
                </View>
              ))}
            </View>
            {isClient && clientProfile ? <View style={[styles.clientProfileDetails, splitClientRemarks && styles.compactProfileDetails]}>
              {clientProfileSections(clientProfile).map((section) => <View key={section.title} style={[styles.clientProfileSection, splitClientRemarks && styles.compactProfileSection]}>
                <View style={styles.clientProfileHeading}><Icon source={section.icon} size={15} color={palette.teal} /><Text style={styles.clientProfileTitle}>{section.title}</Text></View>
                <View style={[styles.clientProfileGrid, splitClientRemarks && styles.compactProfileGrid]}>{section.fields.map((field, index) => {
                  const editKey = crmEditKeyByLabel[field.label];
                  return <View key={`${field.label}-${index}`} style={[styles.clientProfileItem, splitClientRemarks && styles.compactProfileItem, splitClientRemarks && !isMobile && styles.compactDesktopProfileItem]}>
                    <Text style={styles.clientProfileLabel}>{field.label}</Text>
                    {crmEdit && editKey ? (
                      <TextInput preserveLayout
                        value={crmEdit.draft[editKey] ?? ''}
                        onChangeText={value => crmEdit.onChange(editKey, value)}
                        style={[styles.clientProfileValue, styles.inlineProfileEditInput]}
                        multiline={field.label.includes('Address') || field.label === 'Family Details'}
                        placeholder={field.label}
                        placeholderTextColor={palette.subtle}
                      />
                    ) : <ExpandableDetailText value={field.value} lines={field.label.includes('Address') ? undefined : 2} style={styles.clientProfileValue} />}
                  </View>;
                })}</View>
              </View>)}
              {hideCrmClientExtras ? <View style={[styles.clientProfileSection, splitClientRemarks && styles.compactProfileSection]}>
                <View style={styles.clientProfileHeading}><Icon source="information-outline" size={15} color={palette.teal} /><Text style={styles.clientProfileTitle}>Other Important Information</Text></View>
                {crmEdit ? <TextInput preserveLayout accessibilityLabel="Other Important Information" multiline value={crmEdit.draft.applicationMode ?? clientProfile.applicationMode ?? ''} onChangeText={value => crmEdit.onChange('applicationMode', value)} placeholder="Other Important Information" placeholderTextColor={palette.subtle} style={[styles.otherInformationText, styles.inlineProfileEditInput, styles.crmOtherInformationInput]} /> : <Text selectable style={styles.otherInformationText}>{clientProfile.applicationMode?.trim() || 'Not provided'}</Text>}
              </View> : null}
              <View style={[styles.clientProfileSection, splitClientRemarks && styles.compactProfileSection]}>
                <View style={styles.clientProfileHeading}><Icon source="account-heart-outline" size={15} color={palette.teal} /><Text style={styles.clientProfileTitle}>Nominee Details</Text></View>
                {clientProfile.nominees?.length ? <View style={[styles.clientProfileGrid, splitClientRemarks && styles.compactProfileGrid]}>{clientProfile.nominees.flatMap((nominee, nomineeIndex) => [
                    { label: `Nominee ${nomineeIndex + 1}`, key: `nominee_${nomineeIndex}_nomineeName`, value: displayProfileValue(nominee.nomineeName) }, { label: 'Relationship', key: `nominee_${nomineeIndex}_relationship`, value: displayProfileValue(nominee.relationship) },
                    { label: 'Date of Birth', key: `nominee_${nomineeIndex}_dateOfBirth`, value: displayProfileValue(nominee.dateOfBirth) }, { label: 'Contact Number', key: `nominee_${nomineeIndex}_contactNumber`, value: displayProfileValue(nominee.contactNumber) },
                    { label: 'Minor', key: `nominee_${nomineeIndex}_isMinor`, value: displayProfileValue(nominee.isMinor) }, { label: 'Guardian', key: `nominee_${nomineeIndex}_guardianName`, value: displayProfileValue(nominee.guardianName) },
                  ]).map((field, index) => <View key={`${field.label}-${index}`} style={[styles.clientProfileItem, splitClientRemarks && styles.compactProfileItem, splitClientRemarks && !isMobile && styles.compactDesktopProfileItem]}>
                    <Text style={styles.clientProfileLabel}>{field.label}</Text>
                    {crmEdit ? <TextInput preserveLayout value={crmEdit.draft[field.key] ?? ''} onChangeText={value => crmEdit.onChange(field.key, value)} style={[styles.clientProfileValue, styles.inlineProfileEditInput]} placeholder={field.label} placeholderTextColor={palette.subtle} /> : <ExpandableDetailText value={field.value} lines={2} style={styles.clientProfileValue} />}
                  </View>)}</View> : <Text style={styles.clientProfileEmpty}>No nominee details recorded.</Text>}
              </View>
              <View style={[styles.clientProfileSection, splitClientRemarks && styles.compactProfileSection]}>
                <View style={styles.clientProfileHeading}><Icon source="file-check-outline" size={15} color={palette.teal} /><Text style={styles.clientProfileTitle}>Documents</Text></View>
                {clientProfile.documents?.length ? <View style={[styles.clientProfileGrid, splitClientRemarks && styles.compactProfileGrid]}>{clientProfile.documents.flatMap((document, documentIndex) => [
                  { label: `Document ${documentIndex + 1}`, key: `document_${documentIndex}_documentName`, value: displayProfileValue(document.documentName) }, { label: 'Document Type', key: `document_${documentIndex}_documentType`, value: displayProfileValue(document.documentType) },
                  { label: 'Received', key: `document_${documentIndex}_received`, value: displayProfileValue(document.received) }, { label: 'Received Date', key: `document_${documentIndex}_receivedDate`, value: displayProfileValue(document.receivedDate) },
                  { label: 'Verification', key: `document_${documentIndex}_verificationStatus`, value: displayProfileValue(document.verificationStatus) }, { label: 'Reference', key: `document_${documentIndex}_documentReference`, value: document.documentReference || 'Not provided' },
                ].map((field) => ({ ...field, document }))).map((field, index) => <View key={`${field.label}-${index}`} style={[styles.clientProfileItem, splitClientRemarks && styles.compactProfileItem, splitClientRemarks && !isMobile && styles.compactDesktopProfileItem]}>
                  <Text style={styles.clientProfileLabel}>{field.label}</Text>
                  {field.label === 'Reference' && field.document.documentReference ? (
                    <Pressable preserveLayout accessibilityRole="link" accessibilityLabel={`Download ${field.document.documentName ?? 'client document'}`} disabled={downloadingDocument !== null} onPress={() => void openDocument(field.document)} style={styles.documentLink}>
                      {downloadingDocument === field.document.documentReference ? <ActivityIndicator size="small" color={palette.teal} /> : <Icon source="download" size={15} color={palette.teal} />}
                      <Text numberOfLines={2} style={[styles.clientProfileValue, styles.documentLinkText]}>{downloadingDocument === field.document.documentReference ? 'Downloading...' : 'Download document'}</Text>
                    </Pressable>
                  ) : <ExpandableDetailText value={field.value} lines={2} style={styles.clientProfileValue} />}
                </View>)}</View> : <Text style={styles.clientProfileEmpty}>No document details recorded.</Text>}
                {documentError ? <Text accessibilityRole="alert" style={styles.documentError}>{documentError}</Text> : null}
              </View>
            </View> : null}
            {!isClient ? <View style={styles.verificationSection}>
              <View style={styles.verificationHeading}>
                <View style={styles.verificationHeadingIcon}>
                  <Icon source="check-decagram-outline" size={17} color="#047857" />
                </View>
                <View style={styles.verificationHeadingCopy}>
                  <View style={styles.verificationTitleRow}>
                    <Text style={styles.verificationTitle}>Coordinator Verification</Text>
                    {verifiedMeeting ? <Text style={styles.verifiedPill}>VERIFIED</Text> : null}
                  </View>
                  <Text style={styles.verificationSubtitle}>Additional information confirmed by the Sales Coordinator</Text>
                </View>
              </View>

              {verificationLoading ? (
                <View style={styles.verificationState}>
                  <ActivityIndicator size="small" color={palette.violet} />
                  <Text style={styles.verificationStateText}>Loading verified meeting information...</Text>
                </View>
              ) : verificationError ? (
                <View style={styles.verificationState}>
                  <Icon source="alert-circle-outline" size={18} color={palette.danger} />
                  <Text style={[styles.verificationStateText, styles.verificationError]}>{verificationError}</Text>
                </View>
              ) : verifiedMeeting ? (
                <View style={[styles.verificationGrid, isMobile && styles.mobileVerificationGrid]}>
                  {verificationFields(verifiedMeeting).map((field) => (
                    <View key={field.label} style={[styles.verificationItem, isMobile && styles.mobileVerificationItem]}>
                      <View style={styles.verificationItemIcon}>
                        <Icon source={field.icon} size={14} color={palette.violet} />
                      </View>
                      <View style={styles.infoCopy}>
                        <Text style={styles.verificationLabel}>{field.label}</Text>
                        <Text style={styles.verificationValue}>{displayVerificationValue(field.value)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.verificationState}>
                  <Icon source="clock-outline" size={18} color={palette.subtle} />
                  <Text style={styles.verificationStateText}>{rejectedVerification ? `Meeting Not Verified${rejectedVerification.reason ? `: ${rejectedVerification.reason}` : '.'}` : 'This prospect does not have a verified meeting response yet.'}</Text>
                </View>
              )}
            </View> : null}
          </Surface>

          {!hideCrmClientExtras ? <View style={styles.rightColumn}>
            <Surface preserveLayout style={[
              styles.panel,
              styles.locationPanel,
              isMobile && styles.mobilePanel,
              isMobile && styles.mobileLocationPanel,
              splitClientRemarks && styles.compactLocationPanel,
              isClient && styles.otherInformationPanel,
            ]}>
              {isClient ? <>
                <SectionHeading compact={splitClientRemarks} icon="information-outline" title="Other Important Information" subtitle="Additional client information" />
                <ScrollView style={styles.otherInformationBody}>
                  {crmEdit ? <TextInput preserveLayout accessibilityLabel="Other Important Information" multiline value={crmEdit.draft.applicationMode ?? clientProfile?.applicationMode ?? ''} onChangeText={value => crmEdit.onChange('applicationMode', value)} placeholder="Other Important Information" placeholderTextColor={palette.subtle} style={[styles.otherInformationText, styles.inlineProfileEditInput]} /> : <Text selectable style={styles.otherInformationText}>{clientProfileLoading ? 'Loading client information...' : clientProfileError && !clientProfile ? clientProfileError : clientProfile?.applicationMode?.trim() || 'Not provided'}</Text>}
                </ScrollView>
              </> : <>
              <SectionHeading compact={splitClientRemarks} icon="map-marker-radius-outline" title="Location" subtitle="Saved meeting location" />
              <Pressable preserveLayout
                accessibilityRole="link"
                accessibilityLabel={`Open location for ${lead.name} in Google Maps`}
                onPress={() => void Linking.openURL(mapUrl)}
                style={({ pressed }) => [styles.locationCard, pressed && styles.locationCardPressed]}
              >
                <View style={styles.locationPin}>
                  <Icon source="map-marker" size={22} color="#EA580C" />
                </View>
                <View style={styles.locationCopy}>
                  <Text style={styles.locationText}>{lead.locationText}</Text>
                  <View style={styles.coordinateRow}>
                    <View style={styles.coordinateItem}>
                      <Text style={styles.coordinateLabel}>LAT</Text>
                      <Text style={styles.coordinates}>{hasCoordinates ? lead.coordinates.latitude.toFixed(6) : 'Not captured'}</Text>
                    </View>
                    <View style={styles.coordinateDivider} />
                    <View style={styles.coordinateItem}>
                      <Text style={styles.coordinateLabel}>LONG</Text>
                      <Text style={styles.coordinates}>{hasCoordinates ? lead.coordinates.longitude.toFixed(6) : 'Not captured'}</Text>
                    </View>
                  </View>
                </View>
                <Icon source="open-in-new" size={15} color="#F97316" />
              </Pressable>
              <Pressable preserveLayout onPress={() => void Linking.openURL(mapUrl)} style={styles.mapButton}>
                <Icon source="map-outline" size={16} color="#EA580C" />
                <Text style={styles.mapButtonText}>Open in Maps</Text>
              </Pressable>
              </>}
            </Surface>
            {!hideCrmClientExtras && (splitClientRemarks ? <View style={styles.splitRemarksStack}>
            <Surface preserveLayout style={[styles.panel, styles.remarksPanel, isMobile && styles.mobilePanel, splitClientRemarks && styles.compactPanel]}>
              <SectionHeading compact={splitClientRemarks} icon="text-box-outline" title="Latest Remarks" subtitle={`Updated ${lead.lastUpdated}`} />
              <View style={[styles.remarksCard, splitClientRemarks && styles.compactRemarksCard]}>
                <View style={styles.quoteMark}>
                  <Icon source="format-quote-open" size={20} color="#7C3AED" />
                </View>
                <Text style={styles.remarksText}>{lead.remarks}</Text>
              </View>
            </Surface>
              <Surface preserveLayout style={[styles.panel, styles.remarksPanel, isMobile && styles.mobilePanel, splitClientRemarks && styles.compactPanel]}>
                <SectionHeading compact={splitClientRemarks} icon="history" title="Your Prior Remarks" subtitle="Client notes" />
                <View style={[styles.remarksCard, styles.priorRemarksCard, styles.compactRemarksCard]}>
                  <View style={[styles.quoteMark, styles.priorQuoteMark]}><Icon source="format-quote-open" size={20} color={palette.teal} /></View>
                  <Text selectable style={styles.remarksText}>{clientProfile?.remarks?.trim() || 'No prior remarks recorded.'}</Text>
                </View>
              </Surface>
            </View> : (
            <Surface preserveLayout style={[styles.panel, styles.remarksPanel, isMobile && styles.mobilePanel, splitClientRemarks && styles.compactPanel]}>
              <SectionHeading compact={splitClientRemarks} icon="text-box-outline" title="Latest Remarks" subtitle={`Updated ${lead.lastUpdated}`} />
              <View style={[styles.remarksCard, splitClientRemarks && styles.compactRemarksCard]}>
                <View style={styles.quoteMark}>
                  <Icon source="format-quote-open" size={20} color="#7C3AED" />
                </View>
                <Text style={styles.remarksText}>{lead.remarks}</Text>
              </View>
            </Surface>
            ))}
          </View> : null}
        </View>

        {!hideCrmClientExtras ? <Surface preserveLayout style={[styles.panel, isMobile && styles.mobilePanel, splitClientRemarks && styles.compactPanel]}>
          <SectionHeading compact={splitClientRemarks} icon="history" title="Meeting History" subtitle={historyLoading ? 'Loading meeting history...' : `${verifiedConductedMeetingCount} meeting${verifiedConductedMeetingCount === 1 ? '' : 's'} recorded`} />
          {isClient && clientHistory.history !== undefined && historyError ? <Text accessibilityRole="alert" style={[styles.historyStateText, styles.historyError]}>Refresh failed. Showing previously loaded history. {historyError}</Text> : null}
          {isClient && clientHistory.history !== undefined && clientHistory.loading ? <Text style={styles.historyStateText}>Refreshing meeting history...</Text> : null}
          {historyLoading ? <View style={styles.historyState}><ActivityIndicator size="small" color={palette.violet} /><Text style={styles.historyStateText}>Loading meeting history...</Text></View> : historyError && !(isClient && clientHistory.history !== undefined) ? <View style={styles.historyState}><Icon source="alert-circle-outline" size={18} color={palette.danger} /><Text style={[styles.historyStateText, styles.historyError]}>{historyError}</Text></View> : meetingHistory.length ? <View style={styles.historyList}>{meetingHistory.map((meeting, index) => { const clientMeeting = meeting as unknown as ClientMeetingResponse; const verification = meetingVerificationDisplay(meeting); const conducted = meetingConductedDisplay(meeting); const remarks = meeting.remarks ?? meeting.meetingRemarks ?? meeting.discussion; const time = isClient ? clientMeeting.meetingTime : meeting.meetingTime; const nextPlan = isClient ? clientMeeting.nextPlanDate : meeting.nextMeetingDate; const verificationLabel = verification.label ?? 'Pending Verification'; return <View key={meeting.meetingCode ?? `${meeting.id ?? index}`} style={[styles.historyRow, splitClientRemarks && styles.compactHistoryRow]}><View style={styles.historyDot} /><View style={styles.historyCopy}><View style={[styles.historyTop, isMobile && styles.mobileHistoryTop]}><Text style={styles.historyTitle}>{isClient ? `Client Meeting${clientMeeting.meetingNumber ? ` ${clientMeeting.meetingNumber}` : ''}` : meeting.meetingTitle ?? meeting.meetingType ?? 'Meeting'}</Text><View style={[styles.historyStatusRow, isMobile && styles.mobileHistoryStatusRow]}><Text numberOfLines={1} style={[styles.historyStatus, verification.status === 'REJECTED' && styles.historyRejected]}>{verificationLabel}</Text><Text numberOfLines={1} style={[styles.historyStatus, conducted.conducted ? styles.historyConducted : styles.historyNotConducted]}>{conducted.label}</Text></View></View><Text style={styles.historyMeta}>{meeting.meetingDate ?? 'Date not available'}{meetingTimeText(time) ? ` · ${meetingTimeText(time)}` : ''}</Text>{verification.reason ? <Text style={[styles.historyRemarks, { color: palette.dangerStrong }]}>Not verified reason: {verification.reason}</Text> : null}{remarks ? <Text style={styles.historyRemarks}>Remarks: {remarks}</Text> : null}{nextPlan ? <Text style={styles.historyNext}>Next plan: {nextPlan}</Text> : null}</View></View>; })}</View> : <View style={styles.historyState}><Icon source="calendar-blank-outline" size={18} color={palette.subtle} /><Text style={styles.historyStateText}>No meeting history is available for this {isClient ? 'client' : 'prospect'}.</Text></View>}
        </Surface> : null}
      </ScrollView>
    </View>
  );
}

function ExpandableDetailText({ value, lines, style }: { value: string; lines?: number; style: React.ComponentProps<typeof Text>['style'] }) {
  const [expanded, setExpanded] = useState(false);
  if (lines === undefined) return <Text selectable style={style}>{value}</Text>;
  return <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`${expanded ? 'Collapse' : 'Show full value'}: ${value}`} accessibilityState={{ expanded }} onPress={() => setExpanded(current => !current)}>
    <Text selectable={expanded} numberOfLines={expanded ? undefined : lines} style={style}>{value}</Text>
  </Pressable>;
}

function SectionHeading({ icon, title, subtitle, compact = false }: { icon: string; title: string; subtitle: string; compact?: boolean }) {
  return (
    <View style={[styles.sectionHeading, compact && styles.compactSectionHeading]}>
      <View style={[styles.sectionIcon, compact && styles.compactSectionIcon]}><Icon source={icon} size={17} color="#6D28D9" /></View>
      <View>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inlineEditInput: { minHeight: 34, width: '100%', borderWidth: 1, borderColor: palette.borderStrong, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: palette.background, color: '#1E293B' },
  inlineProfileEditInput: { minHeight: 32, width: '100%', borderWidth: 1, borderColor: palette.borderStrong, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 5, backgroundColor: palette.background, color: palette.textBody },
  compactContent: { gap: 10 },
  compactGrid: { gap: 12 },
  compactPanel: { padding: 12, gap: 10 },
  compactSectionHeading: { paddingBottom: 8, gap: 8 },
  compactSectionIcon: { width: 28, height: 28, borderRadius: 9 },
  compactInfoItem: { padding: 8, gap: 6 },
  compactDesktopInfoItem: { minWidth: 125, flexBasis: '22%' },
  compactInfoIcon: { width: 25, height: 25, borderRadius: 8 },
  compactProfileDetails: { gap: 9, paddingTop: 10 },
  compactProfileSection: { padding: 8, gap: 7 },
  compactProfileGrid: { gap: 6 },
  compactProfileItem: { padding: 6 },
  compactDesktopProfileItem: { minWidth: 110, flexBasis: '22%' },
  compactLocationPanel: { height: 'auto', minHeight: 0, padding: 12, gap: 8 },
  compactRemarksCard: { padding: 10, gap: 8 },
  compactHistoryRow: { padding: 8, gap: 7 },

  documentLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  documentLinkText: { color: palette.teal, textDecorationLine: 'underline', flexShrink: 1 },
  documentError: { color: '#B91C1C', fontSize: fontTokens.bodySmall, marginTop: 8 },
  screen: { flex: 1, minHeight: 0, backgroundColor: '#F5F7FB' },
  fixedHeader: { width: '100%', maxWidth: 1120, alignSelf: 'center', flexShrink: 0, marginBottom: 14 },
  scrollArea: { flex: 1, minHeight: 0 },
  content: { width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14, paddingBottom: 28 },
  hero: { position: 'relative', overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: '#312E81' },
  mobileHero: { paddingHorizontal: 11, paddingVertical: 10, borderRadius: 16 },
  heroGlowLarge: { position: 'absolute', width: 260, height: 260, right: -80, top: -150, borderRadius: 130, backgroundColor: 'rgba(167,139,250,0.22)' },
  heroGlowSmall: { position: 'absolute', width: 120, height: 120, left: 180, bottom: -90, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.08)' },
  heroRow: { minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  mobileHeroRow: { minHeight: 0, rowGap: 9, columnGap: 7 },
  backButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)' },
  stagePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  mobileStagePill: { paddingHorizontal: 8, paddingVertical: 5 },
  stageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#A7F3D0' },
  stagePillText: { color: palette.white, fontSize: 9, fontWeight: '900' },
  heroIdentity: { minWidth: 180, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  mobileHeroIdentity: { minWidth: 130, gap: 7 },
  heroIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  heroCopy: { minWidth: 0, flex: 1 },
  eyebrow: { color: '#C4B5FD', fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
  title: { marginTop: 1, color: palette.white, fontSize: fontTokens.heading, fontWeight: '900', letterSpacing: -0.3 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mobileHeroActions: {
    flexBasis: '100%', flexGrow: 1, flexWrap: 'nowrap', gap: 2,
    padding: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10, backgroundColor: 'rgba(15,23,42,0.16)',
  },
  heroAction: { minHeight: 31, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.1)' },
  mobileHeroAction: {
    minWidth: 0, minHeight: 26, flex: 1, gap: 4, paddingHorizontal: 4,
    borderWidth: 0, borderRadius: 7, backgroundColor: 'transparent',
  },
  mobileUpdateAction: { backgroundColor: palette.white },
  heroActionText: { color: palette.white, fontSize: fontTokens.caption, fontWeight: '900' },
  mobileHeroActionText: { fontSize: 8 },
  updateAction: { borderColor: palette.white, backgroundColor: palette.white },
  updateActionDisabled: { borderColor: palette.border, backgroundColor: '#F1F5F9', opacity: 0.8 },
  updateActionText: { color: '#4C1D95', fontSize: fontTokens.caption, fontWeight: '900' },
  updateActionTextDisabled: { color: palette.subtle },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  panel: { padding: 18, gap: 15, borderWidth: 1, borderColor: '#E4E8F0', borderRadius: 18, backgroundColor: palette.white, ...theme.shadow.card },
  mobilePanel: { padding: 11, gap: 10, borderRadius: 14 },
  infoPanel: { minWidth: 300, flex: 2 },
  rightColumn: { minWidth: 260, flex: 1, gap: 14 },
  locationPanel: { height: 218, flexGrow: 0, flexShrink: 0, gap: 10, padding: 14, overflow: 'hidden' },
  otherInformationPanel: { height: 218, minHeight: 218 },
  otherInformationBody: { flex: 1, minHeight: 0, padding: 12, borderRadius: 12, backgroundColor: '#FAF8FF' },
  otherInformationText: { color: '#475569', fontSize: fontTokens.small, lineHeight: 18, fontWeight: '600' },
  crmOtherInformationInput: { minHeight: 110, textAlignVertical: 'top' },
  mobileLocationPanel: { height: 'auto', minHeight: 205 },
  remarksPanel: { flex: 1 },
  splitRemarksStack: { flex: 1, gap: 14 },
  priorRemarksCard: { borderLeftColor: '#14B8A6', backgroundColor: '#F0FDFA' },
  priorQuoteMark: { backgroundColor: '#CCFBF1' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#EEF0F5' },
  sectionIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#F3F0FF' },
  sectionTitle: { color: '#1E1B4B', fontSize: fontTokens.body, fontWeight: '900' },
  sectionSubtitle: { marginTop: 2, color: palette.subtle, fontSize: 9, fontWeight: '600' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  mobileInfoGrid: { gap: 7 },
  infoItem: { minWidth: 180, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 12, backgroundColor: '#F8F9FD' },
  emailInfoItem: { flexBasis: '47%' },
  infoAddressItem: { flexBasis: '47%', alignItems: 'flex-start' },
  mobileInfoItem: { minWidth: 0, flexBasis: '47%', flexGrow: 1, gap: 6, paddingHorizontal: 7, paddingVertical: 8, borderRadius: 10 },
  mobileInfoAddressItem: { flexBasis: '100%' },
  mobileEmailItem: { flexBasis: '100%' },
  clientProfileDetails: { gap: 12, marginTop: 4, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#EEF0F5' },
  clientProfileSection: { gap: 9, padding: 11, borderWidth: 1, borderColor: '#D9F2EC', borderRadius: 12, backgroundColor: '#FAFFFD' },
  clientProfileHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  clientProfileTitle: { color: '#115E59', fontSize: fontTokens.small, fontWeight: '900' },
  clientProfileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  clientProfileItem: { minWidth: 145, flexBasis: '30%', flexGrow: 1, padding: 8, borderRadius: 9, backgroundColor: '#F1FAF7' },
  clientProfileLabel: { color: palette.muted, fontSize: 7, fontWeight: '900', textTransform: 'uppercase' },
  clientProfileValue: { marginTop: 3, color: palette.textBody, fontSize: 9, lineHeight: 13, fontWeight: '800' },
  clientProfileEmpty: { color: palette.muted, fontSize: 9, fontWeight: '700' },
  infoIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#EEEAFD' },
  mobileInfoIcon: { width: 25, height: 25, borderRadius: 8 },
  infoCopy: { minWidth: 0, flex: 1 },
  infoLabel: { color: palette.subtle, fontSize: 8, fontWeight: '800', textTransform: 'uppercase' },
  infoValue: { marginTop: 2, color: palette.textBody, fontSize: fontTokens.small, fontWeight: '900' },
  infoAddressValue: { lineHeight: 16 },
  verificationSection: { marginTop: 4, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#EEF0F5' },
  verificationHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 },
  verificationHeadingIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: palette.successSoft },
  verificationHeadingCopy: { minWidth: 0, flex: 1 },
  verificationTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  verificationTitle: { color: '#1E1B4B', fontSize: fontTokens.body, fontWeight: '900' },
  verifiedPill: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999, overflow: 'hidden', color: '#047857', fontSize: 7, fontWeight: '900', letterSpacing: 0.6, backgroundColor: '#D1FAE5' },
  verificationSubtitle: { marginTop: 2, color: palette.subtle, fontSize: 9, fontWeight: '600' },
  verificationGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  mobileVerificationGrid: { gap: 7 },
  verificationItem: { minWidth: 210, flexBasis: '31%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 58, padding: 10, borderWidth: 1, borderColor: '#E7E9F5', borderRadius: 12, backgroundColor: '#FAFAFF' },
  mobileVerificationItem: { minWidth: 0, flexBasis: '100%' },
  verificationItemIcon: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: palette.violetSoft },
  verificationLabel: { color: palette.subtle, fontSize: 7, fontWeight: '900', letterSpacing: 0.35, textTransform: 'uppercase' },
  verificationValue: { marginTop: 3, color: '#27324A', fontSize: fontTokens.caption, lineHeight: 14, fontWeight: '900' },
  verificationState: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderWidth: 1, borderColor: '#E7EAF0', borderRadius: 12, backgroundColor: palette.background },
  inlineState: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 8, borderRadius: 9, backgroundColor: palette.background },
  inlineStateText: { color: palette.muted, fontSize: 9, fontWeight: '700' },
  verificationStateText: { color: palette.muted, fontSize: fontTokens.caption, fontWeight: '700', textAlign: 'center' },
  verificationError: { color: '#B91C1C' },
  historyState: { minHeight: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, borderWidth: 1, borderColor: '#E7EAF0', borderRadius: 12, backgroundColor: palette.background },
  historyStateText: { color: palette.muted, fontSize: fontTokens.caption, fontWeight: '700', textAlign: 'center' },
  historyError: { color: '#B91C1C' },
  historyList: { gap: 8 },
  historyRow: { flexDirection: 'row', gap: 9, padding: 10, borderWidth: 1, borderColor: '#E4E8F0', borderRadius: 12, backgroundColor: '#FAFBFF' },
  historyDot: { width: 9, height: 9, marginTop: 5, borderRadius: 5, backgroundColor: '#6D28D9' },
  historyCopy: { minWidth: 0, flex: 1 },
  historyTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  historyTitle: { minWidth: 0, flex: 1, color: '#1E1B4B', fontSize: fontTokens.small, fontWeight: '900' },
  historyRejected: { color: palette.dangerStrong, backgroundColor: palette.dangerSoft },
  historyStatus: { flexShrink: 0, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 99, color: '#5B21B6', fontSize: 7, fontWeight: '900', backgroundColor: '#EDE9FE' },
  historyStatusRow: { flexDirection: 'row', flexShrink: 0, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  mobileHistoryTop: { flexDirection: 'column', alignItems: 'flex-start', gap: 5 },
  mobileHistoryStatusRow: { justifyContent: 'flex-start', flexWrap: 'wrap' },
  historyConducted: { color: '#166534', backgroundColor: '#DCFCE7' },
  historyNotConducted: { color: '#9A3412', backgroundColor: '#FFEDD5' },
  historyMeta: { marginTop: 4, color: palette.muted, fontSize: 9, fontWeight: '700' },
  historyRemarks: { marginTop: 5, color: '#475569', fontSize: fontTokens.caption, lineHeight: 15, fontWeight: '600' },
  historyNext: { marginTop: 3, color: palette.primary, fontSize: 9, fontWeight: '800' },
  locationCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderColor: '#FFEDD5', borderRadius: 13, backgroundColor: '#FFF7ED' },
  locationCardPressed: { opacity: 0.72, transform: [{ scale: 0.995 }] },
  locationPin: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#FFEDD5' },
  locationCopy: { minWidth: 0, flex: 1 },
  locationText: { color: '#7C2D12', fontSize: fontTokens.small, lineHeight: 15, fontWeight: '900' },
  coordinateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  coordinateItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  coordinateLabel: { color: '#FDBA74', fontSize: 7, fontWeight: '900', letterSpacing: 0.45 },
  coordinateDivider: { width: 1, height: 11, backgroundColor: '#FED7AA' },
  coordinates: { color: '#C2410C', fontSize: 8, fontWeight: '800' },
  mapButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#FED7AA', borderRadius: 10, backgroundColor: '#FFFBF5' },
  mapButtonText: { color: '#EA580C', fontSize: fontTokens.caption, fontWeight: '900' },
  remarksCard: { flexDirection: 'row', gap: 10, padding: 15, borderLeftWidth: 3, borderLeftColor: '#8B5CF6', borderRadius: 12, backgroundColor: '#FAF8FF' },
  quoteMark: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#EDE9FE' },
  remarksText: { minWidth: 0, flex: 1, color: '#475569', fontSize: fontTokens.small, lineHeight: 18, fontWeight: '600' },
});
