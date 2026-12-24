import { describe, expect, test } from 'bun:test';
import { APERTURES, FILMS, SHUTTERS, isFrozen, isTrail, stopsOff, verdict } from '../src/physics/exposure';

const pick = (shutter: number, aperture: number, film = 0) => ({
  shutter: SHUTTERS[shutter]!,
  aperture: APERTURES[aperture]!,
  film: FILMS[film]!,
});

describe('esposizione', () => {
  test('le coppie diagonali tempo/diaframma sono tutte equivalenti e corrette', () => {
    for (let i = 0; i < APERTURES.length; i++) {
      expect(Math.abs(stopsOff(pick(i, i)))).toBeLessThan(0.35);
      expect(verdict(stopsOff(pick(i, i)))).toBe('giusta');
    }
  });

  test('una tacca in più di tempo raddoppia due volte la luce (+2 stop)', () => {
    expect(stopsOff(pick(1, 0)) - stopsOff(pick(0, 0))).toBeCloseTo(2, 0);
  });

  test('chiudere il diaframma di una tacca toglie la stessa luce', () => {
    expect(stopsOff(pick(1, 1)) - stopsOff(pick(1, 0))).toBeCloseTo(-2, 0);
  });

  test('una pellicola più sensibile di una tacca compensa un diaframma più chiuso', () => {
    expect(verdict(stopsOff(pick(0, 1, 1)))).toBe('giusta');
    expect(verdict(stopsOff(pick(0, 1, 0)))).toBe('scura');
  });

  test('troppa luce brucia la foto', () => {
    expect(verdict(stopsOff(pick(4, 0)))).toBe('chiara');
  });

  test('tempi rapidi congelano la girandola, tempi lunghi lasciano la scia', () => {
    expect(isFrozen(SHUTTERS[0]!)).toBe(true);
    expect(isFrozen(SHUTTERS[4]!)).toBe(false);
    expect(isTrail(SHUTTERS[4]!)).toBe(true);
    expect(isTrail(SHUTTERS[0]!)).toBe(false);
  });
});
