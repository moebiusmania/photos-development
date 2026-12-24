import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { sound } from '../lib/audio';
import { readTarget } from '../lib/film-camera';
import type { SceneFactory } from '../lib/lesson';
import { photoTexture } from '../lib/photo';
import { progress } from '../lib/progress';
import { Stage, clamp01, lerp, matte, mesh, reducedMotion, smooth, type Vec } from '../lib/stage';
import { glass, metal } from '../engine/materials';
import { createInstantCamera } from '../models/instant-camera';
import { roundBox, turned } from '../models/kit';
import { LIGHTS, dyesThatRise, resultColour, temperatureLook, type Temperature } from '../physics/instant';

/** La foto: cornice bianca con il bordo largo in basso. */
const CARD = { width: 2, height: 2.42, image: 1.74, imageY: 0.21 };
const DEVELOP_SECONDS = 14;
const DEVELOP_MINUTES = 15;

type LayerId = 'finestra' | 'tela' | 'blu' | 'verde' | 'rosso' | 'fondo';
interface LayerInfo { value: LayerId; label: string; name: string; colour: string; dye?: string; text: string }
const LAYERS: LayerInfo[] = [
  { value: 'finestra', label: 'Finestra', name: 'finestra', colour: '#dff4ff', text: 'Una finestra trasparente: protegge la foto e ti lascia guardare dentro.' },
  { value: 'tela', label: 'Tela', name: 'tela', colour: '#fffdf6', text: 'La tela bianca: i coloranti che salgono si fermano qui e formano la tua foto.' },
  { value: 'blu', label: 'Blu', name: 'guardiano del blu', colour: '#2f6fe4', dye: '#ffd21f', text: 'Questo guardiano vede solo la luce blu. Sotto di lui c’è il colorante giallo.' },
  { value: 'verde', label: 'Verde', name: 'guardiano del verde', colour: '#35ad5b', dye: '#e6249a', text: 'Questo vede solo la luce verde. Sotto di lui c’è il colorante magenta.' },
  { value: 'rosso', label: 'Rosso', name: 'guardiano del rosso', colour: '#e2392d', dye: '#13b1dd', text: 'Questo vede solo la luce rossa. Sotto di lui c’è il colorante ciano, un azzurro.' },
  { value: 'fondo', label: 'Fondo', name: 'fondo nero', colour: '#1f1629', text: 'Il fondo nero non fa passare la luce: così la foto si può sviluppare anche fuori dalla macchina.' },
];

const LIGHT_STORIES: Record<string, string> = {
  rossa: 'Il guardiano del rosso trattiene il ciano. Salgono giallo e magenta, e insieme fanno… rosso!',
  verde: 'Il guardiano del verde trattiene il magenta. Salgono giallo e ciano, e insieme fanno… verde!',
  blu: 'Il guardiano del blu trattiene il giallo. Salgono magenta e ciano, e insieme fanno… blu!',
  gialla: 'La luce gialla è rossa e verde insieme: due guardiani al lavoro. Sale solo il giallo!',
  bianca: 'Nella luce bianca ci sono tutti i colori. Nessun colorante sale e la tela resta bianca!',
  nessuna: 'Al buio nessun guardiano si sveglia. Salgono tutti e tre i coloranti e viene nero!',
};

const instantShader = `
  uniform sampler2D photo; uniform float developed; uniform vec3 tint; uniform float contrast; uniform float lift; uniform float shaken;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
  vec3 instant(){
    // La foto è 4:3, la finestra è quadrata: si tiene il centro.
    vec3 photoTone = texture2D(photo, vec2(0.125 + vUv.x * 0.75, vUv.y)).rgb;
    vec3 final = ((photoTone - 0.5) * contrast + 0.5 + lift) * tint;
    float grey = dot(final, vec3(0.299, 0.587, 0.114));
    float k = clamp(developed + (noise(vUv * 5.0) - 0.5) * 0.12 * (1.0 - developed), 0.0, 1.0);
    vec3 pale = mix(vec3(grey), final, smoothstep(0.35, 1.0, k));
    vec3 veil = mix(vec3(0.36, 0.43, 0.47), vec3(0.62, 0.68, 0.7), smoothstep(0.0, 0.45, k));
    vec3 color = mix(veil, pale, smoothstep(0.12, 0.95, k));
    float bubbles = smoothstep(0.74 - shaken * 0.12, 0.8 - shaken * 0.12, noise(vUv * 9.0 + 3.0)) * min(1.0, shaken);
    return mix(color, vec3(0.93, 0.9, 0.82), bubbles * smoothstep(0.2, 0.8, k) * 0.85);
  }`;

const createInstantMaterial = (photo: THREE.Texture) => new THREE.ShaderMaterial({
  uniforms: {
    photo: { value: photo }, developed: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) },
    contrast: { value: 1 }, lift: { value: 0 }, shaken: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // I toni della foto sono già in sRGB: si scrivono così come sono.
  fragmentShader: `${instantShader} void main(){ gl_FragColor = vec4(clamp(instant(), 0.0, 1.0), 1.0); }`,
});

const scene: SceneFactory = ({ host, controls, complete, say }) => {
  const stage = new Stage(host, { aspect: 1.45, fov: 34, orbit: { yaw: 0.8, pitch: 0.35 } });
  stage.atmosphere({
    sky: { top: '#ffffff', middle: '#fbf6f2', bottom: '#ffe9b8' },
    ambient: 0.72,
    key: { from: [-5, 9, 7], color: '#fff6e8', power: 1.9, reach: 8, soft: 6 },
    back: { from: [6, 5, -7], color: '#ffc9ea', power: 2 },
  });
  Object.assign(stage.look.grade, { exposure: 1, contact: 0.5, contactStrength: 0.95, bloom: 0.28, threshold: 1.4, saturation: 1.14, contrast: 1.1, vignette: 0.14 });
  stage.backdrop('#ffc21f', { radius: 24, height: 22 });
  host.insertAdjacentHTML('beforeend', '<div class="flash" aria-hidden="true"></div>');
  const flash = host.querySelector<HTMLElement>('.flash')!;

  // ───── La macchina istantanea ─────
  const instant = createInstantCamera();
  const { group: camera, button: redButton, bulb } = instant;
  const dark = matte('#3d2a55', { roughness: 0.45, rim: 0.4 });
  stage.scene.add(camera);
  let effort = 0;

  // ───── La foto ─────
  const photo = photoTexture();
  const cardMaterial = createInstantMaterial(photo);
  const card = new THREE.Group();
  card.add(mesh(roundBox(CARD.width, CARD.height, 0.07, 0.035, 3), matte('#fffdf8', { roughness: 0.55 })));
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(CARD.image, CARD.image), cardMaterial);
  picture.position.set(0, CARD.imageY, 0.038);
  card.add(picture);
  stage.scene.add(card);

  // ───── Il panino di strati ─────
  const sandwich = new THREE.Group();
  sandwich.position.y = 0.2;
  const slabs = LAYERS.map((layer) => {
    const group = new THREE.Group();
    group.userData.layer = layer.value;
    const clear = layer.value === 'finestra';
    group.add(mesh(roundBox(3.6, 0.15, 3.6, 0.07, 4), clear ? glass('#dff4ff', 0.4) : matte(layer.colour, { roughness: 0.32, rim: 0.4, glow: 0.12 })));
    if (layer.dye) group.add(mesh(roundBox(3.56, 0.11, 3.56, 0.05, 4), matte(layer.dye, { roughness: 0.28, rim: 0.4, glow: 0.2 }), [0, -0.13, 0]));
    sandwich.add(group);
    return { ...layer, group };
  });
  stage.scene.add(sandwich);
  const slabLabels = Object.fromEntries(slabs.map(({ value, name, group }) => [value, stage.label(name, group, [2.3, 0.05, 1.8])])) as Record<LayerId, ReturnType<Stage['label']>>;

  // ───── I rulli ─────
  const press = new THREE.Group();
  const steel = metal('#eceff6', 0.2);
  const rollers = [1, -1].map((side) => {
    const roller = new THREE.Group();
    roller.position.set(0, 1.2 + side * 0.4, 0);
    roller.add(mesh(turned([[0, -1.6], [0.34, -1.6], [0.34, 1.6], [0, 1.6]], 0.06, 48), steel, [0, 0, 0], [Math.PI / 2, 0, 0]));
    // Una riga scura fa vedere che gira.
    roller.add(mesh(roundBox(0.06, 0.69, 3.0, 0.02), matte('#ff7a5c', { roughness: 0.4 })));
    for (const z of [-1.7, 1.7]) roller.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 16), dark, [0, 0, z], [Math.PI / 2, 0, 0]));
    press.add(roller);
    return roller;
  });
  for (const z of [-1.86, 1.86]) press.add(mesh(roundBox(0.7, 2.25, 0.26, 0.12, 5), dark, [0, 1.05, z]));
  const feed = new THREE.Group();
  const FEED = { width: 2.6, length: 3.2, pod: 0.5 };
  feed.add(mesh(roundBox(FEED.length, 0.05, FEED.width, 0.02), dark, [-FEED.length / 2, -0.07, 0]));
  const cover = mesh(roundBox(FEED.length, 0.03, FEED.width, 0.01), glass('#e9f7ff', 0.22), [-FEED.length / 2, 0.06, 0]);
  cover.castShadow = false;
  feed.add(cover);
  for (const z of [-1, 1]) feed.add(mesh(roundBox(FEED.length, 0.15, 0.14, 0.02), matte('#ffffff'), [-FEED.length / 2, 0, z * (FEED.width / 2 - 0.07)]));
  feed.add(mesh(roundBox(0.14, 0.15, FEED.width, 0.02), matte('#ffffff'), [-FEED.length + 0.07, 0, 0]));
  const paste = matte('#5fd6e6', { roughness: 0.12, glow: 0.2, rim: 0.5 });
  const pod = mesh(new THREE.CapsuleGeometry(0.17, FEED.width - 0.75, 8, 20), paste, [-FEED.pod / 2, 0.02, 0], [Math.PI / 2, 0, 0]);
  const spread = mesh(new THREE.BoxGeometry(1, 0.05, FEED.width - 0.3), paste, [0, 0, 0]);
  const wave = mesh(new THREE.CapsuleGeometry(0.1, FEED.width - 0.55, 8, 16), paste, [0, 0.02, 0], [Math.PI / 2, 0, 0]);
  feed.add(pod, spread, wave);
  press.add(feed);
  stage.scene.add(press);
  const podLabel = stage.label('bustina', pod, [0, 0.55, 0]);
  const rollerLabel = stage.label('rulli', rollers[0]!, [0, 0.62, 0]);

  // ───── I guardiani visti di lato ─────
  const section = new THREE.Group();
  const WIDE = 6.4;
  const rows = [
    { id: 'tela' as const, y: 4.35, h: 0.5 },
    { id: 'blu' as const, y: 3.15, h: 0.42 },
    { id: 'verde' as const, y: 2.0, h: 0.42 },
    { id: 'rosso' as const, y: 0.85, h: 0.42 },
  ];
  const canvasMaterial = matte('#ffffff', { roughness: 0.5 });
  const guards: { id: 'blu' | 'verde' | 'rosso'; material: THREE.MeshStandardMaterial; eyes: THREE.Group; lids: THREE.Group }[] = [];
  for (const { id, y, h } of rows) {
    const info = LAYERS.find((layer) => layer.value === id)!;
    if (id === 'tela') {
      section.add(mesh(roundBox(WIDE, h, 1.5, 0.14, 6), canvasMaterial, [0, y, 0]));
      continue;
    }
    const material = matte(info.colour, { roughness: 0.36, rim: 0.45, glow: 0.1, emissive: info.colour, emissiveIntensity: 0 });
    section.add(mesh(roundBox(WIDE, h + 0.1, 1.5, 0.24, 8), material, [0, y, 0]));
    // Gli occhi dei guardiani: chiusi finché non arriva la loro luce.
    const eyes = new THREE.Group();
    const lids = new THREE.Group();
    eyes.position.set(0, y + 0.1, 0.7);
    for (const x of [-0.3, 0.3]) {
      const ball = mesh(new THREE.SphereGeometry(0.29, 32, 22), matte('#ffffff', { roughness: 0.25, rim: 0 }), [x, 0, 0]);
      ball.scale.set(1, 1.08, 0.62);
      const pupil = mesh(new THREE.SphereGeometry(0.155, 28, 18), matte('#1a0c22', { roughness: 0.12, rim: 0 }), [x - x * 0.18, 0.03, 0.115]);
      pupil.scale.z = 0.55;
      const glint = mesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }), [x - x * 0.18 - 0.055, 0.1, 0.195]);
      glint.castShadow = false;
      eyes.add(ball, pupil, glint);
      const lash = mesh(new THREE.TorusGeometry(0.19, 0.032, 10, 24, Math.PI * 0.8), matte('#1a0c22', { rim: 0 }), [x, 0.06, 0.05], [0, 0, Math.PI * 1.1]);
      lids.add(lash);
    }
    for (const x of [-0.78, 0.78]) {
      const cheek = mesh(new THREE.SphereGeometry(0.13, 18, 12), matte(new THREE.Color(info.colour).lerp(new THREE.Color('#ffffff'), 0.35), { rim: 0 }), [x, y - 0.03, 0.72]);
      cheek.scale.set(1.2, 0.7, 0.3);
      cheek.castShadow = false;
      section.add(cheek);
    }
    lids.position.copy(eyes.position);
    section.add(eyes, lids);
    guards.push({ id, material, eyes, lids });
  }
  section.add(mesh(roundBox(WIDE, 0.22, 1.4, 0.06), matte('#1f1629'), [0, 0.12, 0]));
  const DOTS = 26;
  const dyes = (['blu', 'verde', 'rosso'] as const).map((id, column) => {
    const colour = LAYERS.find((layer) => layer.value === id)!.dye!;
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 20, 14), matte(colour, { roughness: 0.18, rim: 0.5, glow: 0.2 }), DOTS);
    dots.frustumCulled = false;
    dots.castShadow = true;
    section.add(dots);
    const home = rows.find((row) => row.id === id)!.y - 0.46;
    return {
      id, dots, rise: 0,
      spots: Array.from({ length: DOTS }, (_, i) => ({
        x: ((i + 0.5) / DOTS - 0.5) * (WIDE - 0.5),
        y: home + (i % 2) * 0.12,
        z: ((i * 7) % 5) * 0.13 - 0.05,
        delay: ((i * 11 + column * 5) % DOTS) / DOTS,
      })),
    };
  });
  const setGuard = (guard: (typeof guards)[number], awake: number) => {
    guard.material.emissiveIntensity = awake * 0.55;
    guard.eyes.visible = awake > 0.05;
    guard.eyes.scale.y = Math.max(0.05, awake);
    guard.lids.visible = !guard.eyes.visible;
  };
  const RAYS = 60;
  const raysMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const rays = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.04, 0.32, 4, 8), raysMaterial, RAYS);
  rays.frustumCulled = false;
  section.add(rays);
  stage.scene.add(section);
  const sectionLabels = [
    stage.label('tela', new THREE.Vector3(-2.5, 4.35, 0.75)),
    stage.label('vede il blu', new THREE.Vector3(-2.2, 3.15, 0.75)),
    stage.label('vede il verde', new THREE.Vector3(-2.2, 2, 0.75)),
    stage.label('vede il rosso', new THREE.Vector3(-2.2, 0.85, 0.75)),
  ];

  const state = { visit: 0, open: 0, feed: 0, developing: false, developed: 0, temperature: 'giusto' as Temperature, wave: 0, rain: 0 };
  const shown = { open: 0, feed: 0 };
  let step = 'scatta';
  let minutes: { set: (text: string) => void } | undefined;
  const dummy = new THREE.Object3D();

  const finishDeveloping = () => {
    state.developing = false;
    const { temperature } = state;
    if (temperature === 'freddo') say('Pronta! Ma con il freddo è venuta pallida e verdina.');
    else if (temperature === 'caldo') say('Pronta! Con il caldo è diventata giallo-rossa. Che effetto!');
    else say('Pronta! Colori perfetti. E non hai dovuto fare niente.', 'wow');
    controls.clear();
    controls.button('Mettila nell’album', () => {
      controls.clear();
      savePicture();
      say('Fatto! La trovi nel tuo album, insieme alle altre.');
      complete('attesa');
      controls.button('Sviluppane un’altra', () => api.enter('attesa'), 'light');
    });
    controls.button('Riprova', () => api.enter('attesa'), 'light');
  };

  stage.onFrame((dt, time) => {
    const ease = 1 - Math.exp(-dt * 7);
    if (camera.visible) instant.update(dt, time, effort);

    if (sandwich.visible) {
      shown.open += (state.open - shown.open) * ease;
      slabs.forEach(({ group }, i) => { group.position.y = (LAYERS.length - 1 - i) * lerp(0.2, 0.86, shown.open); });
    }

    if (press.visible) {
      const before = shown.feed;
      shown.feed += (state.feed - shown.feed) * ease;
      const travel = shown.feed * (FEED.length + 0.5);
      feed.position.set(travel, 1.2, 0);
      const turn = ((shown.feed - before) * (FEED.length + 0.5)) / 0.34;
      rollers[0]!.rotation.z += turn;
      rollers[1]!.rotation.z -= turn;
      // Quanta foto è già passata sotto i rulli, dal bordo con la bustina.
      const passed = Math.min(travel, FEED.length - 0.25);
      const burst = smooth((passed - 0.08) / 0.4);
      pod.scale.set(1 - burst * 0.95, 1, 1 - burst * 0.95);
      pod.visible = burst < 0.98;
      const length = Math.max(0.001, passed - 0.12);
      spread.visible = wave.visible = burst > 0.02;
      spread.scale.x = length;
      spread.position.x = -0.12 - length / 2;
      wave.position.x = -0.12 - length;
      wave.scale.setScalar(passed >= FEED.length - 0.26 ? 0.4 : Math.min(1, burst + 0.3));
    }

    if (section.visible) {
      for (const dye of dyes) {
        dye.spots.forEach((spot, i) => {
          const k = smooth((dye.rise * 1.8 - spot.delay * 0.8));
          dummy.position.set(spot.x + Math.sin(k * Math.PI * 2 + i) * 0.1, lerp(spot.y, 4.4 + (i % 3) * 0.06, k), lerp(spot.z, 0.72, Math.sin(k * Math.PI) * 1.2));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(k > 0.97 ? 0.0001 : 1);
          dummy.updateMatrix();
          dye.dots.setMatrixAt(i, dummy.matrix);
        });
        dye.dots.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < RAYS; i++) {
        const k = (time * 0.9 + ((i * 37) % RAYS) / RAYS) % 1;
        dummy.position.set((((i * 23) % RAYS) / RAYS - 0.5) * (WIDE - 0.4), lerp(7.2, 0.4, k), 0.95);
        dummy.scale.setScalar(state.rain > 0.02 ? state.rain : 0.0001);
        dummy.updateMatrix();
        rays.setMatrixAt(i, dummy.matrix);
      }
      rays.instanceMatrix.needsUpdate = true;
    }

    if (step === 'attesa') {
      state.wave = Math.max(0, state.wave - dt);
      const swing = reducedMotion() ? 0 : Math.sin(time * 22) * Math.min(1, state.wave) * 0.45;
      card.rotation.set(-0.12, swing * 0.5, swing);
      if (state.developing) {
        state.developed = Math.min(1, state.developed + dt / DEVELOP_SECONDS);
        minutes?.set(String(Math.round(state.developed * DEVELOP_MINUTES)));
        if (state.developed >= 1) finishDeveloping();
      }
      const look = temperatureLook(state.temperature);
      const { uniforms } = cardMaterial;
      uniforms.tint!.value.lerp(new THREE.Vector3(...look.tint), ease);
      uniforms.contrast!.value = lerp(uniforms.contrast!.value, look.contrast, ease);
      uniforms.lift!.value = lerp(uniforms.lift!.value, look.lift, ease);
    }
    cardMaterial.uniforms.developed!.value = state.developed;
  });

  const savePicture = () => {
    const target = new THREE.WebGLRenderTarget(600, 600, { depthBuffer: false });
    const material = createInstantMaterial(photo);
    for (const [name, uniform] of Object.entries(cardMaterial.uniforms)) material.uniforms[name]!.value = uniform.value;
    const quad = new FullScreenQuad(material);
    stage.renderer.setRenderTarget(target);
    quad.render(stage.renderer);
    progress().savePhoto('istantanea', readTarget(stage.renderer, target));
    stage.renderer.setRenderTarget(null);
    target.dispose();
    material.dispose();
    quad.dispose();
  };

  // Passo 1: lo scatto.
  const SLOT: Vec = [0, 0.5, 0.1];
  let shooting = false;
  const shoot = async () => {
    if (shooting) return;
    shooting = true;
    controls.clear();
    const { visit } = state;
    const here = () => visit === state.visit;
    card.position.set(...SLOT);
    card.rotation.set(-Math.PI / 2, 0, 0);
    card.visible = false;
    say('');
    sound.shutter();
    void stage.tween(0.25, (k) => { redButton.position.z = 0.72 - Math.sin(k * Math.PI) * 0.1; });
    bulb.emissiveIntensity = 4;
    instant.blink();
    // Un lampo morbido: niente sfarfallii.
    await stage.tween(0.5, (k) => { flash.style.opacity = String((1 - k) * (reducedMotion() ? 0.25 : 0.85)); });
    bulb.emissiveIntensity = 0.25;
    if (!here()) return;
    await stage.wait(0.3);
    card.visible = true;
    sound.motor(1.5);
    await stage.tween(1.5, (k) => { if (here()) card.position.z = lerp(0.1, 2.75, k); effort = Math.sin(k * Math.PI); }, (k) => k);
    effort = 0;
    await stage.wait(0.5);
    if (!here()) return;
    const from = card.position.clone();
    const turn = new THREE.Quaternion().setFromEuler(card.rotation);
    const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.15, 0.22, 0.05));
    void stage.fly([2.6, 2.7, 9.4], [0.5, 1.6, 1]);
    await stage.tween(1.3, (k) => {
      if (!here()) return;
      card.position.lerpVectors(from, new THREE.Vector3(1.6, 1.75, 3.7), k);
      card.position.y += Math.sin(k * Math.PI) * 0.4;
      card.quaternion.slerpQuaternions(turn, upright, k);
    });
    if (!here()) return;
    shooting = false;
    say('Eccola! Però è tutta grigia… Che cosa sta succedendo lì dentro?', 'wow');
    complete('scatta');
    controls.button('Scatta di nuovo', () => { void stage.fly([4.3, 3, 9.6], [0, 1.7, 0.3], 0.8); void shoot(); }, 'light');
  };
  stage.onTap((event) => {
    if (step === 'scatta' && !shooting && stage.pick(event, [redButton]).length) void shoot();
    if (step === 'strati') {
      let object: THREE.Object3D | null = stage.pick(event, slabs.map((slab) => slab.group))[0]?.object ?? null;
      while (object && !object.userData.layer) object = object.parent;
      if (object) inspect(object.userData.layer as LayerId);
    }
  });

  // Passo 2: gli strati.
  const found = new Set<LayerId>();
  let chooser: { set: (layer: LayerId) => void; mark: (layer: LayerId, className: string) => void } | undefined;
  const inspect = (layer: LayerId) => {
    if (state.open < 0.6) { state.open = 1; opener?.set(1); }
    for (const { value } of LAYERS) slabLabels[value].show(value === layer);
    say(LAYERS.find((l) => l.value === layer)!.text);
    sound.pop();
    const { group } = slabs.find((slab) => slab.value === layer)!;
    void stage.tween(0.45, (k) => { group.position.x = Math.sin(k * Math.PI) * 0.5; });
    found.add(layer);
    chooser?.set(layer);
    chooser?.mark(layer, 'is-found');
    if (found.size === LAYERS.length) complete('strati');
  };
  let opener: { set: (value: number) => void } | undefined;

  // Passo 4: le luci.
  const tried = new Set<string>();
  const shine = async (id: string) => {
    const light = LIGHTS.find((l) => l.id === id)!;
    const visit = ++state.visit;
    const here = () => visit === state.visit;
    const rising = dyesThatRise(light.rgb);
    const awake = { blu: !rising.yellow, verde: !rising.magenta, rosso: !rising.cyan };
    say('');
    canvasMaterial.color.set('#ffffff');
    for (const dye of dyes) dye.rise = 0;
    for (const guard of guards) setGuard(guard, 0);
    raysMaterial.color.setRGB(...light.rgb);
    const dark = id === 'nessuna';
    if (!dark) await stage.tween(0.3, (k) => { if (here()) state.rain = k; });
    await stage.wait(dark ? 0.4 : 0.9);
    if (!here()) return;
    await stage.tween(0.35, (k) => {
      if (!here()) return;
      for (const guard of guards) if (awake[guard.id]) setGuard(guard, k);
    });
    await stage.wait(0.4);
    await stage.tween(0.3, (k) => { if (here() && !dark) state.rain = 1 - k; });
    if (!here()) return;
    state.rain = 0;
    const result = new THREE.Color().setRGB(...resultColour(rising).map((v) => 0.06 + v * 0.9) as [number, number, number], THREE.SRGBColorSpace);
    const white = new THREE.Color('#ffffff');
    await stage.tween(2, (k) => {
      if (!here()) return;
      for (const dye of dyes) dye.rise = awake[dye.id] ? 0 : k;
      canvasMaterial.color.lerpColors(white, result, clamp01((k - 0.45) / 0.55));
    }, (k) => k);
    if (!here()) return;
    say(LIGHT_STORIES[id]!);
    sound.pop();
    tried.add(id);
    if (tried.size >= 3) complete('colori');
  };

  const api = {
    enter(next: string) {
      step = next;
      state.visit++;
      shooting = false;
      controls.clear();
      chooser = undefined;
      opener = undefined;
      minutes = undefined;
      state.developing = false;
      state.rain = 0;
      flash.style.opacity = '0';
      for (const label of [...Object.values(slabLabels), ...sectionLabels, podLabel, rollerLabel]) label.show(false);
      camera.visible = next === 'scatta';
      card.visible = next === 'attesa';
      sandwich.visible = next === 'strati';
      press.visible = next === 'rulli';
      section.visible = next === 'colori';

      switch (next) {
        case 'scatta':
          state.developed = 0;
          void stage.fly([4.3, 3, 9.6], [0, 1.7, 0.3]);
          controls.button('Scatta!', () => void shoot());
          break;
        case 'strati':
          state.open = 0;
          shown.open = 0;
          void stage.fly([6.2, 5.8, 9.6], [0.2, 2.65, 0]);
          opener = controls.slider({
            label: 'Apri il panino', min: 0, max: 1, value: 0, ends: ['chiuso', 'aperto'],
            onInput(value) { state.open = value; if (value > 0.9 && !found.size) say('Quanti strati! Toccali uno per uno.'); },
          });
          chooser = controls.choice<LayerId>({ label: 'Gli strati, dall’alto in basso', options: LAYERS, value: null, onChange: inspect });
          for (const layer of found) chooser.mark(layer, 'is-found');
          break;
        case 'rulli': {
          state.feed = 0;
          shown.feed = 0;
          void stage.fly([4.6, 5.2, 7.6], [0, 1.1, 0]);
          podLabel.show();
          rollerLabel.show();
          let popped = false;
          controls.slider({
            label: 'Fai girare i rulli', min: 0, max: 1, value: 0, ends: ['dentro la macchina', 'fuori'],
            onInput(value) {
              state.feed = value;
              if (value > 0.06 && !popped) { popped = true; podLabel.show(false); sound.splash(); say('Splat! La bustina è scoppiata.', 'wow'); }
              if (value > 0.97) { say('La pasta è dappertutto, sottile e uguale. Ora comincia la magia!'); complete('rulli'); }
            },
          });
          break;
        }
        case 'colori':
          canvasMaterial.color.set('#ffffff');
          for (const dye of dyes) dye.rise = 0;
          for (const guard of guards) setGuard(guard, 0);
          for (const label of sectionLabels) label.show();
          void stage.fly([0, 3.8, 12], [0, 3.1, 0]);
          say('I guardiani dormono. Svegliali con una luce!');
          controls.choice({
            label: 'Che luce mandi?',
            options: LIGHTS.map(({ id, label }) => ({ value: id, label })),
            value: null,
            onChange: (id) => void shine(id),
          });
          break;
        case 'attesa':
          Object.assign(state, { developed: 0, developing: true, temperature: 'giusto', wave: 0 });
          cardMaterial.uniforms.shaken!.value = 0;
          card.position.set(0, 1.75, 1.5);
          void stage.fly([0.5, 2, 6.9], [0, 1.72, 1.5]);
          minutes = controls.readout('Minuti passati', '0');
          controls.choice<Temperature>({
            label: 'Dove la tieni?',
            options: [{ value: 'freddo', label: 'In mezzo alla neve', hint: '5 gradi' }, { value: 'giusto', label: 'In tasca', hint: '20 gradi' }, { value: 'caldo', label: 'In spiaggia', hint: '35 gradi' }],
            value: state.temperature,
            onChange: (value) => { state.temperature = value; },
          });
          controls.button('Sventolala!', () => {
            state.wave = 1.4;
            cardMaterial.uniforms.shaken!.value = Math.min(2, cardMaterial.uniforms.shaken!.value + 0.7);
            sound.tick();
            say('Il tempo non va più veloce! E guarda: stanno spuntando delle bolle.', 'wow');
          }, 'light');
          break;
      }
    },
  };
  return api;
};

export default scene;
