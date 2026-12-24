import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { sound } from '../lib/audio';
import { readTarget } from '../lib/film-camera';
import type { SceneFactory } from '../lib/lesson';
import { photoTexture } from '../lib/photo';
import { createNegativeMaterial, createPrintMaterial } from '../lib/print-material';
import { progress } from '../lib/progress';
import { skyLight } from '../engine/environment';
import { houseLights, metal, painted } from '../engine/materials';
import { Clay } from '../engine/sculpt';
import { Kit, reshape, roundBox, turned } from '../models/kit';
import { Stage, lerp, matte, mesh, type Vec } from '../lib/stage';
import { IDEAL_DEVELOP, IDEAL_EXPOSURE, printStrength, printVerdict } from '../physics/darkroom';

const TRAYS = { rivelatore: -1.7, arresto: 0.9, fissaggio: 3.5, acqua: 6.1 } as const;
type Tray = keyof typeof TRAYS;
const ENLARGER_X = -5.2;
const EASEL: Vec = [ENLARGER_X, 0.2, 0.15];
const FLAT: Vec = [-Math.PI / 2, 0, 0];
/** Un secondo vero nel rivelatore ne vale dieci. */
const DEVELOP_SPEED = 10;

type Room = 'buio' | 'rossa' | 'bianca';
type Clutter = 'tank' | 'tazza' | 'panino' | 'sveglia';

const scene: SceneFactory = ({ host, controls, complete, isDone, say }) => {
  const stage = new Stage(host, { aspect: 1.5, fov: 36, orbit: { yaw: 0.45, pitch: 0.2 } });
  stage.scene.background = new THREE.Color('#000000');
  const photo = photoTexture();

  // Luci della stanza. Ogni luce ha il suo «cielo»: rosso con la lampada di sicurezza, bianco con quella normale.
  const skies = {
    rossa: skyLight(stage.renderer, { top: '#ff4a2e', middle: '#a81812', bottom: '#4a0508', boxes: [{ from: [0.2, 0.9, 0.2], size: 0.5, color: '#ff3a20', power: 3 }] }),
    bianca: skyLight(stage.renderer, { top: '#fff8ea', middle: '#fff0df', bottom: '#d9b48c' }),
  };
  stage.scene.environment = skies.rossa;
  stage.scene.environmentIntensity = 0;
  Object.assign(stage.look.grade, { contact: 0.4, contactStrength: 0.9, exposure: 1.05, bloom: 0.5, threshold: 1.05, vignette: 0.26 });
  const lamp = stage.sun([3, 9, 5], 0, 10, '#fff0d8');
  const safelight = new THREE.SpotLight('#ff2414', 0, 40, 1.25, 0.9, 1.1);
  safelight.position.set(1, 4.75, 0.2);
  safelight.target.position.set(0.6, 0, 0.3);
  safelight.castShadow = true;
  safelight.shadow.mapSize.set(1024, 1024);
  safelight.shadow.radius = 6;
  safelight.shadow.normalBias = 0.04;
  safelight.shadow.camera.near = 0.6;
  const halo = new THREE.PointLight('#ff2a16', 0, 26, 1.3);
  halo.position.set(1, 5.2, 1.4);
  const fingers = new THREE.PointLight('#a9bdff', 0, 2.3, 1.3);
  stage.scene.add(safelight, safelight.target, halo, fingers);

  // Parete di legno dipinto, mensola con le bottiglie, tavolo di assi.
  const wall = new Kit();
  for (let i = 0; i < 30; i++) wall.add(roundBox(0.98, 12, 0.2, 0.06, 3), i % 2 ? '#d9e4dc' : '#cbdad1', [-15 + i * 1.02, 4, -2.9]);
  wall.add(roundBox(31, 0.36, 0.34, 0.08), '#efe4d0', [0, 0.35, -2.75]);
  stage.scene.add(wall.build({ roughness: 0.8, grain: 0.1, grainScale: [9, 0.8, 4] }));
  const table = new Kit();
  for (let i = 0; i < 6; i++) table.add(roundBox(19.4, 0.4, 0.8, 0.07, 3), ['#d29a62', '#c98d55', '#dba56c'][i % 3]!, [0, -0.2, -2.05 + i * 0.82]);
  stage.scene.add(table.build({ roughness: 0.6, grain: 0.42, grainScale: [0.9, 14, 14] }));
  const shelf = new Kit().add(roundBox(5.6, 0.16, 0.9, 0.06), '#c98d55', [5, 4.75, -2.4]);
  const bottles: [number, string, number][] = [[3, '#8a4a1c', 0.9], [3.8, '#3d6f5a', 1.15], [4.5, '#8a4a1c', 0.75], [6.3, '#b9c7d6', 0.95], [7.1, '#8a4a1c', 1.1]];
  for (const [x, color, h] of bottles) {
    shelf.add(turned([[0, 0], [0.27, 0], [0.28, h * 0.62], [0.1, h * 0.82], [0.1, h], [0, h]], 0.07, 28), color, [x, 4.83, -2.4]);
    shelf.add(roundBox(0.36, 0.26, 0.3, 0.04), '#fff1d6', [x, 4.83 + h * 0.32, -2.26]);
    shelf.add(turned([[0, 0], [0.12, 0], [0.12, 0.14], [0, 0.14]], 0.03, 20), '#2c1a3a', [x, 4.83 + h, -2.4]);
  }
  stage.scene.add(shelf.build({ roughness: 0.35 }));

  // La lampada di sicurezza.
  const bulb = new THREE.MeshStandardMaterial({ color: '#7a0d12', emissive: '#ff2412', emissiveIntensity: 0, roughness: 0.4 });
  const shade = matte('#3d2a55', { side: THREE.DoubleSide, roughness: 0.4, rim: 0.4 });
  stage.scene.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 4, 8), shade, [1, 7.4, -0.6]));
  stage.scene.add(mesh(turned([[0.86, 0], [0.84, 0.08], [0.5, 0.42], [0.16, 0.6], [0.1, 0.78], [0, 0.78]], 0.08, 48), shade, [1, 4.86, -0.6]));
  const bulbMesh = mesh(new THREE.SphereGeometry(0.36, 32, 20), bulb, [1, 4.92, -0.6]);
  bulbMesh.castShadow = false;
  stage.scene.add(bulbMesh);

  // Bacinelle con il beccuccio, ognuna con la sua pinza.
  const TRAY_COLOURS: Record<Tray, string> = { rivelatore: '#ffc53a', arresto: '#f4664e', fissaggio: '#46a0ee', acqua: '#fbf7ee' };
  const trays = Object.fromEntries((Object.keys(TRAYS) as Tray[]).map((name) => {
    const group = new THREE.Group();
    const plastic = new Kit();
    plastic.add(roundBox(2.3, 0.1, 1.96, 0.04), TRAY_COLOURS[name], [0, 0.05, 0]);
    for (const [w, d, x, z] of [[2.44, 0.13, 0, 0.95], [2.44, 0.13, 0, -0.95], [0.13, 1.96, 1.15, 0], [0.13, 1.96, -1.15, 0]] as const) {
      plastic.add(roundBox(w, 0.46, d, 0.055, 4), TRAY_COLOURS[name], [x, 0.23, z]);
      plastic.add(roundBox(w + (d < w ? 0.12 : 0.14), 0.1, d + (d < w ? 0.14 : 0.12), 0.05, 4), new THREE.Color(TRAY_COLOURS[name]).lerp(new THREE.Color('#ffffff'), 0.25), [x, 0.46, z]);
    }
    for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) plastic.add(new THREE.CapsuleGeometry(0.035, 1.5, 4, 8), TRAY_COLOURS[name], [x, 0.1, 0], [Math.PI / 2, 0, 0]);
    group.add(plastic.build({ roughness: 0.28, rim: 0.35 }));
    const liquid = mesh(new THREE.PlaneGeometry(2.18, 1.82), new THREE.MeshPhysicalMaterial({ color: name === 'acqua' ? '#c8ecff' : '#f0e2b4', transparent: true, opacity: 0.32, roughness: 0.03, clearcoat: 1, depthWrite: false }), [0, 0.31, 0], FLAT);
    liquid.castShadow = false;
    group.add(liquid);
    const tongs = new Kit();
    for (const side of [-1, 1]) {
      tongs.add(roundBox(0.08, 0.05, 1.15, 0.025, 3), '#e6b478', [0.93 + side * 0.05, 0.56, 0.72], [0.16, side * 0.11, 0]);
      tongs.add(new THREE.SphereGeometry(0.062, 14, 10), '#f25c48', [0.93 + side * 0.105, 0.64, 0.18]);
    }
    group.add(tongs.build({ roughness: 0.5 }));
    group.position.x = TRAYS[name];
    stage.scene.add(group);
    return [name, group];
  })) as Record<Tray, THREE.Group>;

  // Ingranditore smaltato, tondo come un frullatore degli anni Cinquanta.
  const enamel = matte('#6fd0bd', { roughness: 0.3, rim: 0.45 });
  const cream = matte('#fff3dc', { roughness: 0.35, rim: 0.3 });
  const steel = metal('#e8ebf2', 0.24);
  const brass = metal('#ffc85a', 0.24);
  const enlarger = new THREE.Group();
  enlarger.position.x = ENLARGER_X;
  enlarger.add(mesh(roundBox(2.7, 0.18, 2.7, 0.08, 4), cream, [0, 0.09, 0]));
  enlarger.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.4, 28), steel, [0, 2.7, -1]));
  enlarger.add(mesh(turned([[0, 0], [0.4, 0], [0.34, 0.2], [0.16, 0.34], [0, 0.34]], 0.08), enamel, [0, 0.17, -1]), mesh(new THREE.SphereGeometry(0.17, 24, 16), brass, [0, 5.42, -1]));
  enlarger.add(mesh(roundBox(0.5, 0.62, 1.1, 0.2, 6), enamel, [0, 3.42, -0.62]));
  enlarger.add(mesh(turned([[0, -0.08], [0.24, -0.08], [0.24, 0.08], [0, 0.08]], 0.05), brass, [0.34, 3.42, -0.9], [0, 0, Math.PI / 2]), mesh(new THREE.SphereGeometry(0.09, 18, 12), matte('#f25c48', { roughness: 0.3 }), [0.5, 3.6, -0.9]));
  enlarger.add(mesh(turned([[0, 3.6], [0.72, 3.6], [0.74, 3.74], [0.62, 3.9], [0.56, 4.3], [0.5, 4.66], [0.36, 4.9], [0.14, 5], [0, 5]], 0.12, 56), enamel, [0, 0, 0.15]));
  for (const y of [4.12, 4.24, 4.36]) enlarger.add(mesh(new THREE.TorusGeometry(0.578 - (y - 4.12) * 0.13, 0.022, 8, 56), cream, [0, y, 0.15], [Math.PI / 2, 0, 0]));
  enlarger.add(mesh(roundBox(1.6, 0.12, 1.25, 0.055, 4), matte('#3d2a55', { roughness: 0.45 }), [0, 3.5, 0.15]));
  for (let i = 0; i < 9; i++) {
    const size = 0.84 - i * 0.055 - (i % 2) * 0.09;
    enlarger.add(mesh(roundBox(size, 0.075, size, 0.03, 2), matte('#4a3663', { roughness: 0.7 }), [0, 3.4 - i * 0.055, 0.15]));
  }
  enlarger.add(mesh(turned([[0, 2.62], [0.2, 2.62], [0.24, 2.7], [0.24, 2.84], [0.3, 2.86], [0.3, 2.94], [0, 2.94]], 0.03, 40), brass, [0, 0, 0.15]));
  const negativeMaterial = createNegativeMaterial(photo);
  const carrier = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.465), negativeMaterial);
  carrier.position.set(1.02, 3.575, 0.15);
  carrier.rotation.set(-Math.PI / 2, 0, 0);
  enlarger.add(carrier);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1.06, 2.42, 4, 1, true), new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  cone.geometry.rotateY(Math.PI / 4);
  cone.scale.z = 0.76;
  cone.position.set(0, 1.43, 0.15);
  enlarger.add(cone);
  stage.scene.add(enlarger);

  // Corda con le mollette e il negativo appeso.
  const rope = new THREE.CatmullRomCurve3([new THREE.Vector3(-3.6, 3.75, -1.9), new THREE.Vector3(2, 3.35, -1.9), new THREE.Vector3(8, 3.7, -1.9)]);
  stage.scene.add(mesh(new THREE.TubeGeometry(rope, 60, 0.03, 8), matte('#f7ead0', { grain: 0.6, grainScale: [30, 60, 60] })));
  const wood = matte('#e6b06c', { roughness: 0.7 });
  const peg = (x: number, y: number) => {
    const group = new THREE.Group();
    group.add(mesh(roundBox(0.1, 0.36, 0.07, 0.03, 3), wood, [0, 0, 0.045], [0.09, 0, 0]), mesh(roundBox(0.1, 0.36, 0.07, 0.03, 3), wood, [0, 0, -0.045], [-0.09, 0, 0]), mesh(new THREE.TorusGeometry(0.05, 0.016, 8, 16), steel, [0, 0.03, 0], [0, Math.PI / 2, 0]));
    group.position.set(x, y, -1.88);
    return group;
  };
  stage.scene.add(peg(4.2, 3.46), peg(5.4, 3.52));
  const hanging = new THREE.Group();
  hanging.position.set(-1.6, 3.42, -1.86);
  const base = mesh(new THREE.PlaneGeometry(0.98, 2.62), matte('#3a2a44', { side: THREE.DoubleSide, roughness: 0.18 }), [0, -1.3, -0.006]);
  hanging.add(base, peg(0, 0).translateZ(1.9));
  for (let i = 0; i < 4; i++) {
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.555), negativeMaterial);
    frame.position.set(0, -0.38 - i * 0.62, 0);
    hanging.add(frame);
  }
  const holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.08), matte('#e9e2d6'), 32);
  for (let i = 0; i < 32; i++) holes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i % 2 ? 0.43 : -0.43, -0.12 - (i >> 1) * 0.16, 0));
  hanging.add(holes);
  stage.scene.add(hanging);

  // Cose sparse sul tavolo, da riconoscere al buio.
  const clutter = new THREE.Group();
  const thing = (name: Clutter, x: number, z: number, ...parts: THREE.Object3D[]) => {
    const group = new THREE.Group();
    group.userData.thing = name;
    group.position.set(x, 0, z);
    group.add(...parts);
    clutter.add(group);
    return group;
  };
  const LID_OPEN: Vec = [1.15, 0.1, 0.5];
  const plum = matte('#4a3663', { roughness: 0.4, side: THREE.DoubleSide, rim: 0.4 });
  const lid = new THREE.Group();
  lid.add(mesh(turned([[0, -0.1], [0.6, -0.1], [0.6, 0.08], [0.34, 0.12], [0.24, 0.3], [0.2, 0.32], [0, 0.32]], 0.05, 48), matte('#f0402f', { roughness: 0.32 })));
  const reel = matte('#fbf7ee', { roughness: 0.35 });
  thing('tank', 0, 0,
    mesh(turned([[0, 0], [0.48, 0], [0.53, 0.5], [0.53, 1.02], [0.47, 1.02], [0.46, 0.1], [0, 0.1]], 0.05, 48), plum),
    ...[0.55, 0.86].map((y) => mesh(turned([[0.1, -0.03], [0.44, -0.03], [0.44, 0.03], [0.1, 0.03]], 0.02, 40), reel, [0, y, 0])),
    mesh(turned([[0, 0.1], [0.12, 0.1], [0.12, 1.16], [0, 1.16]], 0.04, 24), reel), lid);
  const mug = matte('#55b6f5', { roughness: 0.25, side: THREE.DoubleSide });
  thing('tazza', -2.4, 0.5,
    mesh(turned([[0, 0], [0.32, 0], [0.39, 0.3], [0.38, 0.76], [0.33, 0.76], [0.32, 0.1], [0, 0.1]], 0.05, 48), mug),
    mesh(turned([[0, 0.6], [0.34, 0.6], [0.34, 0.62], [0, 0.62]], 0.005, 32), matte('#6b3a1e', { roughness: 0.1 })),
    mesh(new THREE.TorusGeometry(0.2, 0.065, 14, 32), mug, [0.43, 0.4, 0]));
  const bun = new Clay().ball([0, 0.46, 0], [0.6, 0.34, 0.6], '#e39a44', 0.05).slab([0, 0.28, 0], [0.7, 0.03, 0.7], 0.02, '#e39a44', 0.001);
  for (let i = 0; i < 16; i++) {
    const [a, r] = [i * 2.4, 0.11 * Math.sqrt(i + 0.6)];
    bun.ball([Math.cos(a) * r, 0.46 + 0.34 * Math.sqrt(Math.max(0, 1 - (r / 0.6) ** 2)), Math.sin(a) * r], [0.036, 0.022, 0.024], '#fff1cf', 0.004, [0, a, 0]);
  }
  const bottomBun = new Clay().ball([0, 0.13, 0], [0.58, 0.14, 0.58], '#dd9440', 0.05);
  const lettuce = reshape(new THREE.CylinderGeometry(0.68, 0.64, 0.06, 80, 2), (p) => { const r = Math.hypot(p.x, p.z); p.y += Math.sin(Math.atan2(p.z, p.x) * 13) * 0.06 * (r / 0.68) ** 3; });
  thing('panino', 2.6, 0.35,
    mesh(bun.bake({ cell: 0.032, occlusion: 0.6, reach: 0.14 }), painted({ roughness: 0.5 })),
    mesh(lettuce, matte('#6fce4c', { side: THREE.DoubleSide }), [0, 0.3, 0]),
    mesh(roundBox(0.98, 0.05, 0.98, 0.02), matte('#ffd23f', { roughness: 0.4 }), [0, 0.25, 0], [0, 0.5, 0]),
    mesh(bottomBun.bake({ cell: 0.035, occlusion: 0.4 }), painted({ roughness: 0.55 })));
  // La sveglia sta dormendo.
  const clockFace = new THREE.Group();
  clockFace.position.set(0, 0.62, 0);
  const caseShape = turned([[0, -0.15], [0.44, -0.15], [0.5, 0], [0.47, 0.16], [0.4, 0.17], [0.39, 0.1], [0, 0.1]], 0.06, 56);
  caseShape.rotateX(Math.PI / 2);
  const yellow = matte('#ffce2e', { roughness: 0.25, rim: 0.4 });
  const pupil = matte('#2c1a3a', { rim: 0 });
  clockFace.add(mesh(caseShape, yellow), mesh(new THREE.CircleGeometry(0.4, 48), matte('#fffaf0', { rim: 0 }), [0, 0, 0.105]));
  for (let i = 0; i < 12; i++) clockFace.add(mesh(new THREE.SphereGeometry(i % 3 ? 0.013 : 0.024, 10, 8), pupil, [Math.sin((i / 12) * 6.283) * 0.34, Math.cos((i / 12) * 6.283) * 0.34, 0.11]));
  for (const side of [-1, 1]) {
    clockFace.add(mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 18, Math.PI), pupil, [side * 0.14, 0.06, 0.12], [0, 0, Math.PI]));
    clockFace.add(mesh(new THREE.SphereGeometry(0.17, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), matte('#f0402f', { roughness: 0.25 }), [side * 0.27, 0.45, 0], [0, 0, -side * 0.5]));
    clockFace.add(mesh(new THREE.CapsuleGeometry(0.045, 0.16, 6, 12), yellow, [side * 0.3, -0.48, 0], [0, 0, side * 0.5]));
  }
  clockFace.add(mesh(new THREE.TorusGeometry(0.045, 0.013, 8, 18), pupil, [0, -0.1, 0.12]), mesh(new THREE.CapsuleGeometry(0.03, 0.1, 6, 12), yellow, [0, 0.58, 0]));
  thing('sveglia', -1.2, -0.9, clockFace);
  stage.scene.add(clutter);

  // Il foglio.
  const paperMaterial = createPrintMaterial(photo);
  const paper = mesh(new THREE.PlaneGeometry(1.72, 1.29), paperMaterial, EASEL, FLAT);
  stage.scene.add(paper);

  const labels = {
    negative: stage.label('il negativo', hanging, [0.95, -1.2, 0]),
    ...Object.fromEntries((Object.keys(TRAYS) as Tray[]).map((name) => [name, stage.label(name, trays[name], [0, 0.1, 1.2])])) as Record<Tray, ReturnType<Stage['label']>>,
  };

  const recipe = { exposure: 0, develop: 0 };
  const state = { stopped: false, fixed: false, lampOn: false, inTray: null as Tray | null, visit: 0 };
  const levels = { ambient: 0, lamp: 0, safe: 0, paper: new THREE.Color(0, 0, 0) };
  let room: Room = 'buio';
  let step = 'buio';

  const setRoom = (next: Room) => {
    room = next;
    fingers.intensity = next === 'buio' ? 7 : 0;
    if (next !== 'buio') stage.scene.environment = skies[next];
  };
  const TARGETS: Record<Room, { ambient: number; lamp: number; safe: number; paper: THREE.Color; wall: string }> = {
    buio: { ambient: 0, lamp: 0, safe: 0, paper: new THREE.Color(0, 0, 0), wall: '#000000' },
    rossa: { ambient: 0.5, lamp: 0, safe: 1, paper: new THREE.Color(1, 0.21, 0.14), wall: '#3a0508' },
    bianca: { ambient: 0.5, lamp: 1.35, safe: 0, paper: new THREE.Color(1, 1, 1), wall: '#e9e2d6' },
  };

  let projecting = 0;
  let readout: { set: (text: string) => void } | undefined;
  stage.onFrame((dt, time) => {
    const target = TARGETS[room];
    const ease = 1 - Math.exp(-dt * 7);
    levels.ambient = lerp(levels.ambient, target.ambient, ease);
    levels.lamp = lerp(levels.lamp, target.lamp, ease);
    levels.safe = lerp(levels.safe, target.safe, ease);
    levels.paper.lerp(target.paper, ease);
    stage.scene.environmentIntensity = levels.ambient;
    houseLights.value.copy(levels.paper);
    lamp.intensity = levels.lamp;
    safelight.intensity = levels.safe * 34;
    halo.intensity = levels.safe * 3.4;
    bulb.emissiveIntensity = levels.safe * 3.2;
    clockFace.scale.setScalar(1 + Math.sin(time * 2.4) * 0.012);
    (stage.scene.background as THREE.Color).lerp(new THREE.Color(target.wall), ease);

    projecting = lerp(projecting, state.lampOn ? 1 : 0, 1 - Math.exp(-dt * 18));
    (cone.material as THREE.MeshBasicMaterial).opacity = projecting * 0.17;
    if (state.lampOn) {
      recipe.exposure += dt;
      readout?.set(`${recipe.exposure.toFixed(1).replace('.', ',')} s`);
    }
    if (state.inTray === 'rivelatore') {
      recipe.develop += dt * DEVELOP_SPEED;
      readout?.set(`${Math.round(recipe.develop)} s`);
    }
    for (const name of Object.keys(TRAYS) as Tray[]) {
      const sway = state.inTray === name ? Math.sin(time * 3.2) * 0.035 : 0;
      trays[name].rotation.z = sway;
      if (state.inTray === name) paper.rotation.y = sway;
    }
    paperMaterial.uniforms.strength!.value = printStrength(recipe);
    paperMaterial.uniforms.projection!.value = projecting * 0.95;
    paperMaterial.uniforms.light!.value.copy(levels.paper);
    negativeMaterial.uniforms.light!.value.copy(levels.paper);
  });

  /** Porta il foglio in un posto nuovo con un piccolo arco. */
  const movePaper = async (position: Vec, rotation: Vec = FLAT, seconds = 1.1) => {
    const from = paper.position.clone();
    const to = new THREE.Vector3(...position);
    const fromTurn = new THREE.Quaternion().setFromEuler(paper.rotation);
    const toTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation));
    const { visit } = state;
    await stage.tween(seconds, (k) => {
      if (visit !== state.visit) return;
      paper.position.lerpVectors(from, to, k);
      paper.position.y += Math.sin(k * Math.PI) * 0.9;
      paper.quaternion.slerpQuaternions(fromTurn, toTurn, k);
    });
    return visit === state.visit;
  };
  const above = (tray: Tray): Vec => [TRAYS[tray], 1.45, 0.25];
  const TILTED: Vec = [-0.85, 0, 0];
  const lookAtTray = (tray: Tray, seconds = 1.2) => stage.fly([TRAYS[tray] + 0.2, 4.6, 4.7], [TRAYS[tray], 0.55, -0.1], seconds);
  const dip = async (tray: Tray) => {
    void lookAtTray(tray);
    if (!await movePaper([TRAYS[tray], 0.16, 0])) return false;
    sound.splash();
    state.inTray = tray;
    return true;
  };
  const lift = async (tray: Tray) => {
    state.inTray = null;
    paper.rotation.y = 0;
    return movePaper(above(tray), TILTED, 0.7);
  };

  const place = (position: Vec, rotation: Vec) => {
    paper.position.set(...position);
    paper.rotation.set(...rotation);
  };

  // Passo 1: cercare la tank al buio.
  const REPLIES: Record<Exclude<Clutter, 'tank'>, string> = {
    tazza: 'Ha un manico… È una tazza! Continua a cercare.',
    panino: 'Morbido e profumato: è il panino del fotografo. Non è lui!',
    sveglia: 'Fa tic tac. È la sveglia, serve per contare i minuti.',
  };
  const closeTank = async () => {
    if (step !== 'buio' || room !== 'buio') return;
    controls.clear();
    fingers.intensity = 0;
    say('Trovata! Pellicola dentro, coperchio su…');
    const { visit } = state;
    await stage.wait(0.7);
    lid.position.set(0, 1.1, 0);
    sound.shutter();
    await stage.wait(0.8);
    if (visit !== state.visit) return;
    setRoom('rossa');
    await stage.wait(1.4);
    if (visit !== state.visit) return;
    say('Clac! Ora la luce non può più entrare, e la lampada si può accendere.');
    complete('buio');
    await stage.wait(3.4);
    if (visit !== state.visit) return;
    clutter.visible = false;
    hanging.visible = true;
    labels.negative.show();
    void stage.fly([-1.2, 2.6, 5], [-1.2, 2.05, -1.8]);
    say('Dopo i bagni nella tank, ecco il negativo: il chiaro è scuro e lo scuro è chiaro.', 'wow');
    controls.button('Rifallo al buio', () => api.enter('buio'), 'light');
  };
  const tableTop = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
  stage.canvas.addEventListener('pointermove', (event) => {
    if (step !== 'buio' || room !== 'buio') return;
    const rect = stage.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1), stage.camera);
    const point = ray.ray.intersectPlane(tableTop, new THREE.Vector3());
    if (point) fingers.position.set(point.x, 1.25, point.z + 0.5);
  });
  stage.onTap((event) => {
    if (step !== 'buio' || room !== 'buio') return;
    let object: THREE.Object3D | null = stage.pick(event, [clutter])[0]?.object ?? null;
    while (object && !object.userData.thing) object = object.parent;
    const found = object?.userData.thing as Clutter | undefined;
    if (!found) return;
    if (found === 'tank') void closeTank();
    else { sound.pop(); say(REPLIES[found]); }
  });

  // Passo 2: esporre il foglio.
  const exposeControls = () => {
    controls.clear();
    readout = controls.readout('Luce sul foglio', `${recipe.exposure.toFixed(1).replace('.', ',')} s`);
    controls.hold('Tieni premuto: luce!', () => { state.lampOn = true; sound.tick(); say(''); }, () => {
      state.lampOn = false;
      sound.tick();
      const verdict = printVerdict({ exposure: recipe.exposure, develop: IDEAL_DEVELOP });
      if (verdict === 'giusta') {
        say('Perfetto! Il foglio sembra ancora bianco, ma la foto è già lì.');
        complete('ingranditore');
      } else if (verdict === 'chiara') say('Poca luce: la stampa verrebbe pallida. Aggiungine un po’!', 'wow');
      else say('Troppa luce: verrebbe nera. Prendi un foglio nuovo e riprova.', 'wow');
    });
    controls.button('Foglio nuovo', () => { recipe.exposure = 0; readout?.set('0,0 s'); say(''); sound.pop(); }, 'light');
  };

  // Passo 3: sviluppare guardando.
  const developControls = () => {
    controls.clear();
    controls.button('Immergi il foglio', () => {
      controls.clear();
      readout = controls.readout('Nel rivelatore', '0 s');
      void dip('rivelatore').then((here) => {
        if (!here) return;
        const { visit } = state;
        say('Guarda bene… sta arrivando!', 'wow');
        controls.button('Tira fuori!', () => {
          controls.clear();
          void lift('rivelatore');
          const verdict = printVerdict(recipe);
          if (verdict === 'giusta') { say('Che stampa! Neri profondi e bianchi puliti.', 'wow'); complete('rivelatore'); }
          else if (verdict === 'chiara') say('Un po’ slavata: doveva restare di più. Con la pratica si impara a occhio.');
          else say('Troppo scura: è rimasta nel rivelatore troppo a lungo.');
          controls.button('Rifai la stampa', () => { startDevelop(); }, 'light');
        });
        void stage.wait(14).then(() => {
          if (visit === state.visit && state.inTray === 'rivelatore') say('Presto, tirala fuori! Sta diventando tutta nera!', 'wow');
        });
      });
    });
  };
  const startDevelop = () => {
    recipe.develop = 0;
    if (printVerdict({ ...recipe, develop: IDEAL_DEVELOP }) !== 'giusta') recipe.exposure = IDEAL_EXPOSURE;
    place(above('rivelatore'), TILTED);
    say('');
    developControls();
  };

  // Passo 4: arresto e fissaggio, con la tentazione della luce bianca.
  const bathControls = () => {
    controls.clear();
    const bath = async (tray: 'arresto' | 'fissaggio', after: () => void) => {
      controls.clear();
      say('');
      if (!await dip(tray)) return;
      const { visit } = state;
      await stage.wait(2);
      if (visit !== state.visit || !await lift(tray)) return;
      after();
      bathControls();
    };
    if (!state.stopped) {
      controls.button('Bagno d’arresto', () => void bath('arresto', () => { state.stopped = true; say('Stop! Il rivelatore ha smesso di lavorare.'); }));
    }
    if (!state.fixed) {
      controls.button('Fissaggio', () => {
        if (!state.stopped) return say('Aspetta! Prima devi fermare il rivelatore, se no continua ad annerire il foglio.', 'wow');
        void bath('fissaggio', () => { state.fixed = true; say('Fissata! Adesso la luce non le fa più paura. Prova ad accenderla.'); complete('bagni'); });
      });
    }
    controls.button(room === 'bianca' ? 'Torna alla luce rossa' : 'Accendi la luce bianca', () => {
      if (room === 'bianca') { setRoom('rossa'); say(''); return bathControls(); }
      setRoom('bianca');
      sound.tick();
      if (state.fixed) { say('Visto? Non cambia più niente.'); return bathControls(); }
      controls.clear();
      say('No, la luce! I cristalli non sono ancora fissati…', 'wow');
      const { visit } = state;
      void stage.tween(2.4, (k) => { if (visit === state.visit) paperMaterial.uniforms.fog!.value = k; }).then(() => {
        if (visit !== state.visit) return;
        sound.oops();
        say('Tutto nero. Capita anche ai fotografi veri, ma di solito una volta sola!', 'wow');
        controls.button('Riprova con una stampa nuova', () => api.enter('bagni'));
      });
    }, 'light');
  };

  // Passo 5: lavare, appendere, accendere la luce.
  const HUNG: Vec = [4.8, 2.72, -1.84];
  const savePrint = () => {
    const target = new THREE.WebGLRenderTarget(720, 540, { depthBuffer: false });
    const material = createPrintMaterial(photo);
    material.uniforms.strength!.value = printStrength(recipe);
    material.uniforms.margin!.value.set(0, 0); // nell'album la cornice c'è già
    const quad = new FullScreenQuad(material);
    // Fuori dallo schermo three.js non converte in sRGB: lo si fa qui, prima di salvare.
    material.fragmentShader = material.fragmentShader.replace('#include <colorspace_fragment>', 'gl_FragColor = sRGBTransferOETF(gl_FragColor);');
    stage.renderer.setRenderTarget(target);
    quad.render(stage.renderer);
    progress().savePhoto('stampa', readTarget(stage.renderer, target));
    stage.renderer.setRenderTarget(null);
    target.dispose();
    material.dispose();
    quad.dispose();
  };
  const finishControls = () => {
    controls.clear();
    controls.button('Sciacqua', () => {
      controls.clear();
      void (async () => {
        if (!await dip('acqua')) return;
        const { visit } = state;
        await stage.wait(2);
        if (visit !== state.visit || !await lift('acqua')) return;
        say('Pulita! Adesso serve una molletta.');
        controls.button('Appendi', () => {
          controls.clear();
          labels.acqua.show(false);
          void stage.fly([4.2, 2.9, 2.6], [4.7, 2.6, -1.8]);
          void movePaper(HUNG, [0, 0, 0], 1.3).then((here) => {
            if (!here) return;
            sound.tick();
            controls.button('Accendi la luce', () => {
              controls.clear();
              setRoom('bianca');
              sound.tick();
              savePrint();
              say('L’hai stampata con le tue mani! La ritrovi nel tuo album.', 'wow');
              complete('asciuga');
            });
          });
        });
      })();
    });
  };

  const api = {
    enter(next: string) {
      step = next;
      state.visit++;
      Object.assign(state, { stopped: false, fixed: false, lampOn: false, inTray: null });
      readout = undefined;
      paperMaterial.uniforms.fog!.value = 0;
      for (const label of Object.values(labels)) label.show(false);
      controls.clear();
      clutter.visible = next === 'buio';
      hanging.visible = next !== 'buio';
      paper.visible = next !== 'buio';
      for (const tray of Object.values(trays)) tray.visible = next !== 'buio';
      setRoom(next === 'buio' ? 'buio' : 'rossa');
      const good = () => {
        if (printVerdict(recipe) !== 'giusta') Object.assign(recipe, { exposure: IDEAL_EXPOSURE, develop: IDEAL_DEVELOP });
      };

      switch (next) {
        case 'buio':
          lid.position.set(...LID_OPEN);
          // Le cose cambiano posto ogni volta.
          clutter.children.map((thingGroup) => thingGroup.position.clone()).sort(() => Math.random() - 0.5)
            .forEach((position, i) => clutter.children[i]!.position.copy(position));
          fingers.position.set(-3.4, 1.25, 1.2);
          void stage.fly([0, 4.2, 6.4], [0, 0.35, -0.2], isDone('buio') ? 1 : 0);
          say('Ehi, chi ha spento la luce? Muovi il dito per tastare il tavolo, poi tocca la tank.', 'wow');
          controls.button('Aiutami a trovarla', () => {
            const tank = clutter.children.find((thingGroup) => thingGroup.userData.thing === 'tank')!;
            fingers.position.set(tank.position.x, 1.5, tank.position.z + 0.8);
            void stage.wait(0.8).then(closeTank);
          }, 'light');
          break;
        case 'ingranditore':
          Object.assign(recipe, { exposure: 0, develop: 0 });
          place(EASEL, FLAT);
          void stage.fly([-2.6, 3.9, 6.2], [ENLARGER_X + 0.1, 1.9, 0]);
          exposeControls();
          break;
        case 'rivelatore':
          labels.rivelatore.show();
          void lookAtTray('rivelatore');
          startDevelop();
          break;
        case 'bagni':
          good();
          place(above('rivelatore'), TILTED);
          labels.arresto.show();
          labels.fissaggio.show();
          void stage.fly([1.1, 5.4, 7.4], [1, 0.5, -0.2]);
          bathControls();
          break;
        case 'asciuga':
          good();
          place(above('fissaggio'), TILTED);
          labels.acqua.show();
          void stage.fly([5, 5.2, 6.2], [5, 0.7, -0.2]);
          finishControls();
          break;
      }
    },
  };
  return api;
};

export default scene;
