# Acchiappaluce

Interactive 3D mini lessons, in Italian, that show kids up to 10-12 years old how photography works without a computer: how a film camera catches light, how a photo is developed and printed in a darkroom, and how an instant photo develops itself.

**Live site:** https://moebiusmania.github.io/photos-development/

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

Requires [Bun](https://bun.sh).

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
  scenes/      one three.js scene per lesson, loaded only on its page
  lib/         stage (renderer, camera, labels), controls, lesson runner, village, film camera
  components/  film-strip menu, frames, Lumi the mascot
  pages/       home, lessons, album
```

- Each step in `src/data/lessons.ts` has an `id`. The matching scene receives it in `enter(stepId)` and calls `complete(stepId)` when the task succeeds.
- `src/lib/film-camera.ts` does not fake motion blur or depth of field. It adds up 64 renders spread over the shutter time and the lens surface, so both effects come out of the settings as they do on film.

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main`: it checks, tests, builds and pushes `dist/` to the `gh-pages` branch.

One-time setup, after the first run has created the branch: **Settings → Pages → Build and deployment → Deploy from a branch → `gh-pages` / `(root)`**.

If the repository is renamed, or moves to a custom domain, update `site` and `base` in `astro.config.mjs`.
