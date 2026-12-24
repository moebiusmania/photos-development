import { describe, expect, test } from 'bun:test';
import { LIGHTS, dyesThatRise, resultColour, temperatureLook } from '../src/physics/instant';

describe('pellicola istantanea', () => {
  test('ogni luce torna fuori dello stesso colore', () => {
    for (const light of LIGHTS) {
      const result = resultColour(dyesThatRise(light.rgb));
      expect(result.map((v) => Math.round(v))).toEqual(light.rgb);
    }
  });

  test('la luce rossa blocca solo il ciano', () => {
    expect(dyesThatRise([1, 0, 0])).toEqual({ yellow: true, magenta: true, cyan: false });
  });

  test('senza luce salgono tutti i coloranti e viene nero', () => {
    expect(dyesThatRise([0, 0, 0])).toEqual({ yellow: true, magenta: true, cyan: true });
  });

  test('freddo verso il verde, caldo verso il giallo-rosso', () => {
    const [cr, cg] = temperatureLook('freddo').tint;
    const [hr, , hb] = temperatureLook('caldo').tint;
    expect(cg).toBeGreaterThan(cr);
    expect(hr).toBeGreaterThan(hb);
    expect(temperatureLook('giusto').tint).toEqual([1, 1, 1]);
  });
});
