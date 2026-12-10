---
name: component
description: Design and build one new UI component for an existing mudesign web app (or a website's shared components) — states and variants agreed first, built on Reka UI where interaction is involved, added to the UI library page, screenshotted, self-reviewed and approved. Use when the user needs a new component such as a data table, date picker, booking slot, stepper, file upload or metric card.
argument-hint: "[component name and purpose]"
---

# /mudesign:component — one new component

Build one reusable component from the design system, cover its states, and add it to the UI library so it can be reviewed in isolation and reused everywhere.

**Language:** talk to the user in their language. Labels and sample content are in the content language from the brief.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

Request: $ARGUMENTS

## Before you start

- Preflight (`${CLAUDE_PLUGIN_ROOT}/references/state.md`).
  - The usual target is `app/`: `src/components/ui/` for generic components, `src/components/app/` for product-specific ones.
  - For a website, shared pieces go in `site/src/components/`, and interactive ones are Vue islands in `site/src/components/islands/` (see astro.md).
- Read the brief and direction. List the existing components to reuse: never build a second Button.
- Read `${CLAUDE_PLUGIN_ROOT}/library/stack-rules/vue.md`, `reka-ui.md` and `tailwind-v4.md`, plus `${CLAUDE_PLUGIN_ROOT}/references/build-loop.md` and `quality-bar.md`.

## Agree the spec

Consult the library first (required for any component that shows data or takes input; see `${CLAUDE_PLUGIN_ROOT}/references/library.md`):

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "<the component and what it is used for>" --json
```

Read the guidance passages, and for each reference or example that fits, Read its note and open its picture. The interface and experience guidance matters most here: how the component should behave, not only how it looks. Mention in the spec what you took from which source.

Then confirm with the user, in one round if anything is unclear:
- **Purpose** and where it will be used.
- **Anatomy:** the parts it has.
- **Variants:** for example size, tone, density.
- **States:**
  - default, hover, focus-visible, active, disabled,
  - selected/checked/open where relevant,
  - loading, empty and error for anything that shows data,
  - invalid for inputs.
- **Behaviour:** keyboard interaction, and what screen readers announce.
- **API:** props, events, `v-model`, slots.

Write the spec in 5–10 lines and get a quick yes.

## Build

1. **Primitives:** if the component involves overlay, selection, menus, date input, sliders or similar interaction, compose Reka UI primitives (check the exports listed in reka-ui.md) instead of building behaviour from `div`s.
2. **Code:**
   - `<script setup lang="ts">`, `defineProps`/`withDefaults`, `defineEmits`, `defineModel`,
   - variants mapped to complete class strings,
   - tokens only,
   - icons from the project's icon set.
3. **Add a section to `/ui-library`** (`src/pages/UiLibraryPage.vue`) that shows every variant and state side by side, with realistic content. For states that need interaction (open, loading), render them statically with props so they appear in screenshots.
4. Run `npm run build`, then:
   ```
   shot app/dist --path /ui-library --selector "#<component-id>" --out .mudesign/shots --name component-<name> --json
   ```
   Do this at three viewports, plus `--theme dark` if needed. Give the showcase block an `id`.
5. Check keyboard behaviour by reading the Reka UI usage, or with a short Playwright script.
6. Review, fix, show the user, get approval. Record it in `state.json` (piece `component/<name>`).
