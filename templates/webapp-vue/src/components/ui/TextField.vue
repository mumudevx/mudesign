<script setup lang="ts">
// Label, input, hint and error wired together with ids and aria attributes.
import { useId } from 'vue';
const model = defineModel<string>({ default: '' });
const props = defineProps<{ label: string; hint?: string; error?: string; placeholder?: string; type?: string; required?: boolean }>();
const id = useId();
</script>

<template>
  <div class="grid gap-1.5">
    <label :for="id" class="text-small font-semibold">{{ props.label }}<span v-if="props.required" class="text-danger" aria-hidden="true"> *</span></label>
    <input
      :id="id" v-model="model" :type="props.type ?? 'text'" :placeholder="props.placeholder" :required="props.required"
      :aria-invalid="props.error ? 'true' : undefined"
      :aria-describedby="props.error ? `${id}-error` : props.hint ? `${id}-hint` : undefined"
      class="h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-fg placeholder:text-fg-subtle focus-visible:border-focus focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus aria-invalid:border-danger"
    />
    <p v-if="props.error" :id="`${id}-error`" class="text-small font-medium text-danger">{{ props.error }}</p>
    <p v-else-if="props.hint" :id="`${id}-hint`" class="text-small text-fg-muted">{{ props.hint }}</p>
  </div>
</template>
