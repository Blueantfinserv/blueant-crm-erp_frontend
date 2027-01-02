import { PropsWithChildren, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { theme } from '../theme/theme';
import { ContentContainer } from './ContentContainer';
import { Sidebar } from './Sidebar';
import { TopNavigation } from './TopNavigation';
import type { ModuleItem, ModuleKey, TopTabItem } from './navigationTypes';
import { useAuth } from '../context/AuthContext';
import { darkPalette, useAppTheme } from '../theme/ThemeProvider';

type Props = PropsWithChildren<{
  currentDate: string;
  tabs?: TopTabItem[];
  activeTab?: TopTabItem['key'];
  onTabPress?: (tab: TopTabItem) => void;
  onNotificationsPress?: () => void;
  onProfilePress?: () => void;
  onLogout?: () => void;
  onLogoPress?: () => void;
  modules: ModuleItem[];
  activeModule: ModuleKey;
  onModulePress: (module: ModuleItem) => void;
  showTabs?: boolean;
  hideNavigation?: boolean;
  contentScrollable?: boolean;
  contentPaddingHorizontal?: number;
  contentPaddingVertical?: number;
  salesPersonMenu?: readonly { key: string; label: string; disabled?: boolean }[];
  onSalesPersonMenuSelect?: (key: string) => void;
}>;

export function AppShell({
  currentDate,
  tabs,
  activeTab,
  onTabPress,
  onNotificationsPress,
  onProfilePress,
  onLogout,
  onLogoPress,
  modules,
  activeModule,
  onModulePress,
  showTabs = true,
  hideNavigation = false,
  contentScrollable = true,
  contentPaddingHorizontal,
  contentPaddingVertical,
  salesPersonMenu,
  onSalesPersonMenuSelect,
  children,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useAuth();
  const { isDark } = useAppTheme();

  return (
    <View style={[styles.shell, isDark && Platform.OS !== 'web' && styles.shellDark]}>
      {showTabs && tabs && activeTab && onTabPress ? (
        <TopNavigation
          currentDate={currentDate}
          tabs={tabs}
          activeTab={activeTab}
          onTabPress={onTabPress}
          onNotificationsPress={onNotificationsPress}
          onProfilePress={onProfilePress}
          onLogout={onLogout}
          onLogoPress={onLogoPress}
          user={user}
          hideNavigation={hideNavigation}
          salesPersonMenu={salesPersonMenu}
          onSalesPersonMenuSelect={onSalesPersonMenuSelect}
        />
      ) : null}
      <View style={styles.body}>
        {modules.length ? (
          <Sidebar
            modules={modules}
            activeModule={activeModule}
            onModulePress={onModulePress}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((current) => !current)}
          />
        ) : null}
        <ContentContainer collapsed={modules.length > 0 && collapsed} paddingHorizontal={contentPaddingHorizontal} paddingVertical={contentPaddingVertical}>
          {contentScrollable ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.contentScroll}>
              {children}
            </ScrollView>
          ) : (
            <View style={styles.fixedContent}>{children}</View>
          )}
        </ContentContainer>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  shellDark: {
    backgroundColor: darkPalette.page,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
  },
  contentScroll: {
    flexGrow: 1,
    alignItems: 'stretch',
    paddingBottom: 24,
  },
  fixedContent: {
    flex: 1,
    minHeight: 0,
  },
});
