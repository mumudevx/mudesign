<script setup lang="ts">
import { MapPinOff } from '@lucide/vue';
import EmptyState from '../components/states/EmptyState.vue';
</script>

<template>
  <EmptyState :icon="MapPinOff" title="This page does not exist" body="The link may be old, or the page has not been built yet.">
    <RouterLink to="/" class="text-small font-semibold text-accent hover:underline">Back to the start page</RouterLink>
  </EmptyState>
</template>
