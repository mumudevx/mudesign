# mudesign

A Claude Code plugin that designs **design systems, websites and web apps with you**, one piece at a time.

mudesign does not generate a whole site in one go. It works like a designer sitting next to you:

1. It **interviews** you in short rounds (3–4 questions at a time, with any jargon explained) and writes a brief.
2. It proposes **2–3 visual directions** in a single HTML preview. You pick one, or mix them.
3. It writes **design tokens** (DTCG JSON) and a **standalone design system page**.
4. It builds the site or app **section by section** or **component by component**. After each piece it takes screenshots at mobile, tablet and desktop, reviews them, fixes what looks wrong, shows you, and waits for your approval before moving on.
5. At milestones, a separate **critic agent** reviews the work with fresh eyes.

Along the way it consults a **local knowledge library**: design principles, stack rules, UI examples, and anything you add. The library is searched with hybrid semantic and keyword search that runs entirely on your machine.

Everything it produces meets **WCAG 2.2 AA**, is **mobile-first**, and is a plain front-end project with no back end.

## What it makes

| Command | Output |
|---|---|
| `/mudesign:system` | `tokens/tokens.json` (+ CSS variables and a Tailwind v4 theme) and `design-system/index.html`, a single file that opens in any browser |
| `/mudesign:website` | An **Astro 7** site in `site/`: Tailwind v4, Motion, self-hosted fonts, a `/design-system` page |
| `/mudesign:webapp` | A **Vue 3 + Vite 8** app in `app/`: Vue Router, Tailwind v4, Reka UI, motion-v. App shell, `/design-system` and `/ui-library` routes, empty/loading/error/toast patterns, and your product's components |

`website` and `webapp` create the design system first if the project does not have one yet.

## Install

The repository is its own marketplace:

```
/plugin marketplace add mumudevx/mudesign
/plugin install mudesign@mudesign
```

To try it from a local clone:

```
claude --plugin-dir /path/to/mudesign
```

Requirements: Node.js 20.10 or newer (the generated Astro site needs Node 22.23.4 or newer to build), and Claude Code.

## Setup (downloads, with your consent)

Run `/mudesign:setup` once. It shows what is missing and how big it is, and installs only what you agree to:

| Part | Size | Stored in | Enables |
|---|---|---|---|
| Engine packages | ~510 MB | the plugin's data folder (`~/.claude/plugins/data/…`), kept across updates | semantic search, PDF/EPUB/URL import, screenshots |
| Embedding model: EmbeddingGemma 300M (default) | ~310 MB | `~/.mudesign/models` | search by meaning, across languages |
| …or Qwen3-Embedding-0.6B (optional) | ~615 MB | `~/.mudesign/models` | same, larger model |
| Headless Chromium | ~210 MB | `~/.mudesign/browsers` | screenshots of the work, live-site references |

Without the model, search falls back to keyword and tag matching. Without the browser, mudesign cannot look at its own output, so the build loop is much weaker. Everything runs locally; the only network traffic is these downloads.

Switch models with `/mudesign:setup model qwen3` (or `model embeddinggemma`). Indexes are rebuilt for the new model.

## Commands

| Command | What it does |
|---|---|
| `/mudesign:setup` | Check the environment, then install the engine packages, model and browser with your consent |
| `/mudesign:system` | Discovery → directions → tokens → design system page |
| `/mudesign:website` | Site plan → Astro project → section-by-section build |
| `/mudesign:webapp` | App plan → Vue project → shell, design system and UI library routes, state patterns, components |
| `/mudesign:page` | Add a page to the site or app |
| `/mudesign:section` | Add or redo one section of a website page |
| `/mudesign:component` | Add a component to the app's UI library |
| `/mudesign:ingest` | Add a PDF, EPUB book, Markdown note, picture of a UI you like, article URL, UI example or live-site reference to the library |
| `/mudesign:library` | List, search, remove, validate, rebuild |
| `/mudesign:audit` | Token compliance, accessibility, responsive and consistency report, with optional fixes |
| `/mudesign:update-system` | Change tokens and apply the change everywhere, with before/after screenshots |

mudesign talks to you in your language. Code, file names and tokens stay in English.

## Project files

mudesign keeps its working state in the project, so any session can pick up where the last one stopped:

```
.mudesign/brief.md        what you are making and for whom (editable)
.mudesign/direction.md    the chosen visual direction (editable)
.mudesign/state.json      plan and progress (pages, sections, components, approvals)
.mudesign/decisions.md    why things are the way they are
.mudesign/shots/          screenshots from each review
tokens/tokens.json        the design: edit this, everything else is generated
```

This version starts new projects only. If a folder already contains code, mudesign suggests working in a subfolder.

## The knowledge library

Three scopes, searched together:

| Scope | Location | Contents |
|---|---|---|
| bundled | `library/` in the plugin | Stack rules for Astro, Vue, Tailwind v4, Reka UI and Motion; two principle notes; one or two original examples per category; a prebuilt index |
| global | `~/.mudesign/library` | What you add for all projects; survives plugin updates |
| project | `<project>/.mudesign/library` | References for one project, such as a client brand guide |

Example categories: `typography-pairs`, `palettes`, `components`, `sections`, `pages`, `motion`. The plugin ships deliberately little content: the library becomes yours as you add examples you like with `/mudesign:ingest`. See [docs/contributing-examples.md](docs/contributing-examples.md) for the format.

Search is hybrid:
- vector similarity, with brute-force cosine over a flat Float32 file,
- BM25 keyword ranking,
- the two fused with reciprocal rank fusion, after filtering by type and tags.

Before planning a page, a section or a data or input component, mudesign must consult the library with `consult`. It ranks references, book and principle passages, and examples separately, so a shelf of books cannot push your saved references out of view. The plan then says what was taken from which source, or that nothing fitted.

No database and no native code of our own. The embedding runtime (`onnxruntime-node`, pulled in by `@huggingface/transformers`) ships prebuilt binaries.

## The engine

`engine/` is a small Node CLI that the skills call. You can use it directly:

```
node engine/bin/mudesign.mjs help
node engine/bin/mudesign.mjs doctor
node engine/bin/mudesign.mjs search "calm pricing section" --type sections
node engine/bin/mudesign.mjs consult "orders list with filters and bulk actions"
node engine/bin/mudesign.mjs tokens build tokens/tokens.json
node engine/bin/mudesign.mjs contrast tokens/tokens.json
node engine/bin/mudesign.mjs shot site/dist --path /pricing
```

Run the tests with `cd engine && npm install && npm test`. Set `MUDESIGN_TEST_MODELS=<dir>` to include the semantic-search tests, which need a downloaded model. Tests never write to `~/.mudesign`: they use temporary folders inside `engine/test/.tmp`.

Environment overrides:
- `MUDESIGN_HOME` (default `~/.mudesign`),
- `MUDESIGN_DEPS_DIR`,
- `MUDESIGN_PROJECT`,
- `MUDESIGN_BUNDLED_LIBRARY`.

## Licence

MIT. All bundled content (examples, principles, stack rules, templates) is original work. mudesign uses the open-source Motion libraries and is not affiliated with Motion or any of its AI tooling.
