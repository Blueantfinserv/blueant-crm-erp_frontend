import { type ImageStyle, type StyleProp } from 'react-native';
import { LoginImage } from './LoginImage';

export function LoginMascot({ style }: { style: StyleProp<ImageStyle> }) {
  return <LoginImage source={require('../../../../assets/login/mascot.webp')} style={style} />;
}
