# Contributing examples to the library

Examples are what mudesign adapts when it designs. A good example is small, runs on its own, and says clearly when to use it and when not to. This guide covers the folder format, the metadata, and how to rebuild the index.

You can add examples to your own library with `/mudesign:ingest`, which writes the files for you, or contribute them to the bundled library in this repository.

## Folder format

```
library/examples/<type>/<id>/
  example.html     the example, self-contained (inline CSS/JS; fonts and libraries from a CDN are fine)
  meta.json        metadata (below)
  screenshot.png   optional, 1280x800 recommended
```

- `<type>` is one of `typography-pairs`, `palettes`, `components`, `sections`, `pages`, `motion`.
- `<id>` is kebab-case and describes the example, not the brand: `pricing-three-tier-toggle`, not `acme-pricing`.

**Requirements for bundled examples**
- **Original work.** No code, copy, logos or images taken from existing sites, templates or UI kits. Invent the brand and write the copy.
- **Realistic content.** Real-sounding names, numbers and sentences. No lorem ipsum.
- **WCAG AA.** Text contrast, visible focus, semantic HTML, labelled controls, and a working reduced-motion fallback for anything animated.
- **Responsive.** Works from 320px up, with no horizontal overflow.
- **Small.** One idea per example. If it needs a long explanation, it is probably two examples.

## meta.json

The schema is enforced by the engine. A copy for editors is at `engine/schema/meta.schema.json`.

| Field | Required | Notes |
|---|---|---|
| `type` | yes | Must match the folder's `<type>`. |
| `name` | yes | 3–80 characters, human readable. |
| `tags` | yes | Object with any of the facets `style`, `industry`, `tone`, `density`, each an array of lowercase kebab-case words. Reuse existing tags where possible (`library list --json` shows them). |
| `when_to_use` | yes | Concrete situations where this fits. "Product landing pages with one clear promise and real numbers" beats "modern and clean". |
| `when_not_to_use` | yes | Where it is a poor fit, and what to use instead. This stops the example from being applied everywhere. |
| `summary` | no | One sentence, at most 240 characters. |
| `notes` | no | What someone adapting it should know: the technique, the responsive behaviour, accessibility details, which font sizes or colours carry the design. |
| `stack` | no | Any of `html`, `css`, `tailwind`, `vue`, `astro`, `motion`. |
| `code` | no | Main file name if not `example.html`. |
| `screenshot` | no | Screenshot file name, usually `screenshot.png`. |
| `source` | no | `"original"`, or an attribution for where the idea came from. Never for copied code. |
| `license` | no | `MIT` for bundled examples. |

Example:

```json
{
  "type": "sections",
  "name": "Asymmetric hero with proof strip",
  "summary": "Left-weighted hero with an oversized headline, one primary and one text action, a composed product placeholder and a four-number proof strip.",
  "tags": { "style": ["bold", "editorial"], "industry": ["saas", "fintech"], "tone": ["confident"], "density": ["airy"] },
  "when_to_use": "Product landing pages with one clear promise and concrete numbers to back it up.",
  "when_not_to_use": "Brands without real proof numbers, or first screens that must route many audiences; use a navigational hero instead.",
  "stack": ["html", "css"],
  "source": "original",
  "license": "MIT",
  "screenshot": "screenshot.png"
}
```

## Principles and stack rules

Markdown notes live in `library/principles/<topic>.md` and `library/stack-rules/<tech>.md`, with frontmatter:

```markdown
---
title: Colour roles, not colour names
topics: [color, tokens, accessibility]
summary: One line.
source: original
---
```

Write them for a capable reader who has not seen the project: say what to do, why, and where judgment is needed. Stack rules must name the pinned versions and the date they were verified, and should list the common mistakes.

## Screenshots

From the repository root:

```
node engine/bin/mudesign.mjs shot library/examples/<type>/<id>/example.html \
  --viewports 1280x800 --full false --out library/examples/<type>/<id> --name screenshot
```

This writes `screenshot-1280x800.png`. Rename it to `screenshot.png`. Look at it before committing.

## Validate and rebuild the index

```
node engine/bin/mudesign.mjs library validate --scope bundled
node engine/bin/mudesign.mjs index build --scope bundled --write-bundled
```

- `--write-bundled` writes the prebuilt index into `library/index/`. It uses the EmbeddingGemma model, so run `/mudesign:setup` or `setup model --model embeddinggemma` first. Commit the index files together with the example.
- The build is incremental: only changed documents are re-embedded. `--force` re-embeds everything.
- Check that the new example is found:
  ```
  node engine/bin/mudesign.mjs search "<what it is>" --scope bundled
  ```
- Then run the engine tests (`cd engine && npm test`).

For your own library, use `--scope global` or `--scope project` and leave out `--write-bundled`.
