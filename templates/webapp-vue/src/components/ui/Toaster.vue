<script setup lang="ts">
// App-root toast host: ToastProvider + one ToastRoot per queued toast + the viewport.
// Toasts are for confirmations; errors that need action stay inline.
import { ToastProvider, ToastRoot, ToastTitle, ToastDescription, ToastAction, ToastClose, ToastViewport } from 'reka-ui';
import { CircleCheck, CircleAlert, Info, X } from '@lucide/vue';
import { useToast } from '../../composables/useToast';
const { toasts, remove } = useToast();
const icons = { neutral: Info, success: CircleCheck, danger: CircleAlert };
const iconTone = { neutral: 'text-accent', success: 'text-success', danger: 'text-danger' };
// Remove after the exit animation has played.
function onOpenChange(id: number, open: boolean) {
  if (!open) setTimeout(() => remove(id), 300);
}
</script>

<template>
  <ToastProvider :duration="6000" swipe-direction="right">
    <slot />
    <ToastRoot
      v-for="t in toasts" :key="t.id" v-model:open="t.open"
      class="animate-toast grid grid-cols-[auto_1fr_auto] items-start gap-3 rounded-[14px] border border-line bg-surface-raised p-4 shadow-overlay"
      @update:open="(o: boolean) => onOpenChange(t.id, o)"
    >
      <component :is="icons[t.tone]" :class="['mt-0.5 size-5', iconTone[t.tone]]" aria-hidden="true" />
      <div>
        <ToastTitle class="text-small font-semibold">{{ t.title }}</ToastTitle>
        <ToastDescription v-if="t.description" class="mt-0.5 text-small text-fg-muted">{{ t.description }}</ToastDescription>
        <ToastAction v-if="t.action" :alt-text="t.action.label" as-child>
          <button type="button" class="mt-2 text-small font-semibold text-accent underline underline-offset-2" @click="t.action.onClick">{{ t.action.label }}</button>
        </ToastAction>
      </div>
      <ToastClose class="grid size-7 place-items-center rounded-control text-fg-muted hover:bg-surface-sunken" aria-label="Dismiss"><X class="size-4" aria-hidden="true" /></ToastClose>
    </ToastRoot>
    <ToastViewport class="fixed right-0 bottom-0 z-50 m-0 flex w-full max-w-sm list-none flex-col gap-2 p-4 outline-none sm:p-6" />
  </ToastProvider>
</template>
