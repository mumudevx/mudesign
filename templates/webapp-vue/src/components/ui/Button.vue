<script setup lang="ts">
// Presentation only. Variants map to complete class strings so Tailwind can see them.
const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: boolean;        // square icon-only button; pass an aria-label
  loading?: boolean;
  type?: 'button' | 'submit' | 'reset';
}>(), { variant: 'primary', size: 'md', icon: false, loading: false, type: 'button' });

const variants = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
  secondary: 'border border-line-strong bg-surface text-fg hover:bg-surface-sunken',
  ghost: 'text-fg hover:bg-surface-sunken',
  danger: 'bg-danger text-canvas hover:opacity-90',
};
const sizes = { sm: 'h-9 px-3 text-small', md: 'h-11 px-4 text-[0.95rem]', lg: 'h-12 px-5 text-base' };
const iconSizes = { sm: 'size-9', md: 'size-11', lg: 'size-12' };
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.loading || ($attrs.disabled as boolean)"
    :aria-busy="props.loading || undefined"
    :class="[
      'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-[background-color,transform,opacity] duration-150 ease-standard active:enabled:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-[1.1em]',
      variants[props.variant],
      props.icon ? iconSizes[props.size] : sizes[props.size],
    ]"
  >
    <span v-if="props.loading" class="absolute inset-0 grid place-items-center" aria-hidden="true">
      <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
    </span>
    <span :class="['inline-flex items-center gap-2', props.loading && 'invisible']"><slot /></span>
  </button>
</template>
