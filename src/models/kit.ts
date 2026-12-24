import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted, type SoftOptions } from '../engine/materials';
import type { Vec } from '../lib/stage';

/** Scatola con gli spigoli morbidi. Se la curva è minuscola basta un segmento: la differenza non si vede. */
export const roundBox = (w: number, h: number, d: number, r = 0.05, segments = r < 0.045 ? 1 : 3): THREE.BufferGeometry =>
  new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

/** Tornito, come una gamba di tavolo: punti [raggio, altezza] con gli spigoli smussati. */
export function turned(profile: readonly (readonly [number, number])[], round = 0.03, segments = 40): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [];
  profile.forEach(([x, y], i) => {
    const here = new THREE.Vector2(x, y);
    const before = profile[i - 1];
    const after = profile[i + 1];
    if (!before || !after) { points.push(here); return; }
    const back = new THREE.Vector2(...before).sub(here);
    const ahead = new THREE.Vector2(...after).sub(here);
    const r = Math.min(round, back.length() / 2.1, ahead.length() / 2.1);
    const [a, b] = [here.clone().add(back.setLength(r)), here.clone().add(ahead.setLength(r))];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      points.push(new THREE.Vector2().addScaledVector(a, (1 - t) ** 2).addScaledVector(here, 2 * t * (1 - t)).addScaledVector(b, t * t));
    }
  });
  // Il profilo si può scrivere in un verso o nell'altro: la faccia buona guarda sempre fuori.
  const area = points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]!; return sum + p.x * q.y - q.x * p.y; }, 0);
  return new THREE.LatheGeometry(area < 0 ? points.reverse() : points, segments);
}

/** Sposta ogni punto: serve a gonfiare, piegare e storcere. */
export function reshape(geometry: THREE.BufferGeometry, move: (p: THREE.Vector3) => void) {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    move(p.fromBufferAttribute(position, i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** Raccoglie tanti pezzetti colorati in un solo oggetto, così la scheda grafica fatica poco. */
export class Kit {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, position: Vec = [0, 0, 0], rotation: Vec = [0, 0, 0], scale: number | Vec = 1) {
    const part = (geometry.index ? geometry.toNonIndexed() : geometry.clone());
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    const size = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    part.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), size));
    const { r, g, b } = new THREE.Color(color);
    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(part);
    return this;
  }

  /** Scurisce o schiarisce i colori in base alla posizione. */
  build(options: SoftOptions & { shade?: (p: THREE.Vector3) => number } = {}) {
    const { shade, ...material } = options;
    const geometry = mergeGeometries(this.parts)!;
    if (shade) {
      const position = geometry.getAttribute('position');
      const color = geometry.getAttribute('color') as THREE.BufferAttribute;
      const p = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        const k = shade(p.fromBufferAttribute(position, i));
        color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
      }
    }
    const result = new THREE.Mesh(geometry, painted(material));
    result.castShadow = result.receiveShadow = true;
    return result;
  }
}
