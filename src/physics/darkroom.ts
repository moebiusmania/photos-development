/** Stampa in bianco e nero: quanto annerisce la carta. */
export interface PrintRecipe {
  /** Secondi di luce sotto l'ingranditore. */
  exposure: number;
  /** Secondi nel rivelatore. */
  develop: number;
}

export const IDEAL_EXPOSURE = 4;
export const IDEAL_DEVELOP = 60;

/** Contrasto della carta: gli stessi numeri sono usati nello shader di `print-material.ts`. */
export const PAPER_STRENGTH = 4;
export const PAPER_GAMMA = 1.5;

/** 1 = stampa perfetta, meno = slavata, più = troppo scura. */
export function printStrength({ exposure, develop }: PrintRecipe): number {
  return (exposure / IDEAL_EXPOSURE) * (develop / IDEAL_DEVELOP);
}

/**
 * Luce riflessa dalla carta (0 nero, 1 bianco) per un punto della scena luminoso `scene`.
 * Il negativo inverte: dove la scena era chiara è scuro e lascia passare poca luce.
 */
export function printTone(scene: number, recipe: PrintRecipe): number {
  const throughNegative = 1 - scene;
  return Math.exp(-PAPER_STRENGTH * throughNegative ** PAPER_GAMMA * printStrength(recipe));
}

export type PrintVerdict = 'chiara' | 'giusta' | 'scura';

export function printVerdict(recipe: PrintRecipe): PrintVerdict {
  const strength = printStrength(recipe);
  if (strength < 0.6) return 'chiara';
  if (strength > 1.7) return 'scura';
  return 'giusta';
}
