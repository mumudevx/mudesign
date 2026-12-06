<script setup lang="ts">
const props = withDefaults(defineProps<{ padded?: boolean }>(), { padded: true });
</script>

<template>
  <section :class="['rounded-card border border-line bg-surface', props.padded && 'p-5 sm:p-6']"><slot /></section>
</template>
