# The build loop: one piece at a time

mudesign never generates a whole site or app in one pass. It builds one piece: tokens, the design system page, one section, one page, one component. It looks at the result like a designer would, fixes what is weak, shows it, and waits for the user's approval before starting the next piece. That keeps every piece reviewable, makes feedback cheap, and stops errors in one piece from spreading into the next.

## The loop

For each piece:

1. **Plan in two or three lines.** Say what you are about to build, what it must achieve (from the brief), which tokens and components it uses, and what the library gave you for it. Consulting the library is a required part of planning a page, a section or a data or input component: follow `${CLAUDE_PLUGIN_ROOT}/references/library.md` (run `consult`, read the guidance passages, open the notes and pictures of the references that fit, and record what you took). Only a small fix skips it.
2. **Build it.** Real copy from the brief in the content language. Tokens only: no raw colours, sizes or fonts in markup. Mobile first: write the narrow layout, then add `sm:`/`md:`/`lg:` changes. Every piece covers its states: hover, focus-visible, active, disabled, empty, loading and error, as far as they apply.
3. **Build or validate.** Astro: `npm run build`. Vue: `npm run build`. Standalone HTML: nothing to build, but re-run `tokens build --inline` if tokens changed. A build error is fixed before anything else.
4. **Screenshot it at three viewports:**
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" shot dist --path /pricing --out .mudesign/shots --name pricing --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" shot dist --path / --selector "#pricing" --out .mudesign/shots --name pricing-section --json
   ```
   - `shot` serves a folder (with SPA fallback), a file or a URL.
   - It captures mobile 390, tablet 834 and desktop 1440 by default.
   - It scrolls first, so reveal animations have played.
   - It reports `overflowX`, `consoleErrors` and `failedRequests`. Treat any of these as a bug.
   - Add `--theme dark` when the project has dark mode.
   - Use `--selector` to frame a single section.
5. **Look at the screenshots yourself.** Open each PNG with the Read tool and review it against `${CLAUDE_PLUGIN_ROOT}/references/quality-bar.md`. Look for overflow and clipping, cramped or uneven spacing, weak hierarchy, orphaned words in headings, low-contrast text, things that look generic or templated, broken images and placeholder text. Write down what you see in one or two lines, even if it is "nothing to fix", so you have actually looked.
6. **Fix and re-shoot** until you would be comfortable showing it to a design lead. Usually this takes one or two passes. If a fix needs a token change, make it in `tokens.json` and rebuild, not as a local override.
7. **Show the user.** Say what was built and where. Point to the screenshots (`.mudesign/shots/<name>-<viewport>.png`) and how to view it live (`npm run dev`, or open the HTML file). Mention decisions you made that they may want to change. Keep it short.
8. **Ask for approval** with AskUserQuestion: approve; approve with small changes (they describe them); or rework (they say what is wrong). Do not start the next piece until this one is approved. Small changes are applied and shown again, without a full re-plan.
9. **Record.** Update `.mudesign/state.json` (piece status `approved`, screenshot paths) and add any decision worth remembering to `.mudesign/decisions.md`. See `${CLAUDE_PLUGIN_ROOT}/references/state.md`.

## Independent critique at milestones

A fresh pair of eyes catches what the author stops seeing. At milestones, that is when the design system is finished or a page is finished, not after every section, run the `mudesign:design-critic` agent before showing the user. Give it:

- the screenshot paths (all viewports, and dark if present),
- the files that make up the piece,
- the brief and direction paths,
- the specific question if you have one ("does the pricing section feel trustworthy enough for clinics?").

Do not tell it what you think is wrong; let it look. Fix the issues it reports that you agree with. For any you reject, keep a one-line reason to mention to the user. Then show the user.

## When the user is unsure

If the user cannot decide or says "make it better", offer two concrete alternatives for the weakest part, each in a sentence, rather than asking an open question. You are the designer in the room. Have an opinion and explain it.

## Resuming

Every command starts by reading `.mudesign/state.json`. If a piece is `in-progress` or `built` but not approved, say so and continue from there ("The pricing section was built but not approved yet. Here it is again."). Do not rebuild approved pieces unless the user asks.
