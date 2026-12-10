---
name: webapp
description: Design the foundation of a web app with the user as a Vue 3 + Vite + Tailwind v4 + Reka UI project — app shell, design system and UI library routes, empty/loading/error/toast patterns and the product's own components, each built, screenshotted, self-reviewed and approved. Creates the design system first if needed. Does not build product pages (use /mudesign:page for those). Use when the user wants a web app, dashboard, SaaS UI, admin panel or tool interface.
argument-hint: "[what the app does]"
---

# /mudesign:webapp — Vue app foundation

You design the foundation of a web app with the user. The output is a Vue 3 project in `app/`: Vite 8, Vue Router 5, Tailwind v4, Reka UI and motion-v. It contains:
- an app shell that fits the product,
- `/design-system` and `/ui-library` routes,
- the state patterns (empty, loading, error, toast),
- the components this product needs.

It does **not** invent product pages with fake business logic. Those come later, one at a time, with `/mudesign:page`, on top of this foundation.

**Language:** talk to the user in their language (detect it from their messages). UI copy is written in the content language from the brief. Code stays in English. Explain terms like "app shell" and "component" in a few words the first time.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

User's description: $ARGUMENTS

## Read first

- `${CLAUDE_PLUGIN_ROOT}/references/state.md`: do the preflight.
- `${CLAUDE_PLUGIN_ROOT}/references/build-loop.md` and `${CLAUDE_PLUGIN_ROOT}/references/quality-bar.md`.
- `${CLAUDE_PLUGIN_ROOT}/library/stack-rules/vue.md`, `reka-ui.md`, `tailwind-v4.md` and `motion.md`. Read them before writing code.

## 1. Design system first

If no approved design system exists in `state.json`, tell the user in one sentence and follow `${CLAUDE_PLUGIN_ROOT}/skills/system/SKILL.md` stages 1–5. Fold the app questions from step 2 into the same discovery rounds. App design systems usually want:
- a calmer palette,
- fixed (not fluid) UI type sizes, plus one display size for page titles,
- clear surface layering,
- dense-but-readable spacing.

## 2. App plan → `state.json`

Ask what the brief does not already answer, in one or two rounds:
- the main objects (what users create, edit, find),
- the most frequent tasks,
- roles,
- the device split (desktop-heavy or mobile-heavy),
- the navigation size (3 areas or 12),
- whether there are dense data views (tables, boards, calendars).

Propose:
- **Shell:**
  - sidebar or top navigation,
  - what goes in the top bar (search, notifications, account),
  - mobile behaviour (drawer or bottom bar).
- **Components** this product needs beyond the base set. Examples: a booking slot, a status timeline, a data table with filters, a metric card. For each, the states it must show.
- **Order:** shell → design system route → base components → product components → state patterns.

**Consult the library before you propose the shell and component plan (required; see `${CLAUDE_PLUGIN_ROOT}/references/library.md`).** Run `consult` for the shell and for each data-heavy component the product needs:

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "app shell with <sidebar or top> navigation for <kind of product>" --json
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "<component, e.g. data table with filters> for <the task>" --json
```

Read the guidance passages, and for each reference or example that fits, Read its note and open its picture. Say in the plan what you took from which source. Get approval, then write the plan to `state.json` with its `library` list.

## 3. Set up → `app/`

1. Copy the template:
   ```
   rsync -a --exclude node_modules --exclude dist "${CLAUDE_PLUGIN_ROOT}/templates/webapp-vue/" app/
   ```
   If `rsync` is missing, use `cp -R` and delete those folders.
2. Delete the sample `app/tokens/tokens.json`, then run:
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --out app/tokens --json
   ```
3. Swap fonts (`@fontsource-variable/*` in `package.json` and `src/styles/global.css`, family names matching the tokens), and the icon set if the direction chose Phosphor (`@phosphor-icons/vue@2.2.1`) or Tabler (`@tabler/icons-vue@3.55.0`) instead of `@lucide/vue`.
4. Update the brand: `index.html` (`lang`, title, description), the shell's brand mark, `public/favicon.svg`.
5. Run `npm install` and `npm run build` in `app/`, and fix any errors.

The template's `HomePage.vue` is a "start here" page. Keep it until the first product page exists, but write its copy for this product.

## 4. Build the foundation, piece by piece

Each item below goes through the build loop. Screenshot with:

```
shot app/dist --path /ui-library --out .mudesign/shots --name <piece> --json
```

The server falls back to `index.html`, so client routes work. Use `--selector` for a single component and `--theme dark` if the project has dark mode.

- **App shell** (`src/layouts/AppShell.vue`):
  - adapt navigation, top bar and mobile drawer to the plan,
  - check keyboard order, the skip link and focus in the drawer.
- **Design system route** (`src/pages/DesignSystemPage.vue`): reads the tokens. Adjust the copy and add product-specific sections if useful.
- **Base components** (`src/components/ui/`): Button, TextField, Badge, Card, Dialog, Menu, Tabs, Switch, Toaster.
  - Restyle them to the direction (radius, density, borders vs shadows) and add the variants the product needs.
  - Wrap more Reka UI primitives as needed (Select, Combobox, Popover, Tooltip, Checkbox, RadioGroup), following reka-ui.md.
  - Each component is presentation only: props in, events out, complete class strings per variant.
- **Product components** (`src/components/app/`): one at a time, each with all of its states. Every component appears on `/ui-library` with those states.
- **State patterns** (`src/components/states/`): empty, loading and error, written in this product's voice and shaped like its real content. Plus toasts for confirmations. Show them on `/ui-library`.

After each piece: build, shoot, review, fix, show, approve, update `state.json`.

To test interactions (dialog focus, menu keyboard, toasts), a short Playwright script using the engine's browser is acceptable, saved in the scratch or `.mudesign/` folder rather than in `app/`. A careful read of the Reka UI usage is often enough.

## 5. Milestone and wrap-up

- When the foundation is complete, shoot `/`, `/design-system` and `/ui-library` at all viewports (and dark).
- Run `mudesign:design-critic` with those shots and the key files, and address its findings.
- Ask the user to approve the foundation.
- Tell them how to run it (`cd app && npm run dev`). Explain that product pages come next with `/mudesign:page` and new components with `/mudesign:component`.
