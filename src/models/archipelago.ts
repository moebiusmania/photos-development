import * as THREE from 'three';
import type { LessonSlug } from '../data/lessons';
import { metal, soft } from '../engine/materials';
import { mesh } from '../lib/stage';
import { createCat } from './cat';
import { filmTexture } from './film';
import { createInstantCamera } from './instant-camera';
import { createIsland } from './island';
import { Kit, reshape, roundBox, turned } from './kit';
import { createBalloon, createLighthouse, createPinwheel, createRock, createTrees } from './village';

/** Un'isola per ogni lezione. La cima è a y = 0, il davanti guarda verso +z. */
export interface Isle { group: THREE.Group; update(time: number, dt: number): void }

const CREAM = '#fff4e0';
const INK = '#3a2147';

/** Il faro e la scatola di cartone che lo guarda dal suo buchino. */
function boxIsle(): Isle {
  const group = new THREE.Group();
  const lighthouse = createLighthouse();
  lighthouse.scale.setScalar(1.7);
  lighthouse.position.set(-1.5, 0.12, -0.7);
  lighthouse.rotation.y = 0.35;
  const rock = createRock(1.6, 0.34, 4);
  rock.position.set(-1.5, 0, -0.7);
  const carton = new Kit();
  carton.add(roundBox(1.7, 1.45, 1.5, 0.05), '#d9a066', [0, 0.74, 0]);
  carton.add(roundBox(0.24, 0.02, 1.54, 0.008), '#f6e3b8', [0, 1.472, 0]);
  carton.add(roundBox(0.24, 0.42, 0.02, 0.008), '#f6e3b8', [0, 1.26, 0.757]);
  carton.add(roundBox(0.05, 0.62, 1.44, 0.02), '#cf9458', [0.98, 1.66, 0], [0, 0, -0.75]);
  carton.add(roundBox(1.62, 0.62, 0.05, 0.02), '#cf9458', [0, 1.68, -0.88], [-0.6, 0, 0]);
  const box = new THREE.Group();
  box.add(carton.build({ roughness: 0.95, grain: 0.3, grainScale: [2, 24, 24] }));
  const foil = turned([[0, 0], [0.42, 0], [0.42, 0.03], [0, 0.03]], 0.01, 48);
  foil.rotateX(Math.PI / 2);
  box.add(mesh(foil, metal('#eef2f8', 0.3), [0, 0.72, 0.755]), mesh(new THREE.CircleGeometry(0.07, 24), soft('#120818', { rim: 0 }), [0, 0.72, 0.792]));
  box.position.set(1.15, 0, 0.55);
  box.rotation.y = -0.75;
  group.add(createIsland(3.7, { seed: 3, tufts: 150, flowers: 26, clear: (x, z) => Math.hypot(x + 1.5, z + 0.7) < 1.1 || Math.hypot(x - 1.15, z - 0.55) < 1.25 }), rock, lighthouse, box, createTrees([[1.9, 0, -2, 0.95], [2.9, 0, -0.9, 1], [-0.2, 0, -2.7, 0.8]]));
  return { group, update() {} };
}

/** Una macchina a pellicola grande come una casa, con porta, finestre e comignolo. */
function cameraIsle(): Isle {
  const group = new THREE.Group();
  const house = new THREE.Group();
  house.add(mesh(roundBox(3.9, 1.9, 1.7, 0.42, 8), soft('#17858a', { roughness: 0.8, grain: 0.3, grainScale: 34, rim: 0.3 }), [0, 1.15, 0]));
  const trim = new Kit();
  trim.add(roundBox(4, 0.44, 1.8, 0.2, 7), CREAM, [0, 2.06, 0]);
  trim.add(roundBox(3.9, 0.26, 1.78, 0.12, 5), CREAM, [0, 0.2, 0]);
  trim.add(turned([[0, 0], [0.3, 0], [0.3, 0.26], [0.2, 0.34], [0, 0.34]], 0.05), CREAM, [1.15, 2.26, 0]);
  trim.add(turned([[0, 0], [0.16, 0], [0.16, 0.3], [0.24, 0.32], [0.24, 0.46], [0.12, 0.46], [0.12, 0.36], [0, 0.36]], 0.03), INK, [-1.4, 2.26, -0.1]);
  trim.add(turned([[0, 0], [0.15, 0], [0.15, 0.16], [0, 0.18]], 0.05), '#f2402f', [1.62, 2.26, 0.25]);
  for (const x of [-1.42, 1.42]) {
    const port = turned([[0.2, -0.05], [0.31, -0.05], [0.31, 0.05], [0.2, 0.05]], 0.03, 36);
    port.rotateX(Math.PI / 2);
    trim.add(port, CREAM, [x, 1.32, 0.86]);
  }
  trim.add(roundBox(0.62, 0.96, 0.1, 0.05), CREAM, [-1.42, 0.52, 0.85]);
  trim.add(roundBox(0.48, 0.86, 0.12, 0.05), '#f2402f', [-1.42, 0.49, 0.88]);
  trim.add(new THREE.SphereGeometry(0.035, 12, 8), '#ffd02a', [-1.27, 0.48, 0.96]);
  for (const [i, w] of [0.95, 0.8].entries()) trim.add(roundBox(w, 0.1, 0.34 - i * 0.1, 0.04), '#e9d2b0', [-1.42, 0.03 + i * 0.09, 1.12 - i * 0.05]);
  house.add(trim.build({ roughness: 0.3, rim: 0.35 }));
  const roof = new THREE.Shape();
  roof.moveTo(-0.62, 0); roof.lineTo(0.62, 0); roof.lineTo(0.42, 0.62); roof.lineTo(-0.42, 0.62); roof.closePath();
  house.add(mesh(new THREE.ExtrudeGeometry(roof, { depth: 1.1, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 6 }), soft(CREAM, { roughness: 0.3, rim: 0.35 }), [0, 2.3, -0.6]));
  const warm = new THREE.MeshStandardMaterial({ color: '#ffd77a', emissive: '#ffb53a', emissiveIntensity: 0.9, roughness: 0.4 });
  for (const x of [-1.42, 1.42]) house.add(mesh(new THREE.CircleGeometry(0.21, 32), warm, [x, 1.32, 0.87]));
  house.add(mesh(roundBox(0.5, 0.28, 0.06, 0.03), warm, [0, 2.64, 0.6]));
  // L'obiettivo sporge come un cannocchiale.
  const barrel = turned([[0.5, 0], [0.86, 0], [0.86, 0.16], [0.78, 0.2], [0.78, 0.44], [0.84, 0.48], [0.84, 0.86], [0.8, 0.92], [0.8, 1.12], [0.86, 1.2], [0.68, 1.22], [0.62, 0.9], [0.5, 0.9]], 0.05, 60);
  barrel.rotateX(Math.PI / 2);
  house.add(mesh(barrel, soft('#3a2a4c', { roughness: 0.36, rim: 0.45 }), [0.1, 1.15, 0.8]));
  const band = turned([[0.8, 0], [0.87, 0], [0.87, 0.07], [0.8, 0.07]], 0.02, 60);
  band.rotateX(Math.PI / 2);
  house.add(mesh(band, metal('#ffcb57', 0.24), [0.1, 1.15, 1.22]));
  const lens = mesh(new THREE.SphereGeometry(0.66, 40, 24), new THREE.MeshPhysicalMaterial({ color: '#2b6fae', roughness: 0.04, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, envMapIntensity: 1.6 }), [0.1, 1.15, 1.72]);
  lens.scale.z = 0.4;
  house.add(lens);
  house.rotation.y = -0.32;
  house.position.set(0, 0, -0.3);
  group.add(createIsland(3.7, { seed: 5, tufts: 130, flowers: 30, petals: ['#ffd23f', '#ffffff', '#ff9f86'], clear: (x, z) => Math.abs(x) < 2.4 && z > -1.5 && z < 1.9 }), house, createTrees([[-2.7, 0, -1.3, 1.15], [2.5, 0, -1.8, 1.25], [2.9, 0, 0.9, 0.7]]));
  return { group, update() {} };
}

/** Girandole che corrono, una mongolfiera e un gatto che aspetta lo scatto. */
function timeIsle(): Isle {
  const group = new THREE.Group();
  const wheels: { wheel: THREE.Object3D; speed: number }[] = [];
  for (const [x, z, size, speed] of [[-1.9, -0.9, 1.15, 2.6], [2, -1.2, 0.95, -3.4], [0.5, -2.3, 0.75, 4]] as const) {
    const { group: pinwheel, wheel } = createPinwheel();
    pinwheel.scale.setScalar(size);
    pinwheel.position.set(x, 3 * size, z);
    group.add(pinwheel);
    wheels.push({ wheel, speed });
  }
  const cat = createCat({ layers: 9 });
  cat.group.scale.setScalar(1.75);
  cat.group.position.set(0.15, 0.3, 0.75);
  cat.group.rotation.y = -0.2;
  const rock = createRock(2, 0.42, 2);
  rock.position.set(0.15, 0, 0.7);
  const balloon = createBalloon();
  balloon.scale.setScalar(0.85);
  group.add(cat.group, rock, balloon, createIsland(3.6, { seed: 8, tufts: 150, flowers: 40, petals: ['#ff8fb0', '#ffffff', '#ffd23f'], clear: (x, z) => Math.hypot(x - 0.15, z - 0.7) < 1.25 }));
  return {
    group,
    update(time, dt) {
      for (const { wheel, speed } of wheels) wheel.rotation.z += dt * speed;
      cat.update(time);
      balloon.position.set(3.1 + Math.sin(time * 0.3) * 0.3, 5 + Math.sin(time * 0.7) * 0.18, -2.6);
    },
  };
}

/** Un giardino di cristalli d'argento attraversato da una striscia di pellicola. */
function crystalIsle(): Isle {
  const group = new THREE.Group();
  const crystals = new Kit();
  const lit = new Kit();
  const prism = (h: number, r: number) => {
    const shape = turned([[0, -0.3], [r * 0.82, -0.3], [r, h * 0.72], [r * 0.86, h * 0.8], [0, h]], 0.01, 6).toNonIndexed();
    shape.computeVertexNormals();
    return shape;
  };
  const spots: [number, number, number, number, number, number, boolean][] = [
    [0.1, -0.5, 3, 0.52, 0.04, -0.05, false], [-0.75, -0.35, 2.1, 0.42, 0.06, 0.28, true], [0.95, -0.3, 2.3, 0.42, 0.04, -0.3, false], [0.35, 0.35, 1.35, 0.33, 0.36, -0.16, false],
    [-0.35, 0.4, 1.1, 0.27, 0.42, 0.24, false], [-1.45, 0.1, 1.05, 0.26, 0.14, 0.55, false], [1.65, 0.2, 1.1, 0.27, 0.12, -0.55, true], [-2.2, 1.1, 0.7, 0.24, 0.1, 0.2, false], [2.1, 1.4, 0.55, 0.2, 0.2, -0.2, false], [0.5, 1.9, 0.5, 0.18, 0.1, 0.1, true],
  ];
  const tints = ['#d9c4ff', '#f3e9ff', '#bfa4f5', '#e9dcff'];
  spots.forEach(([x, z, h, r, tx, tz, bright], i) => (bright ? lit : crystals).add(prism(h, r), bright ? '#ffd45a' : tints[i % 4]!, [x, 0, z], [tx, i, tz]));
  group.add(crystals.build({ roughness: 0.12, rim: 0.6, glow: 0.12 }), lit.build({ roughness: 0.15, rim: 0.6, glow: 0.7 }));
  // La pellicola passa a salti, come un delfino.
  const path = new THREE.CatmullRomCurve3([[-3.4, -0.6, 1.9], [-2.5, 1.7, 1.2], [-1.4, 2.7, 0.35], [0.1, 3.75, -0.8], [1.9, 2.9, -1.1], [2.9, 1.5, -0.4], [3.5, -0.6, 0.5]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
  const film = reshape(new THREE.PlaneGeometry(1, 1, 120, 2), (p) => {
    const along = p.x + 0.5;
    const across = p.y * 0.92;
    const tangent = path.getTangentAt(along);
    const side = new THREE.Vector3(-tangent.y * 0.5, tangent.x * 0.5, 0.85).normalize();
    path.getPointAt(along, p).addScaledVector(side, across);
  });
  group.add(mesh(film, new THREE.MeshStandardMaterial({ map: filmTexture(2), transparent: true, alphaTest: 0.4, roughness: 0.3, side: THREE.DoubleSide })));
  const dust = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.6) }), 22);
  dust.frustumCulled = false;
  group.add(dust, createIsland(3.6, { seed: 11, tufts: 120, flowers: 26, grass: '#8d7ad8', earth: '#6a4fae', blades: '#b49cf0', petals: ['#ffffff', '#ffe08a'], clear: (x, z) => Math.hypot(x, z + 0.2) < 1.5 }));
  const place = new THREE.Matrix4();
  return {
    group,
    update(time) {
      for (let i = 0; i < 22; i++) {
        const rise = (time * 0.12 + i * 0.618) % 1;
        const a = i * 2.4 + time * 0.1;
        const size = Math.sin(rise * Math.PI);
        dust.setMatrixAt(i, place.makeScale(size, size, size).setPosition(Math.cos(a) * (0.8 + (i % 5) * 0.45), 0.3 + rise * 3.8, Math.sin(a) * (0.8 + (i % 4) * 0.45)));
      }
      dust.instanceMatrix.needsUpdate = true;
    },
  };
}

/** La casetta della luce rossa, con le stampe stese ad asciugare. */
function redRoomIsle(): Isle {
  const group = new THREE.Group();
  const hut = new Kit();
  for (let i = 0; i < 8; i++) {
    const shade = i % 2 ? '#7d5a94' : '#6d4c85';
    hut.add(roundBox(0.3, 2, 0.12, 0.04), shade, [-1.05 + i * 0.3, 1, 0.95]);
    hut.add(roundBox(0.3, 2, 0.12, 0.04), shade, [-1.05 + i * 0.3, 1, -0.95]);
    if (i < 7) for (const side of [-1, 1]) hut.add(roundBox(0.12, 2, 0.3, 0.04), shade, [side * 1.17, 1, -0.88 + i * 0.29]);
  }
  for (const side of [-1, 1]) for (let row = 0; row < 5; row++) hut.add(roundBox(0.42, 0.1, 2.5, 0.05), row % 2 ? '#ffce54' : '#ffbe2e', [side * (0.17 + row * 0.29), 2.86 - row * 0.2, 0], [0, 0, -side * 0.6]);
  const gable = new THREE.Shape();
  gable.moveTo(-1.2, 0); gable.lineTo(1.2, 0); gable.lineTo(0, 0.84); gable.closePath();
  hut.add(new THREE.ExtrudeGeometry(gable, { depth: 1.9, bevelEnabled: false }), '#7d5a94', [0, 1.98, -0.95]);
  hut.add(roundBox(0.3, 0.8, 0.3, 0.05), '#d98a62', [0.62, 2.8, -0.5]);
  hut.add(roundBox(0.78, 1.42, 0.1, 0.05), CREAM, [-0.5, 0.71, 1]);
  hut.add(roundBox(0.64, 1.32, 0.12, 0.05), '#3d2a55', [-0.5, 0.67, 1.02]);
  hut.add(roundBox(0.78, 0.78, 0.1, 0.05), CREAM, [0.52, 1.15, 1]);
  hut.add(new THREE.SphereGeometry(0.045, 12, 8), '#ffd02a', [-0.28, 0.66, 1.1]);
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 0.03, 0.015) });
  const house = new THREE.Group();
  house.add(hut.build({ roughness: 0.75, grain: 0.3, grainScale: [12, 1.2, 12] }));
  const pane = mesh(roundBox(0.62, 0.62, 0.1, 0.03), glow, [0.52, 1.15, 1.02]);
  const lamp = mesh(new THREE.SphereGeometry(0.13, 20, 14), glow, [-0.5, 1.72, 1.22]);
  pane.castShadow = lamp.castShadow = false;
  const bars = new Kit().add(roundBox(0.05, 0.62, 0.05, 0.015), CREAM, [0.52, 1.15, 1.09]).add(roundBox(0.62, 0.05, 0.05, 0.015), CREAM, [0.52, 1.15, 1.09]);
  bars.add(turned([[0, 0.05], [0.24, 0], [0.22, 0.06], [0.08, 0.17], [0, 0.17]], 0.03), '#3d2a55', [-0.5, 1.8, 1.22]);
  house.add(pane, lamp, bars.build());
  house.position.set(-0.85, 0, -0.7);
  house.rotation.y = 0.3;
  const light = new THREE.PointLight('#ff2a16', 9, 5, 1.6);
  light.position.set(-0.3, 1.3, 1.3);
  // Le stampe stese.
  const line = new THREE.CatmullRomCurve3([new THREE.Vector3(0.75, 1.75, 0.35), new THREE.Vector3(1.85, 1.5, 0.75), new THREE.Vector3(3, 1.85, 1)]);
  const yard = new Kit();
  for (const x of [0.75, 3]) yard.add(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 10), '#9a6236', [x, 0.95, x < 1 ? 0.35 : 1]);
  yard.add(new THREE.TubeGeometry(line, 24, 0.014, 6), CREAM);
  group.add(yard.build());
  const prints = [['#62bdf3', '#ffd42a'], ['#ff9f86', '#5cb85f'], ['#b79be8', '#ffffff']].map(([sky, sun], i) => {
    const card = new Kit()
      .add(roundBox(0.52, 0.62, 0.02, 0.008), '#ffffff', [0, -0.33, 0])
      .add(roundBox(0.42, 0.42, 0.02, 0.006), sky!, [0, -0.28, 0.006])
      .add(new THREE.SphereGeometry(0.09, 16, 10), sun!, [0.07, -0.2, 0.014], [0, 0, 0], [1, 1, 0.1])
      .add(new THREE.SphereGeometry(0.16, 16, 10), '#4aa855', [-0.06, -0.44, 0.012], [0, 0, 0], [1.1, 0.5, 0.08])
      .add(roundBox(0.05, 0.14, 0.07, 0.015), '#e6b06c', [0, 0, 0]).build();
    line.getPointAt(0.22 + i * 0.28, card.position);
    group.add(card);
    return card;
  });
  group.add(house, light, createIsland(3.6, { seed: 14, tufts: 140, flowers: 26, grass: '#6db87a', earth: '#b0705c', blades: '#4f9f68', petals: ['#ff6f61', '#ffffff'], clear: (x, z) => Math.hypot(x + 0.85, z + 0.7) < 1.9 }), createTrees([[-2.8, 0, 0.5, 0.8], [1.3, 0, -2.2, 1.3], [-2.4, 0, -2, 0.9], [2.4, 0, -1.4, 1.1]]));
  return {
    group,
    update(time) {
      prints.forEach((card, i) => { card.rotation.set(Math.sin(time * 1.6 + i) * 0.14, -0.25, Math.sin(time * 1.1 + i * 2) * 0.05); });
      glow.color.setRGB(1.05 + Math.sin(time * 2) * 0.12, 0.03, 0.015);
    },
  };
}

/** La macchina istantanea in persona, che fa la linguaccia con una foto. */
function instantIsle(): Isle {
  const group = new THREE.Group();
  const instant = createInstantCamera();
  instant.group.scale.setScalar(0.95);
  instant.group.position.y = 0.05;
  const holder = new THREE.Group();
  holder.add(instant.group);
  holder.position.set(0, 0, -0.5);
  holder.rotation.y = -0.22;
  const print = (sky: string, hill: string) => new Kit()
    .add(roundBox(2, 0.05, 2.35, 0.02), '#fffdf8')
    .add(roundBox(1.7, 0.05, 1.7, 0.01), sky, [0, 0.008, -0.17])
    .add(new THREE.SphereGeometry(0.25, 24, 12), '#ffd42a', [0.35, 0.03, -0.55], [0, 0, 0], [1, 0.06, 1])
    .add(roundBox(1.7, 0.05, 0.55, 0.01), hill, [0, 0.012, 0.4]).build({ roughness: 0.4 });
  const tongue = print('#8fd3ff', '#5cb85f');
  tongue.position.set(0, 0.48, 1.9);
  tongue.rotation.x = 0.13;
  holder.add(tongue);
  for (const [x, z, turn, sky] of [[-2.35, 1.5, 0.5, '#ff9f86'], [2.4, 1.3, -0.7, '#b79be8']] as const) {
    const card = print(sky, '#3f97f0');
    card.scale.setScalar(0.42);
    card.position.set(x, 0.1, z);
    card.rotation.set(0.06, turn, 0.05);
    group.add(card);
  }
  group.add(holder, createIsland(3.7, { seed: 17, tufts: 120, flowers: 34, grass: '#ffd98a', earth: '#e8a26a', blades: '#8fcf6a', petals: ['#ff8fb0', '#ffffff', '#62bdf3'], clear: (x, z) => Math.abs(x) < 2.4 && z > -2 && z < 2.6 }), createTrees([[-2.8, 0, -1.6, 1], [2.8, 0, -1.7, 1.2]]));
  return {
    group,
    update(time, dt) {
      const push = Math.max(0, Math.sin(time * 0.9));
      tongue.position.z = 1.75 + push * 0.4;
      instant.update(dt, time, push * 0.25);
    },
  };
}

export const ISLES: Record<LessonSlug, () => Isle> = {
  'scatola-buia': boxIsle,
  'dentro-la-macchina': cameraIsle,
  'fermare-il-tempo': timeIsle,
  'cristalli-d-argento': crystalIsle,
  'stanza-rossa': redRoomIsle,
  'foto-istantanea': instantIsle,
};
