---
name: setup
description: Install what mudesign needs on this machine (engine packages, the local embedding model, headless Chromium), after showing download sizes and asking for consent. Also switches the embedding model and checks the installation.
argument-hint: "[check | model qwen3 | model embeddinggemma]"
disable-model-invocation: true
---

# mudesign setup

Prepare this machine for mudesign. Some of it is large, so the user decides what gets downloaded. Nothing is installed without their explicit yes.

Talk to the user in their language: detect it from their messages and use it for every question and summary. Keep technical names (npm, Chromium, embedding) as they are, and explain each in a few words the first time.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The engine CLI is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs"`. Always add `--json` and read the result.

Arguments: $ARGUMENTS

## What gets installed, and why

| Part | Size | Where | What it enables | Without it |
|---|---|---|---|---|
| Engine packages | ~510 MB | `${CLAUDE_PLUGIN_DATA}/engine` (kept across plugin updates) | Everything below, plus PDF, EPUB and web page import | Only tokens, contrast and keyword search work |
| Embedding model | ~310 MB (EmbeddingGemma, default) or ~615 MB (Qwen3-Embedding-0.6B) | `~/.mudesign/models` | Search by meaning, across languages (a Turkish question finds English notes) | Search falls back to keywords and tags |
| Headless Chromium | ~210 MB | `~/.mudesign/browsers` | Screenshots of the work at 3 screen sizes; live-site references | mudesign cannot look at what it builds. This seriously weakens the build loop |

Everything runs locally. Nothing is sent anywhere except the downloads themselves, which come from npm, Hugging Face and the Playwright CDN.

## Steps

1. **Check:** run `doctor --json` and `setup plan --json`. If everything is `done`, say so in one line and run `setup verify --json`. If `$ARGUMENTS` is `check`, stop after reporting.
2. **Explain and ask.** Show the table above, limited to the parts that are missing, with sizes and the total. Use AskUserQuestion:
   - Install everything (recommended)
   - Engine and browser only (keyword search; skips the model)
   - Engine only
   - Not now

   If the model is included, ask in the same round which model to use:
   - EmbeddingGemma (recommended): smaller and faster, strong across languages.
   - Qwen3-Embedding-0.6B: about twice the size. In our test it separated relevant from unrelated text less clearly.
3. **Install in order**, one command at a time. Tell the user before each step, and how big it is:
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" setup deps --deps-dir "${CLAUDE_PLUGIN_DATA}/engine" --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" setup model --model embeddinggemma --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" setup browser --json
   ```
   - The engine packages must come first: the model and browser steps use them.
   - These can take minutes, so run them with a long timeout (up to 10 minutes each).
   - If a step fails, show the error in plain words, suggest the likely cause (network, disk space, Node version — Node 20.10 or newer is needed), and stop. Do not retry in a loop.
4. **Verify:** run `setup verify --json`. It embeds a test sentence, opens the browser and checks the library index. Report what works now, in user terms: "Search by meaning: ready. Screenshots: ready."

## Switching the model

When `$ARGUMENTS` is `model qwen3` or `model embeddinggemma`:
1. Check whether that model is present (`doctor --json`).
2. If not, ask before downloading.
3. Run `setup model --model <key> --json` (it downloads and sets the config).
4. Then run `index build --scope global --json` and `index build --scope project --json` (the project only if a `.mudesign/` folder exists here). Vectors from different models cannot be mixed.

The bundled library index ships pre-built for EmbeddingGemma. With Qwen3 it is rebuilt into `~/.mudesign/cache` on first search; tell the user this takes a minute once.

## Notes

- Do not edit Claude Code settings, and do not install anything other than the commands above.
- To remove everything later: delete `~/.mudesign`. Uninstalling the plugin removes `${CLAUDE_PLUGIN_DATA}`.
