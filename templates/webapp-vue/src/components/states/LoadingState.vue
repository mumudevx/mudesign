<script setup lang="ts">
// Loading: skeleton rows shaped like the real list, announced once to screen readers.
const props = withDefaults(defineProps<{ rows?: number; label?: string }>(), { rows: 4, label: 'Loading' });
</script>

<template>
  <div role="status" :aria-label="props.label" class="grid gap-3">
    <div v-for="i in props.rows" :key="i" class="flex items-center gap-3 rounded-card border border-line bg-surface p-4">
      <span class="size-10 shrink-0 animate-pulse rounded-pill bg-surface-sunken" />
      <span class="grid flex-1 gap-2">
        <span class="h-3 animate-pulse rounded-pill bg-surface-sunken" :style="{ width: `${70 - i * 8}%` }" />
        <span class="h-3 w-1/3 animate-pulse rounded-pill bg-surface-sunken" />
      </span>
    </div>
  </div>
</template>
