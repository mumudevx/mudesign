# Verified facts

Everything here was checked during development on **2026-12-06** against the official docs and the npm / Hugging Face registries, on macOS (Apple M2 Max, 32 GB), Node 26.13.1, npm 11.20.0, Claude Code 2.1.337. The stack-rules pages in `library/stack-rules/` and the templates in `templates/` are based on these facts. Re-check this page when you bump a pinned version.

## Claude Code plugin format

Sources: code.claude.com/docs/en/plugins-reference (plugin manifest reference), /plugins/marketplace-reference, /plugins/loading, /skills, /sub-agents.

- The manifest is `.claude-plugin/plugin.json`. Only `name` is required (kebab-case; every component is namespaced under it). Recommended: `version`, `description`, `author` (`name` required inside), `license`, `keywords`. Unknown top-level keys are stripped with a validator warning.
- All component folders sit at the plugin root, not inside `.claude-plugin/`: `skills/<name>/SKILL.md`, `agents/*.md`, `hooks/hooks.json`, `.mcp.json`. A root-level `bin/` is put on the Bash PATH, but claude.ai and Cowork refuse to install plugins with a top-level `bin/`; mudesign therefore keeps its CLI at `engine/bin/`.
- A `CLAUDE.md` at the plugin root is not loaded and draws a validator warning.
- Plugin names starting with `claude-`, `anthropic-`, `cc-plugin-` are reserved. `mudesign` is fine.
- Marketplace file: `.claude-plugin/marketplace.json` with required `name`, `owner` (`name` required) and `plugins` (each needs `name` and `source`). A repo that is both marketplace and plugin uses `"source": "./"` (relative paths must start with `./`). Users run `/plugin marketplace add <owner>/<repo>` then `/plugin install mudesign@mudesign`.
- When both `plugin.json` and the marketplace entry set `version`, `plugin.json` wins and the validator warns, so the entry here sets no version.
- Skills in a plugin are invoked as `/<plugin>:<skill>`, e.g. `/mudesign:system`. The frontmatter `name` replaces the last segment; folder name is the default.
- SKILL.md frontmatter fields used here: `name`, `description` (with `when_to_use` the listing is truncated at 1,536 characters), `argument-hint`, `allowed-tools`, `disable-model-invocation`. `$ARGUMENTS` receives the text after the command; if no placeholder is used, Claude Code appends `ARGUMENTS: <value>`.
- String substitutions in skill and agent Markdown bodies: `${CLAUDE_PLUGIN_ROOT}` (installed plugin version dir; changes on every update — never write state there), `${CLAUDE_PLUGIN_DATA}` (`~/.claude/plugins/data/<id>/`, created on first reference, kept across updates, deleted on uninstall of the last install unless `--keep-data`), `${CLAUDE_SKILL_DIR}`, `${CLAUDE_PROJECT_DIR}`.
- **These variables are not exported to the Bash tool's environment.** Skills must write the `${...}` reference literally in the Markdown so Claude Code substitutes the path when it loads the skill. mudesign's skills therefore spell out `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" ...` and pass `--deps-dir "${CLAUDE_PLUGIN_DATA}/engine"` to `setup deps`.
- Automatic Node dependency install: Claude Code installs npm dependencies only when the **plugin root** contains `package.json` plus a lockfile, with scripts disabled and a 60 s timeout. mudesign's `package.json` lives in `engine/`, so nothing is installed automatically; the `setup` skill installs into `${CLAUDE_PLUGIN_DATA}/engine` after asking the user (≈510 MB would not fit a 60 s budget anyway).
- Subagent files (`agents/<name>.md`): `name` and `description` required; optional `tools`, `disallowedTools`, `model` (`sonnet`, `opus`, `haiku`, `fable`, full id, or `inherit`), `color`, `effort`, `maxTurns`, `skills`. For plugin agents `hooks`, `mcpServers`, `permissionMode` and `initialPrompt` are ignored. Plugin agents are addressed as `<plugin>:<file-name>` (e.g. `mudesign:design-critic`) through the Agent tool's `subagent_type`.
- `claude plugin validate <dir>` is the authoritative manifest check (`--strict` turns warnings into failures). `claude --plugin-dir <dir>` loads a plugin for one session under the id `<name>@inline`.

## Embedding models (Phase 0 experiment)

Package: `@huggingface/transformers@4.3.2` (pulls `onnxruntime-node@1.30.0`, prebuilt binaries for darwin/linux/win32; works with `--ignore-scripts`). Engine `node_modules` with all pinned deps: **≈510 MB** (onnxruntime-node 291 MB, onnxruntime-web 141 MB).

Test: one Turkish query ("butonlar için renk kontrastı nasıl olmalı?") against three English passages (contrast rule, Astro islands, pastry recipe), cosine of normalized vectors.

| Model | Repo / dtype | Dims | Download | First load (download) | Warm load | Similarities (relevant, other, other) |
|---|---|---|---|---|---|---|
| EmbeddingGemma 300M | `onnx-community/embeddinggemma-300m-ONNX`, `q8` (`model_quantized.onnx` + `.onnx_data`) | 768 | 309 MB (+ tokenizer, 326 MB on disk) | 129 s | 0.7 s | pipeline + mean pooling: 0.694 / 0.387 / 0.351. **`AutoModel` `sentence_embedding` output: 0.575 / 0.109 / 0.068** |
| Qwen3-Embedding 0.6B | `onnx-community/Qwen3-Embedding-0.6B-ONNX`, `q8` (`model_quantized.onnx`) | 1024 | 614 MB (603 MB on disk) | 285 s | — | last-token pooling + instruction: 0.436 / 0.306 / 0.369 |

Conclusions used by the engine:
- EmbeddingGemma runs in Node and is the default. It must be called through `AutoModel` and its `sentence_embedding` output (pooling plus the model's projection layers, already normalized) — the generic pipeline's mean pooling skips the projection and separates relevant from irrelevant text far less well. Prompts: queries `task: search result | query: …`, documents `title: <title or none> | text: …`. The repo is not gated on Hugging Face (Gemma license).
- Qwen3-Embedding-0.6B also runs (pipeline, `pooling: 'last_token'`, instruction prefix on queries only) and is selectable with `config set model qwen3`; it is twice the download and separated this cross-language probe less clearly.
- Embedding speed after load: a few hundred ms for a batch of four short texts on CPU.

## Pinned versions (npm registry, 2026-12-06)

| Package | Version | Notes |
|---|---|---|
| astro | 7.4.14 | Node ≥ 22.23.4, npm ≥ 9.6.5. Bundles Vite 8. |
| @astrojs/vue | 7.1.6 | peer: vue ^3.5.24, astro ^7 |
| vue | 3.5.47 | |
| vite | 8.4.1 | Node ^20.19 or ≥ 22.12 |
| @vitejs/plugin-vue | 6.1.1 | |
| vue-router | 5.6.1 | Still `createRouter`, `createWebHistory`, `RouterView`, `RouterLink`, `useRoute`, `useRouter` (checked exports). Peer vite ^7.3 or ^8 |
| tailwindcss / @tailwindcss/vite | 4.3.5 | CSS-first config, `@import "tailwindcss"`, `@theme`, `@custom-variant` |
| reka-ui | 2.12.0 | Exports checked: Dialog*, DropdownMenu*, Tabs*, Switch*, Tooltip*, Toast* (Provider/Viewport/Root/Title/Description/Action/Close), `createToastManager` + `useToastManager` (toast manager; `ToastProvider` props `toastManager` and `limit`; `ToastRoot :toast`), VisuallyHidden, and 50+ other `*Root` parts |
| motion (vanilla JS) | 15.0.1 | `import { animate, inView, scroll, stagger, hover, press, spring } from "motion"` (exports checked) |
| motion-v (Motion for Vue) | 2.13.0 | `import { motion, AnimatePresence, MotionConfig, useInView, useScroll, useReducedMotion } from "motion-v"`; `<motion.div :initial :animate :whileInView :exit :transition>`; `MotionConfig reducedMotion="user"\|"never"\|"always"`. Peer: `@vueuse/core` (15.1.0) |
| playwright | 1.65.2 | `playwright install --only-shell chromium` installs only the headless shell (≈206 MB on disk) |
| @lucide/vue / lucide-static | 1.88.0 | Lucide for Vue is now `@lucide/vue` (`lucide-vue-next` is frozen at 1.0.0) |
| @phosphor-icons/vue | 2.2.1 | |
| @tabler/icons-vue | 3.55.0 | |
| unpdf | 2.2.3 | PDF text extraction (pdf.js inside, pure JS) |
| @mozilla/readability | 0.6.0 | |
| linkedom | 0.18.15 | DOM for Readability in Node |
| turndown | 7.2.5 | HTML → Markdown |

## Library facts from the docs

- **Tailwind v4** (tailwindcss.com/docs/theme, /dark-mode): theme variables live in `@theme { … }` at top level; namespaces `--color-*`, `--font-*`, `--text-*`, `--spacing` (single base) and `--spacing-*`, `--radius-*`, `--shadow-*`, `--ease-*`, `--animate-*`, `--breakpoint-*`. `--color-*: initial;` removes the default palette. `@theme inline` makes utilities use the referenced value directly — required when theme variables point at runtime CSS variables (otherwise `var()` resolves where the theme variable is defined). Class-based dark mode: `@custom-variant dark (&:where(.dark, .dark *));`. Data-attribute variant: `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));`.
- **Astro 7** (docs.astro.build/en/guides/upgrade-to/v7/): Vite 8 is the bundler; the stricter Rust compiler fails builds on unclosed tags and invalid nesting (e.g. `<div>` inside `<p>`); **`compressHTML` now defaults to `'jsx'`, which removes whitespace between adjacent inline elements** (`<a>One</a> <a>Two</a>` keeps a gap only with `{" "}`); `src/fetch.ts` is reserved. Tailwind is added as the `@tailwindcss/vite` Vite plugin (`npx astro add tailwind` on Astro ≥ 5.2).
- **Motion for Vue** (motion.dev/docs/vue): package `motion-v`; components `<motion.div>` etc.; Nuxt module `motion-v/nuxt`.

Facts confirmed by building the templates (Phase 5) are listed in `templates/README.md`.
