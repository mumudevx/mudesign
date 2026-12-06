<script setup lang="ts">
// Start page for a fresh app: where things live and what to do next.
// Replace it with the first product page once the design system is approved.
import { motion } from 'motion-v';
import { Palette, Component, FilePlus2, ArrowRight } from '@lucide/vue';
import Card from '../components/ui/Card.vue';
import Badge from '../components/ui/Badge.vue';

const steps = [
  { icon: Palette, title: 'Review the design system', body: 'Colour roles, type, spacing and motion, read live from tokens.', to: '/design-system', status: 'Ready' },
  { icon: Component, title: 'Check the UI library', body: 'Every component in every state, light and dark, keyboard included.', to: '/ui-library', status: 'Ready' },
  { icon: FilePlus2, title: 'Add the first product page', body: 'Describe the screen; it is built on this shell and reviewed before the next.', to: '', status: 'Next' },
];
</script>

<template>
  <div class="grid gap-8">
    <div>
      <Badge tone="highlight" :dot="false">New app</Badge>
      <h1 class="mt-4 max-w-[18ch] text-h1">The foundation is in place</h1>
      <p class="mt-3 max-w-[56ch] text-lead text-fg-muted">This shell, the design system and the component library come first. Product screens are designed on top of them, one at a time.</p>
    </div>
    <ol class="grid gap-4 md:grid-cols-3">
      <motion.li
        v-for="(s, i) in steps" :key="s.title"
        :initial="{ opacity: 0, y: 12 }" :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.45, delay: i * 0.07, ease: [0.16, 1, 0.3, 1] }"
      >
        <Card class="flex h-full flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="grid size-11 place-items-center rounded-control bg-accent-subtle text-accent"><component :is="s.icon" class="size-5" aria-hidden="true" /></span>
            <Badge :tone="s.status === 'Ready' ? 'success' : 'neutral'">{{ s.status }}</Badge>
          </div>
          <h2 class="text-h3">{{ s.title }}</h2>
          <p class="text-small text-fg-muted">{{ s.body }}</p>
          <RouterLink v-if="s.to" :to="s.to" class="mt-auto inline-flex items-center gap-1.5 pt-2 text-small font-semibold text-accent hover:underline">Open <ArrowRight class="size-4" aria-hidden="true" /></RouterLink>
          <p v-else class="mt-auto pt-2 font-mono text-[0.8rem] text-fg-muted">/mudesign:page</p>
        </Card>
      </motion.li>
    </ol>
  </div>
</template>
