import { palette, fontTokens } from '../../../theme/designTokens';
import { VerificationActionButton } from './VerificationActionButton';
import { VerificationDropdown } from '../../../components/VerificationDropdown';
import { useEffect,useRef,useState,type MutableRefObject } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../../../components/ui/Button';
import { SearchField } from '../../../components/ui/SearchField';
import { Icon } from 'react-native-paper';
import { popupStyles,styles } from '../../salesCoordinatorStyles';
import { PAGE_SIZE } from '../coordinatorConstants';
import type { Tab } from '../coordinatorTypes';
import { useAppTheme } from '../../../theme/ThemeProvider';

export function SubmitButton({ submitting, onPress, label, blue = false, compact = false, dark = false }: { submitting: boolean; onPress: () => void; label: string; blue?: boolean; compact?: boolean; dark?: boolean }) {
  return <VerificationActionButton kind="verify" label={label} disabled={submitting} onPress={onPress} style={[styles.submit, blue && popupStyles.submit, dark && popupStyles.submitDark, compact && { minWidth: 0, minHeight: 40, height: 40, paddingVertical: 6, paddingHorizontal: 4 }, submitting && styles.disabled]}>{submitting && !compact ? <ActivityIndicator color="#fff" /> : !compact ? <Icon source="check-decagram-outline" size={20} color="#fff" /> : null}<Text nativeID="blueant-pc-verify-label" numberOfLines={1} style={[styles.submitText, compact && { fontSize: 11, lineHeight: 14, flexShrink: 1, minWidth: 0 }, dark && { backgroundColor: '#2563EB' }]}>{submitting ? 'Verifying...' : label}</Text></VerificationActionButton>;
}

export function AutoRefreshBadge({ tab, refreshing, submitting, nextRefreshAt, nextVerifiedRefreshAt, nextTaskRefreshAt, nextAssignedLeadsRefreshAt, compact = false, countOnly = false, glass = false }: { glass?: boolean; countOnly?: boolean; compact?: boolean; tab: Tab; refreshing: boolean; submitting: boolean; nextRefreshAt: MutableRefObject<number>; nextVerifiedRefreshAt: MutableRefObject<number>; nextTaskRefreshAt: MutableRefObject<number>; nextAssignedLeadsRefreshAt: MutableRefObject<number> }) {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    const update = () => {
      const next = tab === 'today' ? nextRefreshAt.current : tab === 'responses' ? nextVerifiedRefreshAt.current : tab === 'tasks' ? nextTaskRefreshAt.current : tab === 'assignedLeads' ? nextAssignedLeadsRefreshAt.current : null;
      setSeconds(next === null ? null : Math.max(0, Math.ceil((next - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [nextAssignedLeadsRefreshAt, nextRefreshAt, nextTaskRefreshAt, nextVerifiedRefreshAt, tab]);
  const label = seconds === null ? 'Ready' : seconds >= 3600 ? `${Math.ceil(seconds / 3600)}h` : seconds >= 60 ? `${Math.ceil(seconds / 60)}m` : `${seconds}s`;
  if (countOnly) return <View accessibilityLabel={`Auto refresh countdown: ${label}`} style={[styles.countdownBadge, { minWidth: 34, height: 30 }]}>{refreshing ? <ActivityIndicator size="small" color={palette.white} /> : <Text style={styles.countdownText}>{seconds === null ? '-' : label}</Text>}</View>;
  return <View style={[styles.autoRefreshBadge, compact && { paddingLeft: 8, gap: 5 }, glass && styles.pcAutoRefreshGlass]}><View style={styles.autoRefreshDot} /><Text style={[styles.autoRefreshLabel, compact && { fontSize: fontTokens.small }, glass && styles.pcAutoRefreshLabel]}>{refreshing ? 'Syncing' : submitting ? 'Paused' : tab === 'assign' ? 'Ready' : 'Auto-refresh'}</Text><View style={[styles.countdownBadge, glass && styles.pcCountdownGlass]}>{refreshing ? <ActivityIndicator size="small" color={palette.white} /> : <Text style={[styles.countdownText, glass && styles.pcCountdownText]}>{label}</Text>}</View></View>;
}

export function Pagination({ page, total, onPageChange, pageSize = PAGE_SIZE, compact = false }: { page: number; total: number; onPageChange: (page: number) => void; pageSize?: number; compact?: boolean }) {
  const { isDark } = useAppTheme();
  const [pagePickerOpen, setPagePickerOpen] = useState(false);
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * pageSize + 1;
  const end = Math.min(total, (safePage + 1) * pageSize);
  const previousDisabled = safePage === 0;
  const nextDisabled = safePage === totalPages - 1;
  if (compact) return <View style={[styles.mobilePagination, isDark && styles.mobilePaginationDark]}>
    <Text style={[styles.mobilePaginationRange, isDark && styles.pcDarkText]}>Showing <Text style={styles.mobilePaginationAccent}>{start}{'\u2013'}{end}</Text> of {total}</Text>
    <View style={styles.mobilePaginationActions}>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Go to previous page" disabled={previousDisabled} onPress={() => onPageChange(safePage - 1)} style={[styles.mobilePageArrow, isDark && styles.mobilePageControlDark, previousDisabled && { opacity: 0.4 }]}><Icon source="chevron-left" size={23} color={isDark ? '#D5E4FF' : '#1455F5'} /></Pressable>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel={`Page ${safePage + 1} of ${totalPages}. Choose page`} onPress={() => setPagePickerOpen(true)} style={[styles.mobilePageSelect, isDark && styles.mobilePageControlDark]}><Text style={[styles.mobilePageSelectText, isDark && styles.pcDarkText]}>{safePage + 1} of {totalPages}</Text><Icon source="chevron-down" size={16} color={isDark ? '#D5E4FF' : '#233958'} /></Pressable>
      <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Go to next page" disabled={nextDisabled} onPress={() => onPageChange(safePage + 1)} style={[styles.mobilePageArrow, isDark && styles.mobilePageControlDark, nextDisabled && { opacity: 0.4 }]}><Icon source="chevron-right" size={23} color={isDark ? '#D5E4FF' : '#1455F5'} /></Pressable>
    </View>
    <Modal transparent visible={pagePickerOpen} animationType="fade" onRequestClose={() => setPagePickerOpen(false)}><View style={styles.backdrop}><View style={[styles.mobilePagePicker, isDark && styles.pcDarkSurface]}><View style={styles.mobilePagePickerHeading}><Text style={[styles.sectionTitle, isDark && styles.pcDarkText]}>Choose page</Text><Pressable preserveLayout accessibilityLabel="Close page picker" onPress={() => setPagePickerOpen(false)} style={[styles.mobilePageArrow, isDark && styles.mobilePageControlDark]}><Icon source="close" size={20} color={isDark ? '#D5E4FF' : '#1455F5'} /></Pressable></View><ScrollView>{Array.from({length: totalPages}, (_, index) => <Pressable preserveLayout key={index} accessibilityRole="button" accessibilityState={{ selected: index === safePage }} onPress={() => {onPageChange(index); setPagePickerOpen(false);}} style={styles.mobilePageOption}><Text style={[styles.mobilePaginationRange, isDark && styles.pcDarkText]}>Page {index + 1}</Text>{index === safePage ? <Icon source="check" size={20} color={isDark ? '#D5E4FF' : '#1455F5'} /> : null}</Pressable>)}</ScrollView></View></View></Modal>
  </View>;
  return <View style={[styles.pagination, isDark && styles.paginationDark, compact && styles.paginationCompact]}>
    {!compact ? <View style={styles.paginationRange}>
      <Text style={[styles.paginationRangeLabel, isDark && styles.pcDarkText]}>Showing</Text>
      <Text style={[styles.paginationRangeValue, isDark && styles.pcDarkText]}>{start}–{end}</Text>
      <Text style={[styles.paginationRangeLabel, isDark && styles.pcDarkText]}>of {total}</Text>
    </View> : null}
    <View style={[styles.paginationControls, compact && styles.paginationControlsCompact]}>
      <Pressable preserveLayout
        accessibilityRole="button"
        accessibilityLabel="Go to previous page"
        disabled={previousDisabled}
        onPress={() => onPageChange(safePage - 1)}
        style={({ pressed }) => [styles.paginationButton, isDark && styles.paginationButtonDark, compact && styles.paginationButtonCompact, previousDisabled && styles.paginationButtonDisabled, previousDisabled && isDark && styles.paginationButtonDisabledDark, pressed && !previousDisabled && styles.paginationButtonPressed]}
      >
        <Icon source="chevron-left" size={compact ? 16 : 17} color={isDark ? palette.white : previousDisabled ? '#AAB6CA' : '#3156C8'} />
        <Text style={[styles.paginationButtonText, previousDisabled && styles.paginationButtonTextDisabled, isDark && styles.pcDarkText]}>Previous</Text>
      </Pressable>
      <View style={[styles.paginationPage, isDark && styles.paginationPageDark, compact && styles.paginationPageCompact]}>
        {compact ? <Text style={[styles.paginationPageText, isDark && styles.pcDarkText]}>{start}–{end}</Text> : <Text style={[styles.paginationPageText, isDark && styles.pcDarkText]}>Page <Text style={[styles.paginationPageNumber, isDark && styles.pcDarkText]}>{safePage + 1}</Text> of {totalPages}</Text>}
      </View>
      <Pressable preserveLayout
        accessibilityRole="button"
        accessibilityLabel="Go to next page"
        disabled={nextDisabled}
        onPress={() => onPageChange(safePage + 1)}
        style={({ pressed }) => [styles.paginationButton, styles.paginationButtonNext, isDark && styles.paginationButtonDark, isDark && styles.paginationButtonNextDark, compact && styles.paginationButtonCompact, nextDisabled && styles.paginationButtonDisabled, nextDisabled && isDark && styles.paginationButtonDisabledDark, pressed && !nextDisabled && styles.paginationButtonPressed]}
      >
        <Text style={[styles.paginationButtonText, nextDisabled && styles.paginationButtonTextDisabled, isDark && styles.pcDarkText]}>Next</Text>
        <Icon source="chevron-right" size={compact ? 16 : 17} color={isDark ? palette.white : nextDisabled ? '#AAB6CA' : '#3156C8'} />
      </Pressable>
    </View>
  </View>;
}

export function Metric({ icon, value, label, tone }: { icon: string; value: number; label: string; tone: 'blue' | 'orange' }) {
  const toneStyle = tone === 'orange' ? styles.metricOrange : styles.metricBlue;
  const accentStyle = tone === 'orange' ? styles.metricAccentOrange : styles.metricAccentBlue;
  const color = tone === 'orange' ? '#D97706' : '#3156C8';
  return <View style={[styles.metric, accentStyle]}><View style={[styles.metricIcon, toneStyle]}><Icon source={icon} size={15} color={color} /></View><View><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View></View>;
}

export function TaskToolbar({ search, onSearch, status, onStatus }: { search: string; onSearch: (value: string) => void; status: 'ALL' | 'TODAY' | 'PENDING'; onStatus: (value: 'ALL' | 'TODAY' | 'PENDING') => void }) {
  const compact = useWindowDimensions().width < 760;
  const { isDark } = useAppTheme();
  return <View style={[styles.verifiedSearchControls, compact && styles.verifiedSearchControlsCompact]}>
    <SearchField
      value={search}
      onChangeText={onSearch}
      returnKeyType="search"
      autoCapitalize="none"
      autoCorrect={false}
      placeholder="Search lead name or number"
      placeholderTextColor="#CBD9FF"
      accessibilityLabel="Search sales person tasks"
      inputStyle={[styles.headerSearch, styles.pcPageSearch, compact && styles.headerSearchCompact, compact && { flex: 1, width: undefined, minWidth: 0, height: 40, fontSize: fontTokens.bodySmall }]}
    />
    <View style={{ width: compact ? 136 : 158, flexShrink: 0 }}>
      <VerificationDropdown
        dark={isDark}
        roomy
        label="Filter sales person tasks"
        value={status}
        onChange={(value) => {
          if (value === 'ALL' || value === 'TODAY' || value === 'PENDING') onStatus(value);
        }}
        options={[
          { label: 'All tasks', value: 'ALL' },
          { label: 'Today tasks', value: 'TODAY' },
          { label: 'Pending tasks', value: 'PENDING' },
        ]}
      />
    </View>
  </View>;
}

export function State({ message, loading = false, progress = 0, percentageStep = 1, onProgressComplete, simple = false }: { simple?: boolean; message: string; loading?: boolean; progress?: number; percentageStep?: number; onProgressComplete?: () => void }) {
  const { isDark } = useAppTheme();
  return <View style={[styles.state, isDark && styles.stateDark]}>
    {loading ? simple ? <ActivityIndicator accessibilityLabel="Loading meetings" size="large" color={isDark ? palette.white : '#3156C8'} /> : <><LoadingProgressBar progress={progress} percentageStep={percentageStep} onComplete={onProgressComplete} /></> : <Icon source="clipboard-text-outline" size={34} color={isDark ? palette.white : palette.subtle} />}
    {message ? <Text style={[styles.stateText, isDark && styles.pcDarkText]}>{message}</Text> : null}
  </View>;
}

export function LoadingProgressBar({ progress, onComplete }: { progress: number; percentageStep?: number; onComplete?: () => void }) {
  const onCompleteRef = useRef(onComplete);
  const [displayedProgress, setDisplayedProgress] = useState(10);
  onCompleteRef.current = onComplete;
  const ready = Number.isFinite(progress) && progress >= 100;
  useEffect(() => {
    // Data readiness takes priority over the cosmetic progress sequence.
    if (ready) {
      onCompleteRef.current?.();
      return;
    }
    if (displayedProgress >= 90) return;
    const timer = setTimeout(() => setDisplayedProgress(value => Math.min(90, value + 10)), 700);
    return () => clearTimeout(timer);
  }, [displayedProgress, ready]);
  return <View accessibilityRole="progressbar" accessibilityLabel="Preparing coordinator data" accessibilityValue={{ min: 0, max: 100, now: displayedProgress }} style={styles.loaderStage}>
    <View style={styles.loaderOrbitFrame}>
      <LoaderOrbit />
      <View style={styles.loaderCore}><Text style={styles.loaderPercent}>{displayedProgress}<Text style={styles.loaderPercentSign}>%</Text></Text></View>
    </View>
    <View style={styles.loaderSteps}>{Array.from({ length: 10 }, (_, index) => <View key={index} style={[styles.loaderStep, displayedProgress >= (index + 1) * 10 && styles.loaderStepActive, displayedProgress === 100 && styles.loaderStepComplete]} />)}</View>
  </View>;
}

function LoaderOrbit() {
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.timing(rotation, { toValue: 1, duration: 2800, easing: Easing.linear, useNativeDriver: false }), { resetBeforeIteration: true });
    animation.start();
    return () => animation.stop();
  }, [rotation]);
  const clockwise = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const counterclockwise = rotation.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  return <View accessible={false} style={styles.loaderOrbitFrame}>
    <View style={styles.loaderHalo} />
    <Animated.View style={[styles.loaderOuterRing, { transform: [{ rotate: clockwise }] }]}><View style={styles.loaderOrbitDot} /></Animated.View>
    <Animated.View style={[styles.loaderInnerRing, { transform: [{ rotate: counterclockwise }] }]} />
  </View>;
}
