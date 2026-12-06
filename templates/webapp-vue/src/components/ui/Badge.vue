<script setup lang="ts">
const props = withDefaults(defineProps<{ tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'highlight'; dot?: boolean }>(), { tone: 'neutral', dot: true });
const tones = {
  neutral: 'bg-surface-sunken text-fg-muted',
  accent: 'bg-accent-subtle text-accent',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-danger-subtle text-danger',
  highlight: 'bg-highlight text-highlight-fg',
};
</script>

<template>
  <span :class="['inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-caption font-semibold', tones[props.tone]]">
    <span v-if="props.dot" class="size-1.5 rounded-full bg-current" aria-hidden="true" />
    <slot />
  </span>
</template>
