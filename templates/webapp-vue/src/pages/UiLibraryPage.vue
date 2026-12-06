<script setup lang="ts">
// Every component in every state. New components are added here as they are built.
import { ref } from 'vue';
import { Plus, Settings2, Pencil, Copy, Trash2, Inbox, MoreHorizontal } from '@lucide/vue';
import Button from '../components/ui/Button.vue';
import TextField from '../components/ui/TextField.vue';
import Badge from '../components/ui/Badge.vue';
import Card from '../components/ui/Card.vue';
import Dialog from '../components/ui/Dialog.vue';
import Menu from '../components/ui/Menu.vue';
import Tabs from '../components/ui/Tabs.vue';
import Switch from '../components/ui/Switch.vue';
import EmptyState from '../components/states/EmptyState.vue';
import LoadingState from '../components/states/LoadingState.vue';
import ErrorState from '../components/states/ErrorState.vue';
import { toast } from '../composables/toast';

const name = ref('');
const email = ref('ayla@studio');
const reminders = ref(true);
const digest = ref(false);
const dialogOpen = ref(false);
const saving = ref(false);
const state = ref('empty');
const rowActions = [
  { label: 'Edit', value: 'edit', icon: Pencil },
  { label: 'Duplicate', value: 'duplicate', icon: Copy },
  { label: 'Delete', value: 'delete', icon: Trash2, danger: true, separatorBefore: true },
];

function save() {
  saving.value = true;
  setTimeout(() => {
    saving.value = false;
    dialogOpen.value = false;
    toast({ title: 'Class created', description: 'Morning flow is now open for bookings.', tone: 'success', action: { label: 'View', altText: 'Open Morning flow from the Classes list' } });
  }, 900);
}
function raiseSeveral() {
  toast({ title: 'Morning flow: 2 spots left', tone: 'neutral' });
  toast({ title: 'Ayla booked Thursday 18:30', tone: 'success' });
  toast({ title: 'Invoice #1042 sent', tone: 'success' });
  toast({ title: 'Studio B is now free at 19:00', tone: 'neutral' });
}
</script>

<template>
  <div class="grid gap-10">
    <header>
      <p class="text-caption font-semibold tracking-[0.06em] text-accent uppercase">UI library</p>
      <h1 class="mt-2 text-h1">Components and states</h1>
      <p class="mt-3 max-w-[60ch] text-fg-muted">Built on Reka UI primitives for keyboard and screen-reader behaviour, styled only with tokens. Press Tab to see focus states.</p>
    </header>

    <Card>
      <h2 class="text-h3">Buttons</h2>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Delete</Button>
        <Button disabled>Disabled</Button>
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm">Small</Button>
        <Button><Plus aria-hidden="true" />With icon</Button>
        <Button size="lg">Large</Button>
        <Button variant="secondary" icon aria-label="Settings"><Settings2 aria-hidden="true" /></Button>
        <Button loading>Saving</Button>
      </div>
    </Card>

    <div class="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 class="text-h3">Text fields</h2>
        <div class="mt-4 grid gap-5">
          <TextField v-model="name" label="Class name" placeholder="e.g. Morning flow" hint="Shown on the booking page." required />
          <TextField v-model="email" label="Work email" type="email" error="Add the domain ending, for example ayla@studio.com." />
        </div>
      </Card>
      <Card>
        <h2 class="text-h3">Switches and badges</h2>
        <div class="mt-4 grid gap-5">
          <Switch v-model="reminders" label="Evening reminders" description="Sent at 19:00 the day before class." />
          <Switch v-model="digest" label="Weekly digest" description="A Monday summary of bookings and no-shows." />
        </div>
        <div class="mt-6 flex flex-wrap gap-2">
          <Badge>Draft</Badge><Badge tone="accent">In review</Badge><Badge tone="success">Published</Badge>
          <Badge tone="warning">Expiring</Badge><Badge tone="danger">Failed</Badge><Badge tone="highlight">New</Badge>
        </div>
      </Card>
    </div>

    <Card>
      <h2 class="text-h3">Overlays</h2>
      <p class="mt-1 text-small text-fg-muted">Dialog traps focus and closes on Escape; the menu opens with Enter or arrow keys; toasts can be reached with F8.</p>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <Dialog v-model:open="dialogOpen" title="New class" description="Students can book as soon as you save.">
          <template #trigger><Button><Plus aria-hidden="true" />New class</Button></template>
          <form class="grid gap-4" @submit.prevent="save">
            <TextField v-model="name" label="Class name" placeholder="e.g. Morning flow" required />
            <div class="flex justify-end gap-2">
              <Button variant="ghost" @click="dialogOpen = false">Cancel</Button>
              <Button type="submit" :loading="saving">Save class</Button>
            </div>
          </form>
        </Dialog>
        <Menu :items="rowActions" @select="(v) => toast({ title: `Chose “${v}”` })">
          <Button variant="secondary"><MoreHorizontal aria-hidden="true" />Row actions</Button>
        </Menu>
        <Button variant="secondary" @click="toast({ title: 'Changes saved', tone: 'success' })">Success toast</Button>
        <Button variant="ghost" @click="toast({ title: 'Could not reach the server', description: 'Your edits are kept; we will retry in a moment.', tone: 'danger' })">Error toast</Button>
        <Button variant="ghost" @click="raiseSeveral">Several at once</Button>
      </div>
    </Card>

    <Card>
      <h2 class="text-h3">Data states</h2>
      <p class="mt-1 text-small text-fg-muted">Every list and view designs its empty, loading and error states up front, alongside the normal view.</p>
      <div class="mt-4">
        <Tabs v-model="state" label="Data state" :tabs="[{ label: 'Empty', value: 'empty' }, { label: 'Loading', value: 'loading' }, { label: 'Error', value: 'error' }]">
          <template #empty>
            <EmptyState :icon="Inbox" title="No classes yet" body="Classes you create appear here with their seat counts and waitlists.">
              <Button size="sm"><Plus aria-hidden="true" />Create a class</Button>
            </EmptyState>
          </template>
          <template #loading><LoadingState :rows="3" label="Loading classes" /></template>
          <template #error>
            <ErrorState title="Classes did not load" body="The connection dropped. Nothing was lost." @retry="state = 'loading'" />
          </template>
        </Tabs>
      </div>
    </Card>
  </div>
</template>
