---
title: Astro rules for mudesign websites
topics: [astro, website, islands, vue, static-site]
summary: Pinned Astro 7.4. Static by default, layouts and section components, Vue islands only for real interactivity, and the Astro 7 whitespace and strict-compiler gotchas.
source: original
---

# Astro rules

Pinned: `astro@7.4.14` (Vite 8 inside, Node ≥ 22.23.4), `@astrojs/vue@7.1.6` with `vue@3.5.47` for islands, `@tailwindcss/vite@4.3.5`, `motion@15.0.1` for scroll and entrance animation. Verified 2026-12-06.

## Project shape (from `templates/website-astro`)

```
src/
  layouts/Base.astro          <html>, <head>, theme script, global.css, header/footer slots
  pages/index.astro           composes sections in order
  pages/design-system.astro   living design system page (always present)
  sections/<Name>.astro       one file per page section, built and approved one at a time
  components/                 Button, Placeholder, Icon, ThemeToggle, small shared pieces
  components/islands/*.vue    only components that need client-side state
  scripts/motion.ts           shared Motion setup (reveal on scroll, reduced motion)
  styles/global.css           Tailwind + generated tokens
tokens/tokens.json            source of truth; tokens.css / tokens.theme.css generated
```

Sections are plain `.astro` components with typed props for their copy, so content can be revised without touching markup. A page is a list of sections; reordering is editing that list.

## Rules

- **Static first.** Astro ships zero JavaScript unless asked. A section that only needs a hover effect or an entrance animation does not need a framework island; use CSS or a small `<script>` with Motion.
- **Islands only for state.** Pricing toggles, carousels with controls, forms with validation, theme toggles with menus: Vue component in `components/islands/`, used with `client:visible` (below the fold) or `client:load` (above the fold, needed immediately). Never `client:load` everything.
- **`<script>` tags in `.astro` files are bundled and run once per page**, not per component instance. Select elements with `document.querySelectorAll('[data-…]')` inside the script and handle multiple instances.
- **Images:** generated sites use designed placeholders (`components/Placeholder.astro`) until real images exist. When real images arrive, put them in `src/assets/` and use `astro:assets` `<Image>` with explicit `width`/`height` and meaningful `alt`.
- **Fonts:** self-host through `@fontsource-variable/*` packages imported in `global.css` or the layout; avoid render-blocking third-party font CSS.
- **SEO basics in the layout:** `<html lang>` from the brief's content language, `<title>`, meta description, Open Graph title/description, a canonical link when the domain is known.

## Astro 7 gotchas

- **Whitespace:** `compressHTML` defaults to `'jsx'`, which removes whitespace between adjacent inline elements. `<a>Docs</a> <a>Blog</a>` written on separate lines renders as "DocsBlog". Use flex/gap for groups of inline elements (preferred) or insert `{" "}` explicitly.
- **Strict compiler:** unclosed non-void tags and invalid nesting (`<div>` inside `<p>`, `<a>` inside `<a>`) fail the build instead of being silently fixed. Read the error, fix the markup.
- `src/fetch.ts` is a reserved file name.
- Tailwind is a Vite plugin in `astro.config.mjs` (`vite: { plugins: [tailwindcss()] }`), not the old `@astrojs/tailwind` integration.

## Common mistakes

- Putting interactive Vue components in `.astro` files without a `client:*` directive — they render as static HTML and silently do nothing.
- Passing functions or class instances as props to islands — island props must be serialisable.
- One giant `index.astro` with every section inline — breaks the section-by-section approval flow. Keep one section per file.
- Hard-coding colours or font names in section files instead of using token utilities.
- Animating with `client:load` Vue islands where a 10-line Motion script would do.

## Checks before showing a section

`npm run build` must pass (it catches the strict-compiler errors), then screenshot the built `dist/` with `shot dist --path /` at mobile, tablet and desktop.
