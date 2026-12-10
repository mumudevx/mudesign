# Project state and preflight

mudesign work spans many sessions. Everything a later session needs (what was decided, what is built, what is approved) lives in files inside the project, never only in the conversation. This lets any command resume where the last one stopped, and lets the user read and edit decisions directly.

## Preflight (every command, before anything else)

1. **Engine ready?** Run `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" doctor --json`.
   - If it reports missing dependencies, browser or model, tell the user what is missing and what it affects, and suggest `/mudesign:setup`.
   - Search still works without the model, in keyword mode. Screenshots need the browser.
   - Do not install anything yourself outside `/mudesign:setup`.
2. **Which folder?** The project folder is the current working directory unless the user names another.
   - If it contains a `.mudesign/` folder, this is an existing mudesign project: read the state and resume.
   - If it is empty, or holds nothing but notes and assets, it is a new project.
   - If it contains other code (a `package.json`, `src/` or a framework config) and no `.mudesign/`, this version of mudesign does not modify existing codebases. Say so and propose a new subfolder (for example `./design`). Continue only once the user agrees.
3. **Read the state** files below that exist. Summarise in one or two lines where things stand before asking anything.

## Layout

```
<project>/
  .mudesign/
    brief.md          discovery result (see discovery.md); user-editable
    direction.md      chosen direction (see directions.md); user-editable
    decisions.md      dated log of decisions and their reasons
    state.json        machine-readable plan and progress
    directions/       the direction preview HTML
    shots/            screenshots from the build loop (<piece>-<viewport>[-dark].png)
    library/          project-scope knowledge library (ingest --scope project)
  tokens/tokens.json  source of truth for the design (+ generated tokens.css, tokens.theme.css, tokens.data.json)
  design-system/index.html   standalone design system page (system command)
  site/ or app/       the Astro website or Vue web app, when made (see below)
```

The website goes in `site/` and the web app in `app/`, as their own npm projects. The root `tokens/tokens.json` is the only token file people edit. The generated files go into each output's own `tokens/` folder:

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --out site/tokens --json
```

When a template is copied in, delete the sample `tokens.json` inside `site/tokens/` or `app/tokens/` so there is no second source of truth. Nothing else changes: the templates import `tokens/tokens.css`, `tokens.theme.css` and `tokens.data.json` relative to their own root.

## state.json

```json
{
  "version": 1,
  "project": "Halden",
  "language": "tr",
  "outputs": { "system": "design-system/index.html", "website": "site", "webapp": null },
  "phase": "website",
  "pieces": [
    { "id": "tokens", "kind": "tokens", "status": "approved", "shots": [] },
    { "id": "design-system", "kind": "system", "status": "approved", "shots": [".mudesign/shots/design-system-desktop.png"] },
    { "id": "home/hero", "kind": "section", "page": "home", "file": "site/src/sections/Hero.astro", "status": "approved", "shots": [".mudesign/shots/home-hero-mobile.png"] },
    { "id": "home/pricing", "kind": "section", "page": "home", "file": "site/src/sections/Pricing.astro", "status": "planned" }
  ],
  "pages": [
    { "id": "home", "route": "/", "sections": ["hero", "features", "pricing", "faq", "cta"], "status": "in-progress" }
  ],
  "updated": "2026-12-06"
}
```

- `status` is one of `planned`, `in-progress`, `built` (screenshotted and self-reviewed), `approved` or `needs-rework`.
- Update the file after every status change: write the whole file with the Write tool, keeping it valid JSON.
- `language` is the conversation and content language from discovery.
- Plans (the pages and their sections, the list of app components) are written here when the user approves them, so the next session can continue the plan.
- A planned page, section or component carries a `library` list: one `{ "id", "took" }` entry per library source that was opened and used for it, or an empty list when nothing fitted. See `library.md`.

## decisions.md

An append-only log, newest at the bottom. One entry per decision that someone might later ask "why?" about:

```markdown
## 2026-12-06 — Accent darkened for contrast
Accent moved from cobalt.500 to cobalt.600: white button text was 4.1:1. Chosen over dark text on accent to keep the buttons crisp.
```

Record:
- direction choices and mixes,
- token changes made for contrast or after feedback,
- rejected critic findings with the reason,
- anything the user asked for that departs from the brief.

## Editing by hand

Users may edit `brief.md`, `direction.md` or `tokens.json` between sessions. When a command starts, compare against the state:
- If the brief or direction changed in a way that affects approved work, point it out and ask whether to revisit.
- If `tokens.json` changed, run `tokens validate` and `contrast` before anything else, and suggest `/mudesign:update-system`.
