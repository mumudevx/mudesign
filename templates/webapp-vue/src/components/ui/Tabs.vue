<script setup lang="ts">
// Segmented tabs. Content goes in slots named after each tab value.
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui';
const model = defineModel<string>();
const props = defineProps<{ tabs: { label: string; value: string }[]; label: string }>();
</script>

<template>
  <TabsRoot v-model="model" :default-value="props.tabs[0]?.value">
    <TabsList :aria-label="props.label" class="inline-flex gap-1 rounded-[calc(var(--radius-control)+4px)] bg-surface-sunken p-1">
      <TabsTrigger
        v-for="t in props.tabs" :key="t.value" :value="t.value"
        class="rounded-control px-3.5 py-1.5 text-small font-semibold text-fg-muted transition-colors hover:text-fg data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-raised"
      >{{ t.label }}</TabsTrigger>
    </TabsList>
    <TabsContent v-for="t in props.tabs" :key="t.value" :value="t.value" class="pt-4 outline-none">
      <slot :name="t.value" />
    </TabsContent>
  </TabsRoot>
</template>
