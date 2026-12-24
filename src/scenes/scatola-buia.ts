import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { SceneFactory } from '../lib/lesson';
import { Stage, clamp01, matte, mesh, type Vec } from '../lib/stage';
import { createIsland } from '../models/island';
import { roundBox } from '../models/kit';
import { createCloud, createLighthouse, createRock, createSea, createSky, createTrees } from '../models/village';
import { glass, metal } from '../engine/materials';
import { blurRadius, focusPower, landing } from '../physics/pinhole';

/** Profondità della scatola e lato dello schermo in fondo. Il foro è nell'origine. */
const BOX = 2.4;
const SCREEN = 2;
const HALF = SCREEN / 2;
const HOLE = { min: 0.02, start: 0.032, large: 0.26 };
const DISTANCE = { near: 2.7, start: 5, far: 7 };
const FLOOR = -1.25;

/** Punti del faro da cui partono i raggi: altezza, spostamento laterale, colore. */
const SOURCES = [
  { x: 0, y: 1.02, color: '#ff4a3d' },
  { x: 0.56, y: 0.95, color: '#ffc70f' },
  { x: 0, y: -0.9, color: '#38c172' },
];

const scene: SceneFactory = ({ host, controls, complete, isDone, say }) => {
  const stage = new Stage(host, { aspect: 1.6, fov: 36, orbit: { yaw: 0.7, pitch: 0.35 } });
  stage.atmosphere({
    sky: { top: '#8fd3ff', middle: '#fff0d8', bottom: '#b9d98a', boxes: [{ from: [-0.8, 0.6, -0.2], size: 0.45, color: '#fff0d0', power: 3 }] },
    ambient: 0.75,
    key: { from: [-7, 10, -2], color: '#ffe6bd', power: 2.9, reach: 9, soft: 4 },
    back: { from: [8, 4, 3], color: '#c4e4ff', power: 0.8 },
  });
  Object.assign(stage.look.grade, { contact: 0.4, contactStrength: 0.85, bloom: 0.45, threshold: 1.1, vignette: 0.12, blur: 0.8, focus: 15, focusRange: 16 });
  const island = createIsland(8.6, { clear: (x, z) => Math.abs(x) < 1.7 && z > -8 && z < 3.6 });
  island.position.set(0.6, FLOOR, -1);
  const { sea, clock } = createSea('#2bb0c6', 170, 170);
  sea.position.y = FLOOR - 1.45;
  const trees = createTrees([[5.4, 0, -5, 1.5], [6.6, 0, -2.6, 1.7], [4.6, 0, -7.2, 1.2], [6.2, 0, 1.6, 1.4], [5.2, 0, 4, 1.2], [-3.4, 0, -8, 1.1], [2.6, 0, -8.8, 1.3], [-1.9, 0, -9, 1.2]]);
  trees.position.y = FLOOR;
  stage.scene.add(createSky('#48aef2', '#b4e2f8', '#ffeccb', [0.9, 0.25, 0.2]), sea, island, trees);
  for (const [x, y, z, size, seed] of [[30, 9, -14, 2.6, 0], [34, 13, 10, 3, 1], [6, 11, -42, 3, 2], [-16, 14, -38, 2.4, 3], [22, 8, 26, 2.2, 4]] as const) {
    const cloud = createCloud(seed);
    cloud.position.set(x, y, z);
    cloud.rotation.y = -Math.PI / 2 * (x > 20 ? 1 : 0);
    cloud.scale.setScalar(size);
    stage.scene.add(cloud);
  }

  const lighthouse = createLighthouse();
  lighthouse.position.y = -1.06;
  const rock = createRock(0.95, 0.24, 4);
  rock.position.y = FLOOR - 0.03;
  const subject = new THREE.Group();
  subject.add(lighthouse, rock);
  stage.scene.add(subject);

  // L'immagine è vera: una telecamera nel foro guarda il faro.
  const eye = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(HALF / BOX)), 1, 0.05, 200);
  const view = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 });
  const uniforms = { image: { value: view.texture }, blur: { value: 0 }, gain: { value: 1 } };
  const blurShader = `uniform sampler2D image; uniform float blur; uniform float gain;
    vec3 projected(vec2 uv){
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 56; i++) {
        float k = float(i) + 0.5;
        float a = k * 2.39996;
        sum += texture2D(image, uv + vec2(cos(a), sin(a)) * sqrt(k / 56.0) * blur).rgb;
      }
      return sum / 56.0 * gain;
    }`;
  // Sullo schermo ogni punto (x, y) riceve la luce arrivata dalla direzione (−x, −y).
  const screenMaterial = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; ${blurShader}
      void main(){ gl_FragColor = vec4(projected(0.5 - vP / ${SCREEN.toFixed(1)}), 1.0);
      #include <colorspace_fragment>
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN, SCREEN), screenMaterial);
  screen.position.z = BOX;
  stage.scene.add(screen);

  // Lo schermo visto da dietro, sempre in primo piano in un angolo.
  const inset = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; ${blurShader}
      void main(){ gl_FragColor = vec4(projected(1.0 - vUv), 1.0);
      #include <colorspace_fragment>
      }`,
    depthTest: false,
  }));

  // La scatola di cartone, senza la parete verso di noi.
  const cardboard = matte('#d9a066', { roughness: 0.95, grain: 0.3, grainScale: [2, 26, 26], rim: 0.12, side: THREE.DoubleSide });
  const edge = matte('#c98f54', { roughness: 1, grain: 0.7, grainScale: [30, 30, 30], rim: 0.1 });
  const dark = matte('#3b2745', { side: THREE.DoubleSide, rim: 0.05 });
  const tape = matte('#f6e3b8', { roughness: 0.35, transparent: true, opacity: 0.86 });
  const wall = 0.07;
  const box = new THREE.Group();
  const panel = (w: number, h: number, d: number, position: Vec, material: THREE.Material = cardboard, rotation?: Vec) => box.add(mesh(roundBox(w, h, d, 0.022, 2), material, position, rotation));
  panel(SCREEN + wall * 2, wall, BOX + 0.04, [0, HALF + wall / 2, BOX / 2]);
  panel(SCREEN + wall * 2, wall, BOX + 0.04, [0, -HALF - wall / 2, BOX / 2]);
  panel(wall, SCREEN, BOX, [HALF + wall / 2, 0, BOX / 2]);
  panel(0.02, SCREEN - 0.02, BOX - 0.02, [HALF - 0.005, 0, BOX / 2], dark);
  // Il bordo tagliato mostra le ondine del cartone.
  for (const y of [HALF + wall / 2, -HALF - wall / 2]) panel(0.02, wall * 0.7, BOX, [-HALF - wall - 0.004, y, BOX / 2], edge);
  // Alette aperte e nastro adesivo.
  panel(0.66, 0.05, BOX * 0.96, [HALF + 0.3, HALF + 0.22, BOX / 2], cardboard, [0, 0, 0.7]);
  panel(SCREEN * 0.94, 0.05, 0.6, [0, HALF + 0.22, BOX + 0.24], cardboard, [-0.75, 0, 0]);
  panel(0.3, 0.012, BOX + 0.07, [-0.1, HALF + wall + 0.004, BOX / 2], tape);
  panel(0.3, 0.5, 0.012, [-0.1, HALF - 0.17, -0.012], tape);
  const front = new THREE.Shape();
  front.moveTo(-HALF - wall, -HALF - wall);
  front.lineTo(HALF + wall, -HALF - wall);
  front.lineTo(HALF + wall, HALF + wall);
  front.lineTo(-HALF - wall, HALF + wall);
  front.holes.push(new THREE.Path().absarc(0, 0, 0.42, 0, Math.PI * 2));
  box.add(mesh(new THREE.ExtrudeGeometry(front, { depth: 0.05, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 40 }), cardboard, [0, 0, 0.012]));
  for (const [x, y, w, h] of [[0, HALF + 0.03, SCREEN + 0.24, 0.13], [0, -HALF - 0.03, SCREEN + 0.24, 0.13], [HALF + 0.03, 0, 0.13, SCREEN], [-HALF - 0.03, 0, 0.13, SCREEN]] as const) {
    panel(w, h, 0.13, [x, y, BOX]);
  }
  // Due libri fanno da piedistallo.
  for (const [i, colour] of ['#e8604c', '#3f8ee0'].entries()) panel(SCREEN * 0.86, 0.085, 1.5, [0.05 * i, -HALF - wall - 0.045 - i * 0.087, BOX / 2 + 0.1 * i], matte(colour, { roughness: 0.6 }), [0, 0.12 * i - 0.05, 0]);
  stage.scene.add(box);

  // Il dischetto di alluminio con il foro, ricostruito quando il foro cambia.
  const foil = metal('#eef2f8', 0.32);
  foil.side = THREE.DoubleSide;
  const plate = mesh(new THREE.RingGeometry(HOLE.start, 0.5, 64), foil, [0, 0, -0.02]);
  stage.scene.add(plate);
  const lens = new THREE.Group();
  const lensGlass = mesh(new THREE.SphereGeometry(1, 40, 28), glass('#a9e2ff', 0.5));
  lensGlass.castShadow = false;
  lens.add(lensGlass, mesh(new THREE.TorusGeometry(1.03, 0.13, 16, 48), metal('#ffcf5a', 0.25)));
  stage.scene.add(lens);

  // I raggi: per ogni punto un ventaglio che attraversa il foro, più quelli che sbattono sul cartone.
  const FAN = [-1, 0, 1];
  const rays = new THREE.Group();
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const segment = (color: string, opacity: number) => {
    const ray = new THREE.Mesh(cylinder, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(opacity < 1 ? 1 : 2.4), transparent: opacity < 1, opacity }));
    rays.add(ray);
    return ray;
  };
  const place = (ray: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, radius: number) => {
    ray.position.lerpVectors(from, to, 0.5);
    ray.scale.set(radius, from.distanceTo(to), radius);
    ray.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  };
  const bundles = SOURCES.map((source) => ({
    ...source,
    fan: FAN.map(() => [segment(source.color, 1), segment(source.color, 1)] as const),
    blocked: [0.55, -0.55, 0.85, -0.85].map(() => segment(source.color, 0.3)),
  }));
  const photons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.7, 1.9) }), SOURCES.length * 4);
  rays.add(photons);
  stage.scene.add(rays);

  const labels = {
    hole: stage.label('foro', new THREE.Vector3(0, 0.62, -0.1)),
    screen: stage.label('schermo', new THREE.Vector3(0, HALF + 0.3, BOX)),
  };
  host.insertAdjacentHTML('beforeend', '<div class="inset" aria-hidden="true"><span>Lo schermo visto da dietro</span></div>');
  const insetElement = host.querySelector<HTMLElement>('.inset')!;

  const state = { raysOn: false, hole: HOLE.start, distance: DISTANCE.start, lens: false, focus: 3 };
  const shown = { hole: HOLE.start, distance: DISTANCE.start, lens: 0, rays: 0 };
  let step = 'raggi';

  const power = () => (state.lens ? focusPower(state.focus, BOX) : 0);
  const blurNow = () => blurRadius({ hole: state.hole, distance: state.distance, box: BOX, power: power() });

  const updateRays = (time: number) => {
    rays.visible = shown.rays > 0.01;
    if (!rays.visible) return;
    const z = -shown.distance;
    const optics = { distance: shown.distance, box: BOX, power: power() };
    const dummy = new THREE.Object3D();
    let photon = 0;
    for (const { x, y, fan, blocked } of bundles) {
      const source = new THREE.Vector3(x, y, z);
      FAN.forEach((offset, i) => {
        const hole = offset * shown.hole;
        const through = new THREE.Vector3(0, hole, 0);
        const end = new THREE.Vector3(
          landing({ source: x, hole: 0, ...optics }),
          landing({ source: y, hole, ...optics }),
          BOX - 0.01,
        );
        const reach = new THREE.Vector3().lerpVectors(source, through, clamp01(shown.rays * 2));
        place(fan[i]![0], source, reach, 0.011);
        fan[i]![1].visible = shown.rays > 0.5;
        if (shown.rays > 0.5) place(fan[i]![1], through, new THREE.Vector3().lerpVectors(through, end, clamp01(shown.rays * 2 - 1)), 0.011);
        if (i === 1) {
          for (let n = 0; n < 4; n++) {
            const k = (time * 0.35 + n / 4) % 1;
            const split = shown.distance / (shown.distance + BOX);
            if (k < split) dummy.position.lerpVectors(source, through, k / split);
            else dummy.position.lerpVectors(through, end, (k - split) / (1 - split));
            dummy.scale.setScalar(shown.rays >= 1 ? 1 : 0.0001);
            dummy.updateMatrix();
            photons.setMatrixAt(photon++, dummy.matrix);
          }
        }
      });
      [0.55, -0.55, 0.85, -0.85].forEach((height, i) => {
        blocked[i]!.visible = step === 'raggi';
        place(blocked[i]!, source, new THREE.Vector3().lerpVectors(source, new THREE.Vector3(0, height, 0), clamp01(shown.rays * 2)), 0.007);
      });
    }
    photons.instanceMatrix.needsUpdate = true;
  };

  let drawnHole = 0;
  stage.onFrame((dt, time) => {
    clock.value = time;
    const ease = 1 - Math.exp(-dt * 10);
    shown.hole += (state.hole - shown.hole) * ease;
    shown.distance += (state.distance - shown.distance) * ease;
    shown.lens += ((state.lens ? 1 : 0) - shown.lens) * ease;
    shown.rays = clamp01(shown.rays + (state.raysOn ? dt / 1.1 : -dt * 3));
    subject.position.z = -shown.distance;

    if (Math.abs(drawnHole - shown.hole) > 0.0005) {
      drawnHole = shown.hole;
      plate.geometry.dispose();
      plate.geometry = new THREE.RingGeometry(drawnHole, 0.5, 64);
    }
    lens.visible = shown.lens > 0.01;
    lens.scale.set(0.31, 0.31, 0.12).multiplyScalar(Math.max(0.001, shown.lens));
    lens.position.x = (1 - shown.lens) * -1.2;

    const optics = { hole: shown.hole, distance: shown.distance, box: BOX, power: power() };
    uniforms.blur.value = blurRadius(optics) / SCREEN;
    // Più il foro è grande, più luce entra. L'occhio si abitua: la differenza vera sarebbe ancora più forte.
    uniforms.gain.value = Math.min(1.25, 0.24 + (shown.hole / 0.1) ** 1.1 * 0.68);
    updateRays(time);
  });

  stage.render = () => {
    const { renderer } = stage;
    const hidden = [box, plate, lens, rays, screen];
    const were = hidden.map((object) => object.visible);
    hidden.forEach((object) => { object.visible = false; });
    renderer.setRenderTarget(view);
    renderer.render(stage.scene, eye);
    renderer.setRenderTarget(null);
    hidden.forEach((object, i) => { object.visible = were[i]!; });
    stage.look.render(stage.scene, stage.camera);

    const area = host.getBoundingClientRect();
    const frame = insetElement.getBoundingClientRect();
    const [x, y, w, h] = [frame.left - area.left, area.bottom - frame.bottom, frame.width, frame.height];
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    inset.render(renderer);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, area.width, area.height);
    renderer.autoClear = true;
  };

  const holeSlider = () => controls.slider({
    label: 'Quanto è grande il foro?', min: HOLE.min, max: HOLE.large, value: state.hole, ends: ['piccolissimo', 'enorme'],
    onInput(value) {
      state.hole = value;
      if (value <= 0.045) { complete('foro'); say('Ora il faro è nitido, però guarda com’è diventato buio.'); }
      else if (value > 0.16) say('Che luce! Ma ogni punto è diventato una macchia.', 'wow');
      else say('');
    },
  });

  const lensControls = () => {
    controls.clear();
    const check = () => {
      if (!state.lens) return;
      if (blurNow() < 0.022) { complete('lente'); say('A fuoco! Foro grande, tanta luce e immagine nitida.'); }
      else say('La lente c’è, ma il faro è sfocato. Gira l’anello!', 'wow');
    };
    controls.button(state.lens ? 'Togli la lente' : 'Monta la lente', () => {
      state.lens = !state.lens;
      say('');
      lensControls();
      check();
    }, state.lens ? 'light' : 'tint');
    const ring = controls.slider({
      label: 'Anello di messa a fuoco', min: 2.4, max: 7.5, value: state.focus, ends: ['vicino', 'lontano'],
      onInput(value) { state.focus = value; check(); },
    });
    ring.input.disabled = !state.lens;
  };

  return {
    enter(next) {
      step = next;
      Object.assign(state, { raysOn: next !== 'raggi' || isDone('raggi'), hole: HOLE.start, distance: DISTANCE.start, lens: false, focus: 2.8 });
      insetElement.hidden = next === 'raggi';
      labels.hole.show(next === 'raggi' || next === 'foro');
      labels.screen.show(next === 'raggi' || next === 'capovolta');

      switch (next) {
        case 'raggi':
          void stage.fly([-9.4, 2.9, -2.3], [0, 0.25, -1.35]);
          say('Ciao, sono Fotino, un raggio di luce! Vieni con me dentro la scatola?');
          controls.button('Accendi i raggi', () => {
            state.raysOn = true;
            shown.rays = 0;
            say('Quasi tutti sbattono contro il cartone. Dal foro ne passano pochissimi!', 'wow');
            complete('raggi');
          });
          break;
        case 'capovolta': {
          void stage.fly([-5.9, 2.4, 6.9], [0.35, 0.1, 0.3]);
          const answer = controls.choice({
            label: 'Il tetto rosso del faro finisce…',
            options: [{ value: 'alto', label: 'in alto' }, { value: 'basso', label: 'in basso' }],
            value: null,
            onChange(value) {
              if (value === 'basso') {
                answer.mark('basso', 'is-right');
                say('Esatto! E anche la bandierina gialla ha cambiato lato: destra e sinistra si scambiano.');
                complete('capovolta');
              } else {
                say('Segui il raggio rosso: parte dal tetto, passa dal foro e poi continua a scendere.', 'wow');
              }
            },
          });
          break;
        }
        case 'foro':
          state.hole = 0.2;
          void stage.fly([-10.9, 2.5, -0.2], [0, -0.12, -0.95]);
          holeSlider();
          break;
        case 'distanza':
          state.distance = DISTANCE.far;
          void stage.fly([-13.6, 3.4, -1.2], [0, -0.35, -1.9]);
          controls.slider({
            label: 'Distanza del faro', min: DISTANCE.near, max: DISTANCE.far, value: state.distance, ends: ['vicino', 'lontano'],
            onInput(value) {
              state.distance = value;
              if (value < 3.05) { complete('distanza'); say('Riempie tutto lo schermo! I fotografi fanno così: due passi avanti.'); }
              else say('');
            },
          });
          break;
        case 'lente':
          state.hole = HOLE.large;
          void stage.fly([-10.9, 2.5, -0.2], [0, -0.12, -0.95]);
          say('Il foro è enorme e l’immagine è tutta sfocata. Serve un aiuto!', 'wow');
          lensControls();
          break;
      }
    },
  };
};

export default scene;
