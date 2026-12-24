// @ts-check
import { defineConfig } from 'astro/config';

// Il sito vive su https://<utente>.github.io/photos-development/
export default defineConfig({
  site: 'https://moebiusmania.github.io',
  base: '/photos-development',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  vite: {
    // three.js pesa ~700 kB da solo: è già isolato e caricato solo dove serve.
    build: { chunkSizeWarningLimit: 900 },
  },
});
