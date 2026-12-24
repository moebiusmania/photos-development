// @ts-check
import { defineConfig } from 'astro/config';

/** Il tavolo di posa dei modelli 3D esiste solo mentre si sviluppa. */
const atelier = {
  name: 'atelier',
  hooks: {
    /** @type {import('astro').AstroIntegration['hooks']['astro:config:setup']} */
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command === 'dev') injectRoute({ pattern: '/atelier', entrypoint: './src/dev/atelier.astro' });
    },
  },
};

// Il sito vive su https://<utente>.github.io/photos-development/
export default defineConfig({
  site: 'https://moebiusmania.github.io',
  base: '/photos-development',
  trailingSlash: 'always',
  integrations: [atelier],
  devToolbar: { enabled: false },
  vite: {
    // three.js pesa ~700 kB da solo: è già isolato e caricato solo dove serve.
    build: { chunkSizeWarningLimit: 900 },
  },
});
