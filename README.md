# Acchiappaluce

Interactive 3D mini lessons, in Italian, that show kids up to 10-12 years old how photography works without a computer: how a film camera catches light, how a photo is developed and printed in a darkroom, and how an instant photo develops itself.

**Live site:** https://moebiusmania.github.io/photos-development/

The home page is a black and white archipelago with one island per lesson. Fotino, a little ray of light, flies from island to island and brings the colours back. An island stays in colour once its lesson is finished.

## The lessons

| | Lesson | What you do |
|---|---|---|
| 1 | La scatola che disegna | Shrink the hole of a camera obscura, move the subject, add a lens and focus it |
| 2 | Smontiamo la macchina | Take a reflex camera apart, follow the light to the viewfinder, watch a shot in slow motion |
| 3 | Fermare il tempo | Take real (simulated) photos with shutter, aperture, film speed and a light meter |
| 4 | I cristalli che ricordano | Draw with light on silver crystals, develop, fix, print the negative |
| 5 | La stanza rossa | Find the tank in the dark, expose, develop, fix and hang your own print |
| 6 | La foto istantanea | Open the film sandwich, burst the reagent pod, wake the three colour guardians |

Every lesson has five steps with one hands-on task each, two curiosities and an experiment to try at home. The photo taken in lesson 3 is the one printed in lesson 5 and developed in lesson 6. An album, a quiz and a printable diploma close the course.

Progress, photos and the name on the diploma stay in the browser's local storage. The site makes no third-party requests: fonts are self-hosted and sounds are synthesised.

## Development

Requires [Bun](https://bun.sh) 1.5.

```sh
bun install
bun run dev      # http://localhost:4321/photos-development/
bun test         # physics models, saved progress, lesson content
bun run check    # TypeScript and Astro diagnostics
bun run build    # static site in dist/
```

## How it is organised

```
src/
  data/        lesson texts and quiz questions (start here to edit content)
  physics/     pure, tested models: pinhole optics, exposure, paper darkening, instant dyes
  engine/      how things look: clay sculpting, soft materials and fur, sky light, final colour print
  models/      what you see: Fotino, the cat, the harbour, the islands, the instant camera
  scenes/      one three.js scene per lesson, loaded only on its page
  lib/         stage (renderer, camera, labels), home world, controls, lesson runner, film camera
  components/  film-strip menu, frames, Fotino portraits
  pages/       home, lessons, album
  dev/         posing table for the models, only in development
```

- Each step in `src/data/lessons.ts` has an `id`. The matching scene receives it in `enter(stepId)` and calls `complete(stepId)` when the task succeeds.
- There are no model files to download. Characters are sculpted in code from soft shapes that melt into each other (`src/engine/sculpt.ts`), then turned into meshes when the page loads.
- `src/engine/look.ts` finishes every picture: contact shadows, glow, background blur, colours. It lowers the quality by itself on slow devices. Add `?resa=0`, `1` or `2` to a page address to lock a level.
- `src/lib/film-camera.ts` does not fake motion blur or depth of field. It adds up to 64 renders spread over the shutter time and the lens surface, so both effects come out of the settings as they do on film.
- `bun run dev` also serves `/atelier/`, where a single model can be posed and photographed, for example `/atelier/?modello=fotino&umore=joy&trasparente` or `/atelier/?modello=stanza-rossa&vicino`. The pictures in `src/assets/fotogrammi` and `src/assets/fotino` were made there.

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main`: it checks, tests and builds the site, then deploys it straight to GitHub Pages. No branch holds the built files.

One-time setup: **Settings → Pages → Build and deployment → Source → GitHub Actions**.

If the repository is renamed, or moves to a custom domain, update `site` and `base` in `astro.config.mjs`.
