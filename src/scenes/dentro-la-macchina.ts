import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sound } from '../lib/audio';
import type { SceneFactory } from '../lib/lesson';
import { Stage, clamp01, lerp, mesh, type Vec } from '../lib/stage';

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
  stage.studioLight('#ffb8a6', 0.5);
  stage.scene.add(new THREE.HemisphereLight('#ffffff', '#ff9c86', 0.6));
  const floor = mesh(new THREE.CircleGeometry(40, 48), new THREE.ShadowMaterial({ color: '#7a2a3a', opacity: 0.22 }), [0, -1.32, 0], [-Math.PI / 2, 0, 0]);
  stage.scene.add(floor);

  const camera = new THREE.Group();
  stage.scene.add(camera);

  // Tutto ciò che copre la vista può diventare trasparente.
  const shell: THREE.MeshStandardMaterial[] = [];
  const shellMaterial = (parameters: THREE.MeshStandardMaterialParameters) => {
    const material = new THREE.MeshStandardMaterial(parameters);
    shell.push(material);
    return material;
  };
  const leather = shellMaterial({ color: '#33293d', roughness: 0.92 });
  const chrome = shellMaterial({ color: '#e9ecf3', roughness: 0.24, metalness: 0.85 });
  const barrel = shellMaterial({ color: '#241d2c', roughness: 0.5, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: '#cfd4de', roughness: 0.3, metalness: 0.8 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#9ad4ff', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, depthWrite: false });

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
  const [w, h, r] = [2.3, 1.2, 0.42];
  outline.moveTo(-w + r, -h);
  outline.lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r);
  outline.lineTo(w, h).lineTo(-w, h).lineTo(-w, -h + r);
  outline.quadraticCurveTo(-w, -h, -w + r, -h);
  const opening = new THREE.Path([new THREE.Vector2(-0.8, -0.7), new THREE.Vector2(-0.8, 0.75), new THREE.Vector2(0.8, 0.75), new THREE.Vector2(0.8, -0.7)]);
  outline.holes.push(opening);
  body.add(mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.9, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }), leather, [0, 0, -0.42]));
  body.add(mesh(new RoundedBoxGeometry(4.7, 0.4, 1.08, 4, 0.12), chrome, [0, 1.42, 0.02]));
  body.add(mesh(new RoundedBoxGeometry(4.6, 0.16, 1.02, 3, 0.07), chrome, [0, -1.27, 0.02]));
  body.add(mesh(new THREE.TorusGeometry(0.98, 0.07, 16, 48), chrome, [0, 0, 0.55]));
  const dial = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 36), chrome, [1.15, 1.7, 0.05]);
  const rewind = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 24), chrome, [-1.8, 1.72, 0]);
  const button = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 24), new THREE.MeshStandardMaterial({ color: '#e2392d', roughness: 0.35 }), [1.68, 1.68, 0.28]);
  const lever = new THREE.Group();
  lever.position.set(1.95, 1.7, -0.12);
  lever.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 24), steel));
  lever.add(mesh(new RoundedBoxGeometry(0.85, 0.09, 0.2, 3, 0.04), steel, [-0.36, 0.02, -0.24], [0, 0.45, 0]));
  body.add(dial, rewind, button, lever);

  // Gobba che copre il pentaprisma.
  const profile = (points: [number, number][]) => new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const slab = (shape: THREE.Shape, width: number, bevel: number, material: THREE.Material) => {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
    geometry.translate(0, 0, -width / 2);
    geometry.rotateY(-Math.PI / 2); // il profilo è disegnato di lato: z della macchina = x del disegno
    return mesh(geometry, material);
  };
  const cover = piece([0, 2.1, 0]);
  cover.add(slab(profile([[-0.5, 1.58], [0.5, 1.58], [0.62, 1.95], [0.12, 2.42], [-0.5, 2.2]]), 1.25, 0.06, chrome));
  cover.add(mesh(new RoundedBoxGeometry(0.62, 0.42, 0.16, 3, 0.06), barrel, [0, 1.88, -0.6]));
  const plate = document.createElement('canvas');
  plate.width = 256;
  plate.height = 72;
  const ink = plate.getContext('2d')!;
  const drawPlate = () => {
    ink.clearRect(0, 0, 256, 72);
    ink.fillStyle = '#2b1238';
    ink.font = '46px "Dela Gothic One", sans-serif';
    ink.textAlign = 'center';
    ink.fillText('LUMI', 128, 52);
    plateTexture.needsUpdate = true;
  };
  const plateTexture = new THREE.CanvasTexture(plate);
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  void document.fonts.load('46px "Dela Gothic One"').then(drawPlate, drawPlate);
  const plateMaterial = shellMaterial({ map: plateTexture, transparent: true, roughness: 0.6 });
  const name = mesh(new THREE.PlaneGeometry(1, 0.28), plateMaterial, [0, 1.78, 0.635], [-0.31, 0, 0]);
  name.position.z = 0.655;
  name.castShadow = false;
  cover.add(name);

  const prism = piece([0, 0.95, 0], 'pentaprisma');
  prism.add(slab(profile([[-0.38, 1.6], [0.42, 1.6], [0.52, 1.93], [0.1, 2.3], [-0.38, 2.12]]), 0.95, 0.01, glass));

  const mirrorPiece = piece([0, 0, 1.25], 'specchio');
  const mirror = new THREE.Group();
  mirror.position.set(0, 0.56, -0.4);
  mirror.add(mesh(new THREE.BoxGeometry(1.46, 1.42, 0.05), new THREE.MeshStandardMaterial({ color: '#f4f9ff', roughness: 0.04, metalness: 1 }), [0, -0.71, 0]));
  mirrorPiece.add(mirror);
  const MIRROR_DOWN = -Math.PI / 4;
  const MIRROR_UP = -Math.PI / 2;
  mirror.rotation.x = MIRROR_DOWN;

  // Otturatore: telaio e due tendine.
  const shutter = piece([0, 0, -2.3], 'otturatore');
  const frameShape = new THREE.Shape([new THREE.Vector2(-1.05, -0.95), new THREE.Vector2(1.05, -0.95), new THREE.Vector2(1.05, 0.95), new THREE.Vector2(-1.05, 0.95)]);
  frameShape.holes.push(new THREE.Path([new THREE.Vector2(-0.78, -0.55), new THREE.Vector2(-0.78, 0.55), new THREE.Vector2(0.78, 0.55), new THREE.Vector2(0.78, -0.55)]));
  shutter.add(mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.05, bevelEnabled: false }), steel, [0, 0, -0.5]));
  const curtainMaterial = new THREE.MeshStandardMaterial({ color: '#4a4152', roughness: 0.45, metalness: 0.5 });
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
  canister.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.3, 32), new THREE.MeshStandardMaterial({ color: '#ffc70f', roughness: 0.4 })));
  canister.add(mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.34, 32), new THREE.MeshStandardMaterial({ color: '#d3121d', roughness: 0.4 }), [0, -0.2, 0]));
  for (const y of [-0.68, 0.68]) canister.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 32), steel, [0, y, 0]));
  canister.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 16), steel, [0, 0.78, 0]));
  const spool = mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.55, 12), new THREE.MeshStandardMaterial({ color: '#2b2332', roughness: 0.6, flatShading: true }), [1.85, 0, -0.36]);
  film.add(canister, spool);

  const back = piece([0, 0, -5.6]);
  back.add(mesh(new RoundedBoxGeometry(4.6, 2.4, 0.14, 4, 0.06), leather, [0, 0, -0.62]));

  // Obiettivo.
  const lens = piece([0, 0, 3.9], 'obiettivo');
  const tube = (radius: number, depth: number, z: number, material: THREE.Material) => {
    const geometry = new THREE.CylinderGeometry(radius, radius, depth, 56, 1, true);
    geometry.rotateX(Math.PI / 2);
    lens.add(mesh(geometry, material, [0, 0, z]));
  };
  barrel.side = THREE.DoubleSide;
  tube(0.86, 1.15, 1.15, barrel);
  tube(0.9, 0.12, 0.66, chrome);
  tube(0.8, 0.3, 1.8, barrel);
  const ridge = new THREE.BoxGeometry(0.075, 0.075, 0.42);
  const ridges = new THREE.InstancedMesh(ridge, barrel, 44);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.89, Math.sin(a) * 0.89, 1.3);
    dummy.rotation.z = a;
    dummy.updateMatrix();
    ridges.setMatrixAt(i, dummy.matrix);
  }
  lens.add(ridges);
  for (const [z, radius, depth] of [[1.75, 0.74, 0.2], [1.35, 0.66, 0.13], [0.8, 0.6, 0.16]] as const) {
    const element = mesh(new THREE.SphereGeometry(1, 40, 28), glass, [0, 0, z]);
    element.scale.set(radius, radius, depth);
    element.castShadow = false;
    lens.add(element);
  }

  // Diaframma a sette lamelle, ricalcolato quando cambia apertura.
  const iris = piece([0, 0, 2.4], 'diaframma');
  const ringMesh = mesh(new THREE.TorusGeometry(0.76, 0.05, 12, 48), steel, [0, 0, 1.05]);
  iris.add(ringMesh);
  const BLADES = 7;
  const blades = Array.from({ length: BLADES }, (_, i) => {
    const blade = mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: i % 2 ? '#5a4f66' : '#6d6179', roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }), [0, 0, 1.05 + i * 0.003]);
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
    const material = new THREE.MeshBasicMaterial({ color: '#ffd52e', transparent: true, opacity: 0.55, depthTest: false });
    const tubes = lengths.map(() => {
      const tubeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 12), material);
      tubeMesh.renderOrder = 5;
      group.add(tubeMesh);
      return tubeMesh;
    });
    const count = Math.round(total * 1.6);
    const photons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 14, 10), new THREE.MeshBasicMaterial({ color: '#fffbe0', depthTest: false }), count);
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
