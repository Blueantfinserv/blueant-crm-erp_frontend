import type { ViewStyle } from 'react-native';
import type { ControlTone, SemanticTheme } from './designTokens';

export function buttonAppearance(theme: SemanticTheme, variant: ControlTone, disabled: boolean, pressed: boolean, hovered: boolean, selected = false) {
  const c = theme.colors;
  if (disabled) return {backgroundColor: c['state.disabledBackground'], borderColor: c['border.default'], color: c['state.disabledText']};
  if (variant === 'primary') return {
    backgroundColor: c[pressed ? 'brand.primaryPressed' : hovered ? 'brand.primaryHover' : 'brand.primary'],
    borderColor: c['brand.primary'], color: c['text.onSolid'],
  };
  if (variant === 'secondary' || variant === 'ghost') return {
    backgroundColor: selected ? c['state.selected'] : pressed || hovered ? c['state.hover'] : variant === 'ghost' ? 'transparent' : c['surface.default'],
    borderColor: variant === 'ghost' ? 'transparent' : c['border.control'],
    color: variant === 'ghost' ? c['status.info.text'] : c['text.primary'],
  };
  const status = variant === 'danger' ? 'error' : variant === 'hold' ? 'warning' : 'success';
  return {backgroundColor: c[`status.${status}.background`], borderColor: c[`status.${status}.text`], color: c[`status.${status}.text`]};
}

/** Outline is outside the box; native focus only changes the existing border. */
export function focusAppearance(theme: SemanticTheme, platform: string, focused: boolean, disabled = false): ViewStyle {
  if (!focused || disabled) return {};
  return platform === 'web' ? {
    outlineColor: theme.colors['state.focusRing'], outlineStyle: 'solid',
    outlineWidth: theme.effects.focusRingWidth, outlineOffset: theme.effects.focusRingOffsetWeb,
  } : {borderColor: theme.colors['state.focusRing']};
}
