<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui';
import { useId } from 'vue';
const model = defineModel<boolean>({ default: false });
const props = defineProps<{ label: string; description?: string }>();
const id = useId();
</script>

<template>
  <div class="flex items-start justify-between gap-4">
    <label :for="id" class="grid gap-0.5">
      <span class="text-small font-semibold">{{ props.label }}</span>
      <span v-if="props.description" class="text-small text-fg-muted">{{ props.description }}</span>
    </label>
    <SwitchRoot :id="id" v-model="model" class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-pill bg-line-strong p-0.5 transition-colors duration-150 data-[state=checked]:bg-accent">
      <SwitchThumb class="size-6 rounded-full bg-surface shadow-raised transition-transform duration-200 ease-emphasized data-[state=checked]:translate-x-5" />
    </SwitchRoot>
  </div>
</template>
