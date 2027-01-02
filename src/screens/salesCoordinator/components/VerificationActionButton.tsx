import { palette } from '../../../theme/designTokens';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { Icon } from 'react-native-paper';

// Brief click feedback; the caller still owns validation and the API result.
export function VerificationActionButton({ kind, label, disabled, onPress, style, children }: {
  kind: 'verify' | 'reject'; label: string; disabled: boolean; onPress: () => void;
  style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const [active, setActive] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locked = useRef(false);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); progress.stopAnimation(); }, [progress]);
  const press = () => {
    if (disabled || locked.current) return;
    locked.current = true; setActive(true); progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.4)), useNativeDriver: Platform?.OS !== 'web' }).start();
    timer.current = setTimeout(() => {
      timer.current = null; locked.current = false; setActive(false); onPress();
    }, 420);
  };
  return <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || active, busy: active }} disabled={disabled || active} onPress={press}
    style={[style, { overflow: 'hidden' }, active && { backgroundColor: kind === 'verify' ? palette.success : '#E11D48', borderColor: kind === 'verify' ? palette.success : '#E11D48', opacity: 1 }]}>
    <Animated.View nativeID={kind === 'verify' ? 'blueant-pc-verify-action-content' : undefined} style={[{ opacity: active ? 0 : 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'transparent' }, { pointerEvents: "none" }]}>{children}</Animated.View>
    {active ? <Animated.View  style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', opacity: progress, transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }] }, { pointerEvents: "none" }]}><Icon source={kind === 'verify' ? 'check' : 'close'} size={30} color={palette.white} /></Animated.View> : null}
  </Pressable>;
}
