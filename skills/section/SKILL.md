---
name: section
description: Add a new section to a page of an existing mudesign Astro website, or redesign an existing section — focused questions, two quick concepts when useful, then build, screenshot at three sizes, self-review and approval. Use when the user wants to add, replace, rework or restyle one part of a website page (hero, pricing, FAQ, testimonials, feature grid, footer CTA).
argument-hint: "[page] [section idea, or the section to redo]"
---

# /mudesign:section — add or redo one section

Work on exactly one section of a website page. The section must serve the page's job, sit naturally between its neighbours, and use only the design system.

**Language:** talk to the user in their language. Copy is in the content language from the brief.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

Request: $ARGUMENTS

## Before you start

- Preflight (`${CLAUDE_PLUGIN_ROOT}/references/state.md`). This command needs `site/`. For a web app, suggest `/mudesign:component` or `/mudesign:page` instead.
- Read the brief, direction and `state.json`.
- Read the page file and the sections directly before and after the target position, so the new one fits the rhythm.
- Read `${CLAUDE_PLUGIN_ROOT}/library/stack-rules/astro.md`, `tailwind-v4.md` and `motion.md`, plus `${CLAUDE_PLUGIN_ROOT}/references/build-loop.md` and `quality-bar.md`.

## Understand the ask

If the request is clear, confirm it in one line. Otherwise ask one short round:
- the section's purpose on this page,
- the content it must carry (real facts from the brief or the user),
- where it goes,
- for a redo: what is wrong with the current one.

For a new section, consult the library first (required; see `${CLAUDE_PLUGIN_ROOT}/references/library.md`):

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "<section idea> <tone/industry>" --json
```

Read the guidance passages. For each reference or example that fits, Read its note (respect `when_not_to_use`) and open its picture. Adapt the technique, not the content, and say what you took from which source.

When the user has no clear picture, offer two concepts in one or two sentences each, with AskUserQuestion. For example: "A. Comparison table with the recommended plan raised. B. Two plan cards and a 'which plan is for me' quiz link." Recommend one.

## Build

1. Create or edit `site/src/sections/<Name>.astro`. Copy goes in typed props with defaults. Give the section an `id` and `aria-labelledby`. Use semantic token utilities only. Use `Placeholder` for imagery and `data-reveal` for entrance motion if the site uses it.
2. Insert it into `site/src/pages/<page>.astro` at the agreed position. For a redo, replace the old usage. Delete the old file only when nothing else uses it.
3. Run `npm run build` in `site/`.
4. Screenshot the section and its context:
   ```
   shot site/dist --path /<route> --selector "#<section-id>" --out .mudesign/shots --name <page>-<section> --json
   shot site/dist --path /<route> --out .mudesign/shots --name <page>-full --json
   ```
   Add `--theme dark` if the project has dark mode.
5. Review both against the quality bar. In the full-page shot, check spacing against the neighbours, background alternation, and whether two adjacent sections now look alike. Fix and re-shoot.
6. Show the user and ask for approval. Update `state.json` (piece `<page>/<section>`) and `decisions.md` if something notable was decided.
