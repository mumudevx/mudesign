// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Set this to the real domain once known; used for canonical and Open Graph URLs.
  site: 'https://example.com',
  vite: { plugins: [tailwindcss()] },
});
