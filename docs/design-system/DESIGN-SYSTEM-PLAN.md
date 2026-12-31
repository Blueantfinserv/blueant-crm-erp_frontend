# Blueant ERP — enterprise design system proposal

Status: findings, proposed tokens and migration strategy. No application styling, business behavior or API integrations have been changed in this stage.

## 1. Findings from the current workspace

The frontend is Expo SDK 54 (`~54.0.34`), React 19.1, React Native 0.81.5 and React Native Web 0.21. TypeScript/TSX is the main implementation language, with existing JSX workflow forms. Styling uses React Native `StyleSheet`, inline style objects, React Native Paper, `expo-linear-gradient`, SVG charts and injected browser CSS. A new CSS framework or component-library replacement is unnecessary.

The existing inventory records 907 project color values across 141 color-bearing files: 690 opaque values, 217 transparency variants and 4,475 source occurrences/resolved references. These are source values, not 907 simultaneously displayed colors. Raster image pixels and runtime theme/filter combinations are separate. The audit is the baseline; the target is not to force every illustration or multi-series chart into one color.

| Finding | Evidence | Implication |
|---|---|---|
| A useful shared palette already exists | `src/theme/designTokens.ts`: 22 palette entries, control tones and font sizes | Evolve this foundation rather than introduce a competing palette |
| Multiple theme layers overlap | `src/theme/colors.ts`, `theme.ts`, `constants/shellColors.ts`, `ThemeProvider.tsx`, `App.tsx` | Separate canonical values, semantic roles, component aliases and platform adapters |
| Shared primitives are mostly a compatibility layer | 389 explicit `preserveLayout` occurrences in 127 non-test TSX files; `Button`, `Input`, `Badge`, `Surface` forward caller styling | Merely changing default tokens will leave many screens unchanged; disabling compatibility everywhere would alter geometry |
| Search is shared structurally, but not visually | `SearchField.tsx` forwards `inputStyle`, renders its input with `preserveLayout`, and leaves the wrapper/layout to callers | Add an opt-in standard appearance without disturbing filtering, refs, clear actions or caller layouts |
| The shared boundary guard is useful but incomplete | `scripts/check-ui-system.cjs` passes: 127 TSX files, 148 shared UI imports | It checks component boundaries, not semantic colors, accessibility or JSX visual consistency |
| Web dark mode is largely a visual filter | `ThemeProvider.tsx`: root inversion, hue rotation, brightness/saturation and portal corrections | New dark semantic colors must not be double-transformed; dark-mode cutover needs a coordinated step |
| Native dark mode uses another palette path | `App.tsx`: MD3DarkTheme plus selected overrides | Align Paper defaults with the same semantic roles and preserve existing theme preference behavior |
| Paper light mode inherits its default theme | `App.tsx`: MD3LightTheme | Unspecified third-party controls can use Material purple rather than Blueant action blue |
| Typography has competing scales | `fontTokens` versus `constants/typography.ts`; many local 7–11 px labels and 800/900 weights | Introduce text roles and density variants; do not globally enlarge text inside fixed-height cards |
| Geometry already has a spacing foundation | `spacing.ts`: 4/8/12/16/24/32; controls 34/40/52; radii 10/14/20/28 | Retain the useful spacing scale; reduce decorative rounding through checked variants |
| Colors carry different meanings | Workflow statuses, charts, selected navigation, financial deltas and brand accents reuse similar hues | Role/context must decide the mapping, not nearest HEX alone |

### Priority areas

Counts below are overlapping authored/resolved color sets, not additive totals or runtime screen counts.

| Area | Distinct values | Color-bearing files | First source locations |
|---|---:|---:|---|
| Shared dashboard and team analytics directories | 246 | 28 | `src/modules/salesManager/dashboard/`, `src/screens/dashboard/`, `src/screens/salesTeam/` |
| Verified Meetings and sales coordination | 287 | 16 | `src/screens/salesCoordinatorStyles.ts`, `src/screens/salesCoordinator/components/` |
| Leads and sales-manager tasks | 106 | 6 | `src/screens/AssignedLeadsScreen.tsx`, `src/modules/salesManager/tasks/` |
| CRM | 176 | 4 | `src/screens/CrmOnboardingScreen.tsx`, `CrmFamilyManager.tsx` and related dialogs |
| Reports | 69 | 9 | `src/modules/reports/` |
| Navigation shell | 44 | 6 | `src/layout/` |

Specific hotspots include `salesCoordinatorStyles.ts` (210 values), `CrmOnboardingScreen.tsx` (97), `CrmFamilyManager.tsx` (78), `SalesManagerLeadDetailScreen.tsx` (70) and `LeadWorkflowForm.jsx` (55). The JSX form requires manual/extended audit coverage because the existing UI guard traverses TSX only.

## 2. Proposed visual direction

Use calm white content surfaces, a light neutral page canvas, readable slate text, blue primary actions and active navigation, modest card corners and 1 px dividers. Let status labels, chart series and a small number of brand accents provide color. Remove decorative multi-color card backgrounds, rainbow rows, glow borders, ornamental blobs and routine button shadows through individually reviewed migrations.

Preserve `assets/blueAnt.png`, `assets/login/brand.webp` and other approved brand artwork. The code has an established application blue `#2563EB` and an existing red `#DC2626`, but no separately documented official brand-red token or brand manual was found. The proposal reuses those existing UI references; it does not resample or recolor the logo, nor claim that the logo's print colors are identical.

Keep business meaning stable. Verified/completed/converted remain success; pending/hold/clarification retain their workflow labels; rejected/destructive/critical remain error; information/scheduled/selection remain distinguishable; inactive/closed states use neutral treatment where that matches the existing workflow. Do not silently reclassify a business status during a visual change. Labels and icons distinguish states that share a semantic family.

Chart series remain independent of status semantics: Clients blue, SIP violet, Business amber, Meetings green, Phone teal, comparison series slate. Series names, signs, legends and tooltips provide meaning independently of color. Keep current weekly buckets, missing-data/zero-display policy, targets, totals and selection behavior intact.

## 3. Proposed semantic palette

The machine-readable proposal is `proposed-tokens.json`: **29 public color roles per mode**, with aliases instead of new component-specific colors. Repeated values are intentional: 29 roles do not mean 29 different hues. All opaque candidates already exist in the application inventory. Four dark status tints, a modal overlay and a single chart-fill opacity are controlled effects rather than per-screen inventions.

| Role group | Light-mode references | Use |
|---|---|---|
| Brand/actions | `#2563EB`, hover `#1D4ED8`, pressed `#1E40AF`; red `#DC2626` | Primary actions, active navigation, intentional brand accents, destructive actions |
| Controlled accents | Violet `#4F46E5`, teal `#0F766E` | Stable chart/comparison identities; not arbitrary panel decoration |
| Page/surfaces | `#F8FAFC`, `#FFFFFF`, `#F1F5F9` | Page canvas, cards/dialogs/inputs, subtle table/header surfaces |
| Text | `#0F172A`, `#334155`, `#64748B`, inverse white | Primary, secondary, muted and solid-button text |
| Borders | `#E2E8F0`, `#CBD5E1`, control `#64748B` | Decorative dividers, default outlines, meaningful field boundaries |
| Success | `#15803D` on `#ECFDF5` | Readable success labels and positive states |
| Warning | `#B45309` on `#FFFBEB` | Pending/attention labels |
| Error | `#BE123C` on `#FFF1F2` | Readable error labels; separate from filled brand-red actions |
| Information | `#2563EB` on `#EFF6FF` | Informational states and selected surfaces |
| Interaction | Neutral hover, pale-blue selection, muted disabled colors, blue focus | Hover/active/selected/disabled/focus are explicitly defined |

Dark mode reuses the existing navy surface family (`#18365F`, `#204574`, `#244A78`), light text (`#F1F6FF`, `#C1D2E8`), readable control outlines (`#7899BB`), pale status foregrounds and the existing focus blue `#60A5FA`. Brand/action blue and red stay invariant. Dark links use the brighter semantic information foreground, not low-contrast brand blue on navy.

Do not use `text.muted` on every background indiscriminately. Light `#64748B` passes normal text contrast on white and `#F8FAFC`, but not on `#F1F5F9`; subtle table headers must use `text.secondary`. Disabled text is not an acceptable placeholder/text token for active inputs.

### Verified candidate contrast examples

- White on primary blue: 5.17:1.
- Existing bright green `#16A34A` on white: 3.30:1; do not use it as a generic small success-label color.
- Proposed success text `#15803D` on `#ECFDF5`: 4.76:1.
- Proposed warning text on warning tint: 4.84:1.
- Existing red `#DC2626` on `#FFF1F2`: 4.40:1; proposed small error text `#BE123C` on that tint: 5.72:1.
- Dark control border `#7899BB` on `#204574`: 3.27:1.

These are static pair checks, not a declaration that the current app or the proposal is fully accessible. `contrast-checks.csv` records the permitted proposed pairs and alpha compositing assumptions. Validate rendered states, zoom, fonts, chart contrast and focus separately.

## 4. Theme architecture within the existing project

1. Evolve `src/theme/designTokens.ts` into the canonical token entry point: existing brand primitives, typed light/dark semantic roles and shared component metrics. Keep alias exports while consumers migrate; do not introduce a second independently editable palette.
2. Keep `src/theme/theme.ts` as the public facade for colors, spacing, typography, radii and elevation. Add a stable mode resolver/hook through the existing ThemeProvider; keep current preference persistence, `mode`, `isDark`, `ready`, `setMode` and `toggleMode` behavior.
3. Turn `src/theme/colors.ts`, `src/constants/shellColors.ts`, and old palette names into compatibility aliases where equivalent. Record ambiguous usages for manual migration. Remove a legacy export only after the last import is gone and checks pass.
4. Keep shared primitives in `src/components/ui/`. Separate appearance adoption from geometry preservation using an opt-in semantic appearance path; do not globally change the meaning of `preserveLayout`.
5. Derive React Native Paper's light/dark themes and web custom properties from the same resolved roles. Avoid a second hardcoded MD3 palette in `App.tsx`.
6. Keep per-screen styles as `StyleSheet` factories/hooks where mode-dependent values are needed. Do not replace the screen framework or rewrite filtering, pagination or virtualization for styling.
7. Dark-mode migration is a coordinated cutover. First validate semantic dark tokens on the specimen and components. Do not apply dark role values under the existing root inversion. Preserve the current production dark path during initial light-role migrations, then switch semantic dark surfaces, the shell, native selects and all portals together once route parity checks pass. Remove the filter/overlay correction CSS in that same checked step. If an incremental dark release becomes necessary, use an explicit route/portal boundary; never layer multiple counter-filters onto nested components.

## 5. Component standards

| Component | Target standard | Behavior and geometry preserved during migration |
|---|---|---|
| Primary button | Solid blue, white text; defined hover/pressed/focus; no gradient or routine shadow | `onPress`, refs, loading indicator, disabled/accessibility state, caller dimensions |
| Secondary / ghost button | White/neutral surface, readable outline or text treatment | Same events, navigation and form semantics |
| Destructive button | Existing red for a clearly labeled critical action; soft error styling for secondary affordances | Existing confirmation and action logic unchanged |
| Input/search | Standard field surface, explicit label, consistent border/focus/error; muted readable placeholder | Controlled values, refs, selection, clear/debounce behavior, keyboard handling and current filtering |
| Dropdown/select | Same field shell, selected tint, visible focus, restrained menu elevation | Existing choices, search, anchor/portal positioning, open/close and keyboard behavior |
| Filters | One consistent trigger treatment; selected tint and an indicator that is not color-only | Active filters, draft/apply/clear behavior, counts and responsive wrapping |
| Table | Neutral header, consistent padding, dividers, readable row text; subtle hover and explicit selection | Column widths, grouping, filters, sorting, pagination, virtualized rows and horizontal overflow |
| Badge | Text + optional icon; 4 semantic families plus neutral; modest corners | Every workflow label/value and action remains unchanged |
| Card/KPI | White/default surface, 1 px divider, modest corners; limited colored icon/metric accents | Existing dashboard card footprints, data order, targets and drilldowns |
| Tabs/navigation | Blue active state; neutral inactive treatment; consistent focus and selection | Routing, tabs, permissions, back behavior, active selection and responsive drawer |
| Modal/drawer | One neutral surface, restrained shadow, consistent title/footer/dividers; one backdrop token | Focus handling, dismiss rules, scroll, safe areas, forms, refs and portal ownership |
| Tooltip/notification | Readable semantic surface; stable icon and label; no oversized glass treatment | Exact amounts/dates, event triggers and live-region behavior |
| Pagination | Shared compact secondary controls and clear selected page | Server/local paging, totals and disabled boundary states |
| Icons | 18 default / 16 dense; consistent meaning and stroke family | Icon assets, accessible labels and click targets |
| Charts | Stable 6-slot alias palette; one central fill opacity; no decorative gradients | Weekly data, signs, missing-data policy, totals, tooltips, selection, animation semantics and existing 12-month marker intent |
| Loading/empty/error | Neutral skeleton, useful empty message, semantic error + existing retry action | No fabricated zeroes, no hidden errors, no new requests or altered loading rules |

Charts may keep one restrained same-hue area fill. Branded artwork may retain its approved color treatment. Operational panels, table headers, buttons and filter bars should not introduce arbitrary multi-stop gradients.

## 6. Typography and density

The JSON specifies text roles: page title 24/32, section heading 18/24, card heading 14/20, table heading 12/16, body 13/20, labels and secondary text 12/16, button 13/18, dense table 12/16 and noncritical caption 11/16. Use weights 400/500/600 by role; reserve stronger weights for exceptional emphasis.

Use the current system font stack first. Do not add fonts or change font loading. Retain font scaling. Financial amounts use a consistent numerical style and explicit signs; do not change calculation or formatting logic.

Use a 4 px spacing grid with a 2 px micro-spacing exception: 4/8/12/16/20/24/32. Proposed corners: controls 8, cards 10, dialogs 12, badges 6. Default border 1; focus 2. Target control heights: compact 32, default 36; touch target 44. Target table header 36, regular row 40 and dense row 32. The 44 px touch target is an ergonomic target, not a claim that WCAG AA universally requires 44 px; apply hit slop/spacing where appropriate without enlarging every visual control.

These are target variants, not application-wide numeric overrides. Existing dashboard cards were deliberately compacted and must not grow incidentally. First migrate colors while keeping caller geometry. Typography/density follows only where it fits and passes responsive checks. Any essential label that cannot fit at a readable size needs a deliberate local layout decision, not truncation, hidden data or an unreviewed parent resize.

## 7. Migration sequence and gates

| Phase | Deliverable | Exit gate |
|---|---|---|
| 1 — audit | Inventory, architecture findings, module hotspots, existing dark-mode behavior | Evidence established; current source behavior recorded |
| 2 — design proposal | 29 roles, component rules, mapping policy, contrast matrix, light/dark specimen | Token values and migration boundaries are concrete and reviewable |
| 3 — central architecture | Typed theme resolver; compatibility aliases; Paper adapter; metrics facade | Theme/persistence and primitive contract tests pass; no API or business changes |
| 4 — shared controls | Opt-in semantic Button/Input/Search/Dropdown/Badge/Surface; common state patterns | Events, refs, accessibility state, geometry and responsive variants retain parity |
| 5a — dashboards | Individual RM/SC, RM-TL/SM-TL, manager/admin dashboards | Counts, ranking, charts, weekly range, targets, tooltips and drilldowns unchanged |
| 5b — Verified Meetings | Header/search, filters, dense rows, verification badges/forms, mobile cards | Verification, selected record, draft state, filter options, date/search and paging unchanged |
| 5c — Leads | Assignment/task lists, lead details, follow-ups, JSX workflow form | Workflow payloads, follow-up logic, routes and all state labels unchanged |
| 5d — CRM | Client assignment/directory, family workspace, dialogs and exports | Ownership, forms, documents, export contents, pagination and validation unchanged |
| 5e — Reports | Filter cards, sidebar, previews, export affordances | Report selection, generated content, filters and export actions unchanged |
| 5f — remaining modules | Users/Roles, admin, generic dialogs, help/legal, auth appearance last | Permission and authentication logic untouched; no isolated legacy styling left without an explicit exception |
| 6 — validation / dark cutover | Explicit dark themes across shell/routes/portals; accessibility and responsive review | No double inversion; native/web themes, contrast and functional regressions checked |

Migration is component/module based. The color mapping CSV contains examples and review rules, not an executable replace map. Each change removes only the local styling it supersedes. Preserve existing filters, data fetching, validation, API routes, auth, storage and database behavior. Avoid wrapper/DOM tree changes unless a specific component needs them and its geometry/focus tests cover the result.

## 8. Validation and governance

- Baseline completed in this stage: the current UI boundary script passes. Proposed contrast pairs are checked numerically. No production visual migration has occurred, so production visual parity is not claimed.
- Before source migration, record desktop/tablet/mobile reference views for Dashboard, Verified Meetings, Leads, CRM and Reports; include dark mode and relevant portals. Use available test accounts through the existing authorized session.
- Verify at 320/390/768/1024/1440/1920 widths, 200% web zoom, keyboard-only operation, focus visibility, font scaling, long names/numbers and loading/empty/error states. Keep existing platform-specific breakpoints unless a specific layout requires a separately reviewed adjustment.
- Run the current TypeScript check, UI boundary guard, shared-control tests and affected module tests per migration. Retain meaningful API/workflow invariants; update only assertions intentionally tied to changed visual values.
- Check normal text at 4.5:1 and large text at 3:1 where applicable. Check meaningful non-text controls, focus outlines and chart distinctions at 3:1 where required. Pair color with text/icons/line patterns, and manually review status/series distinguishability.
- Add a scoped guard against new color literals in migrated components. Allow literals only in the canonical token source and explicitly documented artwork/native integration exceptions. Expand this guard to JSX as well as TSX.
- Re-run the color audit after each phase. Track unresolved runtime formulas, compatibility usage and non-tokenized migrated surfaces, not only the global unique-color number.
- Do not delete aliases, replace `preserveLayout` globally, remove CSS dark adaptations or claim accessibility completion merely because the source contains fewer colors.

## 9. Proposed first implementation slice

Establish the typed semantic token/resolver facade and adapter contracts, then migrate one shared button, one search/filter row and one ordinary card with both light/dark specimens and event/ref/state parity checks. Roll the proven primitives into the Dashboard shell and then the existing RM-TL cards without changing their footprint. Continue the module sequence above; defer the global dark-filter cutover until the semantic route and portal coverage is complete.

## Reference checks

- Expo SDK 54 reference: https://docs.expo.dev/versions/v54.0.0/ . The hosted root redirected to the latest version during this inspection, so the SDK-54 versioned source was also read: https://raw.githubusercontent.com/expo/expo/sdk-54/docs/pages/versions/v54.0.0/index.mdx . No newer Expo APIs were introduced.
- WCAG contrast: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- WCAG pointer target minimum and exceptions: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

Companion files: `proposed-tokens.json`, `color-migration-map.csv`, `contrast-checks.csv` and `artifacts/design-system/DESIGN-PREVIEW.html`. The preview is an illustrative design specimen with dummy data, not a changed application route.
