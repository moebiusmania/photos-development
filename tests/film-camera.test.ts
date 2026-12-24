import { expect, test } from 'bun:test';
import { samplesFor } from '../src/lib/film-camera';

test('una foto ferma e nitida si espone in fretta, una mossa o sfocata con più istanti', () => {
  const still = samplesFor(1 / 1000, 0.24 / 16);
  expect(still).toBeLessThanOrEqual(32);
  expect(samplesFor(1 / 4, 0.24 / 16)).toBe(64);
  expect(samplesFor(1 / 1000, 0.24 / 2.8)).toBe(64);
  expect(samplesFor(1 / 4, 0.24 / 2.8, true)).toBe(32);
});
