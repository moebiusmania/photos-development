import * as THREE from 'three';
import { painted, soft } from '../engine/materials';
import { Clay } from '../engine/sculpt';
import type { Stage } from '../lib/stage';
import { PINWHEEL_TURNS_PER_SECOND } from '../physics/exposure';
import { createCat } from './cat';
import { Kit, reshape, roundBox, turned } from './kit';

const INK = '#3a2147';
const CREAM = '#fff4e0';
const RED = '#e8402f';
const YELLOW = '#ffd42a';
const BLUE = '#2f86e6';

/** Un faro a strisce, panciuto. Alto 2.2, con la base in y = 0. La bandierina è a destra (+x). */
export function createLighthouse() {
  const kit = new Kit();
  // Il fianco è curvo: largo alla base, stretto sotto il terrazzino.
  const side = (y: number) => 0.27 + 0.2 * (1 - y / 1.62) ** 1.7;
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const [a, b] = [(i / bands) * 1.62, ((i + 1) / bands) * 1.62];
    const profile: [number, number][] = [[side(a) - 0.05, a], [side(a) + 0.012, a]];
    for (let k = 1; k < 5; k++) profile.push([side(a + ((b - a) * k) / 5) + 0.016, a + ((b - a) * k) / 5]);
    profile.push([side(b) + 0.012, b], [side(b) - 0.05, b]);
    kit.add(turned(profile, 0.02, 48), i % 2 ? CREAM : RED);
  }
  kit.add(turned([[0, -0.06], [0.56, -0.06], [0.54, 0.05], [0.44, 0.07], [0, 0.07]], 0.03, 48), '#cfc2b4');
  kit.add(turned([[0.2, 1.58], [0.3, 1.6], [0.4, 1.68], [0.4, 1.73], [0, 1.73]], 0.02, 48), INK);
  kit.add(new THREE.TorusGeometry(0.375, 0.014, 8, 48), CREAM, [0, 1.87, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    kit.add(new THREE.CylinderGeometry(0.01, 0.01, 0.15, 6), CREAM, [Math.cos(a) * 0.375, 1.8, Math.sin(a) * 0.375]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    kit.add(new THREE.CylinderGeometry(0.012, 0.012, 0.27, 6), INK, [Math.cos(a) * 0.215, 1.86, Math.sin(a) * 0.215]);
  }
  kit.add(turned([[0.29, 1.98], [0.3, 2.02], [0.24, 2.09], [0.13, 2.2], [0.045, 2.25], [0, 2.26]], 0.03, 48), RED);
  kit.add(turned([[0, 1.97], [0.28, 1.97], [0.29, 2.0]], 0.01, 40), '#b32a20');
  kit.add(new THREE.SphereGeometry(0.05, 18, 12), YELLOW, [0, 2.29, 0]);
  // Porta ad arco e finestrelle.
  const arch = (w: number, h: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h - w / 2); shape.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 14 });
  };
  for (const turn of [0, -Math.PI / 2]) {
    const out = (r: number): [number, number, number] => [Math.sin(turn) * r, 0, Math.cos(turn) * r];
    const [dx, , dz] = out(0.42);
    kit.add(arch(0.24, 0.4), CREAM, [dx, 0.05, dz], [-0.12, turn, 0]);
    const [ex, , ez] = out(0.45);
    kit.add(arch(0.16, 0.34), '#7a4a2a', [ex, 0.05, ez], [-0.12, turn, 0]);
    for (const y of [0.72, 1.2]) {
      const [wx, , wz] = out(side(y) - 0.03);
      kit.add(arch(0.13, 0.19), INK, [wx, y, wz], [-0.1, turn, 0]);
    }
  }
  kit.add(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 8), INK, [0.36, 1.98, 0]);
  const group = new THREE.Group();
  group.add(kit.build({ roughness: 0.55, grain: 0.05, grainScale: 9 }));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 20), new THREE.MeshStandardMaterial({ color: '#ffd75a', emissive: '#ffb21a', emissiveIntensity: 1.5, roughness: 0.3 }));
  bulb.position.y = 1.86;
  bulb.scale.y = 0.9;
  // La bandierina sventola di suo: è già ondulata.
  const flag = new THREE.Mesh(
    reshape(new THREE.PlaneGeometry(0.36, 0.2, 14, 4), (p) => { p.z = Math.sin((p.x + 0.18) * 13) * 0.03; p.y *= 1 - (p.x + 0.18) * 0.5; }),
    soft(YELLOW, { side: THREE.DoubleSide }),
  );
  flag.position.set(0.55, 2.13, 0);
  flag.castShadow = true;
  group.add(bulb, flag);
  return group;
}

/** Uno scoglio liscio su cui appoggiare le cose. */
export function createRock(width: number, height: number, seed = 1, color = '#b8a596') {
  const clay = new Clay();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const r = i ? width * 0.36 : 0;
    const size = width * (i ? 0.26 + 0.1 * Math.sin(seed * 7 + i * 3) : 0.46);
    clay.ball([Math.cos(a) * r, height * (i ? -0.12 : 0), Math.sin(a) * r], [size, height * (i ? 0.62 : 1), size], i % 2 ? color : '#c7b5a4', width * 0.12);
  }
  const rock = new THREE.Mesh(clay.bake({ cell: width / 26, occlusion: 0.6, reach: width / 7 }), painted({ roughness: 0.9, grain: 0.3, grainScale: 9 / width }));
  rock.castShadow = rock.receiveShadow = true;
  return rock;
}

/** Una nuvola di panna. */
export function createCloud(seed = 0) {
  const puffs = [[-1.5, 0, 0, 0.72], [-0.7, 0.42, 0.1, 0.95], [0.35, 0.62, -0.05, 1.12], [1.25, 0.25, 0.1, 0.85], [2, -0.05, 0, 0.55], [-0.2, 0, 0.45, 0.85], [0.8, 0.02, 0.45, 0.8]] as const;
  const whole = new Clay();
  for (const [x, y, z, r] of puffs) whole.ball([x + Math.sin(seed * 3 + x) * 0.2, y + Math.cos(seed * 5 + x) * 0.12, z], [r, r * 0.92, r], '#ffffff', 0.35);
  // Il fondo piatto.
  whole.scoop([0.2, -21.05, 0], 20.4, 0.35);
  const cloud = new THREE.Mesh(whole.bake({ cell: 0.13, occlusion: 0.35, reach: 0.7 }), painted({ roughness: 1, glow: 0.5, rim: 0.4 }));
  return cloud;
}

function createHouse(color: string, width: number, height: number, roof: string, seed: number) {
  const kit = new Kit();
  const depth = 1.6;
  const lean = Math.sin(seed * 5.3) * 0.1;
  const swell = (p: THREE.Vector3) => {
    const k = p.y / height;
    const s = 1 + 0.045 * Math.sin(k * Math.PI) + 0.05 * k;
    p.x = p.x * s + lean * k * k * height * 0.3;
    p.z *= 1 + 0.03 * Math.sin(k * Math.PI);
  };
  const box = roundBox(width, height, depth, 0.09, 4);
  box.translate(0, height / 2, 0);
  kit.add(reshape(box, swell), color);
  const slant = lean * height * 0.3;
  // Tetto a sella, un po' insellato, con le file di tegole.
  const half = width / 2 + 0.2;
  const rise = 0.5 + width * 0.16;
  const saddle = (x: number) => rise * (1 - Math.abs(x) / half) ** 1.18;
  const outline = new THREE.Shape();
  outline.moveTo(-half, -0.08);
  for (let i = 0; i <= 16; i++) { const x = -half + (i / 16) * 2 * half; outline.lineTo(x, saddle(x) + 0.05); }
  outline.lineTo(half, -0.08);
  outline.closePath();
  const gable = new THREE.ExtrudeGeometry(outline, { depth: depth + 0.18, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 });
  kit.add(gable, roof, [slant, height, -depth / 2 - 0.09]);
  for (let row = 0; row < 5; row++) for (const side of [-1, 1]) {
    const x = side * half * (0.12 + row * 0.205);
    kit.add(new THREE.CapsuleGeometry(0.05, depth + 0.16, 4, 10), new THREE.Color(roof).multiplyScalar(row % 2 ? 1.12 : 0.93), [x + slant, height + saddle(x) + 0.05, 0], [Math.PI / 2, 0, 0]);
  }
  if (seed % 2) {
    kit.add(roundBox(0.24, 0.62, 0.24, 0.04), '#d98a62', [slant + width * 0.24, height + rise * 0.75, -0.2]);
    kit.add(roundBox(0.32, 0.1, 0.32, 0.04), '#b56a48', [slant + width * 0.24, height + rise * 0.75 + 0.33, -0.2]);
  }
  const shutter = ['#2f8f6b', '#3f78c9', '#c9573f'][seed % 3]!;
  const columns = Math.max(1, Math.round(width / 0.85));
  const front = depth / 2;
  const shift = (y: number) => lean * (y / height) ** 2 * height * 0.3;
  for (let y = 1.42; y < height - 0.3; y += 0.86) for (let i = 0; i < columns; i++) {
    const x = (i - (columns - 1) / 2) * (width / columns) + shift(y);
    kit.add(roundBox(0.34, 0.5, 0.08, 0.03), CREAM, [x, y, front + 0.03]);
    kit.add(roundBox(0.24, 0.4, 0.06, 0.02), (i + seed + Math.round(y)) % 3 ? '#3f6f9e' : '#ffd978', [x, y, front + 0.055]);
    kit.add(roundBox(0.028, 0.4, 0.05, 0.01), CREAM, [x, y, front + 0.07]);
    kit.add(roundBox(0.24, 0.026, 0.05, 0.01), CREAM, [x, y + 0.03, front + 0.07]);
    for (const side of [-1, 1]) {
      kit.add(roundBox(0.15, 0.5, 0.05, 0.02), shutter, [x + side * 0.245, y, front + 0.06], [0, side * -0.22, 0]);
      for (const dy of [-0.13, 0, 0.13]) kit.add(roundBox(0.11, 0.035, 0.03, 0.012), new THREE.Color(shutter).multiplyScalar(0.72), [x + side * 0.245, y + dy, front + 0.088], [0, side * -0.22, 0]);
    }
    if ((i + seed + Math.floor(y)) % 2) {
      kit.add(roundBox(0.38, 0.1, 0.14, 0.03), '#b56a48', [x, y - 0.3, front + 0.12]);
      ['#ff5f7e', '#ffd23f', '#ff8a3d'].forEach((petal, n) => kit.add(new THREE.SphereGeometry(0.065, 10, 8), petal, [x - 0.12 + n * 0.12, y - 0.21, front + 0.13]));
    }
  }
  kit.add(roundBox(0.56, 0.95, 0.1, 0.05), CREAM, [0, 0.45, front]);
  kit.add(roundBox(0.42, 0.85, 0.12, 0.05), shutter, [0, 0.42, front + 0.02]);
  kit.add(new THREE.SphereGeometry(0.032, 10, 8), YELLOW, [0.13, 0.42, front + 0.1]);
  // Tenda a righe sopra la porta.
  for (let i = 0; i < 6; i++) kit.add(new THREE.CapsuleGeometry(0.065, 0.36, 3, 8), i % 2 ? CREAM : RED, [(i - 2.5) * 0.125, 1, front + 0.2], [1.05, 0, 0]);
  return kit.build({ roughness: 0.8, grain: 0.12, grainScale: 5, shade: (p) => 0.72 + 0.28 * THREE.MathUtils.smoothstep(p.y, -0.1, 1.1) });
}

function createBoat(color: string) {
  const group = new THREE.Group();
  const shape = new Clay()
    .ball([0.05, 0.1, 0], [1.05, 0.42, 0.46], color, 0.1)
    .ball([0.85, 0.3, 0], [0.32, 0.22, 0.16], color, 0.2)
    .paint([0, 0.36, 0], [2, 0.07, 1], CREAM, 0.02)
    .scoop([-0.02, 0.62, 0], [0.88, 0.42, 0.34], 0.06)
    .paint([-0.02, 0.6, 0], [0.86, 0.42, 0.33], '#c98d55', 0.02);
  const hull = new THREE.Mesh(shape.bake({ cell: 0.06, occlusion: 0.8, reach: 0.25 }), painted({ roughness: 0.4 }));
  hull.castShadow = true;
  const kit = new Kit()
    .add(new THREE.CylinderGeometry(0.03, 0.04, 2.1, 10), '#9a6236', [0.05, 1.2, 0])
    .add(new THREE.CylinderGeometry(0.022, 0.022, 1.15, 8), '#9a6236', [-0.5, 0.62, 0], [0, 0, Math.PI / 2 - 0.05])
    .add(new THREE.SphereGeometry(0.055, 12, 8), YELLOW, [0.05, 2.28, 0]);
  group.add(hull, kit.build());
  // Vele gonfie di vento.
  const sail = (width: number, height: number, tint: string) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 12, 12);
    reshape(geometry, (p) => {
      const [u, v] = [p.x + 0.5, p.y + 0.5];
      p.set(u * (1 - v * 0.96) * width, v * height, Math.sin(u * Math.PI * (1 - v * 0.5)) * 0.24 * (1 - v * 0.6));
    });
    const result = new THREE.Mesh(geometry, soft(tint, { side: THREE.DoubleSide, glow: 0.18 }));
    result.castShadow = true;
    return result;
  };
  const main = sail(-1, 1.55, CREAM);
  main.position.set(0.02, 0.7, 0);
  const jib = sail(0.78, 1.3, color);
  jib.position.set(0.1, 0.62, 0);
  group.add(main, jib);
  return group;
}

/** Girandola di carta: il perno guarda verso +z. */
export function createPinwheel() {
  const group = new THREE.Group();
  const wheel = new THREE.Group();
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.bezierCurveTo(-0.1, 0.35, 0.06, 0.74, 0.5, 0.74);
  blade.bezierCurveTo(0.56, 0.42, 0.38, 0.1, 0, 0);
  const geometry = new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 16 });
  // Ogni pala si arriccia in avanti, come la carta piegata.
  reshape(geometry, (p) => { p.z += 0.42 * Math.max(0, p.x) ** 1.4 - 0.05 * p.y; });
  const kit = new Kit();
  [RED, YELLOW, BLUE, CREAM, RED, YELLOW, BLUE, CREAM].forEach((color, i) => kit.add(geometry, color, [0, 0, i % 2 ? 0 : 0.02], [0, 0, (i / 8) * Math.PI * 2]));
  const vanes = kit.build({ roughness: 0.6, side: THREE.DoubleSide, glow: 0.12 });
  wheel.add(vanes);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 18), soft('#ff7a2e', { roughness: 0.2 }));
  pin.position.z = 0.13;
  pin.scale.z = 0.7;
  wheel.add(pin);
  wheel.position.set(0, 0, 0.1);
  const stick = new Kit();
  for (let i = 0; i < 16; i++) stick.add(new THREE.CylinderGeometry(0.043, 0.043, 0.2, 14), i % 2 ? RED : CREAM, [0, -0.1 - i * 0.2, 0]);
  group.add(wheel, stick.build({ roughness: 0.4 }));
  return { group, wheel };
}

export function createBalloon() {
  const kit = new Kit();
  const gores = 12;
  for (let i = 0; i < gores; i++) {
    const start = (i / gores) * Math.PI * 2;
    const slice = new THREE.SphereGeometry(1.2, 8, 28, start, (Math.PI * 2) / gores, 0, 2.72);
    // Ogni spicchio è gonfio nel mezzo; in basso il pallone si stringe a goccia.
    reshape(slice, (p) => {
      const a = Math.atan2(p.z, -p.x);
      const puff = 1 + 0.055 * Math.abs(Math.sin((a * gores) / 2));
      const k = Math.max(0, -p.y / 1.2);
      const pinch = 1 - 0.12 * k * k;
      p.x *= puff * pinch; p.z *= puff * pinch;
      p.y = p.y < 0 ? p.y * 1.32 : p.y;
    });
    kit.add(slice, [RED, CREAM, YELLOW][i % 3]!);
  }
  kit.add(turned([[0.3, -1.55], [0.42, -1.44], [0.46, -1.36]], 0.03, 32), INK);
  kit.add(roundBox(0.5, 0.4, 0.5, 0.1), '#b0743f', [0, -2.35, 0]);
  kit.add(new THREE.TorusGeometry(0.27, 0.045, 8, 28), '#d79a5e', [0, -2.14, 0], [Math.PI / 2, 0, 0]);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) kit.add(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 5), INK, [x * 0.24, -1.84, z * 0.24], [z * 0.1, 0, -x * 0.1]);
  return kit.build({ roughness: 0.5, glow: 0.12, side: THREE.DoubleSide });
}

export function createSky(top = '#3aa3ee', middle = '#a8dcf6', bottom = '#ffe7c2', sun: [number, number, number] = [-0.5, 0.55, -0.7]) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { top: { value: new THREE.Color(top) }, middle: { value: new THREE.Color(middle) }, bottom: { value: new THREE.Color(bottom) }, sun: { value: new THREE.Vector3(...sun).normalize() } },
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 middle; uniform vec3 bottom; uniform vec3 sun; varying vec3 vPos;
      void main(){
        vec3 d = normalize(vPos);
        vec3 c = mix(bottom, middle, smoothstep(-0.02, 0.2, d.y)); c = mix(c, top, smoothstep(0.12, 0.62, d.y));
        c += vec3(1.0, 0.8, 0.5) * 0.35 * pow(max(0.0, dot(d, sun)), 14.0);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), material);
}

/** Alberelli tondi e cipressi. */
export function createTrees(spots: [number, number, number, number][]) {
  const round = new Clay().ball([0, 1, 0], [0.62, 0.6, 0.62], '#5cb85f', 0.1).ball([0.32, 0.78, 0.2], 0.36, '#4aa855', 0.16).ball([-0.32, 0.8, 0.14], 0.38, '#6cc665', 0.16).ball([0.02, 1.4, 0], 0.36, '#7ad070', 0.16).limb([0, 0, 0], [0, 0.6, 0], 0.09, 0.07, '#8a5a35', 0.03);
  const tall = new Clay().ball([0, 0.75, 0], [0.32, 0.6, 0.32], '#2f8a5c', 0.1).ball([0, 1.35, 0], [0.24, 0.62, 0.24], '#3a9b66', 0.2).limb([0, 0, 0], [0, 0.4, 0], 0.07, 0.06, '#7a4e30', 0.03);
  const group = new THREE.Group();
  [round, tall].forEach((clay, kind) => {
    const mine = spots.filter((_, i) => i % 2 === kind);
    const trees = new THREE.InstancedMesh(clay.bake({ cell: 0.085, occlusion: 0.8, reach: 0.3 }), painted({ roughness: 0.95, grain: 0.5, grainScale: 9 }), mine.length);
    mine.forEach(([x, y, z, s], i) => trees.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 2, 0)), new THREE.Vector3(s, s, s))));
    trees.castShadow = true;
    trees.receiveShadow = true;
    group.add(trees);
  });
  return group;
}

/** Il mare: onde piccole disegnate nelle normali, e una schiuma leggera. */
export function createSea(color = '#1fa7bf', width = 160, depth = 80, waves = 1) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0 });
  const clock = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = position.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSea; uniform float clock;
        float swell(vec2 p){ p *= ${waves.toFixed(3)}; return sin(p.x * 1.3 + p.y * 2.2 + clock * 1.1) + sin(p.x * -1.9 + p.y * 3.1 - clock * 0.8) + 0.6 * sin(p.x * 3.7 + p.y * 5.0 + clock * 1.7 + sin(p.x)) + 0.5 * sin(p.x * 0.31 - p.y * 0.23 + clock * 0.3); }`)
      .replace('#include <normal_fragment_maps>', `
        vec2 e = vec2(${(0.05 / waves).toFixed(3)}, 0.0); float here = swell(vSea);
        vec3 tilt = vec3(here - swell(vSea + e.xy), 0.0, swell(vSea + e.yx) - here) * 0.75 * smoothstep(75.0, 14.0, length(vViewPosition));
        normal = normalize(normal + (viewMatrix * vec4(tilt, 0.0)).xyz);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float crest = swell(vSea);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.88, diffuseColor.rgb * 1.12 + vec3(0.02, 0.06, 0.05), mix(0.5, smoothstep(-1.4, 1.8, crest), smoothstep(90.0, 20.0, length(vViewPosition))));
        float near = smoothstep(40.0, 8.0, length(vViewPosition));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 1.0, 0.98), 0.4 * near * smoothstep(2.2, 2.6, crest));`);
  };
  material.customProgramCacheKey = () => `mare ${waves}`;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  sea.rotation.x = -Math.PI / 2;
  sea.receiveShadow = true;
  return { sea, clock };
}

/** La luce del porticciolo: un pomeriggio caldo. */
export function lightVillage(stage: Stage) {
  const sun = stage.atmosphere({
    sky: { top: '#8fd0ff', middle: '#ffe9cf', bottom: '#d9b98c', boxes: [{ from: [-0.6, 0.7, 0.6], size: 0.4, color: '#fff0d0', power: 3 }] },
    ambient: 0.72,
    key: { from: [-9, 13, 9], color: '#ffe3b3', power: 3.1, soft: 4 },
    back: { from: [8, 5, -10], color: '#bfe0ff', power: 0.9 },
  })!;
  sun.target.position.set(0, 0, -8);
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -14, near: 1, far: 60 });
  Object.assign(stage.look.grade, { contact: 0.45, contactStrength: 0.8, bloom: 0.3, threshold: 1.05, vignette: 0.16 });
}

/**
 * Il porticciolo che si fotografa nella lezione 3.
 * Si guarda da circa (0, 1.5, 4) verso −z.
 */
export function createVillage() {
  const scene = new THREE.Group();
  scene.add(createSky());

  // Primo piano: il muretto con il gatto.
  const wall = new Kit();
  for (let i = -9; i <= 9; i++) {
    const height = 0.5 + ((i * 7) % 3) * 0.014;
    wall.add(roundBox(0.66, height, 0.62, 0.07, 4), ['#f0e0c4', '#e4d0ae', '#f6e8d0'][Math.abs(i * 5) % 3]!, [i * 0.68, height / 2, Math.sin(i * 3) * 0.015], [0, Math.sin(i * 9) * 0.02, 0]);
  }
  const wallMesh = wall.build({ roughness: 0.92, grain: 0.22, grainScale: 7 });
  wallMesh.position.y = 0.1;
  const { group: cat, update: moveCat } = createCat();
  cat.position.set(-0.95, 0.62, 0.02);
  cat.rotation.y = 0.42;
  scene.add(wallMesh, cat);

  // Mezzo campo: il molo con la girandola e i vasi.
  const quay = new Kit();
  for (let i = 0; i < 22; i++) for (let j = 0; j < 4; j++) quay.add(roundBox(1.16, 0.6, 1.2, 0.05, 2), ['#ecd5a9', '#e3c897', '#f2dfba'][(i * 5 + j * 7) % 3]!, [(i - 10.5) * 1.18 + (j % 2) * 0.5, -0.3, -1.5 - j * 1.22]);
  scene.add(quay.build({ roughness: 0.95, grain: 0.2, grainScale: 5 }));
  const { group: pinwheel, wheel } = createPinwheel();
  pinwheel.position.set(1.35, 2.35, -2.4);
  scene.add(pinwheel);
  const bushShape = new Clay().ball([0, 0.1, 0], 0.4, '#4fae5c', 0.1);
  for (let i = 0; i < 9; i++) bushShape.ball([Math.cos(i * 2.4) * 0.3, 0.12 + 0.24 * Math.sin(i * 1.7), Math.sin(i * 2.4) * 0.3], 0.2 + 0.05 * Math.sin(i), i % 2 ? '#63c063' : '#43a055', 0.07);
  for (let i = 0; i < 7; i++) bushShape.ball([Math.cos(i * 2.1) * 0.42, 0.24 + 0.2 * Math.sin(i * 2.9), Math.sin(i * 2.1) * 0.42], 0.065, i % 2 ? '#ff6f91' : '#fff0f3', 0.015);
  const bushGeometry = bushShape.bake({ cell: 0.045, occlusion: 0.95, reach: 0.18 });
  const bushMaterial = painted({ roughness: 0.9, grain: 0.3 });
  const pots = new Kit();
  for (const x of [-3.6, 3.7, 5.2]) {
    pots.add(turned([[0, 0], [0.24, 0], [0.33, 0.42], [0.38, 0.44], [0.38, 0.54], [0.3, 0.54], [0.28, 0.46], [0, 0.46]], 0.03, 32), '#d9703f', [x, 0, -3]);
    const bush = new THREE.Mesh(bushGeometry, bushMaterial);
    bush.position.set(x, 0.72, -3);
    bush.rotation.y = x * 2;
    bush.castShadow = bush.receiveShadow = true;
    scene.add(bush);
  }
  scene.add(pots.build({ roughness: 0.8, grain: 0.12 }));

  // Mare e barche.
  const { sea, clock } = createSea();
  sea.position.set(0, -0.55, -40);
  scene.add(sea);
  const boats = [
    { boat: createBoat(RED), x: -3.4, z: -9 },
    { boat: createBoat(BLUE), x: 0.9, z: -11 },
    { boat: createBoat(YELLOW), x: 5.6, z: -9.5 },
  ].map(({ boat, x, z }) => { boat.position.set(x, -0.42, z); scene.add(boat); return boat; });

  // La riva con le case colorate.
  const shore = new THREE.Mesh(roundBox(30, 0.7, 9, 0.2), soft('#e6cfa0', { roughness: 0.95, grain: 0.15, grainScale: 2 }));
  shore.position.set(-9, -0.35, -19.5);
  shore.receiveShadow = true;
  scene.add(shore);
  const facades: [string, number, number][] = [
    ['#ffb35c', 1.9, 3.6], ['#ff7f5c', 1.6, 4.6], ['#ffe39a', 2, 3.9], ['#f2647a', 1.7, 5], ['#7fd6bd', 1.9, 4.1], ['#ffcf4a', 1.6, 3.4], ['#ff9db3', 1.8, 4.4],
  ];
  let x = -14;
  facades.forEach(([color, width, height], i) => {
    const house = createHouse(color, width, height, i % 2 ? '#b8452f' : '#d95f3f', i);
    house.position.set(x + width / 2, 0, -17.5 - (i % 2) * 0.5);
    scene.add(house);
    x += width + 0.1;
  });

  // Colline, faro, mongolfiera, nuvole.
  const hills = [[-20, -34, 13, '#6fc272'], [-4, -38, 11, '#93d67f'], [17, -44, 15, '#7ccb85']] as const;
  const spots: [number, number, number, number][] = [];
  hills.forEach(([hx, hz, r, color], h) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), soft(color, { roughness: 1, grain: 0.3, grainScale: 0.7, glow: 0.12 }));
    hill.position.set(hx, -0.8, hz);
    hill.scale.y = 0.5;
    hill.receiveShadow = true;
    scene.add(hill);
    for (let i = 0; i < 12; i++) {
      const a = 0.35 + ((i * 0.618 + h * 0.3) % 1) * 2.4;
      const up = 0.25 + ((i * 0.37) % 1) * 0.95;
      const ring = Math.cos(up) * r;
      spots.push([hx + Math.cos(a) * ring, -0.95 + Math.sin(up) * r * 0.5, hz + Math.sin(a) * ring, 1 + (i % 3) * 0.25]);
    }
  });
  scene.add(createTrees(spots));
  const rock = createRock(3.4, 1.5, 2);
  rock.position.set(7.8, -0.8, -18);
  const lighthouse = createLighthouse();
  lighthouse.scale.setScalar(2.5);
  lighthouse.position.set(7.8, 0.6, -18);
  scene.add(rock, lighthouse);
  const balloon = createBalloon();
  balloon.castShadow = false;
  balloon.position.set(2.8, 8.6, -22);
  scene.add(balloon);
  for (const [cx, cy, cz, s, seed] of [[-9, 11.5, -40, 1.75, 0], [12, 13, -42, 2, 1], [-22, 15, -46, 2.3, 2]] as const) {
    const cloud = createCloud(seed);
    cloud.position.set(cx, cy, cz);
    cloud.scale.setScalar(s);
    scene.add(cloud);
  }

  return {
    scene,
    /** Punti su cui si può mettere a fuoco. */
    focus: {
      gatto: cat.position.clone().add(new THREE.Vector3(0.1, 0.86, 0.28)),
      girandola: pinwheel.position.clone(),
      faro: lighthouse.position.clone().add(new THREE.Vector3(0, 4, 0)),
    },
    /** Mette ogni cosa dove si trova all'istante `time`, in secondi. */
    update(time: number) {
      wheel.rotation.z = -time * PINWHEEL_TURNS_PER_SECOND * Math.PI * 2;
      clock.value = time;
      moveCat(time);
      boats.forEach((boat, i) => {
        boat.position.y = -0.42 + Math.sin(time * 1.3 + i * 2) * 0.05;
        boat.rotation.z = Math.sin(time * 1.1 + i) * 0.035;
      });
      balloon.position.x = 2.8 + Math.sin(time * 0.12) * 1.2;
      balloon.position.y = 8.6 + Math.sin(time * 0.3) * 0.25;
    },
  };
}

export type Village = ReturnType<typeof createVillage>;
