# Phase 3 and first shared-component slice

Implemented 30 December 2026. No Dashboard, feature screen, API integration, navigation or business calculation was migrated.

## Architecture and compatibility

`src/theme/designTokens.ts` owns the 29 approved semantic roles for both modes. `resolveSemanticTheme()` returns stable, frozen typed themes. The existing `theme` facade exposes this resolver while keeping its existing colors, controls, spacing, typography, radius and shadow exports. Existing shell colors and dark palette exports remain compatibility aliases with unchanged values. Compatibility values also live in the canonical token module; they are not a second new palette.

`SemanticThemeProvider` adds context without adding a native View or DOM wrapper. Its default web strategy is `legacy-filtered`. In that strategy, a dark web root receives light source tokens because the existing application inversion still performs the visual transformation. Native resolves the requested mode directly. Explicit `unfiltered` dark resolution is used only by the isolated specimen, outside the application's root filter. Do not opt a nested production component into `unfiltered` under the existing inversion.

The Paper and web adapters consume this same token source. The Paper resolver defaults to the existing production appearance: web keeps MD3LightTheme, and native dark keeps its prior overrides. The semantic Paper mapping is an explicit opt-in for a future checked boundary. It does not change Paper fonts, animation or density. The existing web adapter now publishes semantic CSS variables but retains the original inversion/select/scrollbar behavior and effective values. There is no global Paper visual cutover in this slice.

## Component adoption

Button, SearchField and Surface accept an additive `appearance="semantic"` option. Omission retains the old rendering branch. Existing callers do not need changes. `preserveLayout` retains its existing default and caller geometry; it is never globally disabled.

The semantic variants change appearance only. Button retains 34/40/52 control sizes, radius 10, label metrics, refs, callbacks, custom children, accessibility props and loading/disabled locks. SearchField retains its fragment structure, caller input styles, controlled value, ref, selection, keyboard props, accessory and clear callback; explicit icon and placeholder colors remain supported. Its clear action is disabled for read-only/non-editable inputs. Surface retains the same View, children, radius 14, border width and caller padding/dimensions. No new card shadows are introduced. Proposed future density/radius standards are deliberately not applied to existing geometry.

Focus uses an outside outline on web and changes only the existing border color on native. Caller event handlers are composed once. Custom content remains caller-owned and is not recolored recursively.

## Before/after specimens

- Actual component source: `src/theme/specimens/ComponentSpecimens.tsx`.
- Generated preview: `artifacts/design-system/PHASE-3-BEFORE-AFTER.html`.
- Regenerate: `node scripts/render-component-specimens.cjs`.

The preview renders the actual shared components through React Native Web in light and dark modes, with before/after columns. Only the legacy dark column is filtered; the semantic dark column is outside it. The specimen is not registered as an application route. Its source supports a controlled search, ref focus action and press counter when mounted in an isolated host.

The HTML is a static server render and does not hydrate event handlers. The snapshot loader substitutes the Paper Icon implementation; the default specimen does not request icon glyphs. Icon fonts, live browser interactions, screenshots at responsive widths, zoom/font scaling and native-device visual review remain pending. Automated contract/geometry tests and numeric contrast checks passed; this is not a claim of complete visual or accessibility sign-off. Do not expand to modules until that review is complete.

## Validation

- `node node_modules/typescript/bin/tsc --noEmit`: passed.
- `node scripts/check-ui-system.cjs`: passed, 129 TSX files and 151 shared UI imports.
- Relevant Node tests: 34 passed across the existing shared controls, semantic controls, semantic theme, shadow and top-navigation suites.
- All 44 approved contrast pairings were recomputed from runtime tokens, including alpha compositing, and passed. Disabled text remains an inactive-state exception.
- Scoped test rejects independent hex/rgb literals in migrated components, provider, appearance helpers and adapters.
- Static light/dark specimen generation passed.
- `git diff --check`: passed; Git emits only Windows line-ending normalization notices.

Test command:

```text
node --test src/components/ui/__tests__/controls.test.cjs src/components/ui/__tests__/semanticControls.test.cjs src/theme/__tests__/semanticTheme.test.cjs src/theme/__tests__/shadow.test.cjs src/layout/__tests__/topNavigationMenu.test.cjs
```

## File manifest for this slice

| File | Change |
| --- | --- |
| `src/theme/designTokens.ts` | Canonical typed semantic maps, resolver, effects and compatibility values |
| `src/theme/SemanticThemeProvider.tsx` | New context and explicit inversion boundary strategy |
| `src/theme/themeAdapters.ts` | New Paper resolver and semantic web CSS variable adapter |
| `src/theme/componentAppearance.ts` | New shared semantic appearance and focus helpers |
| `src/theme/ThemeProvider.tsx` | Context integration, CSS variables and unchanged-value compatibility aliases |
| `src/theme/theme.ts` | Add resolver to existing facade; reuse canonical shadow colors |
| `src/theme/colors.ts` | Preserve legacy exports through canonical aliases |
| `src/constants/shellColors.ts` | Preserve shell export through canonical alias |
| `App.tsx` | Replace inline Paper construction with compatibility-default resolver |
| `src/components/ui/Button.tsx` | Add opt-in semantic Button branch |
| `src/components/ui/SearchField.tsx` | Add opt-in semantic SearchField branch |
| `src/components/ui/Surface.tsx` | Add opt-in ordinary semantic Surface branch |
| `src/components/ui/index.ts` | Export additive SurfaceProps type |
| `src/components/ui/__tests__/controls.test.cjs` | Extend React mock for theme context; retain original eight tests |
| `src/components/ui/__tests__/semanticControls.test.cjs` | New light/dark behavior, ref, state and geometry contract tests |
| `src/theme/__tests__/semanticTheme.test.cjs` | New resolver, adapter, persistence, contrast and palette-boundary tests |
| `src/theme/specimens/ComponentSpecimens.tsx` | New isolated real-component before/after specimens |
| `scripts/render-component-specimens.cjs` | New reproducible RN Web static specimen renderer |
| `artifacts/design-system/PHASE-3-BEFORE-AFTER.html` | Generated actual-component preview |
| `docs/design-system/PHASE-3-IMPLEMENTATION.md` | This implementation/validation record |

Earlier proposal and color-audit artifacts were already present and are not implementation changes from this slice.

## Reversibility and next gate

No production screen opts into the semantic appearance. Existing exports and legacy defaults remain available. Component adoption can be reversed locally by omitting `appearance` or setting it to `legacy`; no data migration or dependency changes are needed. The new provider is context-only, and the adapter defaults preserve production behavior. Keep the slice together in a dedicated commit when committing; avoid broad restores that would discard unrelated workspace changes.

Stop here. Review the actual light/dark specimens in a live web/native host before Dashboard or other module adoption. The existing production inversion must remain until a coordinated, verified boundary cutover includes shell and portals.
