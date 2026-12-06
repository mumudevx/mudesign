---
title: Reka UI rules for accessible Vue components
topics: [reka-ui, vue, accessibility, headless, components, dialog, menu, toast]
summary: Pinned Reka UI 2.12. Use the headless primitives for anything with focus management or ARIA patterns, style them with tokens through data-state attributes.
source: original
---

# Reka UI rules

Pinned: `reka-ui@2.12.0` (peer `vue >= 3.5.22`). Verified exports on 2026-12-06 include `DialogRoot/Trigger/Portal/Overlay/Content/Title/Description/Close`, `DropdownMenuRoot/Trigger/Portal/Content/Item`, `TabsRoot/List/Trigger/Content`, `SwitchRoot/Thumb`, `TooltipProvider/Root/Trigger/Portal/Content`, `ToastProvider/Root/Viewport/Title/Description/Action/Close`, `createToastManager`, `useToastManager`, `PopoverRoot`, `SelectRoot`, `ComboboxRoot`, `AccordionRoot`, `CheckboxRoot`, `RadioGroupRoot`, `SliderRoot`, `VisuallyHidden`, and more.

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
- Toasts: render one `ToastProvider` + `ToastViewport` at the app root; set a duration long enough to read (5s+), and do not use toasts for errors that need action. Give the close button an `aria-label`. Every `ToastAction` needs `altText`; Reka throws without it.

## Toasts with the toast manager (2.12)

Verified in `templates/webapp-vue` on 2026-12-06:
- **Manager.** Create one manager at module level with `createToastManager()` and pass it to `<ToastProvider :toast-manager="toastManager">`. Any code, including stores and API helpers, can then call `toastManager.add({ title, description, type, status, duration, actionProps, data })`. `add` returns an id; calling it again with an existing id updates that toast in place. `close(id?)`, `update` and `promise` are also available.
- **Rendering.** Render the toasts inside the provider with `const { toasts } = useToastManager()` and `<ToastRoot v-for="t in …" :key="t.id" :toast="t">`. `ToastTitle`, `ToastDescription` and `ToastAction` render the toast's own `title`, `description` and `actionProps.label` when they have no slot content. `useToastManager()` only works in a component inside the provider, so put the list in its own child component.
- **Order.** `toasts` is newest first, but the provider orders the stack, and `limit`, by mount order. Render a reversed copy (oldest first). Otherwise, when several toasts are added in one tick, the newest one mounts first, counts as the oldest, and gets hidden by `limit`. Oldest-first DOM order in a `flex-col` viewport also puts the newest toast at the bottom, and F8 then Tab lands on it.
- **Limit.** `limit` sets how many toasts are shown at once. Older toasts get `data-limited` and `inert`; hide them with `data-limited:hidden`. They come back when newer toasts close. Stacking styles can use `--reka-toast-index`, `--reka-toast-offset-y` and the viewport's `data-expanded`.
- **Announcement.** Each toast is announced through a hidden `role="alert"` element. Its `aria-live` is `assertive` for `type: 'foreground'` and `polite` for `'background'`, and it is prefixed with the provider `label` (default "Notification"). Use foreground for failures and background for confirmations.
- **Dismissing.** The close button, Escape on a focused toast (F8 focuses the viewport, then Tab), the timeout, and swipe all work. The timer pauses on hover and focus. `duration: 0` keeps a toast open.

## Common mistakes

- Styling raw Reka parts directly in pages, so the same dialog looks different in three places.
- Forgetting `DialogPortal`, so the overlay is clipped by a parent with `overflow: hidden` or a transform.
- Controlled `open` state without `v-model:open`, leaving the component stuck open after escape.
- Removing the focus outline on `DropdownMenuItem` instead of styling `data-highlighted`.
- Rendering `useToastManager().toasts` newest first, so the newest of a batch is the one hidden by `limit`.
