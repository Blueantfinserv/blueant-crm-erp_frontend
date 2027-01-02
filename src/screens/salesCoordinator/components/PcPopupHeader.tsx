import { StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { Button as Pressable } from '../../../components/ui/Button';
import { PcAmbientLight } from './PcAmbientLight';

/** Shared PC dialog heading for pending, verified and assigned lead details. */
export function PcPopupHeader({ title, eyebrow, onClose, closeLabel, icon }: {
  title: string; eyebrow: string; onClose: () => void; closeLabel: string; icon?: string;
}) {
  return <View nativeID="blueant-pc-popup-header" style={s.header}>
    <PcAmbientLight variant="header" style={s.glow} />
    <View nativeID="blueant-pc-popup-heading-copy" style={s.copy}>
      <View style={s.eyebrowRow}>{icon ? <Icon source={icon} size={14} color="#CFDEFF" /> : null}<Text style={s.eyebrow}>{eyebrow}</Text></View>
      <Text numberOfLines={2} style={s.title}>{title}</Text>
    </View>
    <Pressable preserveLayout nativeID="blueant-pc-popup-close" accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} style={s.close}><Icon source="close" size={22} color="#FFFFFF" /></Pressable>
  </View>;
}

const s = StyleSheet.create({
  header: { position: 'relative', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: 1, borderBottomColor: '#29415F', backgroundColor: '#0B1E44' },
  glow: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  copy: { flex: 1, minWidth: 0, zIndex: 1 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'transparent' },
  eyebrow: { fontSize: 9, lineHeight: 13, letterSpacing: .6, fontWeight: '800', color: '#CFDEFF' },
  title: { fontSize: 17, lineHeight: 22, marginTop: 4, fontWeight: '800', color: '#FFFFFF' },
  close: { zIndex: 1, width: 38, height: 38, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.12)' },
});
