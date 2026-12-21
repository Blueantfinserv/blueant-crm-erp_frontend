# ERP UI components

Visual tokens live in `src/theme/designTokens.ts`. Use semantic tones for actions;
keep chart series, workflow status colors and branding distinct.

- `Button`: primary, secondary, ghost, danger, success and hold; small/medium/large.
- `Input`: controlled or uncontrolled React Native input with forwarded refs.
- `SearchField`: shared search input with optional leading icon, accessory and clear action; filtering stays with the caller. Use it for search queries instead of composing an input and icon in each screen.
- `DropdownTrigger` / `DropdownOption`: shared appearance and accessibility, with
  selection, opening, filtering and positioning owned by the existing caller.
- `Surface`: shared card/panel appearance.
- `Badge`: semantic status/count labels, with caller-owned values.
- `CustomDateRangeFilter`: the existing calendar, with Apply/Cancel/Clear.

For existing screens, `preserveLayout` forwards their styles unchanged and adds
no wrapper views. Retain caller widths, heights, padding, breakpoints, handlers,
validation, option values, disabled states and animation timing. Consolidating
visual primitives must not move business or API logic into this directory.

Use the default appearance for new controls. Use explicit tones instead of new
hardcoded color literals. Do not apply global dimension or font-size overrides:
auth forms, dense tables and mobile controls intentionally have different sizes.

Existing authentication, reports, admin, CRM, sales-manager, team-leader and PC
screens now route their native buttons and text inputs through this layer.
Common color and font-size references use the same tokens while their numerical
values remain unchanged. The DOM/RN element tree is preserved by the compatibility
mode; refs and event callbacks reach the same native elements.
