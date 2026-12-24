/**
 * Pellicola istantanea a colori. Ogni strato fa la guardia a una luce:
 * se la vede, trattiene il suo colorante; se non la vede, lo lascia salire.
 */
export type Rgb = [number, number, number];
export interface Dyes { yellow: boolean; magenta: boolean; cyan: boolean }

export const LIGHTS: { id: string; label: string; rgb: Rgb }[] = [
  { id: 'rossa', label: 'Luce rossa', rgb: [1, 0, 0] },
  { id: 'verde', label: 'Luce verde', rgb: [0, 1, 0] },
  { id: 'blu', label: 'Luce blu', rgb: [0, 0, 1] },
  { id: 'gialla', label: 'Luce gialla', rgb: [1, 1, 0] },
  { id: 'bianca', label: 'Luce bianca', rgb: [1, 1, 1] },
  { id: 'nessuna', label: 'Niente luce', rgb: [0, 0, 0] },
];

export function dyesThatRise([r, g, b]: Rgb): Dyes {
  return { yellow: b < 0.5, magenta: g < 0.5, cyan: r < 0.5 };
}

/** Ogni colorante toglie una luce al bianco del foglio. */
export function resultColour({ yellow, magenta, cyan }: Dyes): Rgb {
  return [cyan ? 0 : 1, magenta ? 0 : 1, yellow ? 0 : 1];
}

export type Temperature = 'freddo' | 'giusto' | 'caldo';
export interface TemperatureLook { degrees: number; tint: Rgb; contrast: number; lift: number }

/** Fonte: supporto Polaroid. Sotto i 13 °C verde e slavata, sopra i 28 °C giallo-rossa. */
export function temperatureLook(temperature: Temperature): TemperatureLook {
  switch (temperature) {
    case 'freddo': return { degrees: 5, tint: [0.84, 1, 0.9], contrast: 0.6, lift: 0.14 };
    case 'giusto': return { degrees: 20, tint: [1, 1, 1], contrast: 1, lift: 0 };
    case 'caldo': return { degrees: 35, tint: [1.05, 0.88, 0.62], contrast: 0.95, lift: 0.02 };
  }
}
