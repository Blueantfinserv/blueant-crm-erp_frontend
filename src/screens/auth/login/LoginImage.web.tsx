import { View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';

// Expo's web asset modules provide a URI. A single browser image avoids RN Web's
// separate ImageLoader, CSS background and hidden accessibility image requests.
export function LoginImage({ source, style, accessibilityLabel }: {
  source: { uri: string }; style: StyleProp<ImageStyle>; accessibilityLabel?: string;
}) {
  return <View style={style as StyleProp<ViewStyle>}>
    <img src={source.uri} alt={accessibilityLabel ?? ''} draggable={false} decoding="async"
      style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
  </View>;
}
