import { palette, fontTokens } from '../../../theme/designTokens';
import { StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import type { MeetingResponse } from '../../../types/meeting';
import { assignedEmployeeDisplayName, isNotConductedMeeting, maskedMobile, meetingRole, show } from '../coordinatorUtils';

type Props = { items: readonly MeetingResponse[]; action?: string; verified?: boolean; hideMobileNumber?: boolean; employeeNamesByCode?: ReadonlyMap<string, string>; onOpen?: (meeting: MeetingResponse) => void };
export function MobileMeetingCards({ items, action, verified, onOpen, hideMobileNumber = false, employeeNamesByCode }: Props) {
  return <View>{items.map((meeting, index) => {
    const verificationRow = verified || action === 'Verify Details';
    const conducted = isNotConductedMeeting(meeting) ? 'Not conducted' : meeting.meetingConducted === 'CONDUCTED' ? 'Conducted' : show(meeting.meetingConducted);
    if (verificationRow) return <View key={meeting.meetingCode ?? meeting.id ?? index} style={[mobile.row, mobile.verificationRow, verified ? mobile.verifiedRow : mobile.todayRow, index % 2 === 1 && (verified ? mobile.verifiedAlternate : mobile.todayAlternate)]}>
      <View style={mobile.copy}>
        <View style={mobile.verificationTop}>
          <View style={mobile.identity}>
            <Text numberOfLines={2} style={mobile.leadName}>{show(meeting.clientName)}</Text>
            <Text numberOfLines={1} style={[mobile.meetingType, verified && mobile.verifiedType]}>{show(meeting.meetingTitle ?? meeting.meetingType)}</Text>
            <View style={mobile.personRow}><Icon source="account-outline" size={13} color={palette.muted} /><Text numberOfLines={1} style={mobile.personName}>{show(assignedEmployeeDisplayName(meeting, employeeNamesByCode))}</Text><Text style={mobile.role}>{meetingRole(meeting)}</Text></View>
          </View>
          <View style={mobile.actionColumn}>
            {verified ? <Text style={mobile.meta}>Mode: {show(meeting.meetingMode)}</Text> : null}
            <Text style={[mobile.status, isNotConductedMeeting(meeting) && mobile.notConducted]}>{conducted}</Text>
            {onOpen ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`${verified ? 'Details' : 'Verify'} for ${show(meeting.clientName)}`} onPress={() => onOpen(meeting)} style={[mobile.verify, verified && mobile.detailsButton]}><Text style={[mobile.verifyText, verified && mobile.detailsText]}>{verified ? 'Details' : 'Verify'}</Text><Icon source="chevron-right" size={15} color={verified ? palette.teal : '#4338CA'} /></Pressable> : null}
          </View>
        </View>
        {verified ? <View style={mobile.dateRow}><View style={mobile.dateCell}><Text style={mobile.dateLabel}>Meeting date</Text><Text style={mobile.meta}>{show(meeting.meetingDate)}</Text></View><View style={mobile.dateCell}><Text style={mobile.dateLabel}>Next plan date</Text><Text style={mobile.meta}>{show(meeting.nextMeetingDate ?? meeting.nextFollowupDate)}</Text></View></View> : null}
      </View>
    </View>;
    const content = <><View style={mobile.copy}>
      <View style={mobile.top}><Text numberOfLines={1} style={mobile.name}>{show(meeting.clientName)}</Text><Text numberOfLines={1} style={mobile.type}>{show(meeting.meetingTitle ?? meeting.meetingType)}</Text></View>
      <Text numberOfLines={1} style={mobile.meta}>{show(meeting.employeeName)}{!hideMobileNumber ? `  |  ${show(maskedMobile(meeting.mobileNumber))}` : ''}</Text>
      <Text numberOfLines={1} style={mobile.dates}>{verified ? `Verified: ${show(meeting.verifiedBy)}  |  ` : ''}{show(meeting.meetingDate)}{(meeting.nextMeetingDate ?? meeting.nextFollowupDate) ? `  >  ${meeting.nextMeetingDate ?? meeting.nextFollowupDate}` : ''}</Text>
    </View>{onOpen ? <View style={mobile.chevron}><Icon source="chevron-right" size={19} color={palette.violet} /></View> : null}</>;
    const key = meeting.meetingCode ?? meeting.id ?? index;
    const rowStyle = [mobile.row, index % 2 === 1 && mobile.alternate];
    return onOpen ? <Pressable preserveLayout key={key} accessibilityRole="button" accessibilityLabel={`${action ?? 'View details'} for ${show(meeting.clientName)}`} onPress={() => onOpen(meeting)} style={({ pressed }) => [...rowStyle, pressed && mobile.pressed]}>{content}</Pressable> : <View key={key} style={rowStyle}>{content}</View>;
  })}</View>;
}
const mobile = StyleSheet.create({
  row: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: '#E7ECF4', backgroundColor: palette.white },
  verificationRow: { borderLeftWidth: 3 },
  todayRow: { borderLeftColor: '#818CF8', backgroundColor: '#FAFAFF' },
  todayAlternate: { backgroundColor: palette.violetSoft },
  verifiedRow: { borderLeftColor: '#2DD4BF', backgroundColor: '#F7FFFC' },
  verifiedAlternate: { backgroundColor: '#EAF8F3' },
  verifiedType: { color: palette.teal },
  detailsButton: { backgroundColor: '#CCF0E6' },
  detailsText: { color: palette.teal },
  verificationTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identity: { flex: 1, minWidth: 0, gap: 4 },
  leadName: { color: '#172B50', fontSize: fontTokens.body, lineHeight: 18, fontWeight: '800' },
  meetingType: { color: '#6366F1', fontSize: fontTokens.small, lineHeight: 15 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  personName: { flexShrink: 1, color: '#52627C', fontSize: fontTokens.small, lineHeight: 16 },
  actionColumn: { width: 90, alignItems: 'flex-end', gap: 6 },
  dateRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E7ECF4', paddingTop: 8, marginTop: 4, gap: 12 },
  dateCell: { flex: 1, minWidth: 0 },
  alternate: { backgroundColor: '#F6F8FC' },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, minWidth: 0, fontSize: fontTokens.body, lineHeight: 18, fontWeight: '800', color: '#172B50' },
  type: { maxWidth: '36%', fontSize: fontTokens.caption, lineHeight: 17, fontWeight: '600', color: palette.violet },
  meta: { fontSize: fontTokens.small, lineHeight: 15, color: '#52627C' },
  dates: { fontSize: fontTokens.caption, lineHeight: 14, color: '#71809A' },
  role: { fontSize: fontTokens.caption, fontWeight: '700', color: '#4338CA', backgroundColor: '#E9EEFF', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 },
  dateLabel: { fontSize: fontTokens.caption, color: '#71809A', marginBottom: 2 },
  status: { fontSize: fontTokens.caption, lineHeight: 14, textAlign: 'right', fontWeight: '700', color: '#15803D' },
  notConducted: { color: '#B91C1C' },
  verify: { minHeight: 40, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: palette.violetSoft, borderRadius: 7 },
  verifyText: { color: '#4338CA', fontSize: fontTokens.bodySmall, fontWeight: '700' },
  chevron: { width: 24, alignItems: 'center' },
  pressed: { backgroundColor: palette.violetSoft },
});
