---
name: update-system
description: Change the design system (colours, type, spacing, radius, motion, dark mode) and apply it everywhere in the project — edit tokens.json, validate and check contrast, regenerate token files for the design system page, website and web app, rebuild, screenshot before and after, and flag places that break. Use when the user wants to change the look globally, rebrand, adjust a colour or font, or add dark mode.
argument-hint: "[what to change]"
---

# /mudesign:update-system — change tokens, update everything

Design changes start in `tokens/tokens.json` and flow outward. Never patch colours or sizes in components to "match": that is how systems drift. Your job is to make the change in the right token, prove nothing broke, and show the user the before and after.

**Language:** talk to the user in their language.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

Requested change: $ARGUMENTS

Read `${CLAUDE_PLUGIN_ROOT}/references/design-system-spec.md` (the token contract) and `${CLAUDE_PLUGIN_ROOT}/references/state.md`.

## Steps

1. **Understand the change at the right level.**
   - "Make it warmer" is a primitive-ramp change.
   - "Buttons should be pill-shaped" is `semantic.radius.control` or a new `component.button.radius`.
   - "The grey text is hard to read" is `semantic.color.fg.muted`.
   - "Add dark mode" means a whole mode in `$extensions.mudesign.modes.dark`, plus contrast pairs.

   If the request is vague, propose the concrete token change in one or two sentences and confirm it. When the change contradicts `direction.md`, say so; the user may still want it. Then log it.
2. **Before shots:** screenshot the current design system page and one or two key routes of the site or app, into `.mudesign/shots/` with a `-before` suffix in `--name`.
3. **Edit `tokens/tokens.json`.** Keep references intact, change values at the lowest sensible layer, and add contrast pairs for any new combination. Then run until both pass:
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens validate tokens/tokens.json --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" contrast tokens/tokens.json --json
   ```
4. **Regenerate everywhere that exists:**
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --inline design-system/index.html --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --out site/tokens --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --out app/tokens --json
   ```
   - Font changes also need the font packages and `@import`s swapped in `site/` and `app/`, and the fonts link updated in `design-system/index.html`.
   - Run `npm run build` in `site/` and `app/`.
5. **Find what the tokens cannot fix.** Grep for hard-coded values that ignored the system (raw hex, arbitrary values, default palette class names) and list them. A renamed or removed token breaks every utility that used it: search for the old utility names (`bg-<old-name>`, `var(--ds-<old-name>)`) before finishing.
6. **After shots:** take the same shots with an `-after` suffix. Review them against the quality bar, especially contrast and anything that depended on the old value (text on images, borders that were barely visible, dark mode). Fix through tokens where you can.
7. **Show** the before and after side by side and summarise what changed. Ask for approval. Record the change in `decisions.md`, and update `direction.md` if the direction itself moved.
