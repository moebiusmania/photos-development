import { describe, expect, test } from 'bun:test';
import { blurRadius, focusPower, landing } from '../src/physics/pinhole';

const BOX = 2.4;

describe('foro stenopeico', () => {
  test('un punto in alto finisce in basso (immagine capovolta)', () => {
    expect(landing({ source: 1, hole: 0, distance: 6, box: BOX })).toBeCloseTo(-0.4);
    expect(landing({ source: -1, hole: 0, distance: 6, box: BOX })).toBeCloseTo(0.4);
  });

  test('avvicinando il soggetto a metà distanza, l’immagine raddoppia', () => {
    const far = landing({ source: 1, hole: 0, distance: 6, box: BOX });
    const near = landing({ source: 1, hole: 0, distance: 3, box: BOX });
    expect(near / far).toBeCloseTo(2);
  });

  test('foro più grande, immagine più sfocata', () => {
    const small = blurRadius({ hole: 0.04, distance: 6, box: BOX });
    const large = blurRadius({ hole: 0.3, distance: 6, box: BOX });
    expect(large).toBeGreaterThan(small * 7);
  });

  test('lo sfocato coincide con la distanza tra i raggi ai bordi del foro', () => {
    const params = { distance: 5, box: BOX, power: 0.3 };
    const top = landing({ source: 0.7, hole: 0.2, ...params });
    const middle = landing({ source: 0.7, hole: 0, ...params });
    expect(blurRadius({ hole: 0.2, ...params })).toBeCloseTo(Math.abs(top - middle));
  });

  test('con la lente a fuoco, anche un foro grande è nitido', () => {
    const power = focusPower(5, BOX);
    expect(blurRadius({ hole: 0.3, distance: 5, box: BOX, power })).toBeCloseTo(0);
    expect(blurRadius({ hole: 0.3, distance: 3, box: BOX, power })).toBeGreaterThan(0.05);
  });
});
