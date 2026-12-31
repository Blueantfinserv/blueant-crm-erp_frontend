import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type TextInput } from 'react-native';
import { Button } from '../../components/ui/Button';
import { SearchField } from '../../components/ui/SearchField';
import { Surface } from '../../components/ui/Surface';
import { SemanticThemeProvider } from '../SemanticThemeProvider';
import { legacyThemeValues, palette, resolveSemanticTheme, type SemanticAppearance, type ThemeMode } from '../designTokens';

/** Isolated specimen only: deliberately not registered as an ERP route. */
export function ComponentSpecimens({mode}: {mode: ThemeMode}) {
  const theme = resolveSemanticTheme(mode);
  return <SemanticThemeProvider mode={mode} webStrategy="unfiltered">
    <View nativeID={`blueant-semantic-specimens-${mode}`} style={[styles.page, {backgroundColor: theme.colors['background.canvas']}]}>
      <Text accessibilityRole="header" style={[styles.title, {color: theme.colors['text.primary']}]}>{mode === 'light' ? 'Light mode' : 'Dark mode'}</Text>
      <Text style={[styles.note, {color: theme.colors['text.secondary']}]}>Real Button, SearchField and Surface implementations. No live ERP data or routes.</Text>
      <View style={styles.columns}>
        <View style={styles.column}>
          <Text style={[styles.heading, {color: theme.colors['text.primary']}]}>Before · compatibility appearance</Text>
          <View testID="legacy-specimen-root" style={Platform.OS === 'web' && mode === 'dark' ? {filter: legacyThemeValues.web.rootFilter} : undefined}>
            <ComponentSet appearance="legacy" mode={mode} />
          </View>
        </View>
        <View style={styles.column}>
          <Text style={[styles.heading, {color: theme.colors['text.primary']}]}>After · semantic appearance</Text>
          <ComponentSet appearance="semantic" mode={mode} />
        </View>
      </View>
    </View>
  </SemanticThemeProvider>;
}

function ComponentSet({appearance, mode}: {appearance: SemanticAppearance; mode: ThemeMode}) {
  const theme = resolveSemanticTheme(appearance === 'legacy' ? 'light' : mode);
  const [query, setQuery] = useState('');
  const [presses, setPresses] = useState(0);
  const input = useRef<TextInput>(null);
  return <Surface appearance={appearance} style={styles.card} testID={`${appearance}-specimen-card`}>
    <Text style={[styles.heading, {color: theme.colors['text.primary']}]}>Shared component specimen</Text>
    <Text style={[styles.note, {color: theme.colors['text.secondary']}]}>Geometry stays at the existing 40px control height and existing radii.</Text>
    <View style={styles.actions}>
      <Button appearance={appearance} label="Save" onPress={() => setPresses(value => value + 1)} />
      <Button appearance={appearance} variant="secondary" label="Secondary" onPress={() => input.current?.focus()} />
      <Button appearance={appearance} variant="hold" label="Pending" />
    </View>
    <View style={styles.actions}>
      <Button appearance={appearance} variant="danger" label="Reject" />
      <Button appearance={appearance} variant="success" label="Verified" />
      <Button appearance={appearance} disabled label="Disabled" />
      <Button appearance={appearance} loading label="Saving" />
    </View>
    <Text style={[styles.label, {color: theme.colors['text.secondary']}]}>Search records</Text>
    <View style={styles.searchRow}>
      <SearchField appearance={appearance} ref={input} value={query} onChangeText={setQuery}
        onClear={() => setQuery('')} accessibilityLabel="Search specimen records" placeholder="Search records"
        placeholderTextColor={appearance === 'legacy' ? palette.muted : undefined} inputStyle={styles.search} />
    </View>
    <Text style={[styles.label, {color: theme.colors['text.secondary']}]}>Read-only search</Text>
    <View style={styles.searchRow}>
      <SearchField appearance={appearance} value="Read only" editable={false} accessibilityLabel="Read-only specimen search" inputStyle={styles.search} />
    </View>
    <Surface appearance={appearance} style={styles.innerCard}>
      <Text style={[styles.heading, {color: theme.colors['text.primary']}]}>Ordinary card</Text>
      <Text style={[styles.note, {color: theme.colors['text.secondary']}]}>Same padding, dimensions and child tree. No new shadows or gradients.</Text>
    </Surface>
    <Text testID="press-count" style={[styles.note, {color: theme.colors['text.secondary']}]}>Save presses: {presses} · Controlled query: {query || '(empty)'}</Text>
  </Surface>;
}

const styles = StyleSheet.create({
  page: {padding: 16, gap: 12}, title: {fontSize: 20, fontWeight: '600'},
  note: {fontSize: 12, lineHeight: 18}, heading: {fontSize: 14, fontWeight: '600'}, label: {fontSize: 12, fontWeight: '500'},
  columns: {flexDirection: 'row', flexWrap: 'wrap', gap: 16}, column: {flexGrow: 1, flexBasis: 320, minWidth: 260, gap: 10},
  card: {padding: 12, gap: 12}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  searchRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  search: {flex: 1, minWidth: 0, height: 40, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 10,
    color: palette.text, backgroundColor: palette.white, borderColor: palette.borderStrong, fontSize: 13},
  innerCard: {minHeight: 88, padding: 12, gap: 8},
});
