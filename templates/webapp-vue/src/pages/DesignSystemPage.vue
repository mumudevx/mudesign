<script setup lang="ts">
// Living design system read from tokens/tokens.data.json (written by `tokens build`).
// Samples use the CSS variables, so they always match the running app and theme.
import { computed } from 'vue';
import data from '../../tokens/tokens.data.json';
import Card from '../components/ui/Card.vue';

type Token = { path: string; layer: string; group: string | null; type: string; cssVar: string; value: any; alias: string | null };
const tokens = data.tokens as Token[];
const pick = (layer: string, group: string, type?: string) => tokens.filter((t) => t.layer === layer && t.group === group && (!type || t.type === type));
const label = (t: Token) => t.path.split('.').slice(2).filter((p) => p !== 'default').join('.') || (t.group ?? '');

const colors = pick('semantic', 'color');
const fonts = pick('semantic', 'font');
const type = pick('semantic', 'text', 'typography');
const space = pick('primitive', 'space');
const radii = pick('semantic', 'radius');
const shadows = pick('semantic', 'shadow');
const durations = tokens.filter((t) => t.layer === 'semantic' && t.type === 'duration');
const eases = tokens.filter((t) => t.layer === 'semantic' && t.type === 'cubicBezier');
const motionRows = computed(() => [
  ...durations.map((t) => ({ name: `duration.${label(t).split('.').pop()}`, value: t.value, tr: `transform var(${t.cssVar}) var(${eases[0]?.cssVar})` })),
  ...eases.map((t) => ({ name: `ease.${label(t).split('.').pop()}`, value: t.value, tr: `transform var(${durations.at(-1)?.cssVar}) var(${t.cssVar})` })),
]);
const sample: Record<string, string> = {
  display: 'Calm, capable software', h1: 'Page title', h2: 'Section heading', h3: 'Card title',
  lead: 'An introduction in a sentence or two.', body: 'Body copy at a comfortable size and line height.', small: 'Helper text and table cells.', caption: 'Caption · label',
};
const typeClass: Record<string, string> = {
  display: 'text-display font-display', h1: 'text-h1 font-display', h2: 'text-h2 font-display', h3: 'text-h3 font-display',
  lead: 'text-lead', body: 'text-body', small: 'text-small', caption: 'text-caption uppercase',
};
</script>

<template>
  <div class="grid gap-12">
    <header>
      <p class="text-caption font-semibold tracking-[0.06em] text-accent uppercase">Design system</p>
      <h1 class="mt-2 text-h1">Tokens in use</h1>
      <p class="mt-3 max-w-[60ch] text-fg-muted">Everything here reads <code class="font-mono text-[0.9em]">tokens/tokens.json</code>. Switch the theme in the top bar to check dark mode.</p>
    </header>

    <section aria-labelledby="ds-colour">
      <h2 id="ds-colour" class="text-h2">Colour roles</h2>
      <ul class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <li v-for="t in colors" :key="t.path" class="overflow-hidden rounded-[14px] border border-line bg-surface">
          <div class="h-14 border-b border-line" :style="{ background: `var(${t.cssVar})` }" />
          <div class="grid gap-0.5 p-3 text-small">
            <span class="font-semibold">{{ label(t) }}</span>
            <span class="font-mono text-[0.7rem] break-all text-fg-muted">{{ t.cssVar }}</span>
          </div>
        </li>
      </ul>
    </section>

    <section aria-labelledby="ds-type">
      <h2 id="ds-type" class="text-h2">Typography</h2>
      <div class="mt-6 grid gap-3 md:grid-cols-3">
        <Card v-for="t in fonts" :key="t.path">
          <p class="text-small text-fg-muted">{{ label(t) }}</p>
          <p class="mt-1 text-[2.75rem] leading-none" :style="{ fontFamily: `var(${t.cssVar})` }">Aa Gg</p>
          <p class="mt-3 font-semibold" :style="{ fontFamily: `var(${t.cssVar})` }">{{ String(t.value).split(',')[0].replace(/"/g, '') }}</p>
        </Card>
      </div>
      <div class="mt-4">
        <div v-for="t in type" :key="t.path" class="grid gap-2 border-b border-line py-4 md:grid-cols-[10rem_1fr] md:items-baseline md:gap-6">
          <p class="font-mono text-[0.75rem] text-fg-muted"><span class="block font-body text-small font-semibold text-fg">text-{{ label(t) }}</span>{{ t.value['font-size'] }} · {{ t.value['font-weight'] }}</p>
          <p :class="[typeClass[label(t)], 'break-words']">{{ sample[label(t)] }}</p>
        </div>
      </div>
    </section>

    <section aria-labelledby="ds-space" class="grid gap-8 lg:grid-cols-2">
      <div>
        <h2 id="ds-space" class="text-h2">Spacing</h2>
        <div class="mt-6 grid gap-2">
          <div v-for="t in space" :key="t.path" class="grid grid-cols-[3rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-small">
            <code class="font-mono text-fg-muted">{{ label(t) }}</code>
            <div class="h-3 max-w-full rounded-sm bg-accent" :style="{ width: t.value }" />
            <span class="text-right font-mono text-[0.75rem] text-fg-muted">{{ t.value }}</span>
          </div>
        </div>
      </div>
      <div>
        <h2 class="text-h2">Radius and shadow</h2>
        <div class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div v-for="t in radii" :key="t.path" class="grid h-24 content-end border border-line-strong bg-surface p-3 text-small font-semibold" :style="{ borderRadius: `var(${t.cssVar})` }">rounded-{{ label(t) }}</div>
          <div v-for="t in shadows" :key="t.path" class="grid h-24 content-end rounded-card bg-surface-raised p-3 text-small font-semibold" :style="{ boxShadow: `var(${t.cssVar})` }">shadow-{{ label(t) }}</div>
        </div>
      </div>
    </section>

    <section aria-labelledby="ds-motion">
      <h2 id="ds-motion" class="text-h2">Motion</h2>
      <p class="mt-2 max-w-[60ch] text-fg-muted">Hover a track to compare. Motion components follow the OS reduced-motion setting through <code class="font-mono text-[0.9em]">MotionConfig</code>.</p>
      <div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card v-for="m in motionRows" :key="m.name" class="group">
          <p class="text-small font-semibold">{{ m.name }}</p>
          <div class="relative mt-3 h-10 rounded-pill bg-surface-sunken [container-type:inline-size]">
            <span class="absolute top-1.5 left-1.5 size-7 rounded-full bg-accent group-hover:translate-x-[calc(100cqw-2.5rem)]" :style="{ transition: m.tr }" />
          </div>
          <p class="mt-2 font-mono text-[0.75rem] text-fg-muted">{{ m.value }}</p>
        </Card>
      </div>
    </section>
  </div>
</template>
