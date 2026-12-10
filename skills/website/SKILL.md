---
name: website
description: Design and build a marketing or content website with the user as an Astro + Tailwind v4 project, section by section — page and section plan first, then each section built, screenshotted at three sizes, self-reviewed and approved before the next. Creates the design system first if the project has none. Use when the user wants a website, landing page, marketing site, portfolio or multi-page site.
argument-hint: "[what the site is for]"
---

# /mudesign:website — Astro website, section by section

You design and build a website with the user. The output is an Astro project (Astro 7, Tailwind v4, Motion) in `site/`. It reads the project's tokens, has real copy, and every section is approved on its own. Quality comes from planning each page around one job, and from looking hard at every section before the user sees it.

**Language:** talk to the user in their language (detect it from their messages). Site copy is written in the content language from the brief. Code and file names stay in English. Explain terms like "section", "hero" and "CTA" in a few words the first time.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

User's description: $ARGUMENTS

## Read first

- `${CLAUDE_PLUGIN_ROOT}/references/state.md`: do the preflight.
- `${CLAUDE_PLUGIN_ROOT}/references/build-loop.md` and `${CLAUDE_PLUGIN_ROOT}/references/quality-bar.md`: every section goes through this loop.
- `${CLAUDE_PLUGIN_ROOT}/library/stack-rules/astro.md`, `tailwind-v4.md` and `motion.md`: pinned versions and the mistakes to avoid. Read them before writing any code.

## 1. Design system first

If `.mudesign/state.json` does not show an approved design system, the site needs one first. Tell the user in one sentence. Then follow `${CLAUDE_PLUGIN_ROOT}/skills/system/SKILL.md` stages 1–5. During discovery, add the website questions from step 2 below to the same rounds, so the user is not interviewed twice. Continue here once the system is approved.

If a design system exists, re-read the brief and direction and summarise them in two lines.

## 2. Site plan → `state.json`

Ask what the brief does not already answer, in one or two rounds:
- the pages,
- the one job of each page (what a visitor should do there),
- must-have content (pricing, team, FAQ, contact, legal),
- where the main call to action leads.

Then propose a plan: for each page, its route and an ordered list of sections, each with a one-line purpose. For example:

```
/ (home): get a free-trial sign-up
  1 Hero: promise + primary CTA + product glimpse
  2 Proof: three numbers from the brief
  3 Features: uneven grid, waitlist feature leads
  …
```

Ground the section choices in the library (required; see `${CLAUDE_PLUGIN_ROOT}/references/library.md`): run `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "<kind of site> <industry/tone> page structure" --json`, and again for any section you are unsure of. Read the guidance passages, open the notes and pictures of the references that fit, and say in the plan what you took from which source. Avoid stock sequences that do not serve the page's job. Ask for approval of the plan with AskUserQuestion, then write it into `state.json` (`pages` and `pieces` with status `planned`).

## 3. Set up the project → `site/`

1. Copy the template without build artefacts:
   ```
   rsync -a --exclude node_modules --exclude dist --exclude .astro "${CLAUDE_PLUGIN_ROOT}/templates/website-astro/" site/
   ```
   If `rsync` is missing, use `cp -R` and delete those folders.
2. Delete the sample `site/tokens/tokens.json`, then generate the project's tokens into the site:
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --out site/tokens --json
   ```
3. Fonts. The template self-hosts Bricolage Grotesque, Figtree and JetBrains Mono via `@fontsource-variable/*`. Replace them with the direction's fonts:
   - Check each with `npm view @fontsource-variable/<name> version` and fall back to `@fontsource/<name>` for static fonts.
   - Update `package.json` and the `@import`s in `src/styles/global.css`.
   - Make sure the `fontFamily` in `tokens.json` matches the family name the package declares (variable packages use "<Name> Variable"; keep a fallback stack).
4. Icons: the template uses `@lucide/astro` (`import ArrowRight from '@lucide/astro/icons/arrow-right'`).
   - If the direction chose Tabler, add `@tabler/icons@3.55.0` and import its SVG files as Astro components: `import ToolIcon from '@tabler/icons/outline/tool.svg'`, then `<ToolIcon class="size-4" aria-hidden="true" />`. This was verified with Astro 7.4.
   - For Phosphor, `@phosphor-icons/core` ships SVG files that should work the same way. Confirm with a build before relying on it.
   - Replace the template's icon imports so only one family remains.
5. Run `npm install` in `site/`, tell the user it is installing, then run `npm run build`. Fix anything that fails.
6. Update the template's own parts to this project:
   - `SiteHeader.astro` (brand, nav from the plan) and `SiteFooter.astro`,
   - `Base.astro` (`lang` from the content language, the default title and description),
   - `astro.config.mjs` `site` if the domain is known,
   - `public/favicon.svg`.
7. The template's sections (`Hero`, `Features`, `HowItWorks`, `Testimonial`, `Cta`) are samples for an invented brand. They show the conventions; do not ship them. Remove from `pages/index.astro` any that the plan does not use, and rewrite or replace the rest as you reach them.

## 4. Build section by section

For each section in plan order, run the build loop from build-loop.md:
- **One file per section:** `site/src/sections/<Name>.astro`. Copy goes in props with defaults, as the template does. Compose the page in `src/pages/<page>.astro`.
- **Tokens only:** semantic utilities (`bg-surface`, `text-fg-muted`, `rounded-card`, `py-section`, `container-page`). If something is missing, add a token rather than an arbitrary value.
- **Imagery:** use the `Placeholder` component with a label stating what belongs there, until real images exist.
- **Motion:** `data-reveal`, or `data-reveal="stagger"` with `data-reveal-item` children, from `src/scripts/motion.ts`. Use it sparingly and consistently. Interactive state such as toggles or carousels goes in a Vue island only when it is truly needed (see astro.md).
- **Check:** `npm run build`, then
  ```
  shot site/dist --path /<route> --selector "#<section-id>" --out .mudesign/shots --name <page>-<section> --json
  ```
  Also shoot the full page every few sections to see the rhythm between sections.
- Review, fix, show, get approval, then update `state.json`. Then move to the next section.

Keep the section count honest: if a planned section turns out not to earn its place, say so and propose dropping it.

## 5. Page milestone

When all sections of a page are approved:
1. Shoot the full page at all viewports (and dark, if the project has dark mode).
2. Run the `mudesign:design-critic` agent with those screenshots, the page and section files, the brief and the direction.
3. Fix what you agree with, then show the user the full page and ask for approval of the page as a whole.

## 6. Design system route and wrap-up

- `site/src/pages/design-system.astro` reads `tokens/tokens.data.json`. Update its title and add any project components to its Components section. Check it builds and looks right.
- Mark pages approved in `state.json` and log decisions.
- Tell the user how to run it (`cd site && npm run dev`) and build it (`npm run build` → `site/dist`, static files that can go on any host).
- Mention `/mudesign:page` for more pages, `/mudesign:section` to add or redo a section, and `/mudesign:audit` for a full check.
