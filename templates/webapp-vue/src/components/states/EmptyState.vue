<script setup lang="ts">
// Empty: say what belongs here, why it is empty, and offer the one action that fixes it.
import type { Component } from 'vue';
const props = defineProps<{ title: string; body: string; icon?: Component }>();
</script>

<template>
  <div class="grid justify-items-center gap-3 rounded-card border border-dashed border-line-strong px-6 py-12 text-center">
    <span v-if="props.icon" class="grid size-12 place-items-center rounded-pill bg-accent-subtle text-accent"><component :is="props.icon" class="size-5" aria-hidden="true" /></span>
    <h3 class="text-h3">{{ props.title }}</h3>
    <p class="max-w-[42ch] text-small text-fg-muted">{{ props.body }}</p>
    <div class="mt-2"><slot /></div>
  </div>
</template>
