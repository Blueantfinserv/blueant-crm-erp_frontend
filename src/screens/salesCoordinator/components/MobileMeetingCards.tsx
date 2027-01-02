import { pcBadgeFloating } from '../pcBadgeAppearance';
import { palette, fontTokens, pcTableTokens } from '../../../theme/designTokens';
import { StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import type { MeetingResponse } from '../../../types/meeting';
import { assignedEmployeeDisplayName, isNotConductedMeeting, maskedMobile, meetingRole, show } from '../coordinatorUtils';
import { useAppTheme } from '../../../theme/ThemeProvider';

type Props = { items: readonly MeetingResponse[]; action?: string; verified?: boolean; hideMobileNumber?: boolean; employeeNamesByCode?: ReadonlyMap<string, string>; onOpen?: (meeting: MeetingResponse) => void };
export function MobileMeetingCards({ items, action, verified, onOpen, hideMobileNumber = false, employeeNamesByCode }: Props) {
  const { isDark } = useAppTheme();
  return <View style={{ gap: 10, paddingVertical: 4 }}>{items.map((meeting, index) => {
    const verificationRow = verified || action === 'Verify Details';
    const conducted = isNotConductedMeeting(meeting) ? 'Not conducted' : meeting.meetingConducted === 'CONDUCTED' ? 'Conducted' : show(meeting.meetingConducted);
    if (verificationRow) {
      const missed = isNotConductedMeeting(meeting);
      const inProgress = meeting.leadStatus === 'WORK_IN_PROGRESS';
      const converted = meeting.leadStatus === 'CONVERTED_CLIENT' || meeting.leadStatus === 'ALREADY_CLIENT';
      const verificationBadge = !meeting.leadStatus && (verified || meeting.verificationStatus === 'VERIFIED');
      const leadLabel = meeting.leadStatus?.replace(/_/g, ' ') || (verificationBadge ? 'VERIFIED' : undefined);
      const date = meeting.nextMeetingDate ?? meeting.nextFollowupDate ?? meeting.meetingDate;
      const ink = isDark ? '#C7D8F5' : '#253E62';
      return <View key={meeting.meetingCode ?? meeting.id ?? index} style={[mobile.referenceCard, index % 2 === 1 && mobile.referenceAlternate, isDark && mobile.referenceCardDark, isDark && index % 2 === 1 && mobile.referenceAlternateDark, missed && mobile.referenceMissed]}>
        <View style={mobile.referenceTop}>
          <View style={[mobile.referenceAvatar, isDark && mobile.referenceAvatarDark]}><Icon source="account-outline" size={21} color={isDark ? '#FFFFFF' : '#1455F5'} /></View>
          <Text numberOfLines={1} style={[mobile.referenceName, isDark && mobile.darkText]}>{show(meeting.clientName)}</Text>
          <View style={[mobile.referenceRole, isDark && mobile.referenceRoleDark]}><Text accessibilityLabel={`Assigned role: ${meetingRole(meeting)}. ${show(assignedEmployeeDisplayName(meeting, employeeNamesByCode))}`} style={[mobile.referenceRoleText, isDark && mobile.darkText]}>{meetingRole(meeting)}</Text></View>
          {onOpen ? <Pressable preserveLayout hitSlop={6} accessibilityRole="button" accessibilityLabel={`${verified ? 'Details' : 'Verify'} for ${show(meeting.clientName)}`} onPress={() => onOpen(meeting)} style={[mobile.referenceOpen, isDark && mobile.referenceOpenDark]}><Icon source="chevron-right" size={23} color="#1455F5" /></Pressable> : null}
        </View>
        <View style={mobile.referenceInfo}>
          <View style={mobile.referenceType}><Icon source="calendar-check-outline" size={15} color={ink} /><Text numberOfLines={1} style={[mobile.referenceTypeText, isDark && mobile.darkText]}>{show(meeting.meetingTitle ?? meeting.meetingType)}</Text></View>
          <View style={[mobile.referenceDivider, isDark && mobile.referenceDividerDark]} />
          <View accessibilityLabel={`Next plan or meeting date: ${show(date)}`} style={mobile.referenceDate}><Icon source="calendar-month-outline" size={15} color={ink} /><Text numberOfLines={1} style={[mobile.referenceDateText, isDark && mobile.darkText]}>{show(date)}</Text></View>
        </View>
        <View style={mobile.referenceBadges}>
          {leadLabel ? <View accessibilityLabel={`${verificationBadge ? 'Verification' : 'Lead'} status: ${leadLabel}`} style={[mobile.referenceStatus, verificationBadge ? mobile.referenceStatusBlue : inProgress ? mobile.referenceStatusAmber : converted ? mobile.referenceStatusGreen : mobile.referenceStatusRed, isDark && (verificationBadge ? mobile.referenceStatusBlueDark : inProgress ? mobile.referenceStatusAmberDark : converted ? mobile.referenceStatusGreenDark : mobile.referenceStatusRedDark)]}>
            <Icon source={verificationBadge ? 'check-decagram' : 'circle'} size={12} color={isDark ? '#FFFFFF' : verificationBadge ? '#2563EB' : inProgress ? '#EBA500' : converted ? '#16A34A' : '#DC2626'} />
            <Text numberOfLines={1} style={[mobile.referenceStatusText, isDark && mobile.darkText]}>{leadLabel}</Text>
          </View> : null}
          <View accessibilityLabel={`Meeting conducted status: ${conducted}`} style={[mobile.referenceStatus, missed ? mobile.referenceStatusRed : meeting.meetingConducted === 'CONDUCTED' ? mobile.referenceStatusGreen : mobile.referenceStatusNeutral, isDark && (missed ? mobile.referenceStatusRedDark : meeting.meetingConducted === 'CONDUCTED' ? mobile.referenceStatusGreenDark : mobile.referenceStatusNeutralDark)]}>
            <Icon source={missed ? 'close-circle' : meeting.meetingConducted === 'CONDUCTED' ? 'check-circle' : 'help-circle-outline'} size={13} color={isDark ? '#FFFFFF' : missed ? '#DC2626' : meeting.meetingConducted === 'CONDUCTED' ? '#16A34A' : '#64748B'} />
            <Text numberOfLines={1} style={[mobile.referenceStatusText, isDark && mobile.darkText]}>{conducted.toUpperCase()}</Text>
          </View>
        </View>
      </View>;
    }
    const content = <>    <View style={mobile.copy}>
    <View style={mobile.top}><Text numberOfLines={1} style={[mobile.name, isDark && mobile.darkText]}>{show(meeting.clientName)}</Text><Text numberOfLines={1} style={[mobile.type, isDark && mobile.darkText]}>{show(meeting.meetingTitle ?? meeting.meetingType)}</Text></View>
    <Text numberOfLines={1} style={[mobile.meta, isDark && mobile.darkText]}>{show(meeting.employeeName)}{!hideMobileNumber ? `  |  ${show(maskedMobile(meeting.mobileNumber))}` : ''}</Text>
    <Text numberOfLines={1} style={[mobile.dates, isDark && mobile.darkText]}>{verified ? `Verified: ${show(meeting.verifiedBy)}  |  ` : ''}{show(meeting.meetingDate)}{(meeting.nextMeetingDate ?? meeting.nextFollowupDate) ? `  >  ${meeting.nextMeetingDate ?? meeting.nextFollowupDate}` : ''}</Text>
    </View>{onOpen ? <View style={mobile.chevron}><Icon source="chevron-right" size={19} color={isDark ? palette.white : palette.violet} /></View> : null}</>;
    const key = meeting.meetingCode ?? meeting.id ?? index;
    const rowStyle = [mobile.row, index % 2 === 1 && mobile.alternate, isDark && mobile.darkRow, isDark && index % 2 === 1 && mobile.darkAlternate];
    return onOpen ? <Pressable preserveLayout key={key} accessibilityRole="button" accessibilityLabel={`${action ?? 'View details'} for ${show(meeting.clientName)}`} onPress={() => onOpen(meeting)} style={({ pressed }) => [...rowStyle, pressed && mobile.pressed]}>{content}</Pressable> : <View key={key} style={rowStyle}>{content}</View>;
  })}</View>;
}
const mobile = StyleSheet.create({
  referenceCard: { minHeight: 94, gap: 6, paddingVertical: 8, paddingHorizontal: 11, borderWidth: 1, borderLeftWidth: 4, borderColor: '#D9E2F3', borderLeftColor: '#1F60FF', borderRadius: 15, backgroundColor: '#FFFFFF' },
  referenceCardDark: { backgroundColor: '#10233D', borderColor: '#29415F', borderLeftColor: '#4380FF' },
  referenceMissed: { borderLeftColor: '#E5263E' },
  referenceAlternate: { backgroundColor: '#F1F1F1' },
  referenceAlternateDark: { backgroundColor: '#172C46' },
  referenceTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  referenceAvatar: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#E0EBFF' },
  referenceName: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 18, fontWeight: '800', color: '#101828' },
  referenceRole: { ...pcBadgeFloating, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: 'transparent', borderRadius: 12, backgroundColor: '#E0E9FF' },
  referenceRoleText: { color: '#1455F5', fontSize: 10, lineHeight: 12, fontWeight: '800' },
  referenceInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  referenceType: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  referenceTypeText: { flexShrink: 1, fontSize: 11, lineHeight: 16, fontWeight: '600', color: '#162238' },
  referenceDivider: { width: 1, height: 16, backgroundColor: '#D8E2F2' },
  referenceDividerDark: { backgroundColor: '#355275' },
  referenceDate: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  referenceDateText: { flexShrink: 1, fontSize: 11, lineHeight: 16, fontWeight: '600', color: '#162238' },
  referenceBadges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  referenceStatus: { ...pcBadgeFloating, flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 4, borderWidth: 1, borderColor: 'transparent', borderRadius: 12 },
  referenceStatusAmber: { backgroundColor: '#FFF0B8' },
  referenceStatusRed: { backgroundColor: '#FFD8DD' },
  referenceStatusGreen: { backgroundColor: '#D8FBDD' },
  referenceStatusNeutral: { backgroundColor: '#E6EAF0' },
  referenceStatusBlue: { backgroundColor: '#E0E9FF' },
  referenceStatusBlueDark: { backgroundColor: '#1A3A61', borderWidth: 1, borderColor: '#355F91' },
  referenceStatusAmberDark: { backgroundColor: '#493617', borderWidth: 1, borderColor: '#8C6828' },
  referenceStatusGreenDark: { backgroundColor: '#123D30', borderWidth: 1, borderColor: '#287653' },
  referenceStatusRedDark: { backgroundColor: '#45212A', borderWidth: 1, borderColor: '#8F3E4D' },
  referenceStatusNeutralDark: { backgroundColor: '#24354C', borderWidth: 1, borderColor: '#465D78' },
  referenceRoleDark: { backgroundColor: '#1A3A61', borderWidth: 1, borderColor: '#355F91' },
  referenceAvatarDark: { backgroundColor: '#1A3A61' },
  referenceStatusText: { flexShrink: 1, color: '#141B27', fontSize: 8, lineHeight: 12, fontWeight: '800' },
  referenceOpen: { width: 30, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF2FF', borderWidth: 1, borderColor: '#DCE5FC' },
  referenceOpenDark: { backgroundColor: '#1B3155', borderColor: '#355275' },
  row: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: '#E7ECF4', backgroundColor: palette.white },
  verificationRow: { minHeight: 104, paddingHorizontal: 14, paddingVertical: 12, borderLeftWidth: 3 },
  todayRow: { borderLeftColor: pcTableTokens.divider, backgroundColor: pcTableTokens.row },
  todayAlternate: { backgroundColor: pcTableTokens.header },
  verifiedRow: { borderLeftColor: pcTableTokens.divider, backgroundColor: pcTableTokens.row },
  verifiedAlternate: { backgroundColor: pcTableTokens.header },
  darkRow: { borderBottomColor: '#263D58', backgroundColor: '#0D1A2B' },
  darkAlternate: { backgroundColor: '#112139' },
  darkText: { color: '#FFFFFF' },
  darkDateRow: { borderTopColor: '#29415F' },
  darkRole: { color: '#FFFFFF', backgroundColor: '#1A3A61' },
  darkStatus: { color: '#FFFFFF', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: '#12372F' },
  darkNotConducted: { backgroundColor: '#45212A' },
  verifiedType: { color: pcTableTokens.text},
  detailsButton: { backgroundColor: palette.primary },
  detailsText: { color: palette.white },
  verificationTop: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  identity: { flex: 1, minWidth: 0, minHeight: 76, justifyContent: 'space-between', gap: 6 },
  leadName: { color: pcTableTokens.text, fontSize: fontTokens.body, lineHeight: 18, fontWeight: '800' },
  meetingType: { color: pcTableTokens.text, fontSize: fontTokens.small, lineHeight: 15 },
  personRow: { minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 5 },
  personName: { flexShrink: 1, color: pcTableTokens.text, fontSize: fontTokens.small, lineHeight: 16 },
  actionColumn: { width: 100, alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: 2, gap: 8 },
  dateRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E7ECF4', paddingTop: 8, marginTop: 4, gap: 12 },
  dateCell: { flex: 1, minWidth: 0 },
  alternate: { backgroundColor: pcTableTokens.header },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, minWidth: 0, fontSize: fontTokens.body, lineHeight: 18, fontWeight: '800', color: pcTableTokens.text},
  type: { maxWidth: '36%', fontSize: fontTokens.caption, lineHeight: 17, fontWeight: '600', color: pcTableTokens.text},
  meta: { fontSize: fontTokens.small, lineHeight: 15, color: pcTableTokens.text},
  dates: { fontSize: fontTokens.caption, lineHeight: 14, color: pcTableTokens.text},
  role: { ...pcBadgeFloating, fontSize: fontTokens.caption, fontWeight: '700', color: pcTableTokens.text, backgroundColor: '#E9EEFF', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 },
  dateLabel: { fontSize: fontTokens.caption, color: pcTableTokens.text, marginBottom: 2 },
  status: { fontSize: fontTokens.caption, lineHeight: 14, textAlign: 'right', fontWeight: '700', color: pcTableTokens.text},
  notConducted: { color: pcTableTokens.text},
  verify: { minWidth: 88, minHeight: 36, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: palette.primary, borderWidth: 1, borderColor: palette.primary, borderRadius: 999 },
  verifyText: { color: palette.white, fontSize: fontTokens.bodySmall, fontWeight: '700' },
  chevron: { width: 24, alignItems: 'center' },
  pressed: { backgroundColor: palette.violetSoft },
});
