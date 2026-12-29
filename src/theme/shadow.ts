import { Platform, processColor, type ViewStyle } from 'react-native';

type ShadowStyle = Pick<ViewStyle, 'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius'>;

/** Match RN Web's legacy shadow conversion without its deprecated style props. */
export function platformShadow(style: ShadowStyle): ShadowStyle | Pick<ViewStyle, 'boxShadow'> {
  if (Platform?.OS !== 'web') return style;
  const color = style.shadowColor ?? '#000000';
  const processed = processColor?.(color);
  const opacity = typeof style.shadowOpacity === 'number' ? style.shadowOpacity : 1;
  const cssColor = typeof processed === 'number'
    ? `rgba(${(processed >>> 16) & 255},${(processed >>> 8) & 255},${processed & 255},${(((processed >>> 24) / 255) * opacity).toFixed(2)})`
    : String(color);
  return { boxShadow: `${style.shadowOffset?.width ?? 0}px ${style.shadowOffset?.height ?? 0}px ${style.shadowRadius ?? 0}px ${cssColor}` };
}
