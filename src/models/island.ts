import * as THREE from 'three';
import { painted, soft } from '../engine/materials';
import { Clay } from '../engine/sculpt';
import { reshape, turned } from './kit';

interface IslandOptions {
  flowers?: number;
  tufts?: number;
  seed?: number;
  /** Dove non far crescere niente. */
  clear?: (x: number, z: number) => boolean;
  grass?: string;
  earth?: string;
  blades?: string;
  petals?: string[];
}

let tuftGeometry: THREE.BufferGeometry | undefined;
let daisyGeometry: THREE.BufferGeometry | undefined;
const bakeTuft = () => {
  const tuft = new Clay();
  for (const [x, z, lean] of [[0, 0, 0], [0.06, 0.03, 0.09], [-0.06, 0.01, -0.09], [0.01, -0.05, 0.02]] as const) tuft.limb([x, -0.02, z], [x + lean, 0.24 - Math.abs(lean), z * 1.6], 0.034, 0.008, '#ffffff', 0.02);
  return tuft.bake({ cell: 0.034, occlusion: 0.7, reach: 0.08 });
};
const bakeDaisy = () => {
  const daisy = new Clay().ball([0, 0.2, 0], [0.036, 0.03, 0.036], '#ffc928', 0.01).limb([0, 0, 0], [0, 0.18, 0], 0.01, 0.01, '#4aa347', 0.01);
  for (let i = 0; i < 6; i++) daisy.ball([Math.cos((i / 6) * 6.283) * 0.062, 0.19, Math.sin((i / 6) * 6.283) * 0.062], [0.042, 0.016, 0.042], '#ffffff', 0.008);
  return daisy.bake({ cell: 0.02, occlusion: 0.3, reach: 0.03 });
};

/** Un isolotto d'erba con il bordo di terra e sabbia. La cima è a y = 0. */
export function createIsland(radius: number, { flowers = 60, tufts = 420, seed = 3, clear = () => false, grass: green = '#86cf62', earth: soil = '#d9a86c', blades = '#62bb52', petals = ['#ffffff', '#ffe1ec', '#ffffff', '#fff3c4'] }: IslandOptions = {}) {
  const group = new THREE.Group();
  const coast = (a: number) => 1 + 0.045 * Math.sin(a * 3 + seed) + 0.03 * Math.sin(a * 5 + seed * 2) + 0.015 * Math.sin(a * 11);
  const wobble = (geometry: THREE.BufferGeometry) => reshape(geometry, (p) => {
    const a = Math.atan2(p.z, p.x);
    const k = coast(a);
    p.x *= k; p.z *= k;
  });
  const grass = new THREE.Mesh(wobble(turned([[0, 0], [radius * 0.93, 0], [radius, -0.12], [radius * 0.985, -0.42], [radius * 0.9, -0.5]], 0.28, 96)), soft(green, { roughness: 1, grain: 0.34, grainScale: 1.6, glow: 0.12 }));
  const earth = new THREE.Mesh(wobble(turned([[radius * 0.95, -0.35], [radius * 0.97, -0.7], [radius * 0.9, -1.25], [radius * 0.98, -1.5], [radius * 1.12, -1.62], [0, -1.62]], 0.2, 96)), soft(soil, { roughness: 1, grain: 0.4, grainScale: 2.2 }));
  for (const part of [grass, earth]) { part.receiveShadow = true; part.castShadow = true; group.add(part); }

  let n = seed * 7919;
  const random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const spots = (count: number) => {
    const list: THREE.Vector3[] = [];
    for (let tries = 0; list.length < count && tries < count * 6; tries++) {
      const [a, r] = [random() * Math.PI * 2, Math.sqrt(random()) * radius * 0.9];
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      if (!clear(x, z)) list.push(new THREE.Vector3(x, 0, z));
    }
    return list;
  };
  const scatter = (geometry: THREE.BufferGeometry, material: THREE.Material, places: THREE.Vector3[], size: number, colors?: string[]) => {
    const many = new THREE.InstancedMesh(geometry, material, places.length);
    places.forEach((place, i) => {
      const s = size * (0.7 + random() * 0.6);
      many.setMatrixAt(i, new THREE.Matrix4().compose(place, new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 0.3, random() * 6, (random() - 0.5) * 0.3)), new THREE.Vector3(s, s, s)));
      if (colors) many.setColorAt(i, new THREE.Color(colors[i % colors.length]!));
    });
    many.receiveShadow = true;
    group.add(many);
  };
  scatter(tuftGeometry ??= bakeTuft(), painted({ roughness: 1, rim: 0.3, glow: 0.15 }), spots(tufts), 0.85, [blades]);
  if (flowers) scatter(daisyGeometry ??= bakeDaisy(), painted({ roughness: 0.8, glow: 0.2 }), spots(flowers), 1.05, petals);
  return group;
}
