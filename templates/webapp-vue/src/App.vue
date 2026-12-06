<script setup lang="ts">
import { MotionConfig } from 'motion-v';
import AppShell from './layouts/AppShell.vue';
import Toaster from './components/ui/Toaster.vue';
</script>

<template>
  <!-- reduced-motion="user": Motion respects the OS setting everywhere below. -->
  <MotionConfig reduced-motion="user">
    <Toaster>
      <AppShell>
        <RouterView />
      </AppShell>
    </Toaster>
  </MotionConfig>
</template>
