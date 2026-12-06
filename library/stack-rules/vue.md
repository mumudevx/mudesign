---
title: Vue 3 + Vite rules for mudesign web apps
topics: [vue, vite, vue-router, webapp, components, typescript]
summary: Pinned Vue 3.5, Vite 8, Vue Router 5. Composition API with script setup, route-level code splitting, the app shell and UI-state patterns every generated app includes.
source: original
---

# Vue 3 + Vite rules

Pinned: `vue@3.5.47`, `vite@8.4.1`, `@vitejs/plugin-vue@6.1.1`, `vue-router@5.6.1`, `@tailwindcss/vite@4.3.5`, `reka-ui@2.12.0`, `motion-v@2.13.0` (+ `@vueuse/core@15.1.0` peer). Verified 2026-12-06.

## Project shape (from `templates/webapp-vue`)

```
src/
  main.ts                    createApp + router + global.css
  App.vue                    <Toaster> (ToastProvider + toast manager) around the shell and <RouterView>
  router.ts                  routes; every page lazy-loaded
  layouts/AppShell.vue       sidebar / top bar / content area, responsive
  pages/DesignSystemPage.vue tokens, type, colour, spacing, motion
  pages/UiLibraryPage.vue    every component with its states
  components/ui/             Button, TextField, Dialog, Menu, Tabs, Switch, Toaster + ToastList, Badge, ...
  components/states/         EmptyState, LoadingState (skeletons), ErrorState
  components/app/            product-specific components
  composables/               toast.ts (createToastManager + toast()), useTheme, ...
tokens/tokens.json           source of truth; tokens.css / tokens.theme.css generated
```

mudesign builds the design system, the UI library and the shell. It does **not** build product pages with fake business logic; product pages are added later with `/mudesign:page`.

## Rules

- `<script setup lang="ts">` everywhere; props with `defineProps<{…}>()` and `withDefaults`, events with `defineEmits<{…}>()`, two-way binding with `defineModel()`.
- Router: `createRouter({ history: createWebHistory(), routes })` with `component: () => import('./pages/X.vue')` for every page (code splitting). Use `RouterLink` with `active-class`/`aria-current` for navigation. Vue Router 5 keeps the familiar `createRouter`, `createWebHistory`, `RouterView`, `RouterLink`, `useRoute`, `useRouter` API.
- Components in `components/ui/` are presentation only: no fetching, no global state. Variants are props mapped to **complete** class strings (Tailwind cannot see concatenated names).
- Every async view has four states designed up front: loading (skeleton with the real layout's shape, not a spinner in the void), empty (what goes here, why it is empty, one action), error (what happened in plain words, a retry), and success.
- Toasts for transient confirmations only; errors that block the user belong inline, next to what failed. Raise one with `import { toast } from '@/composables/toast'` (relative path in the template), for example `toast({ title, description?, tone?: 'neutral' | 'success' | 'danger', action?: { label, altText, onClick? } })`. It works outside components too, because it uses Reka's module-level toast manager.
- Keep reactive state small and local; reach for a store only when two distant routes share state.

## Vite 8 notes

- Vite 8 bundles with Rolldown. Config stays `defineConfig({ plugins: [vue(), tailwindcss()] })`.
- Requires Node `^20.19` or `≥ 22.12`.
- Use `import.meta.env` for env variables (`VITE_` prefix); there is no back end in generated apps, so mock data lives in `src/mocks/` and is clearly labelled.

## Common mistakes

- Options API mixed with Composition API in the same codebase.
- Destructuring props (`const { size } = defineProps()`) in a way that loses reactivity in older patterns — Vue 3.5 supports reactive props destructure, but keep defaults in `withDefaults` or destructure defaults consistently.
- `v-if` and `v-for` on the same element.
- Missing `key` on `v-for`, or using the index as key for reorderable lists.
- Click handlers on `<div>`s — use `<button>` (or a Reka UI primitive) so keyboard and screen readers work.
- Eager-importing every page in `router.ts`, which ships the whole app in one chunk.
