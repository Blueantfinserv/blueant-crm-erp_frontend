import { palette, fontTokens } from '../../../theme/designTokens';
import { VerificationActionButton } from './VerificationActionButton';
import { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Input as TextInput } from '../../../components/ui/Input';

export function NotVerifyButton({ onReject, disabled, compact = false, dark = false }: { onReject?: (reason: string) => Promise<void>; disabled: boolean; compact?: boolean; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!onReject) return null;
  const close = () => { if (!busy) { setOpen(false); setReason(''); setError(null); } };
  const submit = async () => {
    if (busy || disabled) return;
    if (!reason.trim()) { setError('Please enter a reason.'); return; }
    setBusy(true); setError(null);
    try { await onReject(reason.trim()); setOpen(false); setReason(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to reject verification. Please retry.'); }
    finally { setBusy(false); }
  };
  const button = { paddingVertical: 12, paddingHorizontal: 18, borderRadius: 10, borderWidth: 1, borderColor: dark ? '#7E3344' : '#FDA4AF', backgroundColor: dark ? '#45212A' : palette.dangerSoft };
  return <>
    <VerificationActionButton kind="reject" label="Not Verify" disabled={disabled} onPress={() => setOpen(true)} style={[button, { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', opacity: disabled ? 0.5 : 1 }, compact && { minWidth: 0, minHeight: 40, height: 40, paddingVertical: 6, paddingHorizontal: 4 }]}><Text nativeID="blueant-pc-reject-label" numberOfLines={1} style={{ color: dark ? palette.white : palette.dangerStrong, fontWeight: '700', fontSize: compact ? 11 : undefined, lineHeight: compact ? 14 : undefined, flexShrink: 1, ...(dark ? { backgroundColor: '#45212A' } : {}) }}>Not Verify</Text></VerificationActionButton>
    <Modal transparent visible={open} animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(15,23,42,0.5)' }}>
        <View style={{ width: '100%', maxWidth: 460, padding: 22, borderRadius: 18, backgroundColor: palette.white, gap: 14 }}>
          <Text style={{ fontSize: fontTokens.headingLarge, fontWeight: '800', color: '#172B50' }}>Not Verify</Text>
          <Text style={{ color: '#475569' }}>Enter the reason for rejecting this meeting verification.</Text>
          <TextInput preserveLayout accessibilityLabel="Rejection reason" placeholder="Reason (required)" value={reason} onChangeText={setReason} editable={!busy} multiline style={{ minHeight: 100, borderWidth: 1, borderColor: palette.borderStrong, borderRadius: 10, padding: 12, color: '#172B50', textAlignVertical: 'top' }} />
          {error ? <Text accessibilityRole="alert" style={{ color: palette.dangerStrong }}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }}>
            <Pressable preserveLayout accessibilityRole="button" disabled={busy} onPress={close} style={{ padding: 12 }}><Text style={{ color: '#475569' }}>Cancel</Text></Pressable>
            <Pressable preserveLayout accessibilityRole="button" disabled={busy || disabled} onPress={() => void submit()} style={[button, { opacity: busy ? 0.5 : 1 }]}><Text style={{ color: palette.dangerStrong, fontWeight: '700' }}>{busy ? 'Submitting...' : 'Not Verify'}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  </>;
}
