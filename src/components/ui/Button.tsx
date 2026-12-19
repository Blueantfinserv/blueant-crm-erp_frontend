import { forwardRef } from 'react';
import { ActivityIndicator, Pressable, Text, View, type PressableProps, type StyleProp, type TextStyle } from 'react-native';
import { controlTokens, type ControlSize, type ControlTone } from '../../theme/designTokens';

export type ButtonProps = PressableProps & {
  variant?: ControlTone;
  size?: ControlSize;
  label?: string;
  loading?: boolean;
  labelStyle?: StyleProp<TextStyle>;
  /** Existing screens retain their exact geometry and pressed styles during migration. */
  preserveLayout?: boolean;
};

export const Button = forwardRef<View, ButtonProps>(function Button({ variant = 'primary', size = 'medium', label, labelStyle, loading = false, disabled, preserveLayout = false, style, children, ...props }, ref) {
  const tone = controlTokens.tones[variant];
  const blocked = Boolean(disabled || loading);
  const base = { ...controlTokens.sizes[size], borderRadius: controlTokens.radius, borderWidth: controlTokens.borderWidth,
    backgroundColor: tone.backgroundColor, borderColor: tone.borderColor, alignItems: 'center' as const, justifyContent: 'center' as const };
  return <Pressable ref={ref} {...props} accessibilityRole={props.accessibilityRole ?? (preserveLayout ? undefined : 'button')}
    accessibilityState={preserveLayout && !loading ? props.accessibilityState : { ...props.accessibilityState, disabled: blocked, busy: Boolean(loading || props.accessibilityState?.busy) }} disabled={preserveLayout && !loading ? disabled : blocked}
    style={preserveLayout ? style : state => [base, state.pressed && { opacity: 0.85 }, blocked && { opacity: 0.6 }, typeof style === 'function' ? style(state) : style]}>
    {children ?? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {loading ? <ActivityIndicator color={tone.color} /> : null}
      <Text style={[{ fontSize: controlTokens.fontSize, fontWeight: '700', color: tone.color }, labelStyle]}>{label}</Text>
    </View>}
  </Pressable>;
});
