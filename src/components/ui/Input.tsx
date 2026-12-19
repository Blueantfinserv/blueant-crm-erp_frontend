import { forwardRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { controlTokens, palette, type ControlSize } from '../../theme/designTokens';

export type InputProps = TextInputProps & { size?: ControlSize; invalid?: boolean; preserveLayout?: boolean };
export type Input = TextInput;
export const Input = forwardRef<TextInput, InputProps>(function Input({ size = 'medium', invalid = false, preserveLayout = false, style, ...props }, ref) {
  return <TextInput ref={ref} {...props} style={preserveLayout ? style : [{ ...controlTokens.sizes[size], borderWidth: 1, borderRadius: controlTokens.radius,
    borderColor: invalid ? palette.danger : palette.borderStrong, backgroundColor: palette.white, color: palette.text,
    fontSize: controlTokens.fontSize }, style]} />;
});
