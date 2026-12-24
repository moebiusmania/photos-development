import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { sound } from '../lib/audio';
import { readTarget } from '../lib/film-camera';
import type { SceneFactory } from '../lib/lesson';
import { photoTexture } from '../lib/photo';
import { progress } from '../lib/progress';
import { Stage, clamp01, lerp, matte, mesh, reducedMotion, smooth, type Vec } from '../lib/stage';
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
  stage.studioLight('#ffd34d', 0.45);
  stage.scene.add(new THREE.HemisphereLight('#ffffff', '#ffc94a', 1));
  stage.scene.add(mesh(new THREE.CircleGeometry(40, 48), new THREE.ShadowMaterial({ color: '#7a4a00', opacity: 0.22 }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
  host.insertAdjacentHTML('beforeend', '<div class="flash" aria-hidden="true"></div>');
  const flash = host.querySelector<HTMLElement>('.flash')!;

  // ───── La macchina istantanea ─────
  const camera = new THREE.Group();
  const shell = matte('#fffaf2', { roughness: 0.5 });
  const dark = matte('#2b2036', { roughness: 0.45 });
  camera.add(mesh(new RoundedBoxGeometry(3.7, 0.85, 3, 5, 0.16), shell, [0, 0.45, 0]));
  camera.add(mesh(new RoundedBoxGeometry(3.7, 2.1, 1.9, 6, 0.32), shell, [0, 1.75, -0.5]));
  camera.add(mesh(new RoundedBoxGeometry(3.3, 1.66, 0.2, 5, 0.09), dark, [0, 1.8, 0.42]));
  camera.add(mesh(new RoundedBoxGeometry(2.5, 0.12, 0.2, 2, 0.04), matte('#140d1a'), [0, 0.52, 1.44]));
  camera.add(mesh(new RoundedBoxGeometry(3.74, 0.16, 2.92, 3, 0.06), matte('#62bdf3', { roughness: 0.5 }), [0, 0.14, 0]));
  for (const [radius, depth, z, colour] of [[0.72, 0.26, 0.6, '#f4f1f8'], [0.6, 0.3, 0.68, '#1d1426'], [0.42, 0.34, 0.7, '#3a2b49']] as const) {
    camera.add(mesh(new THREE.CylinderGeometry(radius, radius, depth, 48), matte(colour, { roughness: 0.35 }), [0, 1.78, z], [Math.PI / 2, 0, 0]));
  }
  const glass = mesh(new THREE.SphereGeometry(0.4, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#2f6fd8', roughness: 0.05, metalness: 0.3, clearcoat: 1 }), [0, 1.78, 0.84], [Math.PI / 2, 0, 0]);
  glass.scale.y = 0.4;
  camera.add(glass);
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff8dc', emissive: '#fff3b0', emissiveIntensity: 0.15, roughness: 0.25 });
  camera.add(mesh(new RoundedBoxGeometry(0.72, 0.5, 0.16, 3, 0.05), bulb, [1.12, 2.25, 0.52]));
  camera.add(mesh(new RoundedBoxGeometry(0.44, 0.38, 0.14, 3, 0.05), matte('#0f0a14', { roughness: 0.1 }), [-1.2, 2.28, 0.52]));
  const redButton = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 32), matte('#e2241c', { roughness: 0.35 }), [-1.2, 1.38, 0.56], [Math.PI / 2, 0, 0]);
  camera.add(redButton);
  stage.scene.add(camera);

  // ───── La foto ─────
  const photo = photoTexture();
  const cardMaterial = createInstantMaterial(photo);
  const card = new THREE.Group();
  card.add(mesh(new RoundedBoxGeometry(CARD.width, CARD.height, 0.05, 3, 0.02), matte('#ffffff', { roughness: 0.6 })));
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(CARD.image, CARD.image), cardMaterial);
  picture.position.set(0, CARD.imageY, 0.03);
  card.add(picture);
  stage.scene.add(card);

  // ───── Il panino di strati ─────
  const sandwich = new THREE.Group();
  sandwich.position.y = 0.2;
  const slabs = LAYERS.map((layer) => {
    const group = new THREE.Group();
    group.userData.layer = layer.value;
    const clear = layer.value === 'finestra';
    group.add(mesh(new RoundedBoxGeometry(3.6, 0.12, 3.6, 2, 0.03), matte(layer.colour, { roughness: 0.4, transparent: clear, opacity: clear ? 0.45 : 1 })));
    if (layer.dye) group.add(mesh(new RoundedBoxGeometry(3.6, 0.1, 3.6, 2, 0.03), matte(layer.dye, { roughness: 0.4 }), [0, -0.12, 0]));
    sandwich.add(group);
    return { ...layer, group };
  });
  stage.scene.add(sandwich);
  const slabLabels = Object.fromEntries(slabs.map(({ value, name, group }) => [value, stage.label(name, group, [2.3, 0.05, 1.8])])) as Record<LayerId, ReturnType<Stage['label']>>;

  // ───── I rulli ─────
  const press = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#dde2ea', roughness: 0.25, metalness: 0.8 });
  const rollers = [1, -1].map((side) => {
    const roller = new THREE.Group();
    roller.position.set(0, 1.2 + side * 0.4, 0);
    roller.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 3.2, 36), steel, [0, 0, 0], [Math.PI / 2, 0, 0]));
    // Una riga scura fa vedere che gira.
    roller.add(mesh(new THREE.BoxGeometry(0.05, 0.7, 3.21), matte('#8792a3')));
    for (const z of [-1.7, 1.7]) roller.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 16), dark, [0, 0, z], [Math.PI / 2, 0, 0]));
    press.add(roller);
    return roller;
  });
  for (const z of [-1.86, 1.86]) press.add(mesh(new RoundedBoxGeometry(0.5, 2.1, 0.16, 3, 0.05), dark, [0, 1.05, z]));
  const feed = new THREE.Group();
  const FEED = { width: 2.6, length: 3.2, pod: 0.5 };
  feed.add(mesh(new RoundedBoxGeometry(FEED.length, 0.05, FEED.width, 2, 0.02), dark, [-FEED.length / 2, -0.07, 0]));
  const cover = mesh(new RoundedBoxGeometry(FEED.length, 0.03, FEED.width, 2, 0.01), new THREE.MeshPhysicalMaterial({ color: '#e9f7ff', transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }), [-FEED.length / 2, 0.06, 0]);
  cover.castShadow = false;
  feed.add(cover);
  for (const z of [-1, 1]) feed.add(mesh(new RoundedBoxGeometry(FEED.length, 0.15, 0.14, 2, 0.02), matte('#ffffff'), [-FEED.length / 2, 0, z * (FEED.width / 2 - 0.07)]));
  feed.add(mesh(new RoundedBoxGeometry(0.14, 0.15, FEED.width, 2, 0.02), matte('#ffffff'), [-FEED.length + 0.07, 0, 0]));
  const paste = matte('#7fd3e0', { roughness: 0.15 });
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
      section.add(mesh(new RoundedBoxGeometry(WIDE, h, 1.4, 3, 0.08), canvasMaterial, [0, y, 0]));
      continue;
    }
    const material = matte(info.colour, { roughness: 0.4, emissive: info.colour, emissiveIntensity: 0 });
    section.add(mesh(new RoundedBoxGeometry(WIDE, h, 1.4, 3, 0.08), material, [0, y, 0]));
    // Gli occhi dei guardiani: chiusi finché non arriva la loro luce.
    const eyes = new THREE.Group();
    const lids = new THREE.Group();
    eyes.position.set(0, y + 0.02, 0.72);
    for (const x of [-0.32, 0.32]) {
      eyes.add(mesh(new THREE.SphereGeometry(0.21, 20, 14), matte('#ffffff'), [x, 0, 0]), mesh(new THREE.SphereGeometry(0.11, 16, 12), matte('#1a0c22', { roughness: 0.2 }), [x, 0.03, 0.14]));
      lids.add(mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 20, Math.PI), matte('#1a0c22'), [x, 0.08, 0], [0, 0, Math.PI]));
    }
    lids.position.copy(eyes.position);
    section.add(eyes, lids);
    guards.push({ id, material, eyes, lids });
  }
  section.add(mesh(new RoundedBoxGeometry(WIDE, 0.22, 1.4, 3, 0.06), matte('#1f1629'), [0, 0.12, 0]));
  const DOTS = 26;
  const dyes = (['blu', 'verde', 'rosso'] as const).map((id, column) => {
    const colour = LAYERS.find((layer) => layer.value === id)!.dye!;
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 16, 12), matte(colour, { roughness: 0.3 }), DOTS);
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
    guard.material.emissiveIntensity = awake * 0.75;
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
  const SLOT: Vec = [0, 0.52, 0.1];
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
    void stage.tween(0.25, (k) => { redButton.position.z = 0.56 - Math.sin(k * Math.PI) * 0.08; });
    bulb.emissiveIntensity = 3;
    // Un lampo morbido: niente sfarfallii.
    await stage.tween(0.5, (k) => { flash.style.opacity = String((1 - k) * (reducedMotion() ? 0.25 : 0.85)); });
    bulb.emissiveIntensity = 0.15;
    if (!here()) return;
    await stage.wait(0.3);
    card.visible = true;
    sound.motor(1.5);
    await stage.tween(1.5, (k) => { if (here()) card.position.z = lerp(0.1, 2.5, k); }, (k) => k);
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
    controls.button('Scatta di nuovo', () => { void stage.fly([4.4, 3.1, 8.6], [0, 1.25, 0.5], 0.8); void shoot(); }, 'light');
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
          void stage.fly([4.4, 3.1, 8.6], [0, 1.25, 0.5]);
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
