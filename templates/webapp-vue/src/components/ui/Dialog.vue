<script setup lang="ts">
// Styled wrapper around Reka UI Dialog. Title is required for screen readers.
import { DialogRoot, DialogTrigger, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui';
import { X } from '@lucide/vue';
const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ title: string; description?: string }>();
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger as-child><slot name="trigger" /></DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="animate-overlay fixed inset-0 z-40 bg-scrim backdrop-blur-[2px]" />
      <DialogContent class="animate-pop fixed top-1/2 left-1/2 z-50 grid max-h-[85vh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-card bg-surface-raised p-6 shadow-overlay">
        <div class="pr-8">
          <DialogTitle class="text-h3">{{ props.title }}</DialogTitle>
          <DialogDescription v-if="props.description" class="mt-1.5 text-small text-fg-muted">{{ props.description }}</DialogDescription>
        </div>
        <slot />
        <DialogClose class="absolute top-4 right-4 grid size-9 place-items-center rounded-control text-fg-muted hover:bg-surface-sunken hover:text-fg" aria-label="Close">
          <X class="size-4" aria-hidden="true" />
        </DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
