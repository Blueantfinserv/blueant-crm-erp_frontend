import { forwardRef, useState, type ForwardedRef } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View, type PressableProps, type StyleProp, type TextStyle } from 'react-native';
import { controlTokens, type ControlSize, type ControlTone, type SemanticAppearance } from '../../theme/designTokens';
import { useSemanticTheme } from '../../theme/SemanticThemeProvider';
import { buttonAppearance, focusAppearance } from '../../theme/componentAppearance';

export type ButtonProps = PressableProps & {
  variant?: ControlTone;
  size?: ControlSize;
  label?: string;
  loading?: boolean;
  labelStyle?: StyleProp<TextStyle>;
  /** Existing screens retain their exact geometry and pressed styles during migration. */
  preserveLayout?: boolean;
  /** Explicit opt-in; existing callers retain their exact appearance. */
  appearance?: SemanticAppearance;
};

export const Button = forwardRef<View, ButtonProps>(function Button({appearance = 'legacy', ...props}, ref) {
  return appearance === 'semantic' ? <SemanticButton {...props} ref={ref} /> : legacyButton(props, ref);
});

function legacyButton({ variant = 'primary', size = 'medium', label, labelStyle, loading = false, disabled, preserveLayout = false, style, children, ...props }: ButtonProps, ref: ForwardedRef<View>) {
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
}

const SemanticButton = forwardRef<View, ButtonProps>(function SemanticButton({variant = 'primary', size = 'medium', label, labelStyle, loading = false, disabled, preserveLayout = false, style, children, onFocus, onBlur, onHoverIn, onHoverOut, ...props}, ref) {
  const theme = useSemanticTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const blocked = Boolean(disabled || loading);
  const geometry = {...controlTokens.sizes[size], borderRadius: controlTokens.radius, borderWidth: controlTokens.borderWidth,
    alignItems: 'center' as const, justifyContent: 'center' as const};
  const textColor = buttonAppearance(theme, variant, blocked, false, hovered).color;
  return <Pressable {...props} ref={ref} disabled={blocked} accessibilityRole={props.accessibilityRole ?? 'button'}
    accessibilityState={{...props.accessibilityState, disabled: blocked, busy: Boolean(loading || props.accessibilityState?.busy)}}
    onFocus={event => {setFocused(true); onFocus?.(event);}}
    onBlur={event => {setFocused(false); onBlur?.(event);}}
    onHoverIn={event => {setHovered(true); onHoverIn?.(event);}}
    onHoverOut={event => {setHovered(false); onHoverOut?.(event);}}
    style={state => {
      const tone = buttonAppearance(theme, variant, blocked, state.pressed, hovered, props.accessibilityState?.selected);
      return [!preserveLayout && geometry, typeof style === 'function' ? style(state) : style,
        {backgroundColor: tone.backgroundColor, borderColor: tone.borderColor}, focusAppearance(theme, Platform.OS, focused, blocked)];
    }}>
    {children ?? <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8}}>
      {loading ? <ActivityIndicator color={textColor} /> : null}
      <Text style={[{fontSize: controlTokens.fontSize, fontWeight: '700', color: textColor}, labelStyle]}>{label}</Text>
    </View>}
  </Pressable>;
});
