<script setup lang="ts">
// App shell: sidebar from lg up, a slide-in drawer below it, top bar with page title and theme.
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui';
import { House, Palette, Component, Menu as MenuIcon, X, Sun, Moon, Settings, LogOut, User } from '@lucide/vue';
import { useTheme } from '../composables/useTheme';
import Menu from '../components/ui/Menu.vue';

const nav = [
  { to: '/', label: 'Start here', icon: House },
  { to: '/design-system', label: 'Design system', icon: Palette },
  { to: '/ui-library', label: 'UI library', icon: Component },
];
const route = useRoute();
const drawer = ref(false);
watch(() => route.fullPath, () => (drawer.value = false));
const { isDark, toggle } = useTheme();
const account = [
  { label: 'Profile', value: 'profile', icon: User },
  { label: 'Settings', value: 'settings', icon: Settings },
  { label: 'Sign out', value: 'sign-out', icon: LogOut, danger: true, separatorBefore: true },
];
</script>

<template>
  <div class="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
    <a href="#content" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface-raised focus:px-4 focus:py-2 focus:shadow-overlay">Skip to content</a>

    <!-- Sidebar (lg+) -->
    <!-- The outer column carries background and border down the full page height; the inner part sticks. -->
    <div class="hidden border-r border-line bg-surface lg:block">
    <aside class="sticky top-0 flex h-dvh flex-col">
      <div class="flex h-16 items-center gap-2.5 px-5 font-display text-lg font-bold">
        <span class="grid size-8 place-items-center rounded-[10px] bg-accent text-sm text-accent-fg" aria-hidden="true">H</span>Halden
      </div>
      <nav aria-label="Main" class="grid gap-0.5 px-3 py-2">
        <RouterLink v-for="item in nav" :key="item.to" :to="item.to"
          class="flex items-center gap-3 rounded-control px-3 py-2.5 text-small font-medium text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg"
          exact-active-class="!bg-accent-subtle !text-accent">
          <component :is="item.icon" class="size-[1.15rem]" aria-hidden="true" />{{ item.label }}
        </RouterLink>
      </nav>
      <div class="mt-auto border-t border-line p-4 text-small text-fg-muted">
        Product pages are added with <code class="font-mono text-[0.8rem] text-fg">/mudesign:page</code>.
      </div>
    </aside>
    </div>

    <div class="min-w-0">
      <!-- Top bar -->
      <header class="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
        <button type="button" class="grid size-11 place-items-center rounded-control hover:bg-surface-sunken lg:hidden" aria-label="Open navigation" @click="drawer = true">
          <MenuIcon class="size-5" aria-hidden="true" />
        </button>
        <p class="font-display text-lg font-semibold">{{ route.meta.title }}</p>
        <div class="ml-auto flex items-center gap-1">
          <button type="button" class="grid size-11 place-items-center rounded-control text-fg-muted hover:bg-surface-sunken hover:text-fg" :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'" @click="toggle">
            <Moon v-if="isDark" class="size-5" aria-hidden="true" /><Sun v-else class="size-5" aria-hidden="true" />
          </button>
          <Menu :items="account">
            <button type="button" class="ml-1 grid size-10 place-items-center rounded-pill bg-highlight font-semibold text-highlight-fg" aria-label="Account menu">AY</button>
          </Menu>
        </div>
      </header>

      <main id="content" class="mx-auto w-full max-w-[72rem] px-4 py-8 sm:px-6 md:py-10">
        <slot />
      </main>
    </div>

    <!-- Drawer (< lg) -->
    <DialogRoot v-model:open="drawer">
      <DialogPortal>
        <DialogOverlay class="animate-overlay fixed inset-0 z-40 bg-scrim lg:hidden" />
        <DialogContent class="animate-pop fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-overlay lg:hidden">
          <div class="flex h-16 items-center justify-between px-5">
            <DialogTitle class="font-display text-lg font-bold">Halden</DialogTitle>
            <DialogClose class="grid size-11 place-items-center rounded-control hover:bg-surface-sunken" aria-label="Close navigation"><X class="size-5" aria-hidden="true" /></DialogClose>
          </div>
          <nav aria-label="Main" class="grid gap-0.5 px-3">
            <RouterLink v-for="item in nav" :key="item.to" :to="item.to"
              class="flex items-center gap-3 rounded-control px-3 py-3 font-medium text-fg-muted hover:bg-surface-sunken hover:text-fg"
              exact-active-class="!bg-accent-subtle !text-accent">
              <component :is="item.icon" class="size-5" aria-hidden="true" />{{ item.label }}
            </RouterLink>
          </nav>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
