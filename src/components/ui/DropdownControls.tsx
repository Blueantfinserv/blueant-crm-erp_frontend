import { forwardRef } from 'react';
import { View } from 'react-native';
import { Button, type ButtonProps } from './Button';
import { palette } from '../../theme/designTokens';

export const DropdownTrigger = forwardRef<View, ButtonProps>(function DropdownTrigger(props, ref) {
  return <Button ref={ref} variant="secondary" {...props} />;
});

export const DropdownOption = forwardRef<View, ButtonProps & { selected?: boolean }>(function DropdownOption({ selected = false, preserveLayout = false, style, ...props }, ref) {
  return <Button ref={ref} variant="ghost" {...props} preserveLayout={preserveLayout}
    accessibilityState={{ ...props.accessibilityState, selected: props.accessibilityState?.selected ?? selected }}
    style={preserveLayout ? style : state => [{ alignItems: 'stretch', backgroundColor: selected ? palette.violetSoft : 'transparent' }, typeof style === 'function' ? style(state) : style]} />;
});
