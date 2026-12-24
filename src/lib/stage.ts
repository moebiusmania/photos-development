import * as THREE from 'three';
import { skyLight, type Sky } from '../engine/environment';
import { Look } from '../engine/look';
import { soft, type SoftOptions } from '../engine/materials';

export type Vec = [number, number, number];

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface StageOptions {
  /** Proporzione per cui è pensata l'inquadratura: se lo schermo è più stretto si allarga il campo. */
  aspect?: number;
  fov?: number;
  /** Quanto si può girare intorno alla scena trascinando, in radianti. */
  orbit?: { yaw: number; pitch: number };
}

interface Atmosphere {
  /** Colori del cielo che illumina tutto. */
  sky: Sky;
  /** Forza della luce che arriva dal cielo. */
  ambient?: number;
  background?: THREE.ColorRepresentation;
  key?: { from: Vec; color?: THREE.ColorRepresentation; power: number; reach?: number; soft?: number };
  /** Luce fredda da dietro, che stacca le sagome dallo sfondo. */
  back?: { from: Vec; color?: THREE.ColorRepresentation; power: number };
}

interface Label { element: HTMLElement; anchor: THREE.Object3D | THREE.Vector3; offset: THREE.Vector3; visible: boolean }

/** Renderer, telecamera, etichette e animazioni condivisi da tutte le scene. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly look: Look;
  orbit: { yaw: number; pitch: number };
  /** Sostituibile da chi deve disegnare in più passaggi. */
  render = () => this.look.render(this.scene, this.camera);

  /** Ferma il disegno sullo schermo: mentre si espone una foto il lavoro è già abbastanza. */
  paused = false;

  private readonly host: HTMLElement;
  private readonly labelLayer = document.createElement('div');
  private readonly labels: Label[] = [];
  private readonly frameCallbacks: ((dt: number, time: number) => void)[] = [];
  private readonly tweens = new Set<(dt: number) => void>();
  private readonly eye = new THREE.Vector3(0, 2, 8);
  private readonly target = new THREE.Vector3();
  private readonly fov: number;
  private readonly aspect: number;
  private flight = 0;
  private yaw = 0;
  private pitch = 0;
  private wantedYaw = 0;
  private wantedPitch = 0;
  private time = 0;
  private last = 0;

  constructor(host: HTMLElement, { aspect = 1.45, fov = 38, orbit = { yaw: 0.6, pitch: 0.3 } }: StageOptions = {}) {
    this.host = host;
    this.aspect = aspect;
    this.fov = fov;
    this.orbit = orbit;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.look = new Look(this.renderer);
    this.look.onQuality = () => this.resize();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
    this.labelLayer.className = 'labels';
    host.prepend(this.canvas, this.labelLayer);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.listenToDrag();

    let onScreen = true;
    const updateLoop = () => {
      const run = onScreen && !document.hidden;
      this.last = 0;
      this.renderer.setAnimationLoop(run ? (now) => this.tick(now) : null);
    };
    new IntersectionObserver(([entry]) => { onScreen = entry?.isIntersecting ?? true; updateLoop(); }).observe(host);
    document.addEventListener('visibilitychange', updateLoop);
    updateLoop();
  }

  onFrame(callback: (dt: number, time: number) => void) {
    this.frameCallbacks.push(callback);
  }

  /** Anima da 0 a 1 in `seconds`. La promessa si risolve alla fine. */
  tween(seconds: number, update: (k: number) => void, ease: (k: number) => number = smooth): Promise<void> {
    return new Promise((resolve) => {
      let elapsed = 0;
      const step = (dt: number) => {
        elapsed += dt;
        const k = seconds <= 0 ? 1 : clamp01(elapsed / seconds);
        update(ease(k));
        if (k >= 1) { this.tweens.delete(step); resolve(); }
      };
      this.tweens.add(step);
    });
  }

  wait(seconds: number) {
    return this.tween(seconds, () => {});
  }

  /** Sposta la telecamera. Un nuovo volo annulla quello in corso. */
  fly(eye: Vec, target: Vec, seconds = 1.4) {
    const flight = ++this.flight;
    const fromEye = this.eye.clone();
    const fromTarget = this.target.clone();
    const toEye = new THREE.Vector3(...eye);
    const toTarget = new THREE.Vector3(...target);
    this.wantedYaw = this.wantedPitch = 0;
    return this.tween(reducedMotion() ? 0 : seconds, (k) => {
      if (flight !== this.flight) return;
      this.eye.lerpVectors(fromEye, toEye, k);
      this.target.lerpVectors(fromTarget, toTarget, k);
    });
  }

  /** Mette la telecamera qui, subito. `shift` sposta l'immagine, in frazioni dello schermo. */
  aim(eye: THREE.Vector3, target: THREE.Vector3, shift?: THREE.Vector2) {
    this.flight++;
    this.eye.copy(eye);
    this.target.copy(target);
    if (!shift) return;
    const { clientWidth: width, clientHeight: height } = this.host;
    this.camera.setViewOffset(width, height, -shift.x * width, shift.y * height, width, height);
  }

  /** Etichetta HTML agganciata a un punto della scena. */
  label(text: string, anchor: THREE.Object3D | THREE.Vector3, offset: Vec = [0, 0, 0]) {
    const element = document.createElement('span');
    element.className = 'label';
    element.textContent = text;
    element.hidden = true;
    this.labelLayer.append(element);
    const label: Label = { element, anchor, offset: new THREE.Vector3(...offset), visible: false };
    this.labels.push(label);
    return {
      show(visible = true) { label.visible = visible; element.hidden = !visible; },
      text(value: string) { element.textContent = value; },
    };
  }

  /** Oggetti sotto il puntatore, dal più vicino. */
  pick(event: PointerEvent, objects: THREE.Object3D[], recursive = true) {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    return raycaster.intersectObjects(objects, recursive);
  }

  /** Tocco breve, distinto dal trascinamento. */
  onTap(callback: (event: PointerEvent) => void) {
    let start: PointerEvent | undefined;
    this.canvas.addEventListener('pointerdown', (event) => { start = event; });
    this.canvas.addEventListener('pointerup', (event) => {
      if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 8) callback(event);
      start = undefined;
    });
  }

  /** Cielo, luce principale e controluce: l'aria che si respira nella scena. */
  atmosphere({ sky, ambient = 1, background, key, back }: Atmosphere) {
    if (background !== undefined) this.scene.background = new THREE.Color(background);
    this.scene.environment = skyLight(this.renderer, sky);
    this.scene.environmentIntensity = ambient;
    if (back) {
      const light = new THREE.DirectionalLight(back.color ?? '#a9cfff', back.power);
      light.position.set(...back.from);
      this.scene.add(light);
    }
    const sun = key && this.sun(key.from, key.power, key.reach ?? 9, key.color);
    if (sun && key?.soft) sun.shadow.radius = key.soft;
    return sun;
  }

  /** Il fondale di carta degli studi fotografici: pavimento e parete senza spigolo. */
  backdrop(color: THREE.ColorRepresentation, { y = 0, radius = 13, height = 14 } = {}) {
    const bend = 5;
    const points = [new THREE.Vector2(0.001, 0), new THREE.Vector2(radius - bend, 0)];
    for (let i = 1; i <= 14; i++) {
      const a = (i / 14) * (Math.PI / 2);
      points.push(new THREE.Vector2(radius - bend + Math.sin(a) * bend, bend - Math.cos(a) * bend));
    }
    points.push(new THREE.Vector2(radius, height));
    const paper = new THREE.Mesh(new THREE.LatheGeometry(points.reverse(), 72), soft(color, { roughness: 0.95, rim: 0, glow: 0.12, side: THREE.DoubleSide }));
    paper.position.y = y;
    paper.receiveShadow = true;
    this.scene.add(paper);
    return paper;
  }

  sun(position: Vec, intensity: number, reach: number, color: THREE.ColorRepresentation = '#fff0d8') {
    const sun = new THREE.DirectionalLight(color, intensity);
    sun.position.set(...position);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 60 });
    this.scene.add(sun, sun.target);
    return sun;
  }

  private tick(now: number) {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 1 / 60;
    if (!this.paused) this.look.measure(this.last ? (now - this.last) / 1000 : 1 / 60);
    this.last = now;
    this.time += dt;
    for (const step of [...this.tweens]) step(dt);
    for (const callback of this.frameCallbacks) callback(dt, this.time);
    this.placeCamera(dt);
    if (!this.paused) this.render();
    this.placeLabels();
  }

  private placeCamera(dt: number) {
    const ease = 1 - Math.exp(-dt * 9);
    this.yaw += (this.wantedYaw - this.yaw) * ease;
    this.pitch += (this.wantedPitch - this.pitch) * ease;
    const spherical = new THREE.Spherical().setFromVector3(this.eye.clone().sub(this.target));
    spherical.theta += this.yaw;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + this.pitch, 0.05, Math.PI - 0.05);
    this.camera.position.setFromSpherical(spherical).add(this.target);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  private placeLabels() {
    const point = new THREE.Vector3();
    const { clientWidth: width, clientHeight: height } = this.host;
    for (const { element, anchor, offset, visible } of this.labels) {
      if (!visible) continue;
      if (anchor instanceof THREE.Vector3) point.copy(anchor);
      else anchor.getWorldPosition(point);
      point.add(offset).project(this.camera);
      const x = clamp01(point.x * 0.5 + 0.5) * width;
      const y = clamp01(-point.y * 0.5 + 0.5) * height;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }

  private listenToDrag() {
    const { canvas } = this;
    // Lo scorrimento verticale resta alla pagina, così sul telefono non si resta incastrati.
    canvas.style.touchAction = 'pan-y';
    let x = 0;
    let y = 0;
    canvas.addEventListener('pointerdown', (event) => {
      x = event.clientX;
      y = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!canvas.hasPointerCapture(event.pointerId)) return;
      const { yaw, pitch } = this.orbit;
      this.wantedYaw = THREE.MathUtils.clamp(this.wantedYaw - (event.clientX - x) * 0.006, -yaw, yaw);
      this.wantedPitch = THREE.MathUtils.clamp(this.wantedPitch - (event.clientY - y) * 0.005, -pitch, pitch);
      x = event.clientX;
      y = event.clientY;
    });
  }

  private resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.look.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const half = Math.tan(THREE.MathUtils.degToRad(this.fov / 2));
    const widen = Math.max(1, this.aspect / this.camera.aspect);
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half * widen));
    this.camera.updateProjectionMatrix();
  }
}

/** Materiale opaco e morbido, da giocattolo. */
export const matte = (color: THREE.ColorRepresentation, extra: SoftOptions = {}) => soft(color, extra);

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: Vec = [0, 0, 0], rotation: Vec = [0, 0, 0]) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(...position);
  result.rotation.set(...rotation);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}
