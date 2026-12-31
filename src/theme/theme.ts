import { platformShadow } from './shadow';
import { controlTokens, palette, resolveSemanticTheme } from './designTokens';
import { colors } from './colors';
import { spacing } from '../constants/spacing';
import { typography } from '../constants/typography';

export const theme = {
  resolve: resolveSemanticTheme,
  colors,
  controls: controlTokens,
  spacing,
  typography,
  radius: {
    sm: 10,
    md: 14,
    lg: 20,
    xl: 28,
  },
  shadow: {
    card: {
      elevation: 5,
      ...platformShadow({
        shadowColor: palette.text, shadowOpacity: 0.12,
        shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
      }),
    },
    button: {
      elevation: 4,
      ...platformShadow({
        shadowColor: palette.primary, shadowOpacity: 0.22,
        shadowRadius: 16, shadowOffset: { width: 0, height: 10 },
      }),
    },
  },
} as const;
