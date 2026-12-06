<script setup lang="ts">
// Must sit inside ToastProvider: useToastManager() reads the provider's toast list.
import { ToastRoot, ToastTitle, ToastDescription, ToastAction, ToastClose, useToastManager } from 'reka-ui';
import { CircleCheck, CircleAlert, Info, X } from '@lucide/vue';
import { computed } from 'vue';
import type { ToastData } from '../../composables/toast';

const { toasts } = useToastManager<ToastData>();
// The manager lists newest first, but Reka orders the stack (and `limit`) by mount order.
// Rendering oldest first keeps several toasts added in one tick in the right order:
// otherwise the newest of a batch mounts first, counts as oldest and is hidden by `limit`.
const ordered = computed(() => [...toasts.value].reverse());
const icons = { neutral: Info, success: CircleCheck, danger: CircleAlert };
const iconTone = { neutral: 'text-accent', success: 'text-success', danger: 'text-danger' };
</script>

<template>
  <ToastRoot
    v-for="t in ordered" :key="t.id" :toast="t"
    class="animate-toast grid grid-cols-[auto_1fr_auto] items-start gap-3 rounded-[14px] border border-line bg-surface-raised p-4 shadow-overlay data-limited:hidden"
  >
    <component :is="icons[t.data?.tone ?? 'neutral']" :class="['mt-0.5 size-5', iconTone[t.data?.tone ?? 'neutral']]" aria-hidden="true" />
    <div class="min-w-0">
      <ToastTitle class="text-small font-semibold" />
      <ToastDescription v-if="t.description" class="mt-0.5 text-small text-fg-muted" />
      <ToastAction v-if="t.actionProps" class="mt-2 rounded-control text-small font-semibold text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" />
    </div>
    <ToastClose class="-m-1.5 grid size-8 place-items-center rounded-control text-fg-muted hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus" aria-label="Dismiss notification">
      <X class="size-4" aria-hidden="true" />
    </ToastClose>
  </ToastRoot>
</template>
