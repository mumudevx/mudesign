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
- [ ] `templates/design-system-html` (single file, no build; color, type, spacing, radius, shadow, motion, base components, icons)
- [ ] `templates/website-astro` (Astro + Tailwind v4 + Motion, token wiring, `/design-system` page, placeholder image component)
- [ ] `templates/webapp-vue` (Vue 3 + Vite + Vue Router + Tailwind v4 + Reka UI + Motion; `/design-system`, `/ui-library`, app shell, empty/loading/error/toast patterns)
- [ ] Each template: install, build without errors, `shot` at 3 viewports, inspect screenshots and fix what looks wrong
- [ ] Commit

## Phase 6 — References and agents
- [ ] `references/discovery.md`, `directions.md`, `design-system-spec.md`, `build-loop.md`, `state.md`, `quality-bar.md`
- [ ] `agents/library-researcher.md`
- [ ] `agents/design-critic.md`
- [ ] Commit

## Phase 7 — Skills
- [ ] `setup`
- [ ] `system`
- [ ] `website`
- [ ] `webapp`
- [ ] `page`
- [ ] `section`
- [ ] `component`
- [ ] `ingest`
- [ ] `library`
- [ ] `audit`
- [ ] `update-system`
- [ ] Commit

## Phase 8 — Docs
- [ ] `README.md` (what it is, install, setup with download sizes, commands, library scopes, model choice)
- [ ] `docs/contributing-examples.md` (example folder format, `meta.json` fields, how to rebuild the index)
- [ ] Commit

## Phase 9 — End-to-end verification
- [ ] Full engine test suite passes
- [ ] `claude plugin validate` passes; plugin loads with `claude --plugin-dir` and all 11 commands are listed
- [ ] Dry run in a temp folder: invented brand brief → directions preview → tokens → design system HTML → screenshots inspected
- [ ] Add one section to the website template and one component to the webapp template following the skills' own instructions
- [ ] Final report section below filled in
- [ ] Commit

## Notes and deviations
(none yet)

## Final report
(to be written at the end: what was built, what was verified and how, what is not verified, open issues)
