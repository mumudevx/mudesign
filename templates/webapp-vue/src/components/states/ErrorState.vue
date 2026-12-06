<script setup lang="ts">
// Error: what happened in plain words, what the person can do, and a retry.
import { TriangleAlert } from '@lucide/vue';
import Button from '../ui/Button.vue';
const props = defineProps<{ title: string; body: string; retryLabel?: string }>();
const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <div role="alert" class="grid gap-3 rounded-card border border-danger/30 bg-danger-subtle p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center">
    <TriangleAlert class="size-5 text-danger" aria-hidden="true" />
    <div>
      <p class="font-semibold">{{ props.title }}</p>
      <p class="text-small">{{ props.body }}</p>
    </div>
    <Button variant="secondary" size="sm" @click="emit('retry')">{{ props.retryLabel ?? 'Try again' }}</Button>
  </div>
</template>
