import * as THREE from 'three';
import { LESSONS } from '../data/lessons';
import { Reveal } from '../engine/look';
import { ISLES, type Isle } from '../models/archipelago';
import { Fotino, type Mood } from '../models/fotino';
import { createCloud, createSea, createSky } from '../models/village';
import { progress } from './progress';
import { Stage, clamp01, lerp, reducedMotion, smooth } from './stage';

const GAP = 17;
const SIDEWAYS = [0, 7, -5, 6.5, -6, 3];
const centre = (i: number) => new THREE.Vector3(SIDEWAYS[i]!, 0, -i * GAP);
const RADIUS = 6.4;

interface Shot { eye: THREE.Vector3; target: THREE.Vector3; shift: THREE.Vector2; haze?: number }

/**
 * L'arcipelago della pagina iniziale. Il mondo è una foto in bianco e nero:
 * dove passa Fotino tornano i colori, e le lezioni finite restano a colori.
 */
export function startWorld(host: HTMLElement, stops: HTMLElement[]) {
  const still = reducedMotion();
  const stage = new Stage(host, { aspect: 0.8, fov: 34, orbit: { yaw: 0.25, pitch: 0.08 } });
  stage.camera.far = 260;
  const sun = stage.atmosphere({
    sky: { top: '#8fd0ff', middle: '#fff0dc', bottom: '#cfd9b0', boxes: [{ from: [-0.6, 0.7, 0.6], size: 0.4, color: '#fff0d0', power: 3 }] },
    ambient: 0.62,
    key: { from: [-9, 13, 9], color: '#ffe8c0', power: 2.5, soft: 4 },
    back: { from: [8, 5, -10], color: '#bfe0ff', power: 0.9 },
  })!;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 });
  Object.assign(stage.look.grade, { exposure: 1.02, contact: 0.5, contactStrength: 0.9, bloom: 0.3, threshold: 1.25, saturation: 1.12, contrast: 1.08, vignette: 0.12 });
  const fog = stage.scene.fog = new THREE.Fog('#e6f4f8', 26, 135);

  const sky = createSky('#3fa6f0', '#a9dcf7', '#e6f4f8', [-0.5, 0.45, -0.7]);
  sky.scale.setScalar(2.2);
  const { sea, clock } = createSea('#1fa7c4', 420, 420, 0.5);
  sea.position.set(0, -1.25, -60);
  stage.scene.add(sky, sea);

  const reveal = stage.look.reveal = new Reveal();
  const fotino = new Fotino();
  fotino.group.visible = false;
  stage.scene.add(fotino.group);

  // Prima l'isola che si vede subito, poi le altre, un fotogramma alla volta: così la pagina non si blocca.
  const isles: (Isle | undefined)[] = LESSONS.map(() => undefined);
  const jobs = [
    ...LESSONS.map((lesson, i) => () => {
      const isle = isles[i] = ISLES[lesson.slug]();
      isle.group.position.copy(centre(i));
      isle.update(0, 0);
      stage.scene.add(isle.group);
    }),
    () => {
      const shapes = [0, 1, 2].map(createCloud);
      for (const [x, y, z, size, k] of [[-19, 10, -34, 3, 0], [17, 13, -50, 3.6, 1], [-30, 15, -78, 5, 2], [31, 17, -96, 6, 0], [5, 19, -118, 5.4, 1], [-15, 9, 14, 2.4, 2], [22, 9, -8, 2.6, 0]] as const) {
        const cloud = shapes[k]!.clone();
        cloud.position.set(x, y, z);
        cloud.scale.setScalar(size);
        stage.scene.add(cloud);
      }
    },
  ];
  jobs.shift()!();
  const build = () => { jobs.shift()?.(); if (jobs.length) setTimeout(build, 60); };
  setTimeout(build, 200);

  /** Dove sta la telecamera a ogni tappa. */
  const shotFor = (stop: HTMLElement): Shot => {
    const wide = stage.camera.aspect > 1;
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const name = stop.dataset.stop!;
    const i = LESSONS.findIndex((lesson) => lesson.slug === name);
    if (i >= 0) {
      const c = centre(i);
      const left = stop.dataset.side === 'left';
      const yaw = (left ? 1 : -1) * 0.22;
      const away = wide ? 13.6 : 16;
      return {
        eye: c.clone().add(v(Math.sin(yaw) * away, wide ? 4.6 : 5.4, Math.cos(yaw) * away)),
        target: c.clone().add(v(0, 1.25, 0)),
        shift: wide ? new THREE.Vector2(left ? 0.2 : -0.2, -0.02) : new THREE.Vector2(0, 0.17),
      };
    }
    if (name === 'arrivo') return { eye: v(-3.6, 5.6, wide ? 16 : 19), target: v(1.6, 1.4, -6), shift: wide ? new THREE.Vector2(0.27, -0.06) : new THREE.Vector2(0, 0.06) };
    if (name === 'album') return { eye: v(wide ? 15 : 9, wide ? 25 : 31, wide ? 24 : 25), target: v(1, 0, -29), shift: wide ? new THREE.Vector2(0.2, 0.07) : new THREE.Vector2(0, 0.16), haze: 260 };
    // Fra un capitolo e l'altro si vola alti.
    const to = centre(LESSONS.findIndex((lesson) => lesson.chapter === name));
    return { eye: to.clone().add(v(4, 6, 20)), target: to.clone().add(v(0, 2.2, -3)), shift: wide ? new THREE.Vector2(0.21, -0.05) : new THREE.Vector2(0, 0.02) };
  };

  let shots: Shot[] = [];
  let holds: [number, number][] = [];
  const measure = () => {
    shots = stops.map(shotFor);
    // Ogni tappa resta ferma finché il suo foglio è incollato allo schermo.
    holds = stops.map((stop) => { const { top, height } = stop.getBoundingClientRect(); const from = top + scrollY; return [from - innerHeight * 0.12, Math.max(from, from + height - innerHeight) + innerHeight * 0.12]; });
  };
  measure();
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure);

  /** Posizione lungo il viaggio: 0 è la prima tappa, 1 la seconda, e così via. */
  const where = () => {
    const y = scrollY;
    for (let i = 0; i < holds.length; i++) {
      if (y <= holds[i]![1]) {
        if (i === 0 || y >= holds[i]![0]) return i;
        const from = holds[i - 1]![1];
        return i - 1 + (y - from) / (holds[i]![0] - from);
      }
    }
    return holds.length - 1;
  };

  const done = () => LESSONS.map((lesson) => progress().tasksDone(lesson.slug).length / lesson.steps.length);
  const finished = done();
  const complete = finished.every((k) => k >= 1);
  const grown = LESSONS.map(() => 0);

  const pointer = { x: 0.5, y: 0.5, seen: 0, moved: -9 };
  addEventListener('pointermove', (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    Object.assign(pointer, { x: (event.clientX - rect.left) / rect.width, y: 1 - (event.clientY - rect.top) / rect.height, moved: now });
  }, { passive: true });

  let now = 0;
  let trip = where();
  let active = -1;
  const at = new THREE.Vector3(-0.3, 0.7, 0.1);
  const before = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const shift = new THREE.Vector2();
  const point = new THREE.Vector3();
  const marks = [...document.querySelectorAll<HTMLElement>('[data-mark]')];

  stage.onFrame((dt, time) => {
    now = time;
    clock.value = still ? 0 : time;
    const wanted = still ? Math.round(where()) : where();
    trip = still ? wanted : lerp(trip, wanted, 1 - Math.exp(-dt * 5));
    const from = Math.min(stops.length - 1, Math.floor(trip));
    const to = Math.min(stops.length - 1, from + 1);
    const k = smooth(trip - from);
    const [a, b] = [shots[from]!, shots[to]!];
    eye.lerpVectors(a.eye, b.eye, k);
    eye.y += Math.sin(k * Math.PI) * 1.6;
    target.lerpVectors(a.target, b.target, k);
    shift.lerpVectors(a.shift, b.shift, k);
    fog.far = lerp(a.haze ?? 135, b.haze ?? 135, k);
    if (!still) eye.x += Math.sin(time * 0.35) * 0.18;
    stage.aim(eye, target, shift);
    sky.position.copy(eye).setY(-1);
    sun.target.position.set(target.x, 0, Math.min(target.z, eye.z - 9));
    sun.position.copy(sun.target.position).add(point.set(-11, 16, 11));

    // Chi parla adesso?
    const current = Math.round(trip);
    if (current !== active) {
      active = current;
      const stop = stops[active]!;
      stops.forEach((other) => other.classList.toggle('is-here', other === stop));
      for (const mark of marks) mark.toggleAttribute('data-here', mark.dataset.mark === stop.dataset.stop);
      fotino.feel((stop.dataset.mood ?? 'smile') as Mood);
      if (active === 0) fotino.wave(); else fotino.talk(stop.textContent ?? '');
    }
    isles.forEach((isle, i) => {
      if (isle && !still && Math.abs(isle.group.position.z - target.z) < GAP * 2.2) isle.update(time, dt);
      const visiting = stops[active]!.dataset.stop === LESSONS[i]!.slug || (i === 0 && active === 0);
      const goal = visiting ? 1 : finished[i]!;
      grown[i] = still ? goal : lerp(grown[i]!, goal, 1 - Math.exp(-dt * (visiting ? 1.5 : 2.5)));
      const c = centre(i);
      reveal.places[i]!.set(c.x, 0.6, c.z, grown[i]! * RADIUS);
    });
    reveal.everywhere = complete ? clamp01(reveal.everywhere + dt * 0.5) : 0;

    // Fotino vola verso il suo posto accanto al fumetto, ovunque lo metta il CSS.
    const perch = stops[active]!.querySelector<HTMLElement>('[data-perch]')!.getBoundingClientRect();
    const screen = host.getBoundingClientRect();
    before.copy(at);
    const ease = still ? 1 : 1 - Math.exp(-dt * 6);
    at.x = lerp(at.x, (perch.left + perch.width / 2 - screen.left) / screen.width, ease);
    at.y = lerp(at.y, 1 - (perch.top + perch.height / 2 - screen.top) / screen.height, ease);
    at.z = lerp(at.z, perch.height / screen.height, ease);
    const { camera } = stage;
    const depth = 6;
    point.set(at.x * 2 - 1, at.y * 2 - 1, 0.5).unproject(camera).sub(camera.position).normalize();
    const forward = camera.getWorldDirection(new THREE.Vector3());
    fotino.group.position.copy(camera.position).addScaledVector(point, depth / point.dot(forward));
    // Fotino è alto circa 3.6 con ciuffo e coda.
    const size = (at.z * 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / 3.7;
    fotino.group.scale.setScalar(size);
    fotino.group.quaternion.copy(camera.quaternion);
    const speed = dt > 0 && !still ? (at.x - before.x) / dt : 0;
    fotino.group.rotateZ(THREE.MathUtils.clamp(-speed * 0.45, -0.5, 0.5));
    fotino.group.visible = true;
    const reach = 0.45;
    const curious = time - pointer.moved < 4;
    const isle = stops[active]!.dataset.side === 'left' ? 0.7 : -0.7;
    fotino.look.set(
      curious ? THREE.MathUtils.clamp((pointer.x - at.x) / reach, -1, 1) : isle * (stage.camera.aspect > 1 ? 1 : 0.2),
      curious ? THREE.MathUtils.clamp((pointer.y - at.y) / reach, -1, 1) : 0.05,
    );
    fotino.update(dt, time);
    reveal.spots[0]!.set(at.x, at.y, at.z * 0.95);
    // Anche il puntatore è un raggio di luce.
    const lit = pointer.moved > 0 && time - pointer.moved < 1.6 ? 0.13 : 0;
    pointer.seen = lerp(pointer.seen, lit, 1 - Math.exp(-dt * 5));
    reveal.spots[1]!.set(pointer.x, pointer.y, pointer.seen + 0.0001);
  });
}
