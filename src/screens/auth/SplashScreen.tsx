import { useEffect, useRef } from 'react';
import { Platform, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Logo } from '../../components/Logo';
import { theme } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeProvider';

export function SplashScreen() {
  const { isDark } = useAppTheme();
  const scale = useRef(new Animated.Value(0.9)).current;
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.02, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform?.OS !== 'web' }),
          Animated.timing(scale, { toValue: 0.92, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform?.OS !== 'web' }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 900, useNativeDriver: Platform?.OS !== 'web' }),
          Animated.timing(opacity, { toValue: 0.35, duration: 900, useNativeDriver: Platform?.OS !== 'web' }),
        ]),
      ])
    ).start();
  }, [opacity, scale]);

  return (
    <View nativeID="blueant-splash" style={[styles.container, isDark && styles.containerDark]}>
      <Animated.View style={{ transform: [{ scale }], opacity }}>
        <Logo />
      </Animated.View>
      <Text style={styles.copy}>Enterprise operations, simplified.</Text>
      <View style={styles.loaderTrack}>
        <Animated.View style={styles.loaderFill} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  containerDark: {
    backgroundColor: '#0A1B3A',
  },
  copy: { color: 'rgba(255,255,255,0.82)', fontSize: 15, fontWeight: '500' },
  loaderTrack: { width: 140, height: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  loaderFill: { width: '45%', height: '100%', borderRadius: 999, backgroundColor: theme.colors.primary },
});
