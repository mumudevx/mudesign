# Quality bar

Every piece mudesign produces must pass this list before the user sees it. The first two sections are hard requirements. The third is about craft: the difference between a page that works and one that looks deliberately designed. Use the list when reviewing your own screenshots, and give it to the design critic.

## 1. Accessibility (WCAG 2.2 AA, non-negotiable)

- **Contrast.**
  - Body and UI text: 4.5:1. Large text (24px+, or 18.66px+ bold): 3:1.
  - Icons, control borders, focus indicators and meaningful graphics: 3:1 against what they sit on.
  - Check text on images and gradients at the worst point, and check dark mode separately.
  - `contrast` covers token pairs. You still need to check combinations made in markup.
- **Keyboard.**
  - Everything interactive is reachable by Tab in a logical order and works with Enter/Space.
  - Focus is always visible (the `focus` token ring). Never `outline: none` without a replacement.
  - Dialogs trap focus and close on Escape. Menus use arrow keys. Reka UI primitives provide this; do not rebuild them from `div`s.
- **Semantics.**
  - One `h1` per page and heading levels that do not skip.
  - Landmarks: `header`, `nav`, `main`, `footer`. A skip link.
  - Buttons for actions, links for navigation.
  - Lists for lists, tables for tabular data with `th`.
- **Names.**
  - Every control has an accessible name. Icon-only buttons get `aria-label`.
  - Form fields have visible `<label>`s, with hints and errors tied to the field by `aria-describedby`. Errors are never shown by colour alone.
- **Images.**
  - Meaningful images and placeholders have alt text describing what they show. Decorative ones use `alt=""` or `aria-hidden`.
- **Motion.**
  - Respect `prefers-reduced-motion`.
  - Nothing flashes more than three times a second.
  - Autoplaying movement longer than 5s can be paused.
- **Targets.** Interactive targets are at least 24×24px, with 44×44px for primary touch targets. Space small targets apart.
- **Text.**
  - The page still works at 200% zoom and with text spacing increased: no fixed heights on text containers.
  - The language is set (`<html lang>`) to the content language. This also matters visually: `text-transform: uppercase` follows the language, and Turkish needs `lang="tr"` to turn i into İ. Without it, "lastik" becomes "LASTIK" instead of "LASTİK".

## 2. Responsive and robust (mobile first)

- Built narrow-first; checked at 390, 834 and 1440, plus 320 for anything dense.
- **No horizontal overflow** at any width. `shot` reports `overflowX`. The usual causes:
  - long words or URLs (use `overflow-wrap: anywhere` where needed),
  - fixed widths,
  - grid children without `min-width: 0` (`minmax(0, 1fr)`),
  - wide tables without a scroll wrapper.
- Line length for running text is about 45–75 characters (`max-w-prose`).
- Images and placeholders keep their aspect ratio (`aspect-ratio`), so nothing shifts while loading.
- Layouts change shape across breakpoints when that helps (stack → split, list → grid), not just shrink.
- Navigation works on mobile: a menu button that opens a real, keyboard-operable panel.
- No console errors and no failed requests in the shot report.

## 3. Craft: does it look designed?

Generated UI drifts toward the same few safe layouts. These checks push against that.

**Hierarchy**
- Squinting at the screenshot, the most important thing on each screen is obvious, and the second most important is clearly second.
- Size, weight and space do the work. Colour is reserved for meaning and action.
- One primary action per view. Secondary actions look secondary.

**Rhythm and space**
- Spacing comes from the scale and follows a pattern: related things sit closer together than unrelated ones.
- Sections breathe evenly. There are no accidental double gaps where two paddings meet.
- Alignment is deliberate: a small number of edges that things line up on.

**Typography**
- Display type is set with care: tighter tracking and line height at large sizes, balanced lines (`text-wrap: balance` on headings), no orphan single words on a heading's last line at common widths.
- Body is 16px or more, with comfortable line height. There are no more than about three sizes visible in any one block.

**Specific, not generic**
- The copy is real and specific to the brief: names, numbers, places, the actual offer. No lorem ipsum, and no "Welcome to our website", "Lorem", "Feature 1" or "Solutions for your business".
- At least one element per page is particular to this product (a visual built from its own content, an unexpected but fitting layout, a signature detail from the direction). If the page would fit any company in the category after swapping the logo, it is not done.
- Avoid the stock patterns unless the brief calls for them:
  - centred hero with a gradient blob,
  - three identical icon cards,
  - testimonial carousels,
  - "trusted by" logo walls with no logos,
  - purple-to-blue gradients by default.
- Imagery is a designed placeholder (`Placeholder` component, or a composed hint of the product) that says what belongs there. Never a broken image, a grey box with "Image", or a hot-linked stock photo.

**Consistency**
- Same component, same look everywhere: buttons, cards, inputs and badges come from the system.
- One icon family, one stroke width, sized to the adjacent text.
- Radius, shadows and borders follow the direction (for example, cards use either border or shadow, not a random mix).

**States**
- Hover, focus-visible, active and disabled exist for every control.
- Data views show empty, loading (a skeleton shaped like the content) and error (plain words and a retry).
- Forms show inline validation next to the field.

**Motion**
- Purposeful and quiet: entrances under about 600ms, small UI changes under about 200ms, durations and easing from tokens.
- One consistent motion idea, not a sampler.
- Content is visible without JavaScript and in screenshots: reveal animations only hide content when motion is confirmed allowed.

## Reporting

When you review, list issues in this order: accessibility failures, overflow or breakage, then craft issues by visual impact. Name the place ("mobile, pricing cards: the third card's button wraps onto two lines"), say why it matters, and say the fix. Praise is not needed. "Nothing to fix" is a valid result when it is true.
