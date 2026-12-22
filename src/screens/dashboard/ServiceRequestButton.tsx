import { Alert, Linking, StyleSheet, Text } from 'react-native';
import { Icon } from 'react-native-paper';
import { Button as Pressable } from '../../components/ui/Button';
import { SERVICE_REQUEST_FORM_URL } from '../../modules/salesManager/tasks/taskConstants';

export function ServiceRequestButton({ compact = false }: { compact?: boolean }) {
  const openForm = async () => {
    try {
      await Linking.openURL(SERVICE_REQUEST_FORM_URL);
    } catch {
      Alert.alert('Could not open Service Request', 'Please check your connection and try again.');
    }
  };
  return <Pressable preserveLayout accessibilityRole="link" accessibilityLabel="Create service request" onPress={openForm} style={({ pressed }) => [styles.button, compact && styles.compact, pressed && { opacity: 0.75 }]}>
    <Icon source="headset" size={14} color="#3156C8" />
    <Text numberOfLines={1} style={styles.label}>Service Request</Text>
    <Icon source="open-in-new" size={11} color="#3156C8" />
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 30, marginTop: 6, paddingHorizontal: 9, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 9, borderWidth: 1, borderColor: '#C7D2FE', backgroundColor: '#EEF2FF' },
  compact: { alignSelf: 'center', flexShrink: 0, marginTop: 0, minHeight: 32 },
  label: { color: '#3156C8', fontSize: 10, lineHeight: 14, fontWeight: '800', flexShrink: 1 },
});
