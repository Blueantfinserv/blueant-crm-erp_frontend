import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export function LoadingSkeleton({ children, style, accessibilityLabel = 'Loading dashboard data' }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const opacity = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.8, duration: 650, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform?.OS !== 'web' }),
      Animated.timing(opacity, { toValue: 0.35, duration: 650, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform?.OS !== 'web' }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel}  style={[style, { opacity }, { pointerEvents: "none" }]}>{children}</Animated.View>;
}

export function SkeletonBlock({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.block, style]} />;
}

const styles = StyleSheet.create({
  block: { borderRadius: 6, backgroundColor: 'rgba(148, 163, 184, 0.3)' },
});
