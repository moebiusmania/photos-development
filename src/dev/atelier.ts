import * as THREE from 'three';
import { Fotino, lightFotino, type Mood } from '../models/fotino';

/** `/atelier/?modello=fotino&umore=joy` */
const query = new URLSearchParams(location.search);
const host = document.querySelector<HTMLElement>('#posa')!;
const model = query.get('modello') ?? 'fotino';

if (model === 'fotino') {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(query.get('sfondo') ?? '#000', query.has('sfondo') ? 1 : 0);
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  lightFotino(scene, renderer);
  const fotino = new Fotino();
  scene.add(fotino.group);
  const camera = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 1, 40);
  camera.position.set(0, 0, Number(query.get('distanza') ?? 13));
  fotino.feel((query.get('umore') ?? 'smile') as Mood);
  if (query.has('saluta')) fotino.wave();
  if (query.has('esulta')) fotino.cheer();
  fotino.look.set(Number(query.get('x') ?? 0.2), Number(query.get('y') ?? 0));
  if (query.has('trasparente')) fotino.halo.visible = false;
  const stop = Number(query.get('istante') ?? 1.2);
  for (let t = 0; t < stop; t += 1 / 60) fotino.update(1 / 60, t);
  renderer.render(scene, camera);
  document.body.dataset.pronto = '1';
}

const POSES: Record<string, () => Promise<{ build: () => THREE.Object3D; eye: [number, number, number]; target: [number, number, number] }>> = {
  gatto: async () => { const { createCat } = await import('../models/cat'); return { build: () => { const cat = createCat(); cat.update(1); return cat.group; }, eye: [0.6, 1.1, 3.4], target: [0, 0.6, 0] }; },
  faro: async () => { const { createLighthouse } = await import('../models/village'); return { build: createLighthouse, eye: [2, 2, 5], target: [0, 1.1, 0] }; },
};

const { ISLES } = await import('../models/archipelago');
if (model in ISLES) POSES[model] = async () => ({ build: () => { const isle = ISLES[model as keyof typeof ISLES](); isle.update(1, 0.016); return isle.group; }, eye: query.has('vicino') ? [-1.9, 3.3, 10.2] : [-2.4, 4.2, 13], target: [0, 1.45, 0] });

if (POSES[model]) {
  const { Stage } = await import('../lib/stage');
  const { build, eye, target } = await POSES[model]();
  const stage = new Stage(host, { aspect: 1, fov: 30 });
  stage.atmosphere({ sky: { top: '#cfe6ff', middle: '#fff0dc', bottom: '#e0b890' }, ambient: 0.75, key: { from: [-4, 7, 5], power: 2.6, reach: model in ISLES ? 7 : 4 }, back: { from: [4, 3, -5], power: 2 } });
  stage.backdrop(query.get('sfondo') ?? '#8fc7ea', model in ISLES ? { y: -1.6, radius: 30, height: 30 } : {});
  if (model in ISLES) Object.assign(stage.look.grade, { exposure: 1, saturation: 1.12, contrast: 1.08, bloom: 0.25, threshold: 1.35 });
  stage.scene.add(build());
  void stage.fly(eye, target, 0);
  void stage.wait(0.6).then(() => { document.body.dataset.pronto = '1'; });
}
