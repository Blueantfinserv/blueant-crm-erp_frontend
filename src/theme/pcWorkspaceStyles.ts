import type { TextStyle, ViewStyle } from 'react-native';
import { pcWorkspaceTokens as tokens, type SemanticTheme } from './designTokens';
type VisualStyle = ViewStyle & TextStyle;

/** Opt-in visual roles. Unscoped screens continue to receive their original style objects. */
export function pcWorkspaceStyles<T extends Record<string, object>>(base: T, theme: SemanticTheme, width: number): T {
  const c = theme.colors;
  const result = {} as T;
  for (const key of Object.keys(base) as (keyof T & string)[]) {
    const original = base[key] as VisualStyle, style: VisualStyle = {...original};
    for (const property of Object.keys(original)) {
      if (property === 'color') style.color = c['text.secondary'];
      else if (property === 'backgroundColor' && original.backgroundColor !== 'transparent') style.backgroundColor = c['surface.default'];
      else if (/^border.*Color$/.test(property)) (style as Record<string, unknown>)[property] = c['border.subtle'];
    }
    if (original.fontWeight) style.fontWeight = Number(original.fontWeight) >= 600 ? '600' : original.fontWeight;
    if ('elevation' in style) style.elevation = 0;
    if ('boxShadow' in style) style.boxShadow = 'none';
    if ('shadowOpacity' in style) style.shadowOpacity = 0;
    result[key] = style as T[typeof key];
  }
  const set = (names: string, style: VisualStyle) => names.split(' ').forEach(name => { if (name in result) Object.assign(result[name], style); });
  set('page', {backgroundColor: c['background.canvas'], paddingHorizontal: width < 768 ? 8 : width < 1440 ? 16 : 24, paddingVertical: 16, gap: 16});
  set('pageCompact', {margin: 0, marginTop: 0, marginBottom: 0, marginHorizontal: 0, paddingHorizontal: 8, paddingVertical: 8, gap: 8});
  set('contentPanel', {borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', overflow: 'visible'});
  set('contentHeading', {backgroundColor: 'transparent', borderLeftWidth: 0, padding: 0, paddingVertical: 0, paddingHorizontal: 0});
  set('listHeader verifiedListHeader', {height: 44, backgroundColor: c['surface.subtle'], borderBottomColor: c['border.default']});
  set('listRow listRowAlternate verifiedRow verifiedAlternate todayRow todayAlternate alternate', {backgroundColor: c['surface.default']});
  set('listRow', {height: tokens.rowHeight, borderTopColor: c['border.subtle']});
  set('desktopRow', {paddingHorizontal: 12, gap: 12});
  set('clientColumn', {flex: 1.65});
  set('columnLabel headerFilterText', {fontSize: 10, fontWeight: '600', letterSpacing: 0, color: c['text.primary']});
  set('cellMain client', {fontSize: 12, color: c['text.primary']});
  set('cellMain', {fontWeight: '400'});
  set('contentTitle modalTitle title sectionTitle assignIntroTitle leadName name', {color: c['text.primary'], fontWeight: '600'});
  set('contentSubtitle label assignLabel note dateLabel', {color: c['text.secondary'], fontSize: 11});
  set('headerSearch filterInput filterSearchInput assignInput input', {backgroundColor: c['surface.default'], borderColor: c['border.control'], color: c['text.primary'], fontSize: 12, fontWeight: '400'});
  set('headerSearch', {height: 40, width: width < 768 ? '100%' : 280});
  set('filterInput', {minWidth: 0, width: width < 768 ? '100%' : 260, height: 40});
  set('verifiedSearchControls', {flex: 0, flexGrow: 1, justifyContent: 'flex-start', flexWrap: 'wrap', gap: 8});
  set('verifiedSearchControlsCompact', {width: '100%'});
  set('joinedBadge roleBadge roleBadgeRm roleBadgeSc role', {color: c['status.info.text'], backgroundColor: c['status.info.background'], fontSize: 10, fontWeight: '600'});
  set('status leadStatusValue', {color: c['status.warning.text'], backgroundColor: c['status.warning.background'], borderColor: c['status.warning.background'], fontSize: 10, letterSpacing: 0});
  set('conductedBadge statusVerified', {color: c['status.success.text'], backgroundColor: c['status.success.background'], fontSize: 10});
  set('notConductedBadge notConducted', {color: c['status.error.text'], backgroundColor: c['status.error.background'], fontSize: 10});
  set('verifiedType meetingType', {color: c['text.secondary']});
  set('headerFilterIcon filterChoiceSelected chipActive calendarDaySelected', {backgroundColor: c['state.selected']});
  set('headerFilterIconActive filterCheckboxSelected filterApply rangeApply confirm submit assignButton dateCellSelected', {backgroundColor: c['brand.primary'], borderColor: c['brand.primary']});
  set('filterApplyText rangeApplyText confirmText submitText assignButtonText dateCellTextSelected', {color: c['text.onSolid']});
  set('filterReset cancel', {backgroundColor: c['surface.subtle']});
  set('filterResetText cancelText chipText', {color: c['text.secondary']});
  set('filterPopoverTitleText columnLabelFiltered filterChoiceTextSelected chipTextActive calendarDayTextSelected', {color: c['status.info.text']});
  set('filterPopoverHint', {color: c['text.secondary'], fontSize: 11, fontWeight: '400'});
  set('filterChoiceText', {fontSize: 12, fontWeight: '400'});
  set('filterCheckbox', {borderColor: c['border.control']});
  set('clearFiltersText error rangeError assignErrorText', {color: c['status.error.text']});
  set('clearFilters', {display: 'none'});
  set('rowAction detailsButton paginationButton paginationButtonNext syncButton close assignDatePicker', {backgroundColor: c['surface.default'], borderColor: c['border.default']});
  set('rowActionText detailsText paginationButtonText paginationRangeValue paginationPageNumber refreshText', {color: c['status.info.text'], fontSize: 11, fontWeight: '600'});
  set('rowActionPressed paginationButtonPressed pressed', {backgroundColor: c['state.hover']});
  set('paginationButtonPressed', {transform: []});
  set('pagination', {backgroundColor: c['surface.default'], minHeight: 44, paddingHorizontal: 12, paddingVertical: 4, borderTopColor: c['border.subtle']});
  set('paginationButton', {height: 34, minWidth: 88});
  set('paginationButtonDisabled', {backgroundColor: c['state.disabledBackground'], borderColor: c['border.subtle']});
  set('paginationButtonTextDisabled', {color: c['state.disabledText']});
  set('paginationPage', {backgroundColor: c['surface.subtle'], borderColor: c['border.subtle']});
  set('backdrop filterBackdrop rangeBackdrop dateBackdrop', {backgroundColor: theme.effects.modalOverlay});
  set('taskStickyHeader verifiedStickyHeader', {backgroundColor: c['surface.subtle']});
  set('verifiedListOverlay', {backgroundColor: 'transparent'});
  set('autoRefreshDot', {backgroundColor: c['status.success.text']});
  set('countdownBadge', {backgroundColor: c['surface.subtle']});
  set('countdownText autoRefreshLabel', {color: c['text.secondary'], fontSize: 11});
  set('permission', {display: 'none'});
  set('state stateText', {color: c['text.secondary']});
  set('assignIntro', {borderBottomWidth: 1, padding: 16});
  set('assignGrid', {gap: 16});
  set('assignLabel', {fontSize: 12, fontWeight: '500'});
  set('assignWrap', {padding: width < 768 ? 12 : 24, gap: 16});
  set('assignInput assignDatePicker', {height: 40});
  set('assignButton', {height: 40, borderRadius: 8});
  return result;
}
