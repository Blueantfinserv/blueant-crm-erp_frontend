import { fontTokens } from '../theme/designTokens';
import { Surface } from './ui/Surface';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme/theme';

export function ComingSoon({ title }: { title: string }) {
  return (
    <Surface preserveLayout style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>Coming soon</Text>
      <Text style={styles.description}>This module is not active yet. We are currently building Sales first.</Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 420,
    borderRadius: 24,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
    ...theme.shadow.card,
  },
  title: {
    color: theme.colors.text,
    fontSize: fontTokens.display,
    fontWeight: '900',
  },
  subtitle: {
    color: theme.colors.primary,
    fontSize: fontTokens.heading,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  description: {
    color: theme.colors.muted,
    fontSize: fontTokens.bodyMedium,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 420,
  },
});
