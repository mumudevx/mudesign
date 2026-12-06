---
title: Spacing rhythm and section pacing
topics: [spacing, layout, rhythm, responsive, density, sections]
summary: Use one spacing scale, let proximity express relationships, pace long pages with deliberate changes of density, and design the mobile layout first.
source: original
---

# Spacing rhythm and section pacing

Spacing is the cheapest way to make a layout feel designed, and the most common reason a generated page looks generic. Generic pages use the same gap everywhere: every section 96px tall padding, every card 24px inside, every heading followed by the same space as every paragraph. The page reads as a list instead of a composition.

## One scale, used with intent

Pick a base unit (4px is the usual choice) and a short scale built from it, for example 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Every margin, padding and gap comes from the scale. The point is not arithmetic purity; it is that a limited set of distances makes differences between them visible and therefore meaningful.

In tokens, keep `primitive.space.*` as the scale and give semantic names to the distances that carry decisions: `space.gutter` (page edge on mobile), `space.stack` (between paragraphs), `space.section` (between page sections). Then a designer can change "sections feel cramped" in one place.

## Proximity carries meaning

Things that belong together sit closer than things that do not. A heading should be closer to the paragraph it introduces than to the section above it — usually at least twice as far from what came before as from what follows. A label sits close to its input; a group of fields sits further from the next group. When everything is equidistant, the reader has to work out the structure from the words alone.

Check a layout by blurring your eyes (or the screenshot): the groups you intended should still be visible as clumps.

## Pace long pages

A marketing page is read like a sequence of scenes. Give it a rhythm:

- **Vary section density.** Follow a dense feature grid with an airy single statement, or a full-bleed image band. Three identical three-column sections in a row is the clearest sign of a template.
- **Vary section height and alignment.** Not every section needs centred text on a plain background. Left-aligned editorial blocks, asymmetric splits and full-width media all reset attention.
- **Use background changes sparingly.** A change of surface colour marks a new chapter; alternating colours on every section turns into stripes.
- **Let the first screen breathe and the last screen act.** The hero needs room; the closing call to action needs to be unmissable and short.

## Mobile first, then add

Design the narrow layout first. On a 390px screen there is room for one idea at a time, so the order of content has to be right — which is the most important layout decision anyway. Then add columns and asymmetry as width allows. Desktop-first layouts squeezed down tend to produce tiny text, stacked cards with too much padding, and buttons pushed below the fold.

Practical rules:

- Page gutters of 16–24px on mobile, growing with viewport width; a readable measure of about 60–75 characters for body text on wide screens.
- Section spacing that scales with the viewport (for example `clamp(3rem, 8vw, 8rem)`) rather than one fixed value.
- Tap targets at least 44×44px, with at least 8px between neighbouring targets.
- No horizontal scrolling at 360px wide unless it is a deliberate carousel with a visible cue.

## Density is a choice, not a default

Dashboards and tools want compact density: smaller gaps, 14px base text, tables that show many rows. Brand and editorial pages want airy density. Decide which one the product is during discovery and write it down; mixing them unintentionally makes a product feel unfinished.
