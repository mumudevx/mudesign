---
name: page
description: Add a new page to an existing mudesign website or web app — page-specific questions, a section or layout plan, then building it piece by piece with screenshots, self-review, an independent critique and user approval. Use when the user wants another page or screen (pricing, about, contact, dashboard, settings, a product screen) in a project that already has a mudesign design system.
argument-hint: "[page name or purpose]"
---

# /mudesign:page — one new page

Add one page to the website (`site/`) or web app (`app/`) in this project. A page has one job. Everything on it serves that job, and it is built from the existing design system and components.

**Language:** talk to the user in their language. Page copy is in the content language from the brief. Explain terms briefly the first time.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

Requested page: $ARGUMENTS

## Before you start

1. Preflight from `${CLAUDE_PLUGIN_ROOT}/references/state.md`.
   - If the project has neither `site/` nor `app/`, there is nothing to add a page to: suggest `/mudesign:website` or `/mudesign:webapp`.
   - If it has both, ask which one this page belongs to.
2. Read the brief, direction, `state.json` and the existing pages, so the new page matches.
3. Read the stack rules for the target: Astro (`astro.md`) or Vue (`vue.md`, `reka-ui.md`), plus `tailwind-v4.md` and `motion.md` in `${CLAUDE_PLUGIN_ROOT}/library/stack-rules/`.
4. Read `${CLAUDE_PLUGIN_ROOT}/references/build-loop.md` and `${CLAUDE_PLUGIN_ROOT}/references/quality-bar.md`.

## Page-specific discovery

One round of 3–4 questions, skipping anything already known:
- the page's single job and who arrives there (from where, knowing what),
- the content that must be on it (facts, numbers, plans, people, policies),
- what the visitor or user does next,
- for app pages: the data shown, the actions available, permissions, and how big a typical dataset is.

## Plan

Propose the structure:
- **Website page:** an ordered list of sections, each with a one-line purpose. Reuse existing sections only where they truly fit. A pricing page needs its own sections, not the home hero again.
- **App page:**
  - the layout (header with title and primary action, filters, main view, side panel),
  - the components it uses (existing, or new ones to build first with the `/mudesign:component` flow),
  - and the four data states: loading, empty, error, success.
  - Use mock data in `src/mocks/<page>.ts`, clearly labelled. Never a fake backend.

**Consult the library before you propose the plan. This is required for every page.** Follow `${CLAUDE_PLUGIN_ROOT}/references/library.md`:

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "<what this page is: its main view and elements>" --json
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "<the job the user does on this page>" --json
```

Read the guidance passages, and for each reference or example that fits, Read its note and open its picture. Then say in the plan what you took from which source, or that nothing fitted and what was missing.

Get approval for the plan, then add it to `state.json` with its `library` list.

## Build

- **Website:**
  - one section at a time in `site/src/sections/`,
  - compose the page in `site/src/pages/<route>.astro`, with `title` and `description` set on `Base`,
  - add it to the header or footer navigation if it belongs there.
- **App:**
  - create `app/src/pages/<Name>Page.vue` and add a lazy route in `app/src/router.ts` (`meta.title`), and a nav entry in `AppShell.vue` if it is a top-level area,
  - build the success state first, then loading, empty and error.

Each piece goes through the build loop (build, `shot` at three viewports, review, fix, show, approve). For app states, switch the mock state with a query parameter or a dev-only toggle and screenshot each state.

## Milestone

When the page is complete:
1. Shoot it full-page at all viewports (and dark).
2. Run the `mudesign:design-critic` agent with the shots, the page's files, the brief, the direction, and a note of the page's job.
3. Fix what you agree with, then show the user and ask for approval of the whole page.
4. Update `state.json` and `decisions.md`.
