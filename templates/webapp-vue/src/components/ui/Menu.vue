<script setup lang="ts">
// Dropdown menu: pass items; each item emits select with its value.
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from 'reka-ui';
import type { Component } from 'vue';
export interface MenuItem { label: string; value: string; icon?: Component; danger?: boolean; separatorBefore?: boolean }
const props = defineProps<{ items: MenuItem[] }>();
const emit = defineEmits<{ select: [value: string] }>();
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child><slot /></DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent :side-offset="6" align="end" class="animate-pop z-50 min-w-48 rounded-[14px] border border-line bg-surface-raised p-1.5 shadow-overlay">
        <template v-for="item in props.items" :key="item.value">
          <DropdownMenuSeparator v-if="item.separatorBefore" class="my-1 h-px bg-line" />
          <DropdownMenuItem
            :class="['flex cursor-default items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-small outline-none select-none data-highlighted:bg-surface-sunken', item.danger ? 'text-danger' : 'text-fg']"
            @select="emit('select', item.value)"
          >
            <component :is="item.icon" v-if="item.icon" class="size-4 opacity-80" aria-hidden="true" />
            {{ item.label }}
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
