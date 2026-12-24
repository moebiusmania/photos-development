import { describe, expect, test } from 'bun:test';
import { Clay } from '../src/engine/sculpt';

const extent = (values: ArrayLike<number>, axis: number) => {
  let max = -Infinity;
  for (let i = axis; i < values.length; i += 3) max = Math.max(max, values[i]!);
  return max;
};

describe('creta', () => {
  test('una palla resta una palla, chiusa e rivolta verso l’esterno', () => {
    const geometry = new Clay().ball([0, 0, 0], 1, '#ff0000').bake({ cell: 0.1, occlusion: 0 });
    const position = geometry.getAttribute('position').array;
    const normal = geometry.getAttribute('normal').array;
    for (let i = 0; i < position.length; i += 3) {
      expect(Math.hypot(position[i]!, position[i + 1]!, position[i + 2]!)).toBeCloseTo(1, 2);
      expect(position[i]! * normal[i]! + position[i + 1]! * normal[i + 1]! + position[i + 2]! * normal[i + 2]!).toBeGreaterThan(0.95);
    }
    // Superficie chiusa: ogni spigolo appartiene a due triangoli, uno per verso.
    const index = geometry.getIndex()!.array;
    const edges = new Map<string, number>();
    for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) {
      const [a, b] = [index[i + e]!, index[i + ((e + 1) % 3)]!];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
    }
    expect([...edges.values()].every((sum) => sum === 0)).toBe(true);
    // Verso dei triangoli concorde con le normali: il volume deve venire positivo.
    let volume = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => index[i + n]! * 3) as [number, number, number];
      const p = (v: number) => [position[v]!, position[v + 1]!, position[v + 2]!] as const;
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [p(a), p(b), p(c)];
      volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    }
    expect(volume).toBeCloseTo((4 / 3) * Math.PI, 0);
  });

  test('due pezzi vicini si fondono e la piega resta più scura', () => {
    const clay = new Clay().ball([-0.6, 0, 0], 0.7, '#ffffff', 0.3).ball([0.6, 0, 0], 0.7, '#ffffff', 0.3);
    expect(clay.distance(0, 0, 0)).toBeLessThan(0);
    const geometry = clay.bake({ cell: 0.08, occlusion: 1, reach: 0.4 });
    const position = geometry.getAttribute('position').array;
    const color = geometry.getAttribute('color').array;
    const average = (near: (x: number) => boolean) => {
      let [sum, n] = [0, 0];
      for (let i = 0; i < position.length; i += 3) if (near(Math.abs(position[i]!))) { sum += color[i]!; n++; }
      return sum / n;
    };
    expect(average((x) => x < 0.08)).toBeLessThan(average((x) => x > 1.1) - 0.05);
  });

  test('scavare toglie materiale', () => {
    const clay = new Clay().ball([0, 0, 0], 1, '#fff').scoop([0, 1, 0], 0.5);
    expect(clay.distance(0, 0.8, 0)).toBeGreaterThan(0);
    expect(extent(clay.bake({ cell: 0.1 }).getAttribute('position').array, 0)).toBeCloseTo(1, 1);
  });
});
