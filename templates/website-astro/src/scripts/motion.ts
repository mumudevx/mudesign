import { animate, inView, stagger } from 'motion';

// Reveal [data-reveal] elements as they enter the viewport. Children marked [data-reveal-item]
// inside a [data-reveal="stagger"] container animate one after another.
// Base.astro only adds .motion-ok when the user has not asked for reduced motion,
// so without it everything is simply visible.
const ease = [0.16, 1, 0.3, 1] as const;
// Animate transforms between the same function types. Motion 15 interpolates
// 'translateY(18px)' -> 'none' as a zero matrix, which collapses the element to 0x0.

export function setupReveal() {
  if (!document.documentElement.classList.contains('motion-ok')) return;
  inView('[data-reveal]', (el) => {
    const items = el.querySelectorAll('[data-reveal-item]');
    if (el.getAttribute('data-reveal') === 'stagger' && items.length) {
      animate(el, { opacity: 1, transform: 'translateY(0px)' }, { duration: 0.01 });
      animate(items, { opacity: [0, 1], transform: ['translateY(18px)', 'translateY(0px)'] }, { duration: 0.6, ease, delay: stagger(0.08) });
    } else {
      animate(el, { opacity: 1, transform: 'translateY(0px)' }, { duration: 0.7, ease });
    }
  }, { amount: 0.2 });
}
