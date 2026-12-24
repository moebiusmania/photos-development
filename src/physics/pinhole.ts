/**
 * Ottica del foro stenopeico (e della lente sottile).
 * Il foro sta nell'origine, il soggetto a `distance` davanti, lo schermo a `box` dietro.
 */
export interface Optics {
  /** Distanza del soggetto dal foro. */
  distance: number;
  /** Profondità della scatola: distanza dal foro allo schermo. */
  box: number;
  /** Potere della lente (1 / lunghezza focale). 0 = nessuna lente. */
  power?: number;
}

/** Altezza a cui arriva sullo schermo un raggio partito da `source` e passato dal punto `hole` del foro. */
export function landing({ source, hole, distance, box, power = 0 }: Optics & { source: number; hole: number }): number {
  const slope = (hole - source) / distance;
  const bent = slope - hole * power;
  return hole + bent * box;
}

/** Raggio della macchiolina che un singolo punto del soggetto lascia sullo schermo. */
export function blurRadius({ hole, distance, box, power = 0 }: Optics & { hole: number }): number {
  return hole * Math.abs(1 + box / distance - box * power);
}

/** Potere della lente che mette a fuoco un soggetto a `distance`. */
export function focusPower(distance: number, box: number): number {
  return 1 / distance + 1 / box;
}
