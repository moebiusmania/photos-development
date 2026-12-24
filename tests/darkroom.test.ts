import { describe, expect, test } from 'bun:test';
import { IDEAL_DEVELOP, IDEAL_EXPOSURE, printTone, printVerdict } from '../src/physics/darkroom';

describe('stampa in camera oscura', () => {
  const ideal = { exposure: IDEAL_EXPOSURE, develop: IDEAL_DEVELOP };

  test('dove il negativo blocca la luce la carta resta bianca', () => {
    expect(printTone(1, ideal)).toBeCloseTo(1);
  });

  test('dove il negativo è trasparente la carta diventa quasi nera', () => {
    expect(printTone(0, ideal)).toBeLessThan(0.03);
  });

  test('la stampa rispetta l’ordine dei toni della scena', () => {
    const tones = [0, 0.25, 0.5, 0.75, 1].map((scene) => printTone(scene, ideal));
    expect([...tones].sort((a, b) => a - b)).toEqual(tones);
  });

  test('senza sviluppo il foglio è bianco anche se ha preso luce', () => {
    expect(printTone(0, { exposure: IDEAL_EXPOSURE, develop: 0 })).toBe(1);
  });

  test('senza luce il foglio è bianco anche se lo sviluppi', () => {
    expect(printTone(0, { exposure: 0, develop: IDEAL_DEVELOP })).toBe(1);
  });

  test('i neri appaiono prima dei grigi chiari', () => {
    const early = { exposure: IDEAL_EXPOSURE, develop: IDEAL_DEVELOP * 0.2 };
    expect(printTone(0, early)).toBeLessThan(0.6);
    expect(printTone(0.8, early)).toBeGreaterThan(0.9);
  });

  test('giudizio sulla stampa', () => {
    expect(printVerdict(ideal)).toBe('giusta');
    expect(printVerdict({ ...ideal, develop: IDEAL_DEVELOP * 0.3 })).toBe('chiara');
    expect(printVerdict({ ...ideal, exposure: IDEAL_EXPOSURE * 3 })).toBe('scura');
  });
});
