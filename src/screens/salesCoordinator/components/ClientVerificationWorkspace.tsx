import { platformShadow } from '../../../theme/shadow';
import { Surface } from '../../../components/ui/Surface';
import { palette, fontTokens } from '../../../theme/designTokens';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import type { MeetingResponse } from '../../../types/meeting';
import { employeeRoleLabels,mapUrlFor,show } from '../coordinatorUtils';

export function ClientVerificationWorkspace({ meeting: m, fields, categories, amounts, footer, onClose }: {
  meeting: MeetingResponse; fields: ReactNode; categories: ReactNode; amounts: ReactNode; footer: ReactNode; onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const narrow = width < 1000;
  const [expanded, setExpanded] = useState(false);
  const [mainHeight, setMainHeight] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const horizontalInset = narrow ? 12 : 20;
  const labels = employeeRoleLabels(m);
  const mapUrl = mapUrlFor(m);
  const remarks = m.meetingRemarks ?? m.remarks ?? '';
  const summary = [
    ['account-outline', m.meetingTitle ?? 'Client Meeting', 'Meeting Type'],
    ['map-marker-outline', m.meetingMode ? String(m.meetingMode).replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, character => character.toUpperCase()) : '\u2014', 'Meeting Mode'],
    ['calendar-month-outline', m.nextMeetingDate, 'Next Plan Date'],
  ];
  const info = [
    ['email-outline', 'Email', m.email], ['account-outline', labels.person, m.employeeName], ['account-group-outline', 'Joined With', m.aloneWith],
  ];
  const addressInfo = [
    ['map-marker-outline', 'Location', m.currentCity ?? m.location], ['office-building-outline', 'Residential Address', m.residentialAddress],
    ['card-account-details-outline', 'Client Details', [m.speciality, m.clinicAddress].filter(Boolean).join(' \u00b7 ') || '\u2014'],
  ];
  const heading = (icon: string, title: string) => <View style={s.sectionHeading}><Icon source={icon} size={19} color={title === 'Client PC Verification' || title === 'Client Location' ? palette.teal : title === 'Remarks' ? '#B7791F' : '#3159AD'} /><Text style={s.sectionTitle}>{title}</Text></View>;
  return <View nativeID="blueant-client-verification" style={[s.root, { maxHeight: Math.max(240, Math.floor((height - (width < 760 ? 20 : 32)) * 0.94)) }]}>
    <View style={[s.header, { marginHorizontal: horizontalInset }, contentWidth > 0 && { width: Math.max(0, contentWidth - horizontalInset * 2), alignSelf: 'flex-start', marginRight: 0 }]}>
      <View  style={[s.patternCircle, { pointerEvents: "none" }]} /><View  style={[s.patternRing, { pointerEvents: "none" }]} /><View  style={[s.patternStripe, { pointerEvents: "none" }]} />
      <View style={s.avatar}><Icon source="account-outline" size={23} color={palette.white} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={s.status}><View style={s.dot} /><Text style={s.statusText}>CLIENT MEETING VERIFICATION</Text></View>
        <Text numberOfLines={1} style={[s.name, narrow && { fontSize: 17 }]}>{m.clientName ?? m.meetingCode}</Text>
      </View>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close meeting verification" onPress={onClose} style={s.close}><Icon source="close" size={20} color={palette.white} /></Pressable>
    </View>
    <ScrollView nativeID="blueant-client-verification-body" style={{ flexGrow: 0, flexShrink: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled" onContentSizeChange={width => setContentWidth(current => current === width ? current : width)} contentContainerStyle={[s.body, narrow && { padding: 12 }]}>
      <View style={[s.columns, narrow && { flexDirection: 'column' }]}>
        <View style={s.main} onLayout={event => { const measured = Math.ceil(event.nativeEvent.layout.height); setMainHeight(current => current === measured ? current : measured); }}>
          <View style={s.summary}>{summary.map(([icon, value, label], index) => <View key={label} style={[s.summaryItem, narrow && { width: '48%', flexGrow: 0 }]}><View style={[s.summaryIcon, [s.iconBlue, s.iconTeal, s.iconAmber][index]]}><Icon source={icon!} size={21} color={['#3159AD', palette.teal, '#A16207'][index]} /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={s.summaryValue}>{show(value)}</Text><Text style={s.label}>{label}</Text></View></View>)}</View>
          <Surface preserveLayout style={s.card}>{heading('card-account-details-outline', 'Client Information')}<View style={s.infoGrid}>{info.map(([icon, label, value]) => <View key={label} style={[s.infoItem, label === 'Joined With' ? s.tintTeal : s.tintBlue, { width: label === 'Email' ? '38%' : '28%' }, narrow && { width: label === 'Email' ? '100%' : '47%', flexGrow: 1 }]}><Icon source={icon!} size={17} color="#64749A" /><View style={{ flex: 1, minWidth: 0 }}><Text style={s.label}>{label}</Text><Text selectable style={s.value}>{show(value)}</Text></View>{label === 'Joined With' ? <Pressable preserveLayout accessibilityRole="link" accessibilityLabel="Open client location in Google Maps" disabled={!mapUrl} onPress={() => { if (mapUrl) void Linking.openURL(mapUrl); }} style={[s.map, !mapUrl && { opacity: 0.5 }]}><Icon source="google-maps" size={21} color={palette.white} /></Pressable> : null}</View>)}
          </View><View style={[s.addressRow, narrow && { flexWrap: 'wrap' }]}>
            {addressInfo.map(([icon, label, value]) => <View key={label} style={[s.infoItem, label === 'Client Details' ? s.tintAmber : s.tintBlue, { width: undefined, flex: label === 'Residential Address' ? 1.4 : 1, minWidth: 0 }, narrow && { flexBasis: '47%', flexGrow: 1 }]}><Icon source={icon!} size={17} color="#64749A" /><View style={{ flex: 1, minWidth: 0 }}><Text style={s.label}>{label}</Text><Text selectable style={s.value}>{show(value)}</Text></View></View>)}
            <View style={[s.clientLocation, narrow && { flexBasis: '70%' }]}>{heading('map-marker-outline', 'Client Location')}<Text style={s.value}>{show(m.meetingLocation ?? m.location ?? m.address)}</Text></View>

          </View></Surface>
          <View style={[s.context, narrow && { flexDirection: 'column' }]}>
            <View style={[s.contextCard, { flex: 1.5, backgroundColor: '#FFFBF2', borderColor: '#FDE6BD' }]}>{heading('comment-text-outline', 'Remarks')}<Text numberOfLines={expanded ? undefined : 3} style={s.value}>{remarks || '—'}</Text>{remarks.length > 120 || remarks.split('\n').length > 3 ? <Pressable preserveLayout accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}><Text style={s.more}>{expanded ? 'Show less' : 'Show more'}</Text></Pressable> : null}</View>

          </View>
          <Surface preserveLayout nativeID="blueant-verification-fields" style={[s.card, s.verificationCard]}>{heading('card-account-details-outline', 'Client PC Verification')}{fields}</Surface>
        </View>
        {categories ? <View style={[s.aside, !narrow && mainHeight > 0 && { height: mainHeight }, narrow && { width: '100%' }]}>{categories}</View> : null}
      </View>
      {amounts}
      {narrow ? footer : null}
    </ScrollView>
    {!narrow ? <View style={s.footer}>{footer}</View> : null}
  </View>;
}

const s = StyleSheet.create({
  root: { flexShrink: 1, minHeight: 0, backgroundColor: '#F7F9FD' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginTop: 10, marginBottom: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#24366F', borderRadius: 14, overflow: 'hidden', elevation: 4, ...platformShadow({ shadowColor: '#182550', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.13, shadowRadius: 8 }) },
  patternCircle: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: 80, top: -120, backgroundColor: 'rgba(255,255,255,0.06)' },
  patternRing: { position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 24, borderColor: 'rgba(255,255,255,0.04)', right: 145, bottom: -180 },
  patternStripe: { position: 'absolute', width: 70, height: 160, backgroundColor: 'rgba(255,255,255,0.04)', right: 30, top: -70, transform: [{ rotate: '-30deg' }] },
  status: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#A5B4FC' },
  statusText: { color: '#DCE4FF', fontSize: 8, fontWeight: '700', letterSpacing: 0.6 },
  avatar: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  name: { fontSize: fontTokens.headingLarge, fontWeight: '800', color: palette.white },
  close: { width: 30, height: 30, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingBottom: 8, gap: 10, backgroundColor: '#F7F9FD' },
  footer: { flexShrink: 0, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, borderTopWidth: 1, borderTopColor: '#E3EAF6', backgroundColor: palette.white },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  main: { flex: 1, minWidth: 0, gap: 10 },
  aside: { width: '25%', minWidth: 0 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 7, backgroundColor: palette.white, borderWidth: 1, borderColor: '#DCE5F5', borderRadius: 12 },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '30%', flexGrow: 1, padding: 3 },
  summaryIcon: { width: 28, height: 28, borderRadius: 17, backgroundColor: '#EBEDFF', alignItems: 'center', justifyContent: 'center' },
  iconBlue: { backgroundColor: '#E9F0FF' },
  iconTeal: { backgroundColor: '#DEF5EF' },
  iconAmber: { backgroundColor: '#FFF0D5' },
  tintBlue: { backgroundColor: '#F3F7FF', borderColor: '#DBE6FA' },
  tintTeal: { backgroundColor: '#EFFAF7', borderColor: '#CCEAE1' },
  tintAmber: { backgroundColor: '#FFFAF0', borderColor: '#F1E5CC' },
  verificationCard: { backgroundColor: '#F0FAF7', borderColor: '#CBE7DD', borderLeftWidth: 3, borderLeftColor: '#20A58C' },
  summaryValue: { fontSize: fontTokens.bodySmall, fontWeight: '800', color: '#17264A' },
  card: { gap: 7, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: '#DFE5F3', backgroundColor: palette.white, ...platformShadow({ shadowColor: '#233B70', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.035, shadowRadius: 6 }) },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: fontTokens.bodyMedium, fontWeight: '800', color: '#15254C' },
  subtitle: { fontSize: fontTokens.caption, color: palette.muted, marginTop: -4 },
  label: { color: '#66738E', fontSize: fontTokens.caption, marginBottom: 3 },
  value: { color: '#182844', fontSize: fontTokens.small, lineHeight: 16, fontWeight: '600' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  infoItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, width: '18%', flexGrow: 1, borderRadius: 9, borderWidth: 1, borderColor: '#E4E9F5', backgroundColor: '#FAFBFF', padding: 7, minHeight: 44 },
  addressRow: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  clientLocation: { flex: 1.2, minWidth: 0, padding: 8, borderWidth: 1, borderColor: '#CCF0E7', borderRadius: 9, backgroundColor: '#F0FDFA', gap: 4 },
  context: { flexDirection: 'row', gap: 10 },
  contextCard: { padding: 9, borderRadius: 12, borderWidth: 1, gap: 5, minHeight: 58 },
  more: { color: palette.violet, fontWeight: '700', fontSize: fontTokens.caption, marginTop: 4 },
  map: { width: 36, height: 36, flexShrink: 0, alignSelf: 'center', borderRadius: 9, backgroundColor: '#008575', alignItems: 'center', justifyContent: 'center' },
});
