# mudesign — development tracking

Full plan (Turkish, decisions + architecture): `/Users/muhsin/.claude/plans/sleepy-fluttering-tide-of-c54b2546-531a-4f2d-9a89-693a666aa95b.md`

Rules:
- Work the phases in order. Tick a box (`- [x]`) as soon as that item is done and verified.
- At the end of each phase run its verification, then commit (English message, no AI/tool attribution lines, no push).
- If an item cannot be done as written, do not tick it: add a line under "Notes and deviations" saying what happened and what was done instead.
- All code, comments, docs, skills and commit messages in English.

## Phase 0 — Verification and skeleton
- [x] Verify current Claude Code plugin, marketplace, skill and subagent spec from official docs (manifest fields, `${CLAUDE_PLUGIN_ROOT}`, persistent data dir, skill frontmatter, how plugin skills are invoked as `/mudesign:<name>`)
- [x] Prove EmbeddingGemma runs in Node via `@huggingface/transformers` (embed two sentences, check cosine similarity, record model id, dims, download size, speed)
- [x] Prove Qwen3-Embedding-0.6B runs the same way (or record why not)
- [x] Verify Motion packages for Vue and vanilla JS, and current stable versions of Astro, Vue, Vite, Vue Router, Tailwind v4, Reka UI, Playwright
- [x] Record all verified facts and pinned versions in `docs/verified-facts.md`
- [x] `git init`, `.gitignore`, MIT `LICENSE`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, folder skeleton
- [x] Commit

## Phase 1 — Engine core
- [x] `engine/package.json`, CLI entry `engine/bin/mudesign.mjs` with subcommand routing and `--json` output
- [x] Dependency install location in a persistent data dir (survives plugin updates); engine resolves deps from there
- [x] Paths and scopes: bundled (`library/`), global (`~/.mudesign/library/`), project (`<project>/.mudesign/library/`); models in `~/.mudesign/models/`
- [x] Chunker for markdown/plain text (heading aware, size + overlap)
- [x] Embedder wrapper (default EmbeddingGemma, configurable model, query/document prompts as the model requires)
- [x] Store: `chunks.jsonl` + `vectors.bin` (Float32) + `manifest.json` (model id, dims, file hashes for incremental rebuild)
- [x] `index build [--scope]`
- [x] `search` — vector cosine + BM25, RRF fusion, `--type`, `--tags`, `--scope`, `--k`; keyword-only fallback when the model is not installed
- [x] `doctor`
- [x] Tests (`node --test`): chunker, store round trip, fusion, filters, fallback path, Turkish query matching English content
- [x] Commit

## Phase 2 — Ingest and library management
- [x] `ingest md` and `ingest pdf`
- [x] `ingest url` (readable content extraction to markdown)
- [x] `ingest example` (code + `meta.json` + optional screenshot; schema validation)
- [x] `ingest site` (Playwright screenshot + computed font/color/spacing facts written to a reference stub; no code copied)
- [x] `--scope global|project` on all ingest commands
- [x] `library list` and `library remove`
- [x] `meta.json` JSON schema + validator
- [x] Tests with fixtures (a small PDF, a markdown file, a local HTML page served for url/site, a UI example)
- [x] Commit

## Phase 3 — Tokens and visual tools
- [x] DTCG token schema conventions (primitive → semantic → optional component layer; optional dark theme)
- [x] `tokens validate` (structure, broken references)
- [x] `tokens build` → `tokens.css` (CSS variables) + Tailwind v4 `@theme` mapping
- [x] `contrast` (WCAG AA check over semantic foreground/background pairs)
- [x] `shot <url|file> --viewports mobile,tablet,desktop --out`
- [x] Tests: snapshot of built CSS, a failing contrast pair is caught, shot produces files
- [x] Commit

## Phase 4 — Bundled content
- [x] `library/stack-rules/`: astro, vue, tailwind-v4, reka-ui, motion (pinned versions, common mistakes, preferred patterns)
- [x] `library/principles/`: 2 original format samples
- [x] `library/examples/`: 1–2 original samples each for typography-pairs, palettes, components, sections, pages, motion (code + meta.json, screenshot where useful)
- [x] Prebuilt index for bundled content committed under `library/index/`
- [x] Commit

## Phase 5 — Templates
- [x] `templates/design-system-html` (single file, no build; color, type, spacing, radius, shadow, motion, base components, icons)
- [x] `templates/website-astro` (Astro + Tailwind v4 + Motion, token wiring, `/design-system` page, placeholder image component)
- [x] `templates/webapp-vue` (Vue 3 + Vite + Vue Router + Tailwind v4 + Reka UI + Motion; `/design-system`, `/ui-library`, app shell, empty/loading/error/toast patterns)
- [x] Each template: install, build without errors, `shot` at 3 viewports, inspect screenshots and fix what looks wrong
- [x] Commit

## Phase 6 — References and agents
- [x] `references/discovery.md`, `directions.md`, `design-system-spec.md`, `build-loop.md`, `state.md`, `quality-bar.md`
- [x] `agents/library-researcher.md`
- [x] `agents/design-critic.md`
- [x] Commit

## Phase 7 — Skills
- [x] `setup`
- [x] `system`
- [x] `website`
- [x] `webapp`
- [x] `page`
- [x] `section`
- [x] `component`
- [x] `ingest`
- [x] `library`
- [x] `audit`
- [x] `update-system`
- [x] Commit

## Phase 8 — Docs
- [x] `README.md` (what it is, install, setup with download sizes, commands, library scopes, model choice)
- [x] `docs/contributing-examples.md` (example folder format, `meta.json` fields, how to rebuild the index)
- [x] Commit

## Phase 9 — End-to-end verification
- [x] Full engine test suite passes
- [x] `claude plugin validate` passes; plugin loads with `claude --plugin-dir` and all 11 commands are listed
- [x] Dry run in a temp folder: invented brand brief → directions preview → tokens → design system HTML → screenshots inspected
- [x] Add one section to the website template and one component to the webapp template following the skills' own instructions
- [x] Final report section below filled in
- [x] Commit

## Notes and deviations
- **Token conventions were designed, not given.** Layers: `primitive` / `semantic` / `component`. Modes live in `$extensions.mudesign.modes.<mode>`, mirroring the paths they override. Contrast pairs live in `$extensions.mudesign.contrast`. The CSS variable name is `--ds-` + the path without its layer, with a trailing `default` dropped. These are documented in `references/design-system-spec.md` (Phase 6) and enforced by `tokens validate`.
- **Engine dependencies are installed by `setup` into `${CLAUDE_PLUGIN_DATA}/engine`** (`--deps-dir`), not next to the plugin. Claude Code only auto-installs when the plugin root has a `package.json` + lockfile, and the engine's live in `engine/`. The data dir survives plugin updates.
- **"No native deps" applies to our code only.** `@huggingface/transformers` pulls `onnxruntime-node`, which ships prebuilt native binaries (no compiler needed). There is no pure-JS way to run these models at a usable speed.
- **Screenshot mobile viewport uses `isMobile: false`** (390x844, DPR 2, touch on). With `isMobile: true`, Chromium shrinks pages that overflow horizontally to fit, which hides exactly the overflow bugs the shot is meant to catch.
- **`shot` was hardened while building templates:**
  - it forces `scroll-behavior: auto` during the scroll pass;
  - it waits for finite animations to finish;
  - it hides sticky or fixed bars outside the target during `--selector` captures.
- **Test temp dirs moved into the repo** (`engine/test/.tmp`, gitignored). Earlier runs had used the system temp dir, which is outside the allowed write locations. Those leftovers were deleted.
- **Toasts in the Vue template use Reka UI's toast manager** (`createToastManager` + `useToastManager`, 2.12). They first shipped with the classic parts. The owner decided to switch after Phase 9, and the switch was verified in the browser. Toasts are rendered oldest first because Reka orders the stack by mount order (newest-first rendering hid the newest toast of a batch).
- **Plugin icon** (`.claude-plugin/icon.png`, 1024px, original geometric mark) was added to clear the validator's ICON_MISSING warning. The owner may want to replace it.
- **Added `semantic.color.scrim` and `semantic.color.highlight.fg` to the sample tokens.** Both came from contrast and dark-mode failures found in the screenshots.
- **`claude --plugin-dir` lists 10 skills to the model, not 11.** `setup` has `disable-model-invocation: true`, so it is hidden from the model's list. It still resolves as a user command (`/mudesign:setup check` was run). This is intended.
- **Changes from the dry run (Phase 9):**
  - `shot --selector` now scrolls the target into view and waits for its animations before capturing. Before this, scroll-reveal sections were captured half-faded.
  - `quality-bar.md`: `<html lang>` also drives `text-transform: uppercase` (Turkish i→İ).
  - `skills/system`: icon swap and localising every visible string in the standalone page.
  - `skills/website`: verified Tabler SVG imports in Astro.
  - `templates/README.md`: Tabler and static Fontsource facts.

## Final report
**Built.** Claude Code plugin `mudesign` with:
- a manifest and its own marketplace,
- 11 skills and 2 agents,
- 6 shared references,
- a Node ESM engine (CLI for doctor, setup, search, index, ingest, library, tokens, contrast and shot),
- a bundled library (15 docs, 51 chunks, prebuilt EmbeddingGemma index),
- 3 templates (standalone design-system HTML, Astro 7 site, Vue 3 app) and sample tokens,
- README and contributing guide.

**Verified (commands actually run):**
- `MUDESIGN_TEST_MODELS=<scratch>/models node --test test/` in `engine/`: 29 pass, 0 fail, including the hybrid Turkish→English search test with EmbeddingGemma.
- `claude plugin validate .`: passes with no warnings.
- `claude --plugin-dir <repo> -p ...` (haiku): lists 10 mudesign skills and both agents. `/mudesign:setup check` resolves and its `${CLAUDE_PLUGIN_ROOT}` / `${CLAUDE_PLUGIN_DATA}` are substituted.
- `setup browser` with `MUDESIGN_HOME` in the scratchpad: downloads Chromium headless shell (209 MB). `doctor` then reports it, and `shot` uses it.
- All three templates build (`astro build`, `vite build`). Each was screenshotted at 390/834/1440 in light and dark and inspected, with no overflow, console errors or failed requests. The Vue app's interactions were exercised with a Playwright script.

**Dry run (scratchpad, invented brand "Tezgâh", Turkish content):**
- brief → 3-direction preview (screenshotted, one fix) → direction A → `tokens.json` (109 tokens; `contrast` caught `fg.subtle` at 4.31:1, fixed; 40 light and 20 dark pairs pass).
- Design-system page (inlined tokens, localised, direction CSS; self-review fixed the danger button and the placeholder).
- `site/` from the Astro template with Barlow fonts and Tabler icons, plus one new section (`PriceBoard.astro`).
- `app/` from the Vue template, plus one new component (`SlotPicker.vue` on Reka RadioGroup). Arrow keys, wrap-around and skipping the full slot were checked with Playwright. One contrast fix.
- `state.json` and `decisions.md` updated.

**Not verified:**
- The interactive AskUserQuestion interview, and a full session driven by the skills inside Claude Code. The dry run followed the skills by hand.
- `mudesign:design-critic` and `mudesign:library-researcher` spawned as real subagents.
- `setup deps` and `setup model` into the real `${CLAUDE_PLUGIN_DATA}` / `~/.mudesign`. Both ran only against scratch dirs.
- Qwen3 model quality, beyond loading.
- Installing from a marketplace (no remote exists).
- Phosphor icons in Astro.

**Open issues and owner decisions:**
- author and repository URL in `plugin.json`, `marketplace.json` and the README install line (`<owner>` placeholder),
- the plugin icon,
- the default model (EmbeddingGemma) versus Qwen3,
- the ~510 MB engine dependency size,
- the library has no pricing-section example yet (the dry-run search found none).
