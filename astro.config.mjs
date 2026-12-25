import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://naimy.netlify.app',
  // These were pages. Their text is on the home page now.
  redirects: { '/about': '/#about', '/contact': '/#contact' },
  vite: { plugins: [tailwindcss()] },
});
