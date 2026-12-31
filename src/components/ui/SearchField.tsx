import { forwardRef, useState } from 'react';
import type { ForwardedRef, ReactNode } from 'react';
import { Platform, View, type StyleProp, type TextInput, type TextStyle, type ViewStyle } from 'react-native';
import { Icon } from 'react-native-paper';
import { Button, type ButtonProps } from './Button';
import { Input, type InputProps } from './Input';
import type { SemanticAppearance } from '../../theme/designTokens';
import { useSemanticTheme } from '../../theme/SemanticThemeProvider';
import { focusAppearance } from '../../theme/componentAppearance';

export type SearchFieldProps = Omit<InputProps, 'preserveLayout' | 'style'> & {
  inputStyle?: StyleProp<TextStyle>;
  leadingIcon?: string | false;
  leadingIconColor?: string;
  leadingIconSize?: number;
  leadingIconContainerStyle?: StyleProp<ViewStyle>;
  trailingAccessory?: ReactNode;
  onClear?: () => void;
  clearAccessibilityLabel?: string;
  clearIcon?: string;
  clearIconColor?: string;
  clearHitSlop?: ButtonProps['hitSlop'];
  appearance?: SemanticAppearance;
};

export const SearchField = forwardRef<TextInput, SearchFieldProps>(function SearchField({appearance = 'legacy', ...props}, ref) {
  return appearance === 'semantic' ? <SemanticSearchField {...props} ref={ref} /> : legacySearchField(props, ref);
});

function legacySearchField({
  inputStyle,
  leadingIcon = false,
  leadingIconColor,
  leadingIconSize = 18,
  leadingIconContainerStyle,
  trailingAccessory,
  onClear,
  clearAccessibilityLabel = 'Clear search',
  clearIcon = 'close-circle',
  clearIconColor,
  clearHitSlop = 6,
  value,
  ...inputProps
}: SearchFieldProps, ref: ForwardedRef<TextInput>) {
  const icon = leadingIcon ? <Icon source={leadingIcon} size={leadingIconSize} color={leadingIconColor} /> : null;
  const leading = icon
    ? leadingIconContainerStyle
      ? <View style={leadingIconContainerStyle}>{icon}</View>
      : icon
    : null;

  return <>
    {leading}
    <Input ref={ref} preserveLayout {...inputProps} value={value} style={inputStyle} />
    {trailingAccessory}
    {onClear && value ? (
      <Button preserveLayout accessibilityRole="button" accessibilityLabel={clearAccessibilityLabel} onPress={onClear} hitSlop={clearHitSlop}>
        <Icon source={clearIcon} size={16} color={clearIconColor} />
      </Button>
    ) : null}
  </>;
}

const SemanticSearchField = forwardRef<TextInput, SearchFieldProps>(function SemanticSearchField({
  inputStyle, leadingIcon = false, leadingIconColor, leadingIconSize = 18, leadingIconContainerStyle,
  trailingAccessory, onClear, clearAccessibilityLabel = 'Clear search', clearIcon = 'close-circle', clearIconColor,
  clearHitSlop = 6, value, onFocus, onBlur, placeholderTextColor, invalid = false, ...inputProps
}, ref) {
  const theme = useSemanticTheme();
  const c = theme.colors;
  const [focused, setFocused] = useState(false);
  const blocked = inputProps.editable === false || inputProps.readOnly === true;
  const icon = leadingIcon ? <Icon source={leadingIcon} size={leadingIconSize} color={leadingIconColor ?? c['text.muted']} /> : null;
  const leading = icon && leadingIconContainerStyle ? <View style={leadingIconContainerStyle}>{icon}</View> : icon;
  return <>
    {leading}
    <Input ref={ref} preserveLayout {...inputProps} invalid={invalid} value={value}
      placeholderTextColor={placeholderTextColor ?? c['text.muted']}
      onFocus={event => {setFocused(true); onFocus?.(event);}}
      onBlur={event => {setFocused(false); onBlur?.(event);}}
      style={[inputStyle, {
        backgroundColor: c[blocked ? 'state.disabledBackground' : 'surface.default'],
        color: c[blocked ? 'state.disabledText' : 'text.primary'],
        borderColor: c[invalid ? 'status.error.text' : 'border.control'],
      }, focusAppearance(theme, Platform.OS, focused, blocked)]} />
    {trailingAccessory}
    {onClear && value ? <Button appearance="semantic" preserveLayout variant="ghost" disabled={blocked}
      accessibilityRole="button" accessibilityLabel={clearAccessibilityLabel} onPress={onClear} hitSlop={clearHitSlop}>
      <Icon source={clearIcon} size={16} color={clearIconColor ?? c[blocked ? 'state.disabledText' : 'text.muted']} />
    </Button> : null}
  </>;
});
