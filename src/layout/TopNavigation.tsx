import { platformShadow } from '../theme/shadow';
import { Surface } from '../components/ui/Surface';
import { palette, fontTokens } from '../theme/designTokens';
import { useEffect, useRef, useState } from 'react';
import { Platform, Alert, Animated, Image, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button as Pressable } from '../components/ui/Button';
import { Path, Svg } from 'react-native-svg';
import { Icon } from 'react-native-paper';
import { shellColors } from '../constants/shellColors';
import { theme } from '../theme/theme';
import type { TopTabItem } from './navigationTypes';
import type { AuthUser } from '../types/auth';
import { useAppTheme } from '../theme/ThemeProvider';
import { hardRefresh } from '../utils/hardRefresh';

const brandAsset = require('../../assets/blueAnt.png');

type Props = {
  currentDate: string;
  tabs: TopTabItem[];
  activeTab: TopTabItem['key'];
  onTabPress: (tab: TopTabItem) => void;
  onNotificationsPress?: () => void;
  onProfilePress?: () => void;
  onLogout?: () => void;
  onLogoPress?: () => void;
  user?: AuthUser | null;
  hideNavigation?: boolean;
  salesPersonMenu?: readonly { key: string; label: string; disabled?: boolean; active?: boolean }[];
  onSalesPersonMenuSelect?: (key: string) => void;
  workspaceActionsOnly?: boolean;
};

export function TopNavigation({
  currentDate,
  tabs,
  activeTab,
  onTabPress,
  onNotificationsPress,
  onProfilePress,
  onLogout,
  onLogoPress,
  user,
  hideNavigation = false,
  salesPersonMenu,
  onSalesPersonMenuSelect,
  workspaceActionsOnly = false,
}: Props) {
  const { isDark, toggleMode } = useAppTheme();
  const { width } = useWindowDimensions();
  const isCompact = width < 768;
  const teamLeaderMobileMenu = isCompact && user?.role === 'SM_TL';
  const usesSalesPersonMenu = salesPersonMenu !== undefined;
  const workspaceUserName = user?.fullName?.trim() || user?.email?.trim();
  const workspaceUserRole = user?.roleName?.trim()
    || (user?.role === 'PC_COORDINATOR' ? 'Process Coordinator' : user?.role?.replace(/_/g, ' '));
  const [openMenu, setOpenMenu] = useState<'navigation' | 'profile' | null>(null);
  const [profileVisible, setProfileVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshInFlight = useRef(false);

  const handleRefresh = async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setRefreshing(true);
    try {
      await hardRefresh();
    } catch {
      Alert.alert('Refresh failed', 'Please try refreshing again.');
    } finally {
      refreshInFlight.current = false;
      setRefreshing(false);
    }
  };

  const closeMenu = () => setOpenMenu(null);

  useEffect(() => {
    setOpenMenu(null);
  }, [activeTab]);

  const handleProfilePress = () => {
    onProfilePress?.();
    closeMenu();
    setProfileVisible(true);
  };

  const handleLogoPress = () => {
    closeMenu();
    setProfileVisible(false);
    onLogoPress?.();
  };

  const handleLogout = () => {
    closeMenu();
    onLogout?.();
  };

  const profileFields = [
    { label: 'User ID', value: user?.id },
    { label: 'Employee Code', value: user?.employeeId },
    { label: 'Email', value: user?.email },
    { label: 'Mobile Number', value: user?.mobileNumber },
    { label: 'Role', value: user?.roleName ?? user?.role },
    { label: 'Department', value: user?.department },
    { label: 'Designation', value: user?.designation },
    { label: 'Team', value: user?.team },
    { label: 'Reporting Manager', value: user?.reportingManager ?? 'Not assigned' },
    { label: 'Status', value: user?.status },
    { label: 'First Login', value: user?.firstLogin === undefined ? undefined : (user.firstLogin ? 'Yes' : 'No') },
    { label: 'Account Locked', value: user?.accountLocked === undefined ? undefined : (user.accountLocked ? 'Yes' : 'No') },
    { label: 'Enabled', value: user?.enabled == null ? undefined : (user.enabled ? 'Yes' : 'No') },
    { label: 'Login At', value: user?.loginAt },
  ].filter((field) => Boolean(field.value));

  return (
    <View style={[styles.shell, isCompact && styles.shellCompact, workspaceActionsOnly && styles.workspaceActionsHeader, workspaceActionsOnly && isDark && styles.workspaceActionsHeaderDark, isCompact && user?.role === 'PC_COORDINATOR' && { paddingVertical: 3 }, workspaceActionsOnly && isCompact && styles.workspaceMobileHeader]}>
      {workspaceActionsOnly && isCompact && usesSalesPersonMenu ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Open menu" onPress={() => setOpenMenu(current => current === 'navigation' ? null : 'navigation')} style={styles.workspaceMobileMenu}><Icon source="menu" size={26} color="#FFFFFF" /></Pressable> : null}
      {!workspaceActionsOnly && !isCompact ? (
        <>
          <View  style={[styles.blobWrap, { pointerEvents: "none" }]}>
            <Svg width="100%" height="100%" viewBox="0 0 420 120" preserveAspectRatio="none">
              <Path d="M8 98C24 14, 104 10, 150 22C196 34, 224 62, 256 78C279 94, 334 96, 392 78V120H18Z" fill={shellColors.topBlobPrimary} />
            </Svg>
          </View>
          <View  style={[styles.blobWrapSecondary, { pointerEvents: "none" }]}>
            <Svg width="100%" height="100%" viewBox="0 0 420 120" preserveAspectRatio="none">
              <Path d="M18 89C31 24, 101 20, 143 30C187 40, 212 63, 240 76C263 87, 309 89, 375 75V118H28Z" fill={shellColors.topBlobSecondary} />
            </Svg>
          </View>
        </>
      ) : null}

      {!workspaceActionsOnly ? (
        <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Go to dashboard" onPress={handleLogoPress} disabled={!onLogoPress} style={[styles.brandBlock, isCompact && styles.brandBlockCompact]}>
          <Image nativeID="blueant-app-logo" source={brandAsset} style={[styles.brandLogo, isCompact && styles.brandLogoCompact]} resizeMode="contain" />
          {!isCompact ? <Text style={styles.date}>{currentDate}</Text> : null}
        </Pressable>
      ) : null}

      {workspaceActionsOnly ? isCompact ? <View style={styles.workspaceMobileBrand}>
        <Image nativeID="blueant-app-logo" accessibilityLabel="BLUEant" source={brandAsset} style={styles.workspaceMobileLogo} resizeMode="contain" />
        <Text numberOfLines={1} style={styles.workspaceMobileDate}>{currentDate}</Text>
      </View> : <Text numberOfLines={1} style={[styles.workspaceDate, isDark && styles.workspaceDateDark]}>{currentDate}</Text> : null}

      {isCompact || usesSalesPersonMenu ? (
        <View style={styles.actions}>
          <ThemeToggle isDark={isDark} onToggle={toggleMode} compact={isCompact} whiteDarkIcon={workspaceActionsOnly} />
          {isCompact && !workspaceActionsOnly ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Hard refresh app" accessibilityHint="Reloads the app and fetches fresh data" accessibilityState={{ disabled: refreshing, busy: refreshing }} disabled={refreshing} onPress={handleRefresh} style={[styles.iconButton, styles.iconButtonCompact, refreshing && { opacity: 0.5 }]}><Icon source="refresh" size={21} color={isDark ? '#B9D4FF' : palette.primary} /></Pressable> : null}
          <Pressable preserveLayout onPress={onNotificationsPress} style={[styles.iconButton, isCompact && styles.iconButtonCompact, workspaceActionsOnly && styles.workspaceActionsIconButton, workspaceActionsOnly && isDark && styles.workspaceActionsIconButtonDark, workspaceActionsOnly && isCompact && { backgroundColor: 'transparent' }]}>
            {workspaceActionsOnly ? <Icon source="bell-outline" size={22} color={isDark || isCompact ? '#FFFFFF' : palette.primary} /> : <Text style={styles.icon}>🔔</Text>}
          </Pressable>
          {workspaceActionsOnly && workspaceUserName && workspaceUserRole && !isCompact ? <WorkspaceUserDetails name={workspaceUserName} role={workspaceUserRole} isDark={isDark} /> : null}
          {workspaceActionsOnly ? <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Open profile" onPress={handleProfilePress} style={[styles.iconButton, isCompact && styles.iconButtonCompact, styles.workspaceActionsIconButton, isDark && styles.workspaceActionsIconButtonDark, isCompact && { backgroundColor: 'transparent' }]}><Icon source="account-circle-outline" size={22} color={isDark || isCompact ? '#FFFFFF' : palette.primary} /></Pressable> : null}
          {!(workspaceActionsOnly && isCompact) && (!hideNavigation || teamLeaderMobileMenu || (workspaceActionsOnly && usesSalesPersonMenu)) && <Pressable preserveLayout
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            onPress={() => setOpenMenu((current) => {
              const menu = teamLeaderMobileMenu ? 'profile' : 'navigation';
              return current === menu ? null : menu;
            })}
            style={[styles.iconButton, isCompact && styles.iconButtonCompact, workspaceActionsOnly && styles.workspaceActionsIconButton, styles.hamburgerButton]}
          >
            <View style={styles.hamburgerLines}>
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
            </View>
          </Pressable>}
        </View>
      ) : !hideNavigation ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabsRow}>
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <Pressable preserveLayout key={tab.key} onPress={() => onTabPress(tab)} style={[styles.tab, active && styles.tabActive]}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <View style={styles.tabsScroll} />
      )}

      {!isCompact && !usesSalesPersonMenu ? (
        <View style={styles.actions}>
          <ThemeToggle isDark={isDark} onToggle={toggleMode} whiteDarkIcon={workspaceActionsOnly} />
          <Pressable preserveLayout onPress={onNotificationsPress} style={[styles.iconButton, workspaceActionsOnly && styles.workspaceActionsIconButton, workspaceActionsOnly && isDark && styles.workspaceActionsIconButtonDark, workspaceActionsOnly && isCompact && { backgroundColor: 'transparent' }]}>
            {workspaceActionsOnly ? <Icon source="bell-outline" size={19} color={isDark ? '#FFFFFF' : palette.primary} /> : <Text style={styles.icon}>🔔</Text>}
          </Pressable>
          {workspaceActionsOnly && workspaceUserName && workspaceUserRole ? <WorkspaceUserDetails name={workspaceUserName} role={workspaceUserRole} isDark={isDark} /> : null}
          <Pressable preserveLayout
            accessibilityRole="button"
            accessibilityLabel="Open profile menu"
            onPress={() => setOpenMenu((current) => current === 'profile' ? null : 'profile')}
            style={[styles.iconButton, workspaceActionsOnly && styles.workspaceActionsIconButton, workspaceActionsOnly && isDark && styles.workspaceActionsIconButtonDark, workspaceActionsOnly && isCompact && { backgroundColor: 'transparent' }]}
          >
            {workspaceActionsOnly ? <Icon source="account-circle-outline" size={22} color={isDark || isCompact ? '#FFFFFF' : palette.primary} /> : <Text style={styles.icon}>👤</Text>}
          </Pressable>
        </View>
      ) : null}

      <Modal visible={openMenu !== null} transparent animationType="none" onRequestClose={closeMenu}>
        <View style={styles.modalBackdrop}>
          <Pressable preserveLayout accessibilityLabel="Close menu" onPress={closeMenu} style={StyleSheet.absoluteFill} />
          <Surface preserveLayout nativeID="blueant-navigation-menu" style={[styles.dropdown, isCompact && styles.dropdownCompact, workspaceActionsOnly && isCompact && openMenu === 'navigation' && styles.dropdownLeft]}>
            {openMenu === 'navigation' ? (
              <>
                {(salesPersonMenu ?? tabs).map((item) => {
                  const isSalesPersonMenu = salesPersonMenu !== undefined;
                  const tab = item as TopTabItem;
                  const key = isSalesPersonMenu ? item.key : tab.key;
                  const label = isSalesPersonMenu ? item.label : tab.label;
                  const disabled = isSalesPersonMenu && Boolean((item as { disabled?: boolean }).disabled);
                  const active = isSalesPersonMenu
                    ? Boolean((item as { active?: boolean }).active)
                    : tab.key === activeTab;
                  return (
                    <Pressable preserveLayout
                      key={key}
                      disabled={disabled}
                      onPress={() => {
                        if (isSalesPersonMenu && key === 'profile') {
                          handleProfilePress();
                        } else {
                          if (isSalesPersonMenu) onSalesPersonMenuSelect?.(key);
                          else onTabPress(tab);
                        }
                        closeMenu();
                      }}
                      style={styles.dropdownItem}
                    >
                      <Text style={[styles.dropdownLabel, active && styles.dropdownLabelActive, disabled && styles.dropdownLabelDisabled]}>{label}</Text>
                    </Pressable>
                  );
                })}
                {salesPersonMenu !== undefined ? (
                  <>
                    <View style={styles.dropdownDivider} />
                    <Pressable preserveLayout onPress={handleLogout} style={styles.dropdownItem}>
                      <Text style={[styles.dropdownLabel, styles.logoutLabel]}>Logout</Text>
                    </Pressable>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <Pressable preserveLayout onPress={handleProfilePress} style={styles.dropdownItem}>
                  <Text style={styles.dropdownLabel}>My Profile</Text>
                </Pressable>
                <View style={styles.dropdownDivider} />
                <Pressable preserveLayout onPress={handleLogout} style={styles.dropdownItem}>
                  <Text style={[styles.dropdownLabel, styles.logoutLabel]}>Logout</Text>
                </Pressable>
              </>
            )}
          </Surface>
        </View>
      </Modal>

      <Modal visible={profileVisible} transparent animationType="fade" onRequestClose={() => setProfileVisible(false)}>
        <Pressable preserveLayout style={styles.profileModalBackdrop} onPress={() => setProfileVisible(false)}>
          <Pressable preserveLayout nativeID="blueant-profile-card" style={[styles.profileModalCard, isCompact && styles.profileModalCardCompact]} onPress={(event) => event.stopPropagation()}>
            <View style={styles.profileHeader}>
              {user?.profileImage ? (
                <Image source={{ uri: user.profileImage }} style={styles.profileImage} />
              ) : (
                <View style={styles.profileImageFallback}>
                  <Text style={styles.profileImageFallbackText}>{user?.fullName?.charAt(0).toUpperCase() || '?'}</Text>
                </View>
              )}
              <View style={styles.profileHeaderCopy}>
                <Text style={styles.profileModalTitle}>My Profile</Text>
                {user?.fullName ? <Text style={styles.profileName}>{user.fullName}</Text> : null}
              </View>
              <Pressable preserveLayout accessibilityRole="button" accessibilityLabel="Close profile" onPress={() => setProfileVisible(false)} style={styles.profileCloseButton}>
                <Text style={styles.profileCloseText}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.profileDetails} contentContainerStyle={styles.profileDetailsContent} showsVerticalScrollIndicator={false}>
              {profileFields.map((field) => (
                <View key={field.label} style={[styles.profileField, isCompact && styles.profileFieldCompact]}>
                  <Text style={styles.profileFieldLabel}>{field.label}</Text>
                  <Text selectable style={styles.profileFieldValue}>{field.value}</Text>
                </View>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function ThemeToggle({ isDark, onToggle, compact = false, whiteDarkIcon = false }: { isDark: boolean; onToggle: () => void; compact?: boolean; whiteDarkIcon?: boolean }) {
  const position = useRef(new Animated.Value(isDark ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(position, { toValue: isDark ? 1 : 0, duration: 180, useNativeDriver: Platform?.OS !== 'web' }).start();
  }, [isDark, position]);

  const travelDistance = compact ? 16 : 20;
  return (
    <Pressable preserveLayout
      accessibilityRole="switch"
      accessibilityLabel="Dark mode"
      accessibilityState={{ checked: isDark }}
      onPress={onToggle}
      style={[styles.themeToggle, compact && styles.themeToggleCompact, isDark && styles.themeToggleDark]}
    >
      <Animated.View style={[styles.themeToggleThumb, isDark && whiteDarkIcon && styles.themeToggleThumbDark, { transform: [{ translateX: position.interpolate({ inputRange: [0, 1], outputRange: [0, travelDistance] }) }] }]}>
        <Icon source={isDark ? 'weather-night' : 'white-balance-sunny'} size={13} color={isDark ? whiteDarkIcon ? '#FFFFFF' : '#000000' : '#D97706'} />
      </Animated.View>
    </Pressable>
  );
}

function WorkspaceUserDetails({ name, role, isDark }: { name: string; role: string; isDark: boolean }) {
  return (
    <View style={styles.workspaceUserDetails}>
      <Text numberOfLines={1} style={[styles.workspaceUserName, isDark && styles.workspaceUserNameDark]}>{name}</Text>
      <Text numberOfLines={1} style={[styles.workspaceUserRole, isDark && styles.workspaceUserRoleDark]}>{role}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    paddingLeft: 18,
    paddingRight: 18,
    paddingVertical: 7,
    backgroundColor: shellColors.topBarBackground,
    borderBottomWidth: 1,
    borderBottomColor: shellColors.topBarBorder,
    overflow: 'hidden',
    ...theme.shadow.card,
  },
  shellCompact: {
    flexWrap: 'wrap',
    rowGap: 8,
    columnGap: 8,
    paddingLeft: 12,
    paddingRight: 12,
    paddingVertical: 10,
  },
  workspaceActionsHeader: {
    minHeight: 45,
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    paddingVertical: 4,
    borderBottomWidth: 1,
    backgroundColor: '#FFFFFF',
    borderBottomColor: '#E7ECF3',
  },
  workspaceActionsHeaderDark: {
    backgroundColor: '#101A2D',
  },
  workspaceDate: {
    flex: 1,
    minWidth: 0,
    marginRight: 12,
    color: '#425574',
    fontSize: 12,
    fontWeight: '600',
  },
  workspaceDateDark: {
    color: '#C4D0E5',
  },
  workspaceMobileBrand: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    marginRight: 8,
    justifyContent: 'center',
  },
  workspaceMobileLogo: {
    width: 108,
    maxWidth: '100%',
    height: 28,
  },
  workspaceMobileDate: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '600',
  },
  workspaceMobileHeader: { minHeight: 56, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#071A38', borderBottomColor: '#172E50', flexWrap: 'nowrap', columnGap: 8 },
  workspaceMobileMenu: { width: 28, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dropdownLeft: { left: 12, right: 'auto', width: 190, maxWidth: '90%' },
  workspaceActionsIconButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
  },
  workspaceActionsIconButtonDark: {
    borderWidth: 1,
    borderColor: '#355275',
    backgroundColor: '#16263D',
  },
  workspaceUserDetails: {
    maxWidth: 190,
    minWidth: 74,
    justifyContent: 'center',
    gap: 1,
  },
  workspaceUserName: {
    color: '#18243A',
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 16,
  },
  workspaceUserNameDark: {
    color: '#FFFFFF',
  },
  workspaceUserRole: {
    color: '#73809A',
    fontSize: 7,
    fontWeight: '700',
    lineHeight: 8,
  },
  workspaceUserRoleDark: {
    color: '#FFFFFF',
  },
  brandBlock: {
    minWidth: 160,
    zIndex: 1,
  },
  brandBlockCompact: {
    minWidth: 0,
    flexShrink: 1,
  },
  brandLogo: {
    width: 130,
    height: 34,
  },
  brandLogoCompact: {
    width: 92,
    height: 24,
  },
  date: {
    color: theme.colors.subtle,
    fontSize: fontTokens.small,
    fontWeight: '600',
    marginTop: 2,
  },
  tabsScroll: {
    flex: 1,
  },
  tabsRow: {
    flex: 1,
    paddingLeft: 18,
    gap: 8,
    alignItems: 'center',
    paddingRight: 8,
    zIndex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 20,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: shellColors.topBarSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonCompact: {
    width: 36,
    height: 36,
    borderRadius: 12,
  },
  hamburgerButton: {
    paddingHorizontal: 9,
  },
  hamburgerLines: {
    gap: 3,
  },
  hamburgerLine: {
    width: 15,
    height: 2,
    borderRadius: 999,
    backgroundColor: theme.colors.primary,
  },
  icon: {
    fontSize: 15,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  dropdown: {
    position: 'absolute',
    zIndex: 2,
    top: 62,
    right: 18,
    minWidth: 170,
    borderRadius: 16,
    backgroundColor: shellColors.topBarSurface,
    borderWidth: 1,
    borderColor: shellColors.topBarSurfaceBorder,
    paddingVertical: 6,
    ...theme.shadow.card,
  },
  dropdownCompact: {
    top: 58,
    right: 12,
  },
  dropdownItem: {
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  dropdownLabel: {
    color: theme.colors.text,
    fontSize: fontTokens.bodySmall,
    fontWeight: '800',
  },
  dropdownLabelActive: {
    color: theme.colors.primary,
  },
  themeToggle: {
    width: 48,
    height: 28,
    borderRadius: 999,
    paddingHorizontal: 4,
    backgroundColor: '#DDE8FF',
    borderWidth: 1,
    borderColor: '#B9CDFC',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  themeToggleCompact: {
    width: 42,
    height: 26,
  },
  themeToggleDark: {
    backgroundColor: '#203A63',
    borderColor: '#4F8CFF',
  },
  themeToggleThumb: {
      position: 'absolute',
      left: 3,
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: palette.white,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 2,
      ...platformShadow({ shadowColor: '#1E3A8A',
          shadowOpacity: 0.18,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 2 } })
  },
  themeToggleThumbDark: {
    backgroundColor: '#0B1728',
  },
  dropdownLabelDisabled: {
    color: theme.colors.subtle,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE6F3',
    backgroundColor: '#F8FAFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  profileModalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  profileModalCard: {
    width: 620,
    maxWidth: '100%',
    maxHeight: '82%',
    borderWidth: 1,
    borderColor: shellColors.topBarSurfaceBorder,
    borderRadius: 18,
    backgroundColor: shellColors.topBarSurface,
    ...theme.shadow.card,
  },
  profileModalCardCompact: {
    width: '100%',
    maxHeight: '88%',
  },
  profileModalTitle: {
    color: theme.colors.text,
    fontSize: fontTokens.heading,
    fontWeight: '900',
  },
  profileCloseButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: palette.violetSoft,
  },
  profileCloseText: {
    color: theme.colors.primary,
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '700',
  },
  profileImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  profileImageFallback: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: '#E9E5FF',
  },
  profileImageFallbackText: {
    color: '#5B21B6',
    fontSize: 19,
    fontWeight: '900',
  },
  profileHeaderCopy: {
    minWidth: 0,
    flex: 1,
  },
  profileName: {
    marginTop: 3,
    color: theme.colors.muted,
    fontSize: fontTokens.bodySmall,
    fontWeight: '700',
  },
  profileDetails: {
    flexShrink: 1,
  },
  profileDetailsContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    padding: 14,
  },
  profileField: {
    width: '48%',
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#E2E8F2',
    borderRadius: 11,
    backgroundColor: '#FAFBFE',
  },
  profileFieldCompact: {
    width: '100%',
    minHeight: 36,
  },
  profileFieldLabel: {
    color: '#8A9AB2',
    fontSize: fontTokens.caption,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  profileFieldValue: {
    marginTop: 2,
    color: theme.colors.text,
    fontSize: fontTokens.bodySmall,
    fontWeight: '700',
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: shellColors.topBarSurfaceBorder,
    marginHorizontal: 10,
  },
  logoutLabel: {
    color: '#D12E2E',
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: shellColors.topBarSurface,
    borderWidth: 1,
    borderColor: shellColors.topBarSurfaceBorder,
  },
  tabActive: {
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    borderColor: 'rgba(37, 99, 235, 0.24)',
  },
  tabText: {
    color: theme.colors.muted,
    fontSize: fontTokens.bodySmall,
    fontWeight: '700',
  },
  tabTextActive: {
    color: theme.colors.primary,
  },
  blobWrap: {
    position: 'absolute',
    right: -38,
    top: -10,
    width: 500,
    height: 100,
    overflow: 'hidden',
  },
  blobWrapSecondary: {
    position: 'absolute',
    right: -68,
    top: -10,
    width: 500,
    height: 100,
    overflow: 'hidden',
  },
});
