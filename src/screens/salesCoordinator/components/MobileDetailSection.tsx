import { palette, fontTokens } from '../../../theme/designTokens';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Icon } from 'react-native-paper';
import { useAppTheme } from '../../../theme/ThemeProvider';
export function MobileDetailSection({ title, children, initiallyOpen = false }: { title: string; children: ReactNode; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const { isDark } = useAppTheme();
  return <View style={[section.box, isDark && { backgroundColor: '#10233D', borderColor: '#29415F' }]}><Pressable preserveLayout accessibilityLabel={`Toggle details: ${title}`} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={[section.header, isDark && { backgroundColor: '#162E4F' }]}><Text style={[section.title, isDark && { color: '#FFFFFF' }]}>{title}</Text><Icon source={open ? 'chevron-up' : 'chevron-down'} size={18} color={isDark ? '#D2E2FF' : '#526685'} /></Pressable>{open ? <View style={section.body}>{children}</View> : null}</View>;
}
const section = StyleSheet.create({ box: { borderWidth: 1, borderColor: '#DFE7F4', borderRadius: 10, backgroundColor: palette.white, overflow: 'hidden' }, header: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, gap: 8, backgroundColor: '#F3F6FF' }, title: { flex: 1, color: '#28447F', fontSize: fontTokens.bodySmall, fontWeight: '700' }, body: { padding: 8, gap: 8 } });
