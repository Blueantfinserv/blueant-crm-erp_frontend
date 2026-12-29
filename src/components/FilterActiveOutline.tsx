import { StyleSheet, View } from 'react-native';

export function FilterActiveOutline() {
  return <View  accessible accessibilityLabel="Salesperson filter active" style={[styles.outline, { pointerEvents: "none" }]}>
    <View style={styles.innerGlow} />
  </View>;
}

const styles = StyleSheet.create({
  outline: { ...StyleSheet.absoluteFillObject, borderRadius: 14, borderWidth: 1.5, borderColor: '#8CAEF4', zIndex: 2 },
  innerGlow: { ...StyleSheet.absoluteFillObject, borderRadius: 13, borderWidth: 3, borderColor: 'rgba(59,130,246,0.07)' },
});
