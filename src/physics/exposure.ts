/**
 * Esposizione. Le tacche di tempi, diaframmi e pellicole distano tutte circa 2 stop:
 * spostare un comando di una tacca si compensa sempre spostandone un altro di una tacca.
 */
export interface Shutter { label: string; seconds: number }
export interface Aperture { label: string; f: number }
export interface Film { label: string; iso: number; hint: string }

export const SHUTTERS: Shutter[] = [
  { label: '1/1000', seconds: 1 / 1000 },
  { label: '1/250', seconds: 1 / 250 },
  { label: '1/60', seconds: 1 / 60 },
  { label: '1/15', seconds: 1 / 15 },
  { label: '1/4', seconds: 1 / 4 },
];

export const APERTURES: Aperture[] = [
  { label: 'f/2.8', f: 2.8 },
  { label: 'f/5.6', f: 5.6 },
  { label: 'f/11', f: 11 },
  { label: 'f/22', f: 22 },
];

export const FILMS: Film[] = [
  { label: '100', iso: 100, hint: 'sole' },
  { label: '400', iso: 400, hint: 'nuvole' },
  { label: '1600', iso: 1600, hint: 'sera' },
];

export interface Settings { shutter: Shutter; aperture: Aperture; film: Film }
export type ExposureVerdict = 'scura' | 'giusta' | 'chiara';

/** Luminosità (EV a ISO 100) del porticciolo in un pomeriggio velato. */
export const SCENE_EV = 13;

/** Di quanti stop la foto è più chiara (+) o più scura (−) del giusto. */
export function stopsOff({ shutter, aperture, film }: Settings, sceneEv = SCENE_EV): number {
  const settingsEv = Math.log2(aperture.f ** 2 / shutter.seconds) - Math.log2(film.iso / 100);
  return sceneEv - settingsEv;
}

export function verdict(stops: number): ExposureVerdict {
  if (stops > 1) return 'chiara';
  if (stops < -1) return 'scura';
  return 'giusta';
}

/** Velocità della girandola nella scena. */
export const PINWHEEL_TURNS_PER_SECOND = 1.5;

/** Gradi percorsi dalla girandola mentre l'otturatore è aperto. */
export function sweepDegrees({ seconds }: Shutter): number {
  return seconds * PINWHEEL_TURNS_PER_SECOND * 360;
}

export const isFrozen = (shutter: Shutter) => sweepDegrees(shutter) < 5;
export const isTrail = (shutter: Shutter) => sweepDegrees(shutter) > 30;
