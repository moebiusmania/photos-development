import * as THREE from 'three';
import { sound } from '../lib/audio';
import type { SceneFactory } from '../lib/lesson';
import { Stage, clamp01, lerp, mesh, type Vec } from '../lib/stage';
import { metal, soft } from '../engine/materials';
import { roundBox, turned } from '../models/kit';

type PartName = 'obiettivo' | 'diaframma' | 'specchio' | 'pentaprisma' | 'otturatore' | 'pellicola';

const PARTS: { value: PartName; label: string; text: string }[] = [
  { value: 'obiettivo', label: 'Obiettivo', text: 'È un gruppo di lenti. Raccoglie la luce e la mette a fuoco sulla pellicola.' },
  { value: 'diaframma', label: 'Diaframma', text: 'Tante lamelle che si stringono e si allargano per dosare la luce, come la tua pupilla.' },
  { value: 'specchio', label: 'Specchio', text: 'Manda la luce in su, verso il mirino. Quando scatti si toglie di mezzo.' },
  { value: 'pentaprisma', label: 'Pentaprisma', text: 'Un blocco di vetro che raddrizza l’immagine e la porta al tuo occhio.' },
  { value: 'otturatore', label: 'Otturatore', text: 'Una tendina velocissima. Decide per quanto tempo la luce tocca la pellicola.' },
  { value: 'pellicola', label: 'Pellicola', text: 'Qui la luce lascia il segno. Sta arrotolata al buio dentro il rullino giallo.' },
];

const scene: SceneFactory = ({ host, controls, complete, say }) => {
  const stage = new Stage(host, { aspect: 1.5, fov: 34, orbit: { yaw: 1.3, pitch: 0.55 } });
  stage.atmosphere({
    sky: { top: '#fffaf5', middle: '#ffe9e0', bottom: '#f59a86' },
    ambient: 0.62,
    key: { from: [-5, 9, 7], color: '#fff1dc', power: 2, reach: 8, soft: 6 },
    back: { from: [6, 4, -7], color: '#ffd0e8', power: 2.2 },
  });
  Object.assign(stage.look.grade, { exposure: 1, saturation: 1.12, contrast: 1.1, contact: 0.45, contactStrength: 0.95, bloom: 0.3, threshold: 1.4, vignette: 0.16 });
  stage.backdrop('#ff7d63', { y: -1.36, radius: 27, height: 22 });

  const camera = new THREE.Group();
  stage.scene.add(camera);

  // Tutto ciò che copre la vista può diventare trasparente.
  const shell: THREE.MeshStandardMaterial[] = [];
  const shellMaterial = <T extends THREE.MeshStandardMaterial>(material: T) => {
    shell.push(material);
    return material;
  };
  const leather = shellMaterial(soft('#17858a', { roughness: 0.82, grain: 0.3, grainScale: 58, rim: 0.3 }));
  const chrome = shellMaterial(metal('#f3efe6', 0.24));
  const barrel = shellMaterial(soft('#3a2a4c', { roughness: 0.42, rim: 0.45 }));
  const steel = metal('#dfe4ee', 0.28);
  const brass = shellMaterial(metal('#ffcb57', 0.24));
  const glass = new THREE.MeshPhysicalMaterial({ color: '#8fd0ff', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.4, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, envMapIntensity: 1.8, depthWrite: false });

  /** Un gruppo che si allontana di `away` quando la macchina è smontata. */
  const pieces: { group: THREE.Group; away: THREE.Vector3 }[] = [];
  const piece = (away: Vec, part?: PartName) => {
    const group = new THREE.Group();
    if (part) group.userData.part = part;
    camera.add(group);
    pieces.push({ group, away: new THREE.Vector3(...away) });
    return group;
  };

  // Corpo: un telaio con la finestra per la luce.
  const body = piece([0, 0, 0]);
  const outline = new THREE.Shape();
  const [w, h, r] = [2.3, 1.2, 0.55];
  outline.moveTo(-w + r, -h);
  outline.lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r);
  outline.lineTo(w, h - 0.12).quadraticCurveTo(w, h, w - 0.12, h).lineTo(-w + 0.12, h).quadraticCurveTo(-w, h, -w, h - 0.12).lineTo(-w, -h + r);
  outline.quadraticCurveTo(-w, -h, -w + r, -h);
  const opening = new THREE.Path([new THREE.Vector2(-0.8, -0.7), new THREE.Vector2(-0.8, 0.75), new THREE.Vector2(0.8, 0.75), new THREE.Vector2(0.8, -0.7)]);
  outline.holes.push(opening);
  body.add(mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.82, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 6, curveSegments: 20 }), leather, [0, 0, -0.38]));
  body.add(mesh(roundBox(4.78, 0.46, 1.16, 0.2, 7), chrome, [0, 1.42, 0.02]));
  body.add(mesh(roundBox(4.5, 0.2, 1.1, 0.1, 5), chrome, [0, -1.25, 0.02]));
  body.add(mesh(new THREE.TorusGeometry(0.99, 0.11, 20, 64), chrome, [0, 0, 0.55]));
  const dial = mesh(turned([[0, -0.1], [0.32, -0.1], [0.32, 0.08], [0.24, 0.15], [0, 0.15]], 0.05), chrome, [1.12, 1.72, 0.05]);
  const rewind = mesh(turned([[0, -0.1], [0.26, -0.1], [0.26, 0.02], [0.34, 0.06], [0.34, 0.16], [0, 0.18]], 0.04), chrome, [-1.75, 1.74, 0]);
  const button = mesh(turned([[0, -0.1], [0.17, -0.1], [0.17, 0.08], [0.1, 0.13], [0, 0.135]], 0.05), soft('#f2402f', { roughness: 0.28, glow: 0.15 }), [1.7, 1.72, 0.26]);
  const lever = new THREE.Group();
  lever.position.set(1.95, 1.7, -0.12);
  lever.add(mesh(turned([[0, -0.08], [0.24, -0.08], [0.24, 0.08], [0, 0.1]], 0.05), steel));
  lever.add(mesh(roundBox(0.95, 0.11, 0.24, 0.055, 5), steel, [-0.36, 0.02, -0.24], [0, 0.45, 0]));
  body.add(dial, rewind, button, lever);

  // Gobba che copre il pentaprisma.
  const profile = (points: [number, number][]) => new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const slab = (shape: THREE.Shape, width: number, bevel: number, material: THREE.Material) => {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 7 });
    geometry.translate(0, 0, -width / 2);
    geometry.rotateY(-Math.PI / 2); // il profilo è disegnato di lato: z della macchina = x del disegno
    return mesh(geometry, material);
  };
  const cover = piece([0, 2.1, 0]);
  cover.add(slab(profile([[-0.46, 1.62], [0.46, 1.62], [0.55, 1.93], [0.1, 2.34], [-0.44, 2.15]]), 1.1, 0.13, chrome));
  cover.add(mesh(roundBox(0.66, 0.46, 0.2, 0.1, 5), barrel, [0, 1.88, -0.6]));
  const plate = document.createElement('canvas');
  plate.width = 256;
  plate.height = 72;
  const ink = plate.getContext('2d')!;
  const drawPlate = () => {
    ink.clearRect(0, 0, 256, 72);
    ink.fillStyle = '#2b1238';
    ink.font = '54px "Cherry Bomb One", sans-serif';
    ink.textAlign = 'center';
    ink.fillText('FOTINO', 128, 50);
    plateTexture.needsUpdate = true;
  };
  const plateTexture = new THREE.CanvasTexture(plate);
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  void document.fonts.load('54px "Cherry Bomb One"').then(drawPlate, drawPlate);
  const plateMaterial = shellMaterial(new THREE.MeshStandardMaterial({ map: plateTexture, transparent: true, roughness: 0.6 }));
  const name = mesh(new THREE.PlaneGeometry(1.02, 0.29), plateMaterial, [0, 1.77, 0.655], [0.283, 0, 0]);
  name.castShadow = false;
  cover.add(name);

  const prism = piece([0, 0.95, 0], 'pentaprisma');
  prism.add(slab(profile([[-0.38, 1.6], [0.42, 1.6], [0.52, 1.93], [0.1, 2.3], [-0.38, 2.12]]), 0.95, 0.01, glass));

  const mirrorPiece = piece([0, 0, 1.25], 'specchio');
  const mirrorGlass = metal('#e8f2ff', 0.06);
  mirrorGlass.envMapIntensity = 0.55;
  const mirror = new THREE.Group();
  mirror.position.set(0, 0.56, -0.4);
  mirror.add(mesh(roundBox(1.46, 1.42, 0.06, 0.03), metal('#f4f9ff', 0.04), [0, -0.71, 0]));
  mirrorPiece.add(mirror);
  const MIRROR_DOWN = -Math.PI / 4;
  const MIRROR_UP = -Math.PI / 2;
  mirror.rotation.x = MIRROR_DOWN;

  // Otturatore: telaio e due tendine.
  const shutter = piece([0, 0, -2.3], 'otturatore');
  const frameShape = new THREE.Shape([new THREE.Vector2(-1.05, -0.95), new THREE.Vector2(1.05, -0.95), new THREE.Vector2(1.05, 0.95), new THREE.Vector2(-1.05, 0.95)]);
  frameShape.holes.push(new THREE.Path([new THREE.Vector2(-0.78, -0.55), new THREE.Vector2(-0.78, 0.55), new THREE.Vector2(0.78, 0.55), new THREE.Vector2(0.78, -0.55)]));
  shutter.add(mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.05, bevelEnabled: false }), steel, [0, 0, -0.5]));
  const curtainMaterial = metal('#8a7f99', 0.38);
  const makeCurtain = () => {
    const curtain = new THREE.Group();
    for (let i = 0; i < 4; i++) curtain.add(mesh(new THREE.BoxGeometry(1.6, 0.27, 0.015), curtainMaterial, [0, -0.42 + i * 0.28, i * 0.006]));
    curtain.position.z = -0.44;
    shutter.add(curtain);
    return curtain;
  };
  const firstCurtain = makeCurtain();
  const secondCurtain = makeCurtain();
  /** 0 = chiuse e raccolte. Le lamelle si impilano fuori dalla finestra. */
  const setCurtain = (curtain: THREE.Group, from: 'sotto' | 'sopra', closed: number) => {
    curtain.children.forEach((blade, i) => {
      const parked = from === 'sotto' ? -0.72 : 0.72;
      blade.position.y = lerp(parked, -0.42 + i * 0.28, closed);
    });
  };
  setCurtain(firstCurtain, 'sotto', 1);
  setCurtain(secondCurtain, 'sopra', 0);

  // Pellicola, rullino e rocchetto.
  const film = piece([0, 0, -4], 'pellicola');
  const strip = document.createElement('canvas');
  strip.width = 512;
  strip.height = 196;
  const paint = strip.getContext('2d')!;
  paint.fillStyle = '#b9a3cf';
  paint.fillRect(0, 0, 512, 196);
  paint.globalCompositeOperation = 'destination-out';
  for (let x = 10; x < 512; x += 32) for (const y of [8, 174]) { paint.beginPath(); paint.roundRect(x, y, 15, 14, 3); paint.fill(); }
  const stripTexture = new THREE.CanvasTexture(strip);
  stripTexture.colorSpace = THREE.SRGBColorSpace;
  stripTexture.wrapS = THREE.RepeatWrapping;
  film.add(mesh(new THREE.PlaneGeometry(3.7, 1.42), new THREE.MeshStandardMaterial({ map: stripTexture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.35 }), [0, 0, -0.56]));
  const imprint = mesh(new THREE.PlaneGeometry(1.5, 1.05), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0 }), [0, 0, -0.55]);
  imprint.castShadow = false;
  film.add(imprint);
  const canister = new THREE.Group();
  canister.position.set(-1.85, 0, -0.32);
  canister.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.3, 40), soft('#ffd02a', { roughness: 0.35 })));
  canister.add(mesh(new THREE.CylinderGeometry(0.336, 0.336, 0.36, 40), soft('#ea3b2c', { roughness: 0.35 }), [0, -0.2, 0]));
  for (const y of [-0.68, 0.68]) canister.add(mesh(turned([[0, -0.045], [0.37, -0.045], [0.37, 0.045], [0, 0.045]], 0.03), steel, [0, y, 0]));
  canister.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 16), steel, [0, 0.78, 0]));
  const spool = mesh(turned([[0, -0.8], [0.34, -0.8], [0.34, -0.7], [0.2, -0.68], [0.2, 0.68], [0.34, 0.7], [0.34, 0.8], [0, 0.8]], 0.04), soft('#3a2a4c', { roughness: 0.5 }), [1.85, 0, -0.36]);
  film.add(canister, spool);

  const back = piece([0, 0, -5.6]);
  back.add(mesh(roundBox(4.66, 2.44, 0.18, 0.09, 5), leather, [0, 0, -0.62]));

  // Obiettivo.
  const lens = piece([0, 0, 3.9], 'obiettivo');
  // Il barilotto: anelli torniti, uno zigrinato, uno di ottone, uno con le tacche delle distanze.
  const ring = (profile: [number, number][], material: THREE.Material, round = 0.05) => {
    const geometry = turned(profile, round, 72);
    geometry.rotateX(Math.PI / 2);
    lens.add(mesh(geometry, material));
  };
  barrel.side = THREE.DoubleSide;
  ring([[0.78, 0.6], [0.92, 0.6], [0.92, 0.76], [0.88, 0.78], [0.78, 0.78]], chrome);
  ring([[0.78, 0.78], [0.87, 0.78], [0.87, 1.0], [0.78, 1.0]], barrel);
  ring([[0.78, 1.0], [0.9, 1.0], [0.9, 1.1], [0.78, 1.1]], brass);
  ring([[0.78, 1.1], [0.89, 1.1], [0.89, 1.62], [0.78, 1.62]], barrel);
  ring([[0.76, 1.62], [0.84, 1.62], [0.86, 1.95], [0.9, 2.02], [0.86, 2.08], [0.78, 2.06], [0.74, 1.8], [0.74, 1.62]], barrel);
  ring([[0.7, 1.9], [0.75, 1.9], [0.75, 1.94], [0.7, 1.94]], brass, 0.01);
  const ridges = new THREE.InstancedMesh(roundBox(0.1, 0.085, 0.42, 0.035, 3), barrel, 40);
  ridges.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 1.36);
    dummy.rotation.z = a;
    dummy.updateMatrix();
    ridges.setMatrixAt(i, dummy.matrix);
  }
  lens.add(ridges);
  const ticks = new THREE.InstancedMesh(roundBox(0.012, 0.025, 0.12, 0.004, 1), shellMaterial(soft('#fff6e4')), 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.872, Math.sin(a) * 0.872, 0.89);
    dummy.rotation.z = a;
    dummy.updateMatrix();
    ticks.setMatrixAt(i, dummy.matrix);
  }
  dummy.rotation.set(0, 0, 0);
  lens.add(ticks);
  for (const [z, radius, depth] of [[1.75, 0.74, 0.2], [1.35, 0.66, 0.13], [0.8, 0.6, 0.16]] as const) {
    const element = mesh(new THREE.SphereGeometry(1, 40, 28), glass, [0, 0, z]);
    element.scale.set(radius, radius, depth);
    element.castShadow = false;
    lens.add(element);
  }

  // Diaframma a sette lamelle, ricalcolato quando cambia apertura.
  const iris = piece([0, 0, 2.4], 'diaframma');
  const ringMesh = mesh(new THREE.TorusGeometry(0.77, 0.06, 14, 64), brass, [0, 0, 1.05]);
  iris.add(ringMesh);
  const BLADES = 7;
  const blades = Array.from({ length: BLADES }, (_, i) => {
    const blade = mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: i % 2 ? '#8d80a0' : '#a99bbd', roughness: 0.36, metalness: 0.8, side: THREE.DoubleSide }), [0, 0, 1.05 + i * 0.003]);
    iris.add(blade);
    return blade;
  });
  const setIris = (open: number) => {
    const corner = (i: number) => new THREE.Vector2(Math.cos((i / BLADES) * Math.PI * 2), Math.sin((i / BLADES) * Math.PI * 2)).multiplyScalar(open);
    const rim = (i: number) => {
      const from = corner(i);
      const direction = corner(i + 1).sub(from).normalize();
      const b = from.dot(direction);
      return from.addScaledVector(direction, -b + Math.sqrt(b * b - from.lengthSq() + 0.74 ** 2));
    };
    blades.forEach((blade, i) => {
      const [p, q] = [rim(i), rim(i + 1)];
      const start = p.angle();
      let sweep = q.angle() - start;
      if (sweep < 0) sweep += Math.PI * 2;
      const arc = Array.from({ length: 9 }, (_, n) => new THREE.Vector2(Math.cos(start + (sweep * n) / 8), Math.sin(start + (sweep * n) / 8)).multiplyScalar(0.74));
      blade.geometry.dispose();
      blade.geometry = new THREE.ShapeGeometry(new THREE.Shape([corner(i + 1), ...arc]));
    });
  };
  const IRIS = { open: 0.62, closed: 0.24 };
  setIris(IRIS.open);

  // Un occhio curioso dietro il mirino.
  const eye = new THREE.Group();
  eye.add(mesh(new THREE.SphereGeometry(0.42, 36, 24), new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.25 })));
  const irisDisc = mesh(new THREE.SphereGeometry(0.43, 36, 24, 0, Math.PI * 2, 0, 0.5), new THREE.MeshStandardMaterial({ color: '#2f9a6a', roughness: 0.2 }), [0, 0, 0], [Math.PI / 2, 0, 0]);
  const pupil = mesh(new THREE.SphereGeometry(0.436, 36, 24, 0, Math.PI * 2, 0, 0.24), new THREE.MeshStandardMaterial({ color: '#1a0c22', roughness: 0.1 }), [0, 0, 0], [Math.PI / 2, 0, 0]);
  eye.add(irisDisc, pupil);
  eye.position.set(0, 1.86, -2.3);
  stage.scene.add(eye);

  // Fasci di luce: una linea spezzata percorsa dai fotoni.
  const makeBeam = (points: Vec[]) => {
    const group = new THREE.Group();
    const path = points.map((p) => new THREE.Vector3(...p));
    const lengths = path.slice(1).map((p, i) => p.distanceTo(path[i]!));
    const total = lengths.reduce((a, b) => a + b, 0);
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc21a').multiplyScalar(1.9), transparent: true, opacity: 0.6, depthTest: false });
    const tubes = lengths.map(() => {
      const tubeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 12), material);
      tubeMesh.renderOrder = 5;
      group.add(tubeMesh);
      return tubeMesh;
    });
    const count = Math.round(total * 1.6);
    const photons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2), depthTest: false }), count);
    photons.renderOrder = 6;
    photons.frustumCulled = false;
    group.add(photons);
    group.visible = false;
    camera.add(group);
    const at = (distance: number, out: THREE.Vector3) => {
      let rest = distance;
      for (let i = 0; i < lengths.length; i++) {
        if (rest <= lengths[i]! || i === lengths.length - 1) return out.lerpVectors(path[i]!, path[i + 1]!, clamp01(rest / lengths[i]!));
        rest -= lengths[i]!;
      }
      return out;
    };
    const beam = { on: false, reach: 0 };
    stage.onFrame((dt, time) => {
      beam.reach = beam.on ? Math.min(total, beam.reach + dt * 5.5) : 0;
      group.visible = beam.reach > 0;
      if (!group.visible) return;
      let start = 0;
      tubes.forEach((tubeMesh, i) => {
        const visible = clamp01((beam.reach - start) / lengths[i]!);
        tubeMesh.visible = visible > 0;
        const end = new THREE.Vector3().lerpVectors(path[i]!, path[i + 1]!, visible);
        tubeMesh.position.lerpVectors(path[i]!, end, 0.5);
        tubeMesh.scale.y = Math.max(0.001, path[i]!.distanceTo(end));
        tubeMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), path[i + 1]!.clone().sub(path[i]!).normalize());
        start += lengths[i]!;
      });
      for (let i = 0; i < count; i++) {
        const distance = ((i / count) * total + time * 2.4) % total;
        at(distance, dummy.position);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(distance < beam.reach ? 1 : 0.0001);
        dummy.updateMatrix();
        photons.setMatrixAt(i, dummy.matrix);
      }
      photons.instanceMatrix.needsUpdate = true;
    });
    return beam;
  };
  const toEye = makeBeam([[0, 0, 5.2], [0, 0, 0.16], [0, 2.18, 0.16], [0, 1.76, 0.46], [0, 1.86, -1.9]]);
  const toFilm = makeBeam([[0, 0, 5.2], [0, 0, -0.55]]);

  const labels = Object.fromEntries(PARTS.map(({ value, label }) => {
    const group = pieces.find((p) => p.group.userData.part === value)!.group;
    const offsets: Record<PartName, Vec> = { obiettivo: [0, 1.15, 1.3], diaframma: [0, 1.05, 1.05], specchio: [0, 0.9, 0.1], pentaprisma: [0.75, 2.2, 0], otturatore: [0, 1.2, -0.48], pellicola: [0, 1.0, -0.5] };
    return [value, stage.label(label, group, offsets[value])];
  })) as Record<PartName, ReturnType<Stage['label']>>;

  const state = { explode: 0, xray: 0, photosLeft: 36, visit: 0 };
  const shown = { explode: 0, xray: 0 };
  const found = new Set<PartName>();
  let step = 'smonta';
  let busy = false;

  stage.onFrame((dt, time) => {
    const ease = 1 - Math.exp(-dt * 6);
    shown.explode += (state.explode - shown.explode) * ease;
    shown.xray += (state.xray - shown.xray) * ease;
    for (const { group, away } of pieces) group.position.copy(away).multiplyScalar(shown.explode);
    for (const material of shell) {
      const solid = shown.xray < 0.02;
      material.opacity = lerp(1, 0.13, shown.xray);
      const transparent = !solid || material === plateMaterial;
      if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
      material.depthWrite = solid;
    }
    eye.visible = shown.xray > 0.5 && step === 'mirino';
    eye.scale.setScalar(smoothPop(shown.xray));
    eye.rotation.x = Math.sin(time * 1.5) * 0.05;
  });
  const smoothPop = (k: number) => Math.max(0.001, clamp01((k - 0.5) * 2));

  const inspect = (part: PartName) => {
    const info = PARTS.find((p) => p.value === part)!;
    for (const { value } of PARTS) labels[value].show(value === part);
    say(info.text);
    sound.pop();
    const { group } = pieces.find((p) => p.group.userData.part === part)!;
    void stage.tween(0.45, (k) => group.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.16));
    found.add(part);
    chooser?.set(part);
    chooser?.mark(part, 'is-found');
    if (found.size === PARTS.length) complete('pezzi');
  };
  let chooser: { set: (part: PartName) => void; mark: (part: PartName, className: string) => void } | undefined;

  stage.onTap((event) => {
    if (step !== 'pezzi') return;
    const hit = stage.pick(event, pieces.filter((p) => p.group.userData.part).map((p) => p.group))[0];
    let object: THREE.Object3D | null = hit?.object ?? null;
    while (object && !object.userData.part) object = object.parent;
    if (object) inspect(object.userData.part as PartName);
  });

  /** Riporta tutto in posizione di riposo e annulla le sequenze in corso. */
  const rest = () => {
    state.visit++;
    busy = false;
    mirror.rotation.x = MIRROR_DOWN;
    button.position.y = 1.68;
    lever.rotation.y = 0;
    setIris(IRIS.open);
    setCurtain(firstCurtain, 'sotto', 1);
    setCurtain(secondCurtain, 'sopra', 0);
    toEye.on = toFilm.on = false;
  };

  const slowShot = async () => {
    if (busy) return;
    rest();
    busy = true;
    const { visit } = state;
    /** Esegue una fase; restituisce false se nel frattempo si è cambiato passo. */
    const phase = async (text: string, seconds: number, move: (k: number) => void, pause = 1.5) => {
      say(text);
      await stage.tween(seconds, (k) => { if (visit === state.visit) move(k); });
      if (visit === state.visit) await stage.wait(pause);
      return visit === state.visit;
    };
    const imprintMaterial = imprint.material as THREE.MeshBasicMaterial;
    imprint.position.x = 0;
    imprintMaterial.opacity = 0;
    toEye.on = true;
    sound.shutter();
    if (!await phase('Clic! Il tuo dito preme il pulsante.', 0.3, (k) => { button.position.y = 1.68 - k * 0.07; }, 1.2)) return;
    toEye.on = false;
    if (!await phase('1. Lo specchio si alza. Per un attimo nel mirino è tutto nero.', 0.8, (k) => { mirror.rotation.x = lerp(MIRROR_DOWN, MIRROR_UP, k); })) return;
    if (!await phase('2. Il diaframma si stringe alla misura che hai scelto.', 0.7, (k) => setIris(lerp(IRIS.open, IRIS.closed, k)))) return;
    toFilm.on = true;
    if (!await phase('3. La prima tendina si apre: la luce colpisce la pellicola!', 0.8, (k) => {
      setCurtain(firstCurtain, 'sotto', 1 - k);
      imprintMaterial.opacity = k * 0.85;
    }, 2)) return;
    toFilm.on = false;
    if (!await phase('4. La seconda tendina chiude. Il tempo tra le due è il tempo di scatto.', 0.7, (k) => setCurtain(secondCurtain, 'sopra', k), 2)) return;
    if (!await phase('5. Lo specchio torna giù e il diaframma si riapre. Fatto!', 0.8, (k) => {
      mirror.rotation.x = lerp(MIRROR_UP, MIRROR_DOWN, k);
      setIris(lerp(IRIS.closed, IRIS.open, k));
      button.position.y = 1.61 + k * 0.07;
      imprintMaterial.opacity = 0.85 - k * 0.6;
    }, 0.4)) return;
    complete('scatto');
    rest();
  };

  const wind = async (counter: { set: (text: string) => void }) => {
    if (busy) return;
    busy = true;
    const { visit } = state;
    const imprintMaterial = imprint.material as THREE.MeshBasicMaterial;
    imprint.position.x = 0;
    imprintMaterial.opacity = 0.3;
    const from = stripTexture.offset.x;
    for (let i = 0; i < 9; i++) window.setTimeout(sound.tick, i * 90);
    await stage.tween(1, (k) => {
      if (visit !== state.visit) return;
      lever.rotation.y = -Math.sin(Math.min(1, k * 1.25) * Math.PI) * 1.9;
      stripTexture.offset.x = from - k * 0.5;
      imprint.position.x = k * 1.85;
      imprintMaterial.opacity = 0.3 * (1 - clamp01((k - 0.7) / 0.3));
      canister.rotation.y = spool.rotation.y = k * Math.PI * 2;
    });
    if (visit !== state.visit) return;
    busy = false;
    lever.rotation.y = 0;
    state.photosLeft = state.photosLeft > 1 ? state.photosLeft - 1 : 36;
    counter.set(String(state.photosLeft));
    say(state.photosLeft === 36 ? 'Rullino finito! Ne ho messo uno nuovo.' : 'Pellicola nuova davanti alla finestra: sei pronto per un’altra foto.');
    complete('leva');
  };

  return {
    enter(next) {
      step = next;
      rest();
      (imprint.material as THREE.MeshBasicMaterial).opacity = 0;
      for (const { value } of PARTS) labels[value].show(false);
      chooser = undefined;
      state.xray = next === 'smonta' || next === 'pezzi' ? 0 : 1;
      state.explode = next === 'pezzi' ? 1 : 0;
      if (next === 'pezzi') setIris(0.42);

      switch (next) {
        case 'smonta':
          void stage.fly([6.6, 3.2, 9.2], [0, 0.25, 0.2]);
          controls.slider({
            label: 'Smonta la macchina', min: 0, max: 1, value: 0, ends: ['montata', 'a pezzi'],
            onInput(value) {
              state.explode = value;
              void stage.fly([lerp(6.6, 14.5, value), lerp(3.2, 5.6, value), lerp(9.2, 7.6, value)], [0, lerp(0.25, 0.75, value), lerp(0.2, -0.5, value)], 0.35);
              if (value > 0.96) { say('Eccola a pezzi! Trascina la scena per girarle intorno.'); complete('smonta'); }
            },
          });
          break;
        case 'pezzi':
          void stage.fly([14.5, 5.6, 7.6], [0, 0.75, -0.5]);
          say('Tocca un pezzo e ti dico che cosa fa.');
          chooser = controls.choice<PartName>({ label: 'I sei pezzi', options: PARTS, value: null, onChange: inspect });
          for (const part of found) chooser.mark(part, 'is-found');
          break;
        case 'mirino':
          void stage.fly([10.2, 3.4, 3.4], [0, 0.65, 0.9]);
          controls.button('Fai partire la luce', () => {
            toEye.on = false;
            toEye.reach = 0;
            const { visit } = state;
            say('Dentro l’obiettivo…');
            void (async () => {
              await stage.wait(0.05);
              toEye.on = true;
              for (const text of ['Rimbalza sullo specchio e va in su…', 'Gira nel pentaprisma…', 'Ed eccola nel tuo occhio!']) {
                await stage.wait(1.1);
                if (visit !== state.visit) return;
                say(text);
              }
              complete('mirino');
            })();
          });
          break;
        case 'scatto':
          void stage.fly([9.6, 3, 4.6], [0, 0.55, 0.9]);
          controls.button('Clic!', () => void slowShot());
          break;
        case 'leva': {
          void stage.fly([4.4, 4.6, -8.2], [0.3, 0.2, 0]);
          const counter = controls.readout('Foto rimaste', String(state.photosLeft));
          controls.button('Tira la leva', () => void wind(counter));
          break;
        }
      }
    },
  };
};

export default scene;
