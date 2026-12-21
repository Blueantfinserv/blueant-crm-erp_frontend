import { forwardRef } from 'react';
import type { ReactNode } from 'react';
import { View, type StyleProp, type TextInput, type TextStyle, type ViewStyle } from 'react-native';
import { Icon } from 'react-native-paper';
import { Button, type ButtonProps } from './Button';
import { Input, type InputProps } from './Input';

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
};

export const SearchField = forwardRef<TextInput, SearchFieldProps>(function SearchField({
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
}, ref) {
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
});
