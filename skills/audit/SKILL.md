---
name: audit
description: Audit a mudesign project (design system page, website or web app) for token compliance, WCAG AA accessibility, responsive behaviour and visual consistency, using the engine's contrast check, screenshots at three sizes, code scans and an independent critic; returns a prioritised report and offers fixes. Use when the user asks to check, review, audit or QA the design or before a launch.
argument-hint: "[system | site | app | a route]"
---

# /mudesign:audit — check the project

Produce an honest, prioritised report of what is wrong, and fix only what the user approves. An audit that finds nothing should say so plainly. An audit that finds forty things should still lead with the five that matter.

**Language:** talk to the user, and write the report, in their language. Keep file paths, class names and WCAG criterion numbers as they are.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The reference files write paths as `${CLAUDE_PLUGIN_ROOT}/...`; read that as this folder. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

Target: $ARGUMENTS (default: everything that exists in this project)

Read `${CLAUDE_PLUGIN_ROOT}/references/quality-bar.md`. It is the standard you audit against.

## Checks

Run what applies to the target, collecting findings as you go.

1. **Tokens:**
   - `tokens validate tokens/tokens.json --json` and `contrast tokens/tokens.json --json`.
   - Check that every generated folder is current: compare the modification times of `site/tokens/tokens.css` and `app/tokens/tokens.css` with `tokens/tokens.json`, or just rebuild with `--out`.
2. **Token compliance in code**, using Grep over `site/src`, `app/src` and `design-system/index.html` page styles:
   - raw colours (`#[0-9a-fA-F]{3,8}\b`, `rgb(`, `hsl(` outside token files),
   - arbitrary Tailwind values (`-\[[^\]]+\]`). Judge each one: some are legitimate, many are missing tokens,
   - inline `style=` with colours or sizes,
   - Tailwind's default palette names (`bg-blue-500`, `text-gray-600`). These do not exist in a mudesign project and mean broken styling.
3. **Build:** `npm run build` in `site/` and `app/`. Errors and warnings are findings.
4. **Screenshots:** `shot` every route at mobile, tablet and desktop, plus dark if the project has it.
   - For the site, list the routes from `site/dist`. For the app, from `app/src/router.ts`.
   - Record `overflowX`, `consoleErrors` and `failedRequests` from each report.
   - Look at every screenshot.
5. **Accessibility in code:**
   - images without `alt`, icon buttons without `aria-label`, inputs without labels, heading order,
   - focus styles removed (`outline-none`/`outline: none` without a replacement),
   - `div`/`span` with click handlers,
   - missing `lang`, missing skip link,
   - motion without reduced-motion handling.
6. **Consistency:**
   - the same component styled differently in places,
   - more than one icon family,
   - one-off radius or shadow values,
   - copy that is still template sample text ("Halden", "Sample Brand") or placeholder text.
7. **Independent look:** run the `mudesign:design-critic` agent with the screenshots and the brief and direction. Ask it to focus on what the scans cannot see.

## Report

Write `.mudesign/audit-<date>.md` and summarise it in chat:
- **Summary:** three lines, the overall state and the top three problems.
- **Findings,** grouped as Accessibility, Breakage and responsive, Token compliance, then Craft and consistency.
  - Each finding: severity (high / medium / low), where it is (file:line or route + viewport), what is wrong, why it matters, and the fix.
  - Cite WCAG criteria where relevant (for example 1.4.3 Contrast, 2.4.7 Focus Visible).
- **What passed:** the checks that ran clean, so the user knows they were done.

Then ask with AskUserQuestion: fix all high-severity issues, fix everything, choose individually, or report only. Apply fixes through the normal build loop: tokens first, then components, then pages. Re-run the relevant checks afterwards and report the before and after.
