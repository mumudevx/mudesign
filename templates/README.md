# Templates

Starting points that mudesign copies into a user's project. Each template already reads the token contract (`tokens/tokens.json` → `tokens.css`, `tokens.theme.css`, `tokens.data.json`), so swapping in the project's own tokens restyles everything without touching components.

| Template | Used by | Stack |
|---|---|---|
| `design-system-html/` | `/mudesign:system` | One standalone `index.html`, no build. Tokens are inlined between `/* mudesign:tokens:start */` and `/* mudesign:tokens:end */`, and token data goes into `<script id="mudesign-tokens">`. |
| `website-astro/` | `/mudesign:website` | Astro 7.4 + Tailwind 4.3 + Motion 15, Lucide icons, self-hosted variable fonts. Sections live in `src/sections/`, one file each. Includes a `/design-system` page. |
| `webapp-vue/` | `/mudesign:webapp` | Vue 3.5 + Vite 8 + Vue Router 5 + Tailwind 4.3 + Reka UI 2.12 + motion-v 2.13. App shell, `/design-system`, `/ui-library`, plus empty, loading and error states and toasts. |
| `sample-tokens/` | all | The sample token file the three templates ship with. Every project replaces it. |

The sample content uses an invented brand, Halden (class scheduling for small studios), so the templates look like a real product while being reviewed. Generated projects replace all copy and brand names.

## Rebuilding tokens

From the plugin root:

```
node engine/bin/mudesign.mjs tokens build templates/website-astro/tokens/tokens.json
node engine/bin/mudesign.mjs tokens build templates/webapp-vue/tokens/tokens.json
node engine/bin/mudesign.mjs tokens build templates/design-system-html/tokens/tokens.json --inline templates/design-system-html/index.html
```

When `sample-tokens/tokens.json` changes, copy it into each template's `tokens/` folder and run the three commands. The generated files are committed so a template builds straight after `npm install`.

## How the templates were checked

Each template was built and screenshotted with the engine (`shot`) at mobile (390), tablet (834) and desktop (1440), in light and dark. The screenshots were then inspected and the problems found were fixed. Interactions in the web app (dialog focus and Escape, menu items, toasts, tabs, mobile drawer) were exercised with a Playwright script. No console errors or failed requests were reported.

## Facts confirmed by building (2026-12-06)

These were observed while building with the pinned versions and add to `docs/verified-facts.md`:

- **Astro 7.4.14** builds this template in about 0.3 s. `@lucide/astro@1.88.0` ships TypeScript source (`exports: { "./icons/*": "./src/icons/*.ts" }`), and per-icon imports such as `import ArrowRight from '@lucide/astro/icons/arrow-right'` work. `astro/tsconfigs/strict` exists.
- **Tailwind 4.3.5** through `@tailwindcss/vite`:
  - Tailwind processes `@import` of the generated `tokens.theme.css`, so `@custom-variant` and `@theme inline` in that file take effect.
  - `--color-*: initial` removes the default palette, so only token colours exist as utilities.
  - `@utility` blocks with nested `&[data-state=…]` selectors work.
  - `bg-linear-to-br`, `aria-invalid:`, `data-highlighted:`, `data-[state=active]:`, `enabled:`, opacity modifiers on variable colours (`bg-highlight/80`) and `max-w-(--var)` all work.
  - `@reference "../styles/global.css"` makes `@apply` work inside a Vue `<style scoped>` block.
- **Motion 15.0.1**: animating `transform` from `translateY(18px)` to `'none'` produces `matrix(0, 0, 0, 0, 0, 0)` and collapses elements. Animate between matching functions instead (recorded in `library/stack-rules/motion.md`).
- **Reka UI 2.12.0**:
  - `SwitchRoot` uses `v-model` (`modelValue`).
  - `ToastRoot` uses `v-model:open`, and `ToastProvider` takes `duration` and `swipe-direction`.
  - Toasts use the 2.12 toast manager:
    - `src/composables/toast.ts` creates the manager with `createToastManager()` and exports `toast()`.
    - `Toaster.vue` passes the manager to `ToastProvider` (`limit` 3, 6 s).
    - `ToastList.vue` renders `useToastManager().toasts` through `<ToastRoot :toast>`. It renders them oldest first because Reka orders the stack by mount order (see `library/stack-rules/reka-ui.md`).
    - Checked in the browser: the announcement, close button, timeout, Escape via F8, the action with `altText`, and four toasts at once (newest at the bottom, oldest hidden).
  - `DialogContent` moves focus to the first field on open and closes on Escape (checked in the browser).
- **Tabler in Astro:** `@tabler/icons@3.55.0` exports `./*` → `./icons/*`. In Astro 7.4, `import ToolIcon from '@tabler/icons/outline/tool.svg'` renders as an inline SVG component that accepts `class`. Confirmed in the end-to-end dry run.
- **Static Fontsource packages** (`@fontsource/barlow@5.3.0`) are imported per weight (`@fontsource/barlow/600.css`) and declare the plain family name ("Barlow"). Variable packages declare "<Name> Variable".
- **@lucide/vue 1.88.0** exports PascalCase components (`import { X, Sun } from '@lucide/vue'`).
- **Vite 8.4.1** builds the web app in about 0.2 s and splits each lazy route into its own chunk.

## Rules the templates follow

- Only semantic token utilities (`bg-surface`, `text-fg-muted`, `rounded-card`) and `var(--ds-*)`. No raw hex values in components. The one exception is the favicon SVG.
- Every interactive element is a real `<button>` or `<a>`, or a Reka UI primitive. Focus is visible through `--color-focus`.
- Images are `Placeholder` components with a label that says what belongs there. The label doubles as alt text.
- Content is never hidden from people who do not get the animation: reveal-on-scroll only hides content after an inline script has confirmed that motion is allowed.
- Anything that goes over a theme-dependent colour gets its own token. One example is `semantic.color.scrim`, added after a dialog backdrop built from `fg/40` turned light in dark mode.
