# Design system spec: tokens and the design system page

Tokens are the single source of truth for every visual decision. `tokens/tokens.json` (DTCG format) is edited; everything else (`tokens.css`, the Tailwind theme, the design system page, the site and app) is generated from it or reads from it. If a value is not a token, it is a one-off, and one-offs are what make a product look inconsistent.

The engine enforces the rules below: `tokens validate`, `tokens build` and `contrast`. The templates rely on the semantic names, so a project's tokens must provide them.

## File format

DTCG JSON: groups are objects, and tokens are objects with `$value`, plus optional `$type` (inherited from the nearest parent group) and `$description`. References look like `"{primitive.color.stone.900}"`.

Supported `$type`s: `color`, `dimension`, `fontFamily`, `fontWeight`, `duration`, `cubicBezier`, `number`, `shadow`, `typography`.

- **Colours:** hex (`#rrggbb`, `#rrggbbaa`), `rgb()`, `hsl()`, `oklch()`, `oklab()`, `color(srgb …)`. Hex is easiest to read in reviews.
- **Dimensions:** `px`, `rem`, `em`, `%`, `vw`/`vh`, or a `clamp()`/`min()`/`max()` expression for fluid values.
- **Typography:** `{ fontFamily, fontSize, fontWeight, lineHeight, letterSpacing }`. Each part may be a reference.
- **Shadow:** one object or an array of `{ color, offsetX, offsetY, blur, spread?, inset? }`.

## Layers

| Layer | Holds | Used by |
|---|---|---|
| `primitive` | Raw scales: colour ramps, font stacks, the spacing scale, radii, durations, easing curves. Named by what they are (`stone.600`, `space.4`). | Only by semantic tokens. Components never reference primitives. |
| `semantic` | Roles: what a value is for (`color.fg.muted`, `radius.card`, `motion.duration.fast`). Mostly references to primitives. | Everything: pages, components, the Tailwind theme. |
| `component` | Optional. Exceptions for one component (`component.button.radius`) when a role does not fit. Add only when a real need appears. | That component. |

Dark mode and other themes change semantic tokens only, never primitives. That is why components must use roles: a component that uses `stone.900` cannot follow a theme switch.

## Required semantic names (the template contract)

Projects may add tokens, but these must exist. The templates and the design system page read them.

```
semantic.color
  canvas                                    page background
  surface.default | raised | sunken         cards and inputs | menus and dialogs | wells and table heads
  fg.default | muted | subtle | inverse     text: body | supporting | captions/placeholders | on inverse blocks
  line.default | strong                     decorative dividers | control borders (must reach 3:1)
  inverse                                   dark block on a light page (or the reverse in dark mode)
  accent.default | hover | fg | subtle      primary action | its hover | text on it | selected/highlight background
  highlight.default | fg                    brand highlight | text on it
  focus                                     keyboard focus ring (3:1 against canvas)
  scrim                                     backdrop behind dialogs/drawers; stays dark in every theme
  success | warning | danger (.default, .subtle)   status text/icon | status background
semantic.font        display | body | mono                         (fontFamily)
semantic.text        display | h1 | h2 | h3 | lead | body | small | caption   (typography)
semantic.space       unit | gutter | section | stack               (dimension)
semantic.radius      control | card | pill
semantic.shadow      raised | overlay
semantic.motion      duration.fast | base | slow ; ease.standard | emphasized
semantic.container   content | prose
semantic.breakpoint  sm | md | lg | xl                             (literal values: no references)
```

The sample file `${CLAUDE_PLUGIN_ROOT}/templates/sample-tokens/tokens.json` satisfies this contract. Read it before writing a project's tokens, keep its structure and replace the values from `direction.md`.

## Names the engine generates

- **CSS variable:** `--ds-` + the path without its layer, joined with `-`, with a trailing `default` dropped.
  - `semantic.color.fg.default` → `--ds-color-fg`
  - `semantic.color.fg.muted` → `--ds-color-fg-muted`
  - `primitive.color.stone.100` → `--ds-color-stone-100`
  - Typography expands to `--ds-text-h1-font-size`, `-line-height`, `-font-weight`, `-letter-spacing` and `-font-family`.
- **Tailwind theme** (`tokens.theme.css`, using `@theme inline` so values follow the theme at runtime):
  - Semantic colours become `bg-canvas`, `text-fg-muted`, `border-line-strong`, `bg-accent`, `text-accent-fg` and so on. The default Tailwind palette is removed (`--color-*: initial`), so only system colours exist.
  - Fonts become `font-display`, `font-body`, `font-mono`.
  - Text roles become `text-display` … `text-caption`. Each sets size, line height, weight and tracking together.
  - `space.unit` becomes Tailwind's base `--spacing`, so `p-4` = 4 × unit. Named spacing becomes `px-gutter`, `py-section`, `gap-stack`.
  - Radii become `rounded-control`, `rounded-card`, `rounded-pill`. Shadows become `shadow-raised` and `shadow-overlay`.
  - Easing becomes `ease-standard` and `ease-emphasized`. Durations have no Tailwind namespace: use `var(--ds-motion-duration-fast)` in CSS, or `duration-(--ds-motion-duration-fast)`.
  - Breakpoints become `sm:` … `xl:`. Containers become `max-w-content` and `max-w-prose`.
- **Dark variant:** `dark:` matches `.dark` or `[data-theme="dark"]` on an ancestor. The dark mode values are emitted under `:root.dark, :root[data-theme="dark"]`.
- **tokens.data.json:** every token with its CSS variable, resolved value and alias, plus modes and contrast pairs. The design system pages read it.

## Modes (dark theme)

Overrides live in `$extensions.mudesign.modes.<mode>` and mirror the paths they replace:

```json
"$extensions": { "mudesign": { "modes": { "dark": {
  "semantic": { "color": { "canvas": { "$value": "{primitive.color.stone.950}" } } }
} } } }
```

Override only what changes. Designing dark mode is not inverting: surfaces get lighter as they rise (raised is lighter than surface, which is lighter than canvas), accents usually need a lighter, less saturated step to keep contrast, shadows matter less and borders matter more. Check every pair again in dark mode.

## Contrast pairs

List every foreground/background combination the design actually uses in `$extensions.mudesign.contrast`:

```json
{ "fg": "semantic.color.fg.muted", "bg": "semantic.color.surface.sunken", "use": "text" }
```

- `use` is `text` (4.5:1), `large-text` (3:1, for 24px+ or 18.66px+ bold) or `ui` (3:1, for borders, icons, focus rings and control boundaries).
- `contrast` checks the listed pairs plus inferred ones (`fg` roles on canvas and surface, `*.fg` on its parent) in every mode.
- A failing pair is fixed in the tokens. Change the value or the role, do not drop the pair. Ratios are floored, so 4.49 fails.

## Writing a project's tokens

1. Start from the sample file's structure. Set primitives from `direction.md`: build each colour ramp so the steps used for text clear AA on the surfaces they sit on. Usually 8–12 steps for the neutral and 4–7 for the accent.
2. Map semantic roles to primitives. Keep the number of distinct values small: two neutrals for text and three surfaces is plenty.
3. Type scale: pick sizes from the direction (an expressive display can be `clamp()`-fluid, UI sizes should stay fixed). Body is at least 16px. Set line heights per role: about 1.5–1.7 for body, about 1.0–1.15 for display. Negative tracking only on large sizes.
4. Spacing: a 4px or 8px unit. Name the page-level decisions (`gutter`, `section`, `stack`).
5. Motion: fast is 120–180ms, base is 200–260ms, slow is 360–500ms. One standard curve and one emphasized curve.
6. Add dark mode if the brief says so. Add contrast pairs for every combination used.
7. Run, and fix until both pass with no errors:
   ```
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens validate tokens/tokens.json --json
   node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" contrast tokens/tokens.json --json
   ```
   Warnings are worth reading. A semantic token holding a raw value instead of a reference is sometimes right, and often a sign a primitive is missing.

## The design system page

`design-system/index.html` starts from `${CLAUDE_PLUGIN_ROOT}/templates/design-system-html/index.html`. It is one file with no build. Tokens are inlined by:

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" tokens build tokens/tokens.json --inline design-system/index.html --json
```

Sections, in order:

1. **Overview:** project name, the direction in one line, and three principles that come from the brief, not generic ones.
2. **Colour:** semantic roles with live values, primitive ramps, and a contrast table computed live for the current theme.
3. **Typography:** font families and every text role with a sample written for this project.
4. **Spacing:** the scale and the named spacing.
5. **Radius and shadow.**
6. **Motion:** every duration and curve, playable, and respecting reduced motion.
7. **Components:** buttons (all variants, sizes and states), form controls with hint and error, badges, alerts, cards, tabs and a toast. Add anything the brief makes central (for example a booking slot or a price card).
8. **Icons:** the chosen set at the chosen stroke, with the icons this product will actually need.

The template generates sections 2–6 and 8 from the token data. Adapt the copy, principles, components and icon list to the project, and change the brand mark and fonts link (marked `mudesign:fonts` and `mudesign:icons` in the head). Keep page styles on `var(--ds-*)` only.

When the website or web app exists, its `/design-system` route shows the same tokens through the real components. Keep both in step through `tokens build` and `/mudesign:update-system`.
