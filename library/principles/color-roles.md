---
title: Colour roles before colour values
topics: [color, tokens, accessibility, contrast, dark-mode]
summary: Decide what each colour is for (canvas, surface, text, line, accent, status) before picking values, and check every text/background pair in every theme.
source: original
---

# Colour roles before colour values

A palette is a set of jobs, not a set of swatches. Interfaces that look "off" usually have a fine set of colours used for the wrong jobs: an accent used for both links and warnings, three greys that are almost the same, a card that is barely distinguishable from the page. Naming the jobs first prevents this.

## The roles most products need

- **Canvas** — the page itself. Almost always the lightest (or, in dark themes, darkest) colour. It carries no meaning; it is the silence the rest of the design speaks over.
- **Surface** — anything that sits on the canvas and holds content: cards, panels, menus, inputs. Usually one step away from the canvas. A second, *raised* surface helps for popovers and dialogs.
- **Foreground (fg)** — text and icons. Two or three steps are enough: default for reading, muted for supporting text, subtle for placeholders and disabled states. More than three greys for text is a sign that hierarchy is being solved with colour when size, weight or spacing would do better.
- **Line** — borders and dividers. Lines should separate, not decorate; if a line is the only thing telling two areas apart, it needs 3:1 against both.
- **Accent** — the one colour that means "act here" or "this is ours". Give it a paired foreground for text placed on it (`accent.fg`) and a quiet tint (`accent.subtle`) for selected rows or highlights.
- **Status** — success, warning, danger, info. Each needs a strong version (icons, text) and a subtle version (banners, badges). Never let status colours double as brand accents, or users will read your brand colour as an error.
- **Focus** — a dedicated colour for keyboard focus rings. It must reach 3:1 against every surface it can appear on, which often means a two-tone ring.

In tokens, these are the `semantic.color.*` names. Components only ever use semantic names; the primitive palette (`primitive.color.clay.600`) exists so semantic tokens have something to point at, and so a rebrand changes one layer.

## Choosing values

Start from the neutral ramp, not the accent. Most of any interface is neutral, and the temperature of the neutrals (warm paper, cool slate, pure grey) sets the mood more than the accent does. Build the neutral ramp in a perceptual space such as OKLCH so equal steps look equal, then place the accent where it has enough lightness contrast with both canvas and white text.

A practical check while picking: an accent that must carry white text needs an OKLCH lightness around 0.55 or lower; one that must read as text on a light canvas needs about the same. Light, luminous accents (yellow, lime, cyan) rarely work as button fills with white text — pair them with dark text instead, and say so in the tokens with `accent.fg`.

## Contrast is a property of pairs

A colour has no contrast on its own. List the pairs that will actually occur and check each one, in each theme:

| Pair | Needs (WCAG 2.2 AA) |
|---|---|
| Body and UI text on canvas, surface, raised surface | 4.5:1 |
| Large text (24px+, or 18.66px+ bold) | 3:1 |
| Text on accent and on status fills | 4.5:1 |
| Input borders, focus rings, meaningful icons against what is next to them | 3:1 |

Muted text is where most failures hide: it is checked on the canvas, then placed on a tinted card where it drops below 4.5:1. Check muted text on the *darkest* surface it can sit on. In mudesign, put these pairs under `$extensions.mudesign.contrast` in `tokens.json`; `contrast` checks every pair in every mode and fails loudly.

## Dark themes are a second palette, not an inversion

Inverting a light palette produces glowing accents, harsh pure-white text and surfaces that all look the same. Instead:

- Use a near-black canvas with a hint of the neutral temperature, not `#000`.
- Show elevation by making raised surfaces *lighter*, since shadows barely read on dark backgrounds.
- Lower accent chroma and raise its lightness so it does not vibrate; then recheck the text on it — a lighter accent often needs dark text.
- Keep default text slightly off-white; reserve pure white for the most important text if at all.

## Signs the palette needs work

- Two greys that need a label to tell apart: merge them.
- The accent appears in more than about one place per screen region: it has stopped meaning "act here".
- Status colours chosen to "match the brand": users will misread them.
- A screen that only works in colour: add icons, labels or patterns so colour is never the only signal.
