import { Image, type ImageStyle, type StyleProp } from 'react-native';

export function LoginImage({ source, style, accessibilityLabel }: {
  source: { uri: string }; style: StyleProp<ImageStyle>; accessibilityLabel?: string;
}) {
  return <Image source={source} style={style} accessibilityLabel={accessibilityLabel} resizeMode="contain" />;
}
