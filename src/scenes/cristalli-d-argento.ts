import * as THREE from 'three';
import { sound } from '../lib/audio';
import type { SceneFactory } from '../lib/lesson';
import { metal, soft } from '../engine/materials';
import { reshape, roundBox, turned } from '../models/kit';
import { createSky } from '../models/village';
import { Stage, clamp01, lerp, matte, mesh, smooth } from '../lib/stage';

const WIDTH = 9;
const HEIGHT = 6;
const SPACING = 0.27;
const BRUSH = 0.36;
const PAPER_Z = -4.5;

type Pattern = 'cuore' | 'stella' | 'gatto';

/** Disegni pronti, su una tela di 90 × 60. */
const PATTERNS: Record<Pattern, (c: CanvasRenderingContext2D) => void> = {
  cuore(c) {
    c.moveTo(45, 54);
    c.bezierCurveTo(8, 30, 20, 6, 34, 8);
    c.bezierCurveTo(41, 9, 45, 16, 45, 19);
    c.bezierCurveTo(45, 16, 49, 9, 56, 8);
    c.bezierCurveTo(70, 6, 82, 30, 45, 54);
  },
  stella(c) {
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 ? 11.5 : 28;
      const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
      c.lineTo(45 + Math.cos(angle) * radius, 32 + Math.sin(angle) * radius);
    }
  },
  gatto(c) {
    c.moveTo(24, 6); c.lineTo(37, 17); c.lineTo(53, 17); c.lineTo(66, 6); c.lineTo(68, 32);
    c.bezierCurveTo(68, 48, 57, 55, 45, 55);
    c.bezierCurveTo(33, 55, 22, 48, 22, 32);
    c.closePath();
    for (const x of [35, 55]) { c.moveTo(x + 4.5, 31); c.arc(x, 31, 4.5, 0, Math.PI * 2, true); }
    c.moveTo(48, 42); c.arc(45, 42, 3.4, 0, Math.PI * 2, true);
  },
};

const scene: SceneFactory = ({ host, controls, complete, say }) => {
  const stage = new Stage(host, { aspect: 1.5, fov: 36, orbit: { yaw: 0, pitch: 0 } });
  stage.atmosphere({
    sky: { top: '#ffffff', middle: '#fff3e6', bottom: '#d8c4ff', boxes: [{ from: [0.5, 0.7, 0.9], size: 0.5, color: '#ffffff', power: 4 }, { from: [-0.9, 0.2, 0.6], size: 0.35, color: '#ffd2f0', power: 3 }, { from: [0.1, -0.8, 0.7], size: 0.3, color: '#bfe2ff', power: 2.5 }] },
    ambient: 0.62,
    key: { from: [5, 7, 9], color: '#ffe9c8', power: 1.7, reach: 9, soft: 4 },
  });
  Object.assign(stage.look.grade, { exposure: 1, contact: 0.3, contactStrength: 1, bloom: 0.4, threshold: 1.3, saturation: 1.18, contrast: 1.1, vignette: 0.16 });
  const dome = createSky('#f2683c', '#ffa63c', '#ffd15c', [0.4, 0.3, -1]);
  stage.scene.add(dome);

  // Cristalli su una griglia un po’ disordinata.
  const spots: { x: number; y: number; z: number; tilt: THREE.Euler; size: number }[] = [];
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let row = 0; row * SPACING * 0.87 < HEIGHT; row++) {
    for (let column = 0; column * SPACING < WIDTH; column++) {
      spots.push({
        x: column * SPACING - WIDTH / 2 + (row % 2) * SPACING * 0.5 + (random() - 0.5) * 0.12,
        y: row * SPACING * 0.87 - HEIGHT / 2 + 0.1 + (random() - 0.5) * 0.12,
        z: (random() - 0.5) * 0.3,
        tilt: new THREE.Euler(Math.PI / 2 + (random() - 0.5) * 0.9, (random() - 0.5) * 0.9, random() * 3),
        size: 0.8 + random() * 0.45,
      });
    }
  }
  const count = spots.length;
  // Tavolette a sei lati con gli spigoli smussati, come caramelle.
  const hexagon = turned([[0, -0.042], [0.1, -0.042], [0.14, -0.012], [0.14, 0.012], [0.1, 0.042], [0, 0.042]], 0.006, 6).toNonIndexed();
  hexagon.computeVertexNormals();
  const crystals = new THREE.InstancedMesh(hexagon, soft('#ffffff', { roughness: 0.2, rim: 0.3, glow: 0 }), count);
  const grains = new THREE.InstancedMesh(hexagon, matte('#0d0812'), count);
  const specks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.7, 0.25) }), count);
  crystals.castShadow = crystals.receiveShadow = true;
  for (const instanced of [crystals, grains, specks]) instanced.frustumCulled = false;

  /** Quanto ogni cristallo è illuminato, annerito, sciolto (0–1). */
  const lit = new Float32Array(count);
  const glow = new Float32Array(count);
  const black = new Float32Array(count);
  const gone = new Float32Array(count);
  const printed = new Float32Array(count);

  const negative = new THREE.Group();
  const gelatin = mesh(roundBox(WIDTH + 0.6, HEIGHT + 0.6, 0.56, 0.2, 6), new THREE.MeshPhysicalMaterial({ color: '#e3d2ff', transparent: true, opacity: 0.2, roughness: 0.06, clearcoat: 1, depthWrite: false }), [0, 0, -0.1]);
  const plastic = mesh(roundBox(WIDTH + 0.6, HEIGHT + 0.6, 0.2, 0.09, 5), soft('#8f6fd6', { transparent: true, opacity: 0.94, roughness: 0.3 }), [0, 0, -0.42]);
  gelatin.castShadow = false;
  negative.add(plastic, gelatin, crystals, specks);
  stage.scene.add(negative);

  const paper = new THREE.Group();
  const sheet = mesh(roundBox(WIDTH + 0.6, HEIGHT + 0.6, 0.12, 0.05, 4), matte('#fffdfa'), [0, 0, -0.1]);
  paper.add(sheet, grains);
  stage.scene.add(paper);

  // La striscia di pellicola vista da lontano, per il tuffo iniziale.
  const strip = document.createElement('canvas');
  strip.width = 1024;
  strip.height = 256;
  const paint = strip.getContext('2d')!;
  paint.fillStyle = '#8a6cc9';
  paint.fillRect(0, 0, 1024, 256);
  paint.fillStyle = '#b79be8';
  for (let x = 4; x < 1024; x += 256) paint.fillRect(x + 4, 44, 240, 168);
  paint.globalCompositeOperation = 'destination-out';
  for (let x = 10; x < 1024; x += 32) for (const y of [12, 226]) { paint.beginPath(); paint.roundRect(x, y, 16, 18, 4); paint.fill(); }
  const stripTexture = new THREE.CanvasTexture(strip);
  stripTexture.colorSpace = THREE.SRGBColorSpace;
  stripTexture.wrapS = THREE.RepeatWrapping;
  stripTexture.repeat.x = 2;
  const stripMaterial = new THREE.MeshStandardMaterial({ map: stripTexture, transparent: true, alphaTest: 0.05, roughness: 0.3, side: THREE.DoubleSide });
  // Al centro è piatta, ai lati si arriccia; a sinistra rientra nel suo rullino.
  const ribbon = mesh(reshape(new THREE.PlaneGeometry(78, 9.75, 160, 1), (p) => {
    const away = Math.max(0, Math.abs(p.x) - 7);
    p.z = p.x < 0 ? -0.012 * away * away : 0.03 * away * away - 0.0009 * away ** 3;
  }), stripMaterial);
  ribbon.castShadow = false;
  const filmStrip = new THREE.Group();
  filmStrip.position.z = 0.6;
  const canister = new THREE.Group();
  const can = [soft('#16a59c', { roughness: 0.34, transparent: true }), soft('#fff3dc', { roughness: 0.34, transparent: true }), metal('#eceff6', 0.22)] as const;
  can[2].transparent = true;
  canister.add(mesh(new THREE.CylinderGeometry(4.2, 4.2, 10.6, 64), can[0]), mesh(new THREE.CylinderGeometry(4.24, 4.24, 3, 64), can[1], [0, -1.7, 0]));
  for (const y of [-5.5, 5.5]) canister.add(mesh(turned([[0, -0.4], [4.6, -0.4], [4.6, 0.4], [0, 0.4]], 0.3, 64), can[2], [0, y, 0]));
  canister.add(mesh(turned([[0, 0], [1.3, 0], [1.3, 1.6], [0, 1.6]], 0.3, 32), can[2], [0, 5.8, 0]));
  canister.position.set(-19.5, 0, -4.4);
  filmStrip.add(ribbon, canister);
  stage.scene.add(filmStrip);

  const fadeStrip = (opacity: number) => { for (const material of [stripMaterial, ...can]) material.opacity = opacity; };

  // Liquido che scorre da sinistra a destra.
  const liquidMaterial = new THREE.MeshPhysicalMaterial({ color: '#ff9d3c', transparent: true, opacity: 0, roughness: 0.03, clearcoat: 1, depthWrite: false });
  const liquid = mesh(new THREE.BoxGeometry(1, HEIGHT + 0.7, 0.62), liquidMaterial, [0, 0, 0.1]);
  liquid.castShadow = false;
  stage.scene.add(liquid);

  // Fotoni.
  const POOL = 260;
  const photons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.7, 0.9) }), POOL);
  photons.frustumCulled = false;
  stage.scene.add(photons);
  const flights = Array.from({ length: POOL }, () => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), k: 1, speed: 1 }));
  let nextFlight = 0;
  const shootPhoton = (from: THREE.Vector3, to: THREE.Vector3, seconds: number) => {
    const flight = flights[nextFlight++ % POOL]!;
    flight.from.copy(from);
    flight.to.copy(to);
    flight.k = 0;
    flight.speed = 1 / seconds;
  };

  const labels = {
    crystal: stage.label('cristalli d’argento', new THREE.Vector3(-2.2, 1.8, 0.2)),
    gelatin: stage.label('gelatina', new THREE.Vector3(3.2, -3.05, 0.2)),
    negative: stage.label('negativo', negative, [0, 3.65, 0]),
    print: stage.label('stampa', paper, [0, 3.65, 0]),
  };

  const cream = new THREE.Color('#fff4d2');
  const lilac = new THREE.Color('#f3e6ff');
  const silver = new THREE.Color('#0d0812');
  const colour = new THREE.Color();
  const dummy = new THREE.Object3D();
  let appear = 0;
  let animateUntil = 0;
  let clock = 0;
  const wake = (seconds = 1) => { animateUntil = Math.max(animateUntil, clock + seconds); };

  const redraw = () => {
    spots.forEach((spot, i) => {
      const shown = smooth(appear * 1.6 - (Math.hypot(spot.x, spot.y) / 5.5) * 0.6);
      const size = spot.size * shown * lerp(1, 1.32, black[i]!) * (1 - gone[i]!);
      dummy.position.set(spot.x, spot.y, spot.z + glow[i]! * 0.12);
      dummy.rotation.copy(spot.tilt);
      dummy.scale.setScalar(Math.max(0.0001, size));
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
      colour.lerpColors(i % 3 ? cream : lilac, silver, black[i]!);
      crystals.setColorAt(i, colour);

      dummy.position.z += 0.13;
      dummy.scale.setScalar(Math.max(0.0001, shown * glow[i]! * (1 - black[i]!) * 1.5));
      dummy.updateMatrix();
      specks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(spot.x, spot.y, 0);
      dummy.scale.setScalar(Math.max(0.0001, printed[i]! * spot.size * 1.32));
      dummy.updateMatrix();
      grains.setMatrixAt(i, dummy.matrix);
    });
    for (const instanced of [crystals, specks, grains]) instanced.instanceMatrix.needsUpdate = true;
    crystals.instanceColor!.needsUpdate = true;
  };

  stage.onFrame((dt) => {
    clock += dt;
    let flying = false;
    flights.forEach((flight, i) => {
      flight.k = Math.min(1, flight.k + dt * flight.speed);
      flying ||= flight.k < 1;
      dummy.position.lerpVectors(flight.from, flight.to, flight.k);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(flight.k < 1 ? 1 : 0.0001);
      dummy.updateMatrix();
      photons.setMatrixAt(i, dummy.matrix);
    });
    photons.instanceMatrix.needsUpdate = true;
    if (clock > animateUntil && !flying) return;
    // Il lampo sul cristallo si spegne: la macchiolina resta, ma è troppo piccola per vederla.
    for (let i = 0; i < count; i++) glow[i] = glow[i]! > 0.005 ? glow[i]! * Math.exp(-dt * 1.5) : 0;
    redraw();
  });

  const exposeAt = (x: number, y: number) => {
    spots.forEach((spot, i) => {
      if (lit[i] || Math.hypot(spot.x - x, spot.y - y) > BRUSH) return;
      lit[i] = 1;
      const target = new THREE.Vector3(spot.x, spot.y, spot.z);
      shootPhoton(target.clone().add(new THREE.Vector3(0.4, 0.8, 4.5)), target, 0.22 + Math.random() * 0.18);
      void stage.wait(0.3).then(() => { if (lit[i]) glow[i] = 1; });
    });
    wake(4);
  };

  const litCount = () => lit.reduce((sum, value) => sum + value, 0);

  const usePattern = (pattern: Pattern, animated: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = 90;
    canvas.height = 60;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.beginPath();
    PATTERNS[pattern](context);
    context.fill();
    const { data } = context.getImageData(0, 0, 90, 60);
    spots.forEach((spot, i) => {
      const px = Math.round((spot.x / WIDTH + 0.5) * 89);
      const py = Math.round((0.5 - spot.y / HEIGHT) * 59);
      const inside = (data[(py * 90 + px) * 4 + 3] ?? 0) > 128;
      if (!inside) return;
      lit[i] = 1;
      if (!animated) return;
      const delay = (px / 90) * 0.7;
      void stage.wait(delay).then(() => {
        if (i % 3 === 0) {
          const target = new THREE.Vector3(spot.x, spot.y, spot.z);
          shootPhoton(target.clone().add(new THREE.Vector3(0.4, 0.8, 4.5)), target, 0.3);
        }
        return stage.wait(0.28);
      }).then(() => { if (lit[i]) glow[i] = 1; });
    });
    wake(6);
  };

  // Disegno con il dito o con il mouse.
  let step = 'zoom';
  let drawing = false;
  let lastPoint: THREE.Vector3 | null = null;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ visible: false }));
  stage.scene.add(plane);
  const draw = (event: PointerEvent) => {
    const point = stage.pick(event, [plane], false)[0]?.point;
    if (!point) return;
    const from = lastPoint ?? point;
    const hops = Math.max(1, Math.ceil(from.distanceTo(point) / (BRUSH * 0.7)));
    for (let i = 1; i <= hops; i++) exposeAt(lerp(from.x, point.x, i / hops), lerp(from.y, point.y, i / hops));
    lastPoint = point.clone();
  };
  stage.canvas.addEventListener('pointerdown', (event) => {
    if (step !== 'disegna') return;
    drawing = true;
    lastPoint = null;
    draw(event);
  });
  stage.canvas.addEventListener('pointermove', (event) => { if (drawing) draw(event); });
  const finishDrawing = () => {
    if (!drawing) return;
    drawing = false;
    drawingDone();
  };
  stage.canvas.addEventListener('pointerup', finishDrawing);
  stage.canvas.addEventListener('pointercancel', finishDrawing);

  const drawingDone = () => {
    if (step !== 'disegna') return;
    if (litCount() < 40) { say('Ancora un po’ di luce, continua a disegnare!'); return; }
    void stage.wait(2.4).then(() => {
      if (step !== 'disegna' || drawing) return;
      say('Dov’è finito il disegno? È lì, ma è nascosto dentro i cristalli!', 'wow');
      complete('disegna');
    });
  };

  /** Il liquido attraversa la pellicola e cambia i cristalli che tocca. */
  const pour = async (colourName: string, change: (index: number, k: number) => void) => {
    sound.splash();
    liquidMaterial.color.set(colourName);
    const width = WIDTH + 1;
    wake(4.5);
    await stage.tween(2.6, (k) => {
      const front = lerp(-width / 2, width / 2, clamp01(k * 1.35));
      const tail = lerp(-width / 2, width / 2, clamp01((k - 0.45) * 1.85));
      liquid.scale.x = Math.max(0.001, front - tail);
      liquid.position.x = (front + tail) / 2;
      liquidMaterial.opacity = 0.5 * (1 - smooth((k - 0.8) / 0.2));
      spots.forEach((spot, i) => change(i, smooth((front - spot.x) / 1.8)));
    }, (k) => k);
    liquidMaterial.opacity = 0;
  };

  /** Mette i cristalli nello stato in cui devono trovarsi all'inizio di un passo. */
  const reset = (developed: boolean, fixed: boolean) => {
    for (let i = 0; i < count; i++) {
      glow[i] = printed[i] = 0;
      black[i] = developed && lit[i] ? 1 : 0;
      gone[i] = fixed && !lit[i] ? 1 : 0;
    }
    wake();
  };

  const ensureDrawing = () => { if (litCount() < 40) usePattern('stella', false); };

  const frontal = (seconds = 1.4) => stage.fly([0, -1.1, 10.6], [0, -0.05, 0], seconds);

  const fixControls = () => {
    controls.clear();
    controls.button('Versa il fissaggio', () => {
      controls.clear();
      void pour('#8fd8ff', (i, k) => { if (!lit[i]) gone[i] = Math.max(gone[i]!, k); }).then(() => {
        if (step !== 'fissaggio') return;
        say('Sciolti e portati via! È rimasto solo l’argento nero.');
        complete('fissaggio');
      });
    });
    controls.button('Accendi la luce senza fissare', () => {
      controls.clear();
      say('Oh no! Anche gli altri cristalli hanno visto la luce…', 'wow');
      sound.oops();
      wake(4);
      void stage.tween(2.2, (k) => { for (let i = 0; i < count; i++) if (!lit[i]) black[i] = k; }).then(() => {
        if (step !== 'fissaggio') return;
        say('Tutto nero, addio disegno. Meno male che qui si può riprovare.', 'wow');
        controls.button('Torna indietro', () => { reset(true, false); say(''); fixControls(); });
      });
    }, 'light');
  };

  const print = async () => {
    controls.clear();
    say('La luce passa solo dove il negativo è trasparente…');
    for (let wave = 0; wave < 7; wave++) {
      spots.forEach((spot, i) => {
        if ((i + wave * 5) % 31) return;
        const start = new THREE.Vector3(spot.x, spot.y, 5);
        const stop = new THREE.Vector3(spot.x, spot.y, lit[i] ? 0.3 : PAPER_Z);
        shootPhoton(start, stop, lit[i] ? 0.35 : 0.75);
      });
      await stage.wait(0.28);
      if (step !== 'stampa') return;
    }
    wake(8);
    say('…e il foglio, nel rivelatore, diventa nero dove è arrivata la luce.');
    await stage.tween(1.8, (k) => { for (let i = 0; i < count; i++) if (!lit[i]) printed[i] = k; });
    if (step !== 'stampa') return;
    const from = [negative.position.clone(), paper.position.clone()] as const;
    void stage.fly([0, 0.2, 23], [0, 0.2, 0], 1.6);
    await stage.tween(1.6, (k) => {
      negative.position.lerpVectors(from[0], new THREE.Vector3(-5.1, 0, 0), k);
      paper.position.lerpVectors(from[1], new THREE.Vector3(5.1, 0, 0), k);
    });
    if (step !== 'stampa') return;
    labels.negative.show();
    labels.print.show();
    say('Dove avevi messo la luce, la luce è tornata! Il contrario del contrario è il tuo disegno.');
    complete('stampa');
    controls.button('Stampa di nuovo', () => { enterPrint(); void print(); }, 'light');
  };

  const enterPrint = () => {
    controls.clear();
    reset(true, true);
    negative.position.set(0, 0, 0);
    paper.position.set(0, 0, PAPER_Z);
    paper.visible = true;
    labels.negative.show(false);
    labels.print.show(false);
    void stage.fly([-9.5, 3.4, 11], [0, -0.2, -1.6]);
  };

  return {
    enter(next) {
      step = next;
      drawing = false;
      for (const label of Object.values(labels)) label.show(false);
      negative.position.set(0, 0, 0);
      paper.visible = false;
      filmStrip.visible = next === 'zoom';
      negative.visible = next !== 'zoom';
      liquidMaterial.opacity = 0;
      appear = next === 'zoom' ? 0 : 1;
      host.classList.toggle('can-draw', next === 'disegna');
      stage.canvas.style.touchAction = next === 'disegna' ? 'none' : 'pan-y';

      switch (next) {
        case 'zoom': {
          reset(false, false);
          fadeStrip(1);
          void stage.fly([-9, 5, 44], [0, 0, 0], 0);
          const zoom = controls.readout('Ingrandimento', '×1');
          const dive = controls.button('Tuffati!', () => {
            dive.disabled = true;
            say('');
            void stage.fly([0, -1.1, 10.6], [0, -0.05, 0], 3.4);
            negative.visible = true;
            wake(4.5);
            void stage.tween(3.4, (k) => {
              zoom.set(`×${Math.round(5000 ** k).toLocaleString('it')}`);
              fadeStrip(1 - smooth((k - 0.62) / 0.3));
              appear = clamp01((k - 0.62) / 0.38);
            }).then(() => {
              if (step !== 'zoom') return;
              filmStrip.visible = false;
              labels.crystal.show();
              labels.gelatin.show();
              say('Eccoli! In una sola foto ce ne sono miliardi.', 'wow');
              complete('zoom');
            });
          });
          break;
        }
        case 'disegna':
          reset(false, false);
          void frontal();
          say('Il tuo dito è un raggio di luce. Disegna!');
          controls.choice<Pattern>({
            label: 'Oppure usa un disegno pronto',
            options: [{ value: 'cuore', label: 'Cuore' }, { value: 'stella', label: 'Stella' }, { value: 'gatto', label: 'Gatto' }],
            value: null,
            onChange(pattern) { lit.fill(0); glow.fill(0); say(''); usePattern(pattern, true); drawingDone(); },
          });
          controls.button('Ricomincia', () => { lit.fill(0); glow.fill(0); wake(); say('Pellicola nuova. Disegna!'); }, 'light');
          break;
        case 'rivelatore':
          ensureDrawing();
          reset(false, false);
          void frontal();
          controls.button('Versa il rivelatore', () => {
            controls.clear();
            void pour('#ffb057', (i, k) => { if (lit[i]) black[i] = Math.max(black[i]!, k); }).then(() => {
              if (step !== 'rivelatore') return;
              say('Eccolo! I cristalli che ricordavano la luce sono diventati argento nero.', 'wow');
              complete('rivelatore');
              controls.button('Rivedi', () => this.enter('rivelatore'), 'light');
            });
          });
          break;
        case 'fissaggio':
          ensureDrawing();
          reset(true, false);
          void frontal();
          fixControls();
          break;
        case 'stampa':
          ensureDrawing();
          enterPrint();
          controls.button('Stampa', () => void print());
          break;
      }
    },
  };
};

export default scene;
