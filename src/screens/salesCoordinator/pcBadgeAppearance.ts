import { Platform } from 'react-native';
import { palette } from '../../theme/designTokens';
import { platformShadow } from '../../theme/shadow';

const shadow = platformShadow({
  shadowColor: palette.text,
  shadowOpacity: 0.14,
  shadowRadius: 5,
  shadowOffset: {width: 0, height: 2},
});

/** Paint-only lift: no changes to badge padding, dimensions or table alignment. */
export const pcBadgeFloating = {
  ...shadow,
  elevation: 2,
  ...(Platform?.OS === 'web' && 'boxShadow' in shadow
    ? {boxShadow: `${shadow.boxShadow}, inset 0 1px 0 ${palette.white}`}
    : {}),
};
