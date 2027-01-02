import { useId } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop, Svg } from 'react-native-svg';
import { pcAmbientTokens as light } from '../../../theme/designTokens';

/** Soft light fields, flowing ribbons and small cross glints without circular hot spots. */
export function PcAmbientLight({variant, style}: {variant: 'sidebar' | 'header'; style: StyleProp<ViewStyle>}) {
  const uid = 'pc-light-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const fill = (name: string) => `url(#${uid}-${name})`;
  const sidebar = variant === 'sidebar';
  return <Svg pointerEvents="none" accessible={false} aria-hidden style={style}
    viewBox={sidebar ? '0 0 280 1000' : '0 0 1200 180'} preserveAspectRatio="none">
    <Defs>
      <RadialGradient cx="50%" cy="50%" rx="50%" ry="50%" id={`${uid}-blue`}>
        <Stop offset="0" stopColor={light.blue} stopOpacity="0.82" />
        <Stop offset="0.28" stopColor={light.blue} stopOpacity="0.48" />
        <Stop offset="0.57" stopColor={light.blue} stopOpacity="0.18" />
        <Stop offset="0.82" stopColor={light.blue} stopOpacity="0.045" />
        <Stop offset="1" stopColor={light.blue} stopOpacity="0" />
      </RadialGradient>
      <RadialGradient cx="50%" cy="50%" rx="50%" ry="50%" id={`${uid}-red`}>
        <Stop offset="0" stopColor={light.red} stopOpacity="0.76" />
        <Stop offset="0.26" stopColor={light.red} stopOpacity="0.43" />
        <Stop offset="0.58" stopColor={light.red} stopOpacity="0.15" />
        <Stop offset="0.84" stopColor={light.red} stopOpacity="0.035" />
        <Stop offset="1" stopColor={light.red} stopOpacity="0" />
      </RadialGradient>
      <RadialGradient cx="50%" cy="50%" rx="50%" ry="50%" id={`${uid}-blue-core`}>
        <Stop offset="0" stopColor={light.highlight} stopOpacity="0.78" />
        <Stop offset="0.07" stopColor={light.highlight} stopOpacity="0.4" />
        <Stop offset="0.24" stopColor={light.blue} stopOpacity="0.72" />
        <Stop offset="0.6" stopColor={light.blue} stopOpacity="0.2" />
        <Stop offset="1" stopColor={light.blue} stopOpacity="0" />
      </RadialGradient>
      <RadialGradient cx="50%" cy="50%" rx="50%" ry="50%" id={`${uid}-red-core`}>
        <Stop offset="0" stopColor={light.highlight} stopOpacity="0.72" />
        <Stop offset="0.08" stopColor={light.highlight} stopOpacity="0.32" />
        <Stop offset="0.24" stopColor={light.red} stopOpacity="0.65" />
        <Stop offset="0.6" stopColor={light.red} stopOpacity="0.16" />
        <Stop offset="1" stopColor={light.red} stopOpacity="0" />
      </RadialGradient>
      <LinearGradient id={`${uid}-blue-thread`} x1="0%" y1="100%" x2="100%" y2="0%">
        <Stop offset="0" stopColor={light.blue} stopOpacity="0" />
        <Stop offset="0.3" stopColor={light.blue} stopOpacity="0.1" />
        <Stop offset="0.58" stopColor={light.blue} stopOpacity="0.65" />
        <Stop offset="0.73" stopColor={light.highlight} stopOpacity="0.6" />
        <Stop offset="1" stopColor={light.blue} stopOpacity="0" />
      </LinearGradient>
      <LinearGradient id={`${uid}-red-thread`} x1="0%" y1="100%" x2="100%" y2="0%">
        <Stop offset="0" stopColor={light.red} stopOpacity="0" />
        <Stop offset="0.38" stopColor={light.red} stopOpacity="0.06" />
        <Stop offset="0.7" stopColor={light.red} stopOpacity="0.62" />
        <Stop offset="0.82" stopColor={light.highlight} stopOpacity="0.52" />
        <Stop offset="1" stopColor={light.red} stopOpacity="0" />
      </LinearGradient>
    </Defs>
    {sidebar ? <>
      <Ellipse cx="-12" cy="960" rx="310" ry="340" fill={fill('blue')} />
      <Ellipse cx="295" cy="805" rx="220" ry="300" fill={fill('red')} />
      <Path d="M-40 1018C6 894 95 977 158 923C213 876 244 808 304 760" fill="none" stroke={fill('blue-thread')} strokeWidth="1.2" />
      <Path d="M108 1040C158 969 203 932 238 853C259 806 264 728 303 690" fill="none" stroke={fill('red-thread')} strokeWidth="1" />
      <Ellipse cx="48" cy="942" rx="30" ry="1.4" fill={fill('blue-core')} />
      <Ellipse cx="48" cy="942" rx="1.5" ry="34" fill={fill('blue-core')} />
      <Ellipse cx="247" cy="847" rx="18" ry="1" fill={fill('red-core')} />
    </> : <>
      <Ellipse cx="770" cy="192" rx="650" ry="205" fill={fill('blue')} />
      <Ellipse cx="1180" cy="-16" rx="430" ry="250" fill={fill('red')} />
      <Path d="M230 192C480 128 673 195 881 139C1004 106 1080 96 1240 40" fill="none" stroke={fill('blue-thread')} strokeWidth="1.2" />
      <Path d="M666 192C846 168 930 127 1061 63C1140 25 1188 28 1244-12" fill="none" stroke={fill('red-thread')} strokeWidth="1" />
      <Ellipse cx="922" cy="145" rx="42" ry="1.3" fill={fill('blue-core')} />
      <Ellipse cx="922" cy="145" rx="1.2" ry="12" fill={fill('blue-core')} />
      <Ellipse cx="1150" cy="27" rx="26" ry="1.2" fill={fill('red-core')} />
    </>}
  </Svg>;
}
