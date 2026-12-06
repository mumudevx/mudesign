---
title: Reka UI rules for accessible Vue components
topics: [reka-ui, vue, accessibility, headless, components, dialog, menu]
summary: Pinned Reka UI 2.12. Use the headless primitives for anything with focus management or ARIA patterns, style them with tokens through data-state attributes.
source: original
---

# Reka UI rules

Pinned: `reka-ui@2.12.0` (peer `vue >= 3.5.22`). Verified exports on 2026-12-06 include `DialogRoot/Trigger/Portal/Overlay/Content/Title/Description/Close`, `DropdownMenuRoot/Trigger/Portal/Content/Item`, `TabsRoot/List/Trigger/Content`, `SwitchRoot/Thumb`, `TooltipProvider/Root/Trigger/Portal/Content`, `ToastProvider/Root/Viewport`, `PopoverRoot`, `SelectRoot`, `ComboboxRoot`, `AccordionRoot`, `CheckboxRoot`, `RadioGroupRoot`, `SliderRoot`, `VisuallyHidden`, and more.

## When to use it

Use a Reka UI primitive whenever a component needs focus trapping, roving focus, typeahead, dismiss-on-escape/outside-click, or an ARIA pattern: dialogs, drawers, menus, selects, comboboxes, tabs, tooltips, popovers, switches, sliders, toasts, accordions. Writing these by hand is where generated UIs usually break keyboard and screen-reader use.

Plain elements are fine for buttons, links, inputs, badges, cards.

## How mudesign wraps it

Each primitive gets a thin styled wrapper in `components/ui/` (for example `Dialog.vue` composing `DialogRoot` + `DialogPortal` + `DialogOverlay` + `DialogContent`). The wrapper owns styling and sensible defaults; pages use the wrapper, never the raw parts. Keep the primitive's props and events passing through (`v-bind="$attrs"`, `defineModel` for `open` / `modelValue`).

## Styling

- Reka parts are unstyled and expose state as data attributes: `data-state="open|closed|checked|unchecked|active|inactive"`, `data-disabled`, `data-highlighted`, `data-side`. Style with Tailwind's `data-[state=open]:` variants or plain CSS attribute selectors.
- Animate enter/exit with CSS keyed on `data-state` (Reka keeps content mounted for exit animations when you use `forceMount` or its presence handling); keep durations from motion tokens and honour `prefers-reduced-motion`.
- Portalled content (menus, dialogs, tooltips) renders at the end of `<body>`: it inherits the theme only because the `dark` class sits on `<html>`. Do not scope the theme class to an inner wrapper.

## Accessibility rules that still need you

- Every `DialogContent` needs a `DialogTitle`; if it should not be visible, wrap it in `VisuallyHidden`. Add `DialogDescription` when there is explanatory text.
- Icon-only triggers need `aria-label`.
- Tooltips are supplements; never put essential information only in a tooltip, and never put interactive content inside one.
- Toasts: render one `ToastProvider` + `ToastViewport` at the app root; set a duration long enough to read (5s+), and do not use toasts for errors that need action.

## Common mistakes

- Styling raw Reka parts directly in pages, so the same dialog looks different in three places.
- Forgetting `DialogPortal`, so the overlay is clipped by a parent with `overflow: hidden` or a transform.
- Controlled `open` state without `v-model:open`, leaving the component stuck open after escape.
- Removing the focus outline on `DropdownMenuItem` instead of styling `data-highlighted`.
