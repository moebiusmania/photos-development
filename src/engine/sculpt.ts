import * as THREE from 'three';

/**
 * Creta virtuale. Le forme si aggiungono una all'altra e si fondono come plastilina;
 * alla fine `bake` ricava una superficie unica, con le ombre delle pieghe già dipinte.
 */
export type Point = readonly [number, number, number];
type Distance = (x: number, y: number, z: number) => number;

interface Lump { distance: Distance; r: number; g: number; b: number; blend: number; min: THREE.Vector3; max: THREE.Vector3 }
interface Paint { distance: Distance; r: number; g: number; b: number; soft: number }

export interface BakeOptions {
  /** Lato dei cubetti: più è piccolo, più la forma è precisa. */
  cell: number;
  /** Quanto scuriscono le pieghe, da 0 a 1. */
  occlusion?: number;
  /** Raggio in cui si cercano le pieghe. */
  reach?: number;
  /** Altezza di un piano d'appoggio che fa ombra da sotto. */
  floor?: number;
}

const mixer = new THREE.Color();
const rgb = (color: THREE.ColorRepresentation) => { mixer.set(color); return { r: mixer.r, g: mixer.g, b: mixer.b }; };

/** Distanza da un ellissoide, approssimata ma liscia. */
const ellipsoid = (c: Point, radii: Point, turn?: Point): Distance => {
  const [cx, cy, cz] = c;
  const [rx, ry, rz] = radii;
  const m = turn && new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn))).transpose().elements;
  return (px, py, pz) => {
    let x = px - cx;
    let y = py - cy;
    let z = pz - cz;
    if (m) [x, y, z] = [m[0]! * x + m[3]! * y + m[6]! * z, m[1]! * x + m[4]! * y + m[7]! * z, m[2]! * x + m[5]! * y + m[8]! * z];
    const k0 = Math.hypot(x / rx, y / ry, z / rz);
    if (k0 < 1e-6) return -Math.min(rx, ry, rz);
    return (k0 * (k0 - 1)) / Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  };
};

/** Un salsicciotto da `a` a `b`, con due spessori diversi. */
const limb = (a: Point, b: Point, ra: number, rb: number): Distance => {
  const [ax, ay, az] = a;
  const [dx, dy, dz] = [b[0] - ax, b[1] - ay, b[2] - az];
  const length2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return (px, py, pz) => {
    const x = px - ax;
    const y = py - ay;
    const z = pz - az;
    const k = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / length2));
    return Math.hypot(x - dx * k, y - dy * k, z - dz * k) - (ra + (rb - ra) * k);
  };
};

const slab = (c: Point, half: Point, round: number): Distance => (px, py, pz) => {
  const x = Math.abs(px - c[0]) - half[0] + round;
  const y = Math.abs(py - c[1]) - half[1] + round;
  const z = Math.abs(pz - c[2]) - half[2] + round;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - round;
};

export class Clay {
  private readonly lumps: Lump[] = [];
  private readonly holes: { distance: Distance; blend: number }[] = [];
  private readonly paints: Paint[] = [];

  private add(distance: Distance, color: THREE.ColorRepresentation, blend: number, min: THREE.Vector3, max: THREE.Vector3) {
    this.lumps.push({ distance, ...rgb(color), blend, min, max });
    return this;
  }

  ball(c: Point, radius: number | Point, color: THREE.ColorRepresentation, blend = 0.08, turn?: Point) {
    const radii: Point = typeof radius === 'number' ? [radius, radius, radius] : radius;
    const reach = turn ? new THREE.Vector3().setScalar(Math.max(...radii)) : new THREE.Vector3(...radii);
    const centre = new THREE.Vector3(...c);
    return this.add(ellipsoid(c, radii, turn), color, blend, centre.clone().sub(reach), centre.clone().add(reach));
  }

  limb(a: Point, b: Point, ra: number, rb: number, color: THREE.ColorRepresentation, blend = 0.08) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    return this.add(limb(a, b, ra, rb), color, blend, from.clone().min(to).subScalar(Math.max(ra, rb)), from.max(to).addScalar(Math.max(ra, rb)));
  }

  /** Una curva morbida attraverso i punti: code, ciuffi, steli. */
  curl(points: Point[], from: number, to: number, color: THREE.ColorRepresentation, blend = 0.08, pieces = 10) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [curve.getPoint(i / pieces), curve.getPoint((i + 1) / pieces)];
      const radius = (k: number) => from + (to - from) * k;
      this.limb([a.x, a.y, a.z], [b.x, b.y, b.z], radius(i / pieces), radius((i + 1) / pieces), color, blend);
    }
    return this;
  }

  slab(c: Point, half: Point, round: number, color: THREE.ColorRepresentation, blend = 0.05) {
    const centre = new THREE.Vector3(...c);
    const reach = new THREE.Vector3(...half);
    return this.add(slab(c, half, round), color, blend, centre.clone().sub(reach), centre.clone().add(reach));
  }

  /** Toglie creta. */
  scoop(c: Point, radius: number | Point, blend = 0.05, turn?: Point) {
    this.holes.push({ distance: ellipsoid(c, typeof radius === 'number' ? [radius, radius, radius] : radius, turn), blend });
    return this;
  }

  /** Dipinge una zona senza cambiare la forma. */
  paint(c: Point, radius: number | Point, color: THREE.ColorRepresentation, soft = 0.04, turn?: Point) {
    this.paints.push({ distance: ellipsoid(c, typeof radius === 'number' ? [radius, radius, radius] : radius, turn), ...rgb(color), soft });
    return this;
  }

  /** Distanza dalla superficie: negativa dentro, positiva fuori. */
  readonly distance: Distance = (x, y, z) => {
    let d = 1e6;
    for (const lump of this.lumps) {
      const e = lump.distance(x, y, z);
      const h = Math.max(lump.blend - Math.abs(d - e), 0) / lump.blend;
      d = Math.min(d, e) - h * h * lump.blend * 0.25;
    }
    for (const hole of this.holes) {
      const e = -hole.distance(x, y, z);
      const h = Math.max(hole.blend - Math.abs(d - e), 0) / hole.blend;
      d = Math.max(d, e) + h * h * hole.blend * 0.25;
    }
    return d;
  };

  normal(x: number, y: number, z: number, out = new THREE.Vector3(), e = 0.004) {
    const d = this.distance;
    return out.set(d(x + e, y, z) - d(x - e, y, z), d(x, y + e, z) - d(x, y - e, z), d(x, y, z + e) - d(x, y, z - e)).normalize();
  }

  private colour(x: number, y: number, z: number, out: THREE.Color) {
    let d = 1e6;
    out.setRGB(1, 1, 1);
    for (const { distance, blend, r, g, b } of this.lumps) {
      const e = distance(x, y, z);
      const k = Math.min(1, Math.max(0, 0.5 + (d - e) / (blend * 1.1 + 1e-4)));
      out.r += (r - out.r) * k;
      out.g += (g - out.g) * k;
      out.b += (b - out.b) * k;
      d = Math.min(d, e);
    }
    for (const { distance, soft, r, g, b } of this.paints) {
      const t = Math.min(1, Math.max(0, 0.5 - distance(x, y, z) / (soft * 2)));
      const k = t * t * (3 - 2 * t);
      out.r += (r - out.r) * k;
      out.g += (g - out.g) * k;
      out.b += (b - out.b) * k;
    }
    return out;
  }

  /** Punti di una griglia spinti lungo z fino alla superficie: serve per stendere bocche e decorazioni. */
  drape(width: number, height: number, centre: Point, lift: number, segments = 32) {
    const geometry = new THREE.PlaneGeometry(width, height, segments, segments);
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normals = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const n = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + centre[0];
      const y = position.getY(i) + centre[1];
      let z = centre[2];
      for (let step = 0; step < 40; step++) {
        const d = this.distance(x, y, z);
        z -= d * 0.8;
        if (Math.abs(d) < 1e-4) break;
      }
      this.normal(x, y, z, n);
      position.setXYZ(i, x + n.x * lift, y + n.y * lift, z + n.z * lift);
      normals.setXYZ(i, n.x, n.y, n.z);
    }
    return geometry;
  }

  /** Superficie della creta, con il metodo delle «surface nets». */
  bake({ cell, occlusion = 0.75, reach = cell * 5, floor }: BakeOptions): THREE.BufferGeometry {
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = min.clone().negate();
    let widest = 0;
    for (const lump of this.lumps) { min.min(lump.min); max.max(lump.max); widest = Math.max(widest, lump.blend); }
    min.subScalar(cell * 2 + widest * 0.3);
    max.addScalar(cell * 2 + widest * 0.3);
    const [nx, ny, nz] = [max.x - min.x, max.y - min.y, max.z - min.z].map((size) => Math.ceil(size / cell) + 1) as [number, number, number];
    const values = new Float32Array(nx * ny * nz);
    const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    // Prima a blocchi: si misura per bene solo vicino alla superficie.
    const BLOCK = 5;
    const safe = BLOCK * cell * 1.75 + widest * 0.3;
    for (let k0 = 0; k0 < nz; k0 += BLOCK) for (let j0 = 0; j0 < ny; j0 += BLOCK) for (let i0 = 0; i0 < nx; i0 += BLOCK) {
      const mid = BLOCK / 2;
      const rough = this.distance(min.x + (i0 + mid) * cell, min.y + (j0 + mid) * cell, min.z + (k0 + mid) * cell);
      const far = Math.abs(rough) > safe;
      for (let k = k0; k < Math.min(nz, k0 + BLOCK); k++) for (let j = j0; j < Math.min(ny, j0 + BLOCK); j++) for (let i = i0; i < Math.min(nx, i0 + BLOCK); i++) {
        values[at(i, j, k)] = far ? rough : this.distance(min.x + i * cell, min.y + j * cell, min.z + k * cell);
      }
    }

    const vertexOf = new Int32Array(values.length).fill(-1);
    const points: number[] = [];
    const corner = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let inside = 0;
      for (let c = 0; c < 8; c++) {
        corner[c] = values[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]!;
        if (corner[c]! < 0) inside++;
      }
      if (inside === 0 || inside === 8) continue;
      let [sx, sy, sz, n] = [0, 0, 0, 0];
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
        if (a & bit) continue;
        const b = a | bit;
        if (corner[a]! < 0 === corner[b]! < 0) continue;
        const t = corner[a]! / (corner[a]! - corner[b]!);
        sx += (a & 1) + (bit === 1 ? t : 0);
        sy += ((a >> 1) & 1) + (bit === 2 ? t : 0);
        sz += (a >> 2) + (bit === 4 ? t : 0);
        n++;
      }
      vertexOf[at(i, j, k)] = points.length / 3;
      points.push(min.x + (i + sx / n) * cell, min.y + (j + sy / n) * cell, min.z + (k + sz / n) * cell);
    }

    const index: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (flip) index.push(a, c, b, a, d, c);
      else index.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const here = values[at(i, j, k)]! < 0;
      if (here !== values[at(i + 1, j, k)]! < 0) quad(vertexOf[at(i, j - 1, k - 1)]!, vertexOf[at(i, j, k - 1)]!, vertexOf[at(i, j, k)]!, vertexOf[at(i, j - 1, k)]!, !here);
      if (here !== values[at(i, j + 1, k)]! < 0) quad(vertexOf[at(i - 1, j, k - 1)]!, vertexOf[at(i - 1, j, k)]!, vertexOf[at(i, j, k)]!, vertexOf[at(i, j, k - 1)]!, !here);
      if (here !== values[at(i, j, k + 1)]! < 0) quad(vertexOf[at(i - 1, j - 1, k)]!, vertexOf[at(i, j - 1, k)]!, vertexOf[at(i, j, k)]!, vertexOf[at(i - 1, j, k)]!, !here);
    }

    const count = points.length / 3;
    const position = new Float32Array(points);
    const normal = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const n = new THREE.Vector3();
    const c = new THREE.Color();
    for (let v = 0; v < count; v++) {
      let [x, y, z] = [position[v * 3]!, position[v * 3 + 1]!, position[v * 3 + 2]!];
      for (let step = 0; step < 2; step++) {
        this.normal(x, y, z, n);
        const d = THREE.MathUtils.clamp(this.distance(x, y, z), -cell, cell);
        x -= n.x * d; y -= n.y * d; z -= n.z * d;
      }
      this.normal(x, y, z, n, cell * 0.35);
      let shade = 0;
      for (let s = 1; s <= 4; s++) {
        const h = (reach * s) / 4;
        let d = this.distance(x + n.x * h, y + n.y * h, z + n.z * h);
        if (floor !== undefined) d = Math.min(d, y + n.y * h - floor);
        shade += Math.max(0, h - d) / h / 4;
      }
      const open = 1 - occlusion * Math.min(1, shade);
      this.colour(x, y, z, c);
      position.set([x, y, z], v * 3);
      normal.set([n.x, n.y, n.z], v * 3);
      // Nelle pieghe la luce rimbalza e prende il colore dell'oggetto: più scuro, ma mai grigio.
      color.set([c.r * open ** (1.25 - 0.55 * c.r), c.g * open ** (1.25 - 0.55 * c.g), c.b * open ** (1.25 - 0.55 * c.b)], v * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setIndex(index);
    return geometry;
  }
}
