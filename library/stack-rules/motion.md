---
title: Motion rules (CSS, Motion for vanilla JS, Motion for Vue)
topics: [motion, animation, reduced-motion, astro, vue, scroll]
summary: Pinned motion 15.0.1 and motion-v 2.13.0. CSS for state changes, Motion for entrances, scroll and springs, always with reduced-motion handling and durations from tokens.
source: original
---

# Motion rules

Pinned: `motion@15.0.1` (vanilla JS, used in Astro sites) and `motion-v@2.13.0` (Motion for Vue, used in web apps; peer `@vueuse/core`). Verified 2026-12-06. mudesign has no relation to any Motion AI tooling; only the open-source libraries are used.

## Which tool

- **CSS transitions** for hover, focus, press and simple state changes (colour, shadow, small transforms). They are free and interruptible.
- **Motion (vanilla)** in Astro for entrance and scroll-linked effects: `import { animate, inView, scroll, stagger, spring } from "motion"`.
- **Motion for Vue** in web apps for enter/exit and layout animation: `import { motion, AnimatePresence, MotionConfig } from "motion-v"`, then `<motion.div :initial="{ opacity: 0, y: 8 }" :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0 }" />`.

## Patterns

Reveal on scroll, vanilla (Astro `<script>`):

```js
import { animate, inView, stagger } from "motion";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!reduce) {
  inView("[data-reveal]", (el) => {
    animate(el.querySelectorAll("[data-reveal-item]"), { opacity: [0, 1], y: [16, 0] },
      { duration: 0.5, delay: stagger(0.06), ease: [0.2, 0.7, 0.2, 1] });
  }, { margin: "0px 0px -15% 0px" });
}
```

Hide the items initially **only when JS and motion are available** (e.g. a `.motion-ready` class added by the script), so content is never invisible if the script fails or motion is reduced.

Vue, app-wide reduced motion:

```vue
<MotionConfig reduced-motion="user"> <RouterView /> </MotionConfig>
```

Exit animations: wrap conditional content in `<AnimatePresence>` and give the child a `key`.

## Rules

- Durations and easing come from motion tokens (`--ds-motion-duration-*`, `--ds-motion-ease-*`); in JS read them once with `getComputedStyle` or mirror them in a small constants file generated from the same values.
- Small UI motion: 120–200ms. Entrances: 300–600ms. Nothing that blocks reading should take longer than that.
- Animate `transform` and `opacity`; avoid animating layout properties (`width`, `top`, `height`) except through Motion's layout animations.
- Respect `prefers-reduced-motion`: replace movement with a fade or nothing. Never autoplay large parallax or looping motion without a way to stop it (WCAG 2.2.2).
- One signature motion idea per site (for example, a stagger rhythm or a particular ease) used consistently reads as designed; ten unrelated effects read as a demo.

## Common mistakes

- Content hidden with `opacity: 0` in CSS and revealed only by JS: invisible for no-JS users, crawlers and screenshots. Gate the hidden state on a class that an inline head script adds only when motion is allowed (the Astro template uses `.motion-ok [data-reveal]`).
- Animating `transform` to `'none'` with Motion 15 (`animate(el, { transform: 'none' })` from `translateY(18px)`): the interpolation produces `matrix(0, 0, 0, 0, 0, 0)` and the element collapses to 0x0, so the page looks empty. Animate between the same function types: `transform: ['translateY(18px)', 'translateY(0px)']`, or use Motion's `y` shorthand. Found while building the website template.
- Scroll listeners on `window` doing work every frame — use `inView` / `scroll` from Motion, which use IntersectionObserver and ScrollTimeline.
- Importing `framer-motion` or `motion/react` in Vue/Astro projects — wrong packages.
- Animations that move content the user is about to click.
