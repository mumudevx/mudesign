<script setup lang="ts">
// App-root toast host. The provider is linked to the module-level manager (composables/toast.ts);
// useToastManager() lists its toasts, newest first, and each ToastRoot renders one from :toast.
// At most three are visible; older ones get data-limited + inert from Reka and are hidden until
// newer ones close. F8 moves focus to the viewport; Escape closes the focused toast.
import { ToastProvider, ToastViewport } from 'reka-ui';
import ToastList from './ToastList.vue';
import { toastManager } from '../../composables/toast';
</script>

<template>
  <ToastProvider :toast-manager="toastManager" :duration="6000" :limit="3" swipe-direction="right">
    <slot />
    <ToastList />
    <ToastViewport
      label="Notifications ({hotkey})"
      class="fixed inset-x-0 bottom-0 z-50 m-0 flex list-none flex-col gap-2 p-4 outline-none sm:right-0 sm:left-auto sm:w-full sm:max-w-sm sm:p-6"
    />
  </ToastProvider>
</template>
