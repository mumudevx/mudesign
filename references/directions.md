# Design directions: proposing 2–3 looks in one preview

A direction is a coherent visual idea: palette, type pairing, shape language, density, imagery approach and motion attitude, all serving the brief. The user should be able to choose between directions at a glance, and also say "the type of A with the colours of C". The preview exists to make that comparison easy and to decide early, before tokens and components cost real work.

## What makes directions useful

- **Genuinely different.** Three shades of the same idea are one direction. Vary at least two of: colour temperature and amount, type personality (serif or grotesk, geometric or humanist, quiet or expressive), shape (sharp or soft, flat or layered), density, and imagery style. Every direction must still fit the brief. Difference for its own sake is noise.
- **Each one argued.** One or two sentences on why the direction fits this audience and goal, and what it gives up. "Editorial serif and lots of air: signals expertise to referring doctors; less playful than B."
- **Grounded in the library.** Before drafting, run `library-researcher` for the brief's style and industry, including the `typography-pairs` and `palettes` example types and the references the user saved. When its digest names a reference, open that reference's pictures yourself before drafting. Reuse principles and adapt examples. Do not copy a library example as a direction.
- **Brief-specific content.** The preview uses the project's real name, a real headline drawn from the brief and real section names. A direction shown with placeholder text cannot be judged.
- **Honest about accessibility.** Every text colour pair in the preview must pass WCAG AA. If a direction relies on a light accent, show how text on it stays readable (dark text on it, or a darker shade for text).

## The preview file

Write one standalone HTML file: `.mudesign/directions/index.html`. No build, fonts from a CDN are fine, and each direction is scoped with CSS variables on its own container. Structure:

1. **Header:** project name, a one-line reminder of the brief, and how to choose ("Pick one, or mix: e.g. type from A, colour from B").
2. **One column or panel per direction** (stacked on mobile, side by side from about 1100px if three fit; otherwise stacked full width). Each contains:
   - Name and the 1–2 sentence rationale.
   - **Palette:** 5–8 swatches labelled by role (canvas, surface, text, muted text, accent, accent text, highlight), not by hex alone.
   - **Type:** display and body fonts named, a headline sample at display size, a paragraph at body size, and a small label.
   - **A miniature of the real thing:** a hero or the app's main screen header, drawn at a scale that reads. Include the primary button, a card and one piece of imagery treatment (a designed placeholder shape, or an illustration style hint).
   - **Shape and motion notes:** radius, borders vs shadows, and one sentence on how things move.
3. **Comparison footer:** a short table of how the directions differ (tone, density, colour, type).

Keep it to a size that renders in a few seconds. Screenshot it (`shot .mudesign/directions/index.html`) at desktop and mobile. Look at the screenshots yourself before showing the user: check that the directions read as different, that text is legible and that nothing overflows on mobile.

## Presenting and choosing

Show the screenshots, or tell the user where the file is so they can open it. Ask with AskUserQuestion: one option per direction, plus "Mix" (the user then names the parts). Explain the trade-off in each option's description.

If the user mixes, describe the combined direction back in a few lines and check it still holds together. Some mixes clash; a serif built for warmth on a neon palette is one. Say so and propose the nearest coherent version.

## direction.md

Record the outcome in `.mudesign/direction.md`:

```markdown
# Direction: <name>

## Why
Rationale tied to the brief.

## Palette
Roles with hex values and what each is for. Note which pairs are used for text.

## Typography
Display: <font> (weights) · Body: <font> (weights) · Mono if needed.
Scale idea: e.g. large expressive display, compact UI sizes.

## Shape and depth
Radius, borders vs shadows, density.

## Imagery and icons
Icon set (Lucide | Phosphor | Tabler) and why; placeholder style; illustration or photo direction.

## Motion
Attitude (calm, brisk, playful), durations and easing idea, signature effect if any.

## Rejected
What the other directions were and why they were not chosen (useful later).
```

This file is the input for tokens (see `${CLAUDE_PLUGIN_ROOT}/references/design-system-spec.md`). Every token decision should be traceable to it.

## Icon sets

Choose with the direction. All three have Vue packages pinned in the templates (`@lucide/vue`, `@phosphor-icons/vue`, `@tabler/icons-vue`), and Lucide also has `@lucide/astro`.

- **Lucide:** neutral, consistent 2px stroke, the safe default for clean product UI.
- **Phosphor:** several weights (thin to fill, plus duotone). Good when the direction wants warmth, or a softer or bolder icon voice.
- **Tabler:** a very large set with a slightly technical feel. Good for dense apps that need many specific icons.

Use one family per project at one stroke weight.
