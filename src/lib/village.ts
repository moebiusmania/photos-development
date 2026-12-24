import * as THREE from 'three';
import { PINWHEEL_TURNS_PER_SECOND } from '../physics/exposure';
import { matte, mesh } from './stage';

/** Un faro a strisce. Alto 2.2, con la base in y = 0. La bandierina è a destra (+x). */
export function createLighthouse() {
  const group = new THREE.Group();
  const white = matte('#fffaf0');
  const red = matte('#e2392d');
  const heights = [0, 0.42, 0.84, 1.26, 1.62];
  for (let i = 0; i < 4; i++) {
    const y0 = heights[i]!;
    const y1 = heights[i + 1]!;
    const radius = (y: number) => 0.42 - y * 0.11;
    group.add(mesh(new THREE.CylinderGeometry(radius(y1), radius(y0), y1 - y0, 20), i % 2 ? white : red, [0, (y0 + y1) / 2, 0]));
  }
  group.add(mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.07, 20), matte('#2b1238'), [0, 1.65, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 16), matte('#ffe27a', { emissive: '#ffc400', emissiveIntensity: 0.6 }), [0, 1.8, 0]));
  group.add(mesh(new THREE.ConeGeometry(0.3, 0.28, 20), red, [0, 2.06, 0]));
  group.add(mesh(new THREE.BoxGeometry(0.16, 0.3, 0.06), matte('#2b1238'), [0, 0.15, 0.4], [-0.1, 0, 0]));
  const pole = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), matte('#2b1238'), [0.3, 1.9, 0]);
  const flag = mesh(new THREE.BoxGeometry(0.34, 0.18, 0.015), matte('#ffc70f'), [0.48, 2.05, 0]);
  group.add(pole, flag);
  return group;
}

function createHouse(color: string, width: number, height: number, roof = '#c4513a') {
  const group = new THREE.Group();
  group.add(mesh(new THREE.BoxGeometry(width, height, 1.6), matte(color), [0, height / 2, 0]));
  const shape = new THREE.Shape([new THREE.Vector2(-width / 2 - 0.12, 0), new THREE.Vector2(width / 2 + 0.12, 0), new THREE.Vector2(0, 0.55)]);
  const roofMesh = mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.8, bevelEnabled: false }), matte(roof), [0, height, -0.9]);
  group.add(roofMesh);
  const windowGeometry = new THREE.BoxGeometry(0.28, 0.42, 0.06);
  const shutterGeometry = new THREE.BoxGeometry(0.13, 0.44, 0.08);
  const glass = matte('#38506e');
  const green = matte('#2f7d5b');
  const columns = Math.max(1, Math.round(width / 0.85));
  for (let y = 1.35; y < height - 0.3; y += 0.85) {
    for (let i = 0; i < columns; i++) {
      const x = (i - (columns - 1) / 2) * (width / columns);
      group.add(mesh(windowGeometry, glass, [x, y, 0.8]));
      group.add(mesh(shutterGeometry, green, [x - 0.21, y, 0.8]), mesh(shutterGeometry, green, [x + 0.21, y, 0.8]));
    }
  }
  group.add(mesh(new THREE.BoxGeometry(0.42, 0.78, 0.06), matte('#6b3a2a'), [0, 0.39, 0.8]));
  return group;
}

function createBoat(color: string) {
  const hull = new THREE.Shape();
  hull.moveTo(-0.95, 0.32);
  hull.lineTo(1.05, 0.36);
  hull.quadraticCurveTo(0.8, -0.18, 0.4, -0.2);
  hull.lineTo(-0.7, -0.2);
  hull.closePath();
  const group = new THREE.Group();
  group.add(mesh(new THREE.ExtrudeGeometry(hull, { depth: 0.6, bevelEnabled: false }), matte(color), [0, 0, -0.3]));
  group.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), matte('#7a5136'), [0, 1.1, 0]));
  const sail = new THREE.Shape([new THREE.Vector2(0.06, 0.5), new THREE.Vector2(0.95, 0.55), new THREE.Vector2(0.06, 2)]);
  group.add(mesh(new THREE.ShapeGeometry(sail), matte('#fffaf0', { side: THREE.DoubleSide })));
  return group;
}

/** Un gatto seduto, rivolto verso +z. Alto circa 1. */
export function createCat() {
  const group = new THREE.Group();
  const fur = matte('#f0883a');
  const cream = matte('#fff1dc');
  const ink = matte('#2b1238', { roughness: 0.3 });
  const body = mesh(new THREE.SphereGeometry(0.3, 28, 20), fur, [0, 0.33, 0]);
  body.scale.set(0.92, 1.15, 0.95);
  const chest = mesh(new THREE.SphereGeometry(0.2, 24, 16), cream, [0, 0.33, 0.14]);
  chest.scale.set(0.85, 1.25, 0.8);
  const head = mesh(new THREE.SphereGeometry(0.25, 28, 20), fur, [0, 0.8, 0.05]);
  head.scale.set(1.08, 0.94, 0.95);
  group.add(body, chest, head);
  for (const side of [-1, 1]) {
    group.add(mesh(new THREE.ConeGeometry(0.1, 0.2, 4), fur, [side * 0.16, 1.03, 0.03], [0, Math.PI / 4, -side * 0.28]));
    group.add(mesh(new THREE.SphereGeometry(0.042, 14, 10), ink, [side * 0.095, 0.84, 0.27]));
    group.add(mesh(new THREE.SphereGeometry(0.013, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff' }), [side * 0.095 + 0.015, 0.857, 0.307]));
    group.add(mesh(new THREE.SphereGeometry(0.075, 16, 12), cream, [side * 0.045, 0.74, 0.255]));
    group.add(mesh(new THREE.SphereGeometry(0.09, 16, 12), cream, [side * 0.12, 0.06, 0.24]));
    for (const tilt of [-0.12, 0.08]) {
      group.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.24, 4), cream, [side * 0.21, 0.745 + tilt * 0.25, 0.27], [0, 0, Math.PI / 2 + tilt * side]));
    }
  }
  group.add(mesh(new THREE.SphereGeometry(0.028, 12, 8), matte('#d9506a'), [0, 0.785, 0.325]));
  const tail = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.12, -0.18), new THREE.Vector3(0.45, 0.1, -0.1), new THREE.Vector3(0.52, 0.3, 0), new THREE.Vector3(0.44, 0.48, 0.05),
  ]);
  group.add(mesh(new THREE.TubeGeometry(tail, 24, 0.055, 10), fur));
  return group;
}

/** Girandola: il perno guarda verso +z. */
function createPinwheel() {
  const group = new THREE.Group();
  const wheel = new THREE.Group();
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.bezierCurveTo(-0.08, 0.35, 0.1, 0.72, 0.5, 0.72);
  blade.bezierCurveTo(0.52, 0.4, 0.34, 0.1, 0, 0);
  const geometry = new THREE.ExtrudeGeometry(blade, { depth: 0.015, bevelEnabled: false });
  ['#e2392d', '#ffc70f', '#2f7fe0', '#ffffff', '#e2392d', '#ffc70f', '#2f7fe0', '#ffffff'].forEach((color, i) => {
    const sail = mesh(geometry, matte(color, { side: THREE.DoubleSide }), [0, 0, i % 2 ? 0 : 0.02]);
    sail.rotation.z = (i / 8) * Math.PI * 2;
    wheel.add(sail);
  });
  wheel.add(mesh(new THREE.SphereGeometry(0.075, 16, 12), matte('#2b1238'), [0, 0, 0.05]));
  wheel.position.set(0, 0, 0.1);
  group.add(wheel, mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.2, 10), matte('#fffaf0'), [0, -1.6, 0]));
  return { group, wheel };
}

function createBalloon() {
  const group = new THREE.Group();
  const stripes = ['#e2392d', '#fffaf0'];
  for (let i = 0; i < 12; i++) {
    const slice = new THREE.SphereGeometry(1.2, 4, 20, (i / 12) * Math.PI * 2, Math.PI / 6);
    group.add(mesh(slice, matte(stripes[i % 2]!)));
  }
  group.add(mesh(new THREE.CylinderGeometry(0.62, 0.22, 0.7, 16, 1, true), matte('#ffc70f', { side: THREE.DoubleSide }), [0, -1.32, 0]));
  group.add(mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), matte('#8a5a35'), [0, -2.1, 0]));
  return group;
}

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#3f9fe6') }, bottom: { value: new THREE.Color('#ffe9c4') } },
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vPos;
      void main(){ float h = clamp(normalize(vPos).y * 2.4 + 0.04, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.65)), 1.0);
      #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), material);
}

/**
 * Il porticciolo che si fotografa nella lezione 3 e che ritorna in tutto il sito.
 * Si guarda da circa (0, 1.5, 4) verso −z.
 */
export function createVillage() {
  const scene = new THREE.Group();
  scene.add(createSky());
  scene.add(new THREE.HemisphereLight('#e2f3ff', '#a88f6a', 1.5));

  // Primo piano: il muretto con il gatto.
  const stone = matte('#e9dcc6');
  const wall = new THREE.Group();
  for (let i = -9; i <= 9; i++) {
    const height = 0.5 + ((i * 7) % 3) * 0.012;
    wall.add(mesh(new THREE.BoxGeometry(0.66, height, 0.6), i % 2 ? stone : matte('#ddcdb2'), [i * 0.68, height / 2, 0]));
  }
  wall.position.set(0, 0.1, 0);
  const cat = createCat();
  cat.position.set(-0.95, 0.62, 0);
  cat.rotation.y = 0.42;
  scene.add(wall, cat);

  // Mezzo campo: il molo con la girandola e i vasi.
  scene.add(mesh(new THREE.BoxGeometry(26, 0.6, 5), matte('#e3cfa9'), [0, -0.3, -3.3]));
  const { group: pinwheel, wheel } = createPinwheel();
  pinwheel.position.set(1.35, 2.35, -2.4);
  scene.add(pinwheel);
  for (const x of [-3.6, 3.7, 5.2]) {
    scene.add(mesh(new THREE.CylinderGeometry(0.34, 0.25, 0.5, 16), matte('#c4623f'), [x, 0.25, -3]));
    const bush = mesh(new THREE.IcosahedronGeometry(0.5, 1), matte('#4fa35a', { flatShading: true }), [x, 0.85, -3]);
    scene.add(bush);
  }

  // Mare e barche.
  const sea = mesh(new THREE.PlaneGeometry(160, 80), matte('#2aa6b8', { roughness: 0.4 }), [0, -0.55, -40], [-Math.PI / 2, 0, 0]);
  sea.castShadow = false;
  scene.add(sea);
  const boats = [
    { boat: createBoat('#e2392d'), x: -3.4, z: -9 },
    { boat: createBoat('#2f7fe0'), x: 0.9, z: -11 },
    { boat: createBoat('#ffc70f'), x: 5.6, z: -9.5 },
  ].map(({ boat, x, z }) => { boat.position.set(x, -0.3, z); scene.add(boat); return boat; });

  // La riva con le case colorate.
  scene.add(mesh(new THREE.BoxGeometry(30, 0.7, 9), matte('#d9c394'), [-9, -0.35, -19.5]));
  const facades: [string, number, number][] = [
    ['#f7b267', 1.9, 3.6], ['#f4845f', 1.6, 4.6], ['#fde2a4', 2, 3.9], ['#e8707a', 1.7, 5], ['#9fd8c0', 1.9, 4.1], ['#f9c74f', 1.6, 3.4], ['#f6a5b4', 1.8, 4.4],
  ];
  let x = -14;
  facades.forEach(([color, width, height], i) => {
    const house = createHouse(color, width, height, i % 2 ? '#a9432f' : '#c4513a');
    house.position.set(x + width / 2, 0, -17.5 - (i % 2) * 0.5);
    scene.add(house);
    x += width + 0.04;
  });

  // Colline, faro, mongolfiera, nuvole.
  for (const [hx, hz, r, color] of [[-20, -34, 13, '#5fae6b'], [-4, -38, 11, '#74bd78'], [17, -44, 15, '#6ab38a']] as const) {
    const hill = mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), matte(color), [hx, -0.8, hz]);
    hill.scale.y = 0.5;
    hill.castShadow = false;
    scene.add(hill);
  }
  const rock = mesh(new THREE.IcosahedronGeometry(2.4, 1), matte('#a99a8c', { flatShading: true }), [7.8, -0.9, -18]);
  rock.scale.set(1.3, 0.75, 1);
  const lighthouse = createLighthouse();
  lighthouse.scale.setScalar(2.5);
  lighthouse.position.set(7.8, 0.6, -18);
  scene.add(rock, lighthouse);
  const balloon = createBalloon();
  balloon.position.set(2.8, 8.6, -22);
  scene.add(balloon);
  const cloudMaterial = matte('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.25 });
  for (const [cx, cy, cz, s] of [[-9, 11.5, -40, 1.7], [12, 13, -42, 2], [-22, 15, -46, 2.2]] as const) {
    for (const [dx, dy, r] of [[-1.3, 0, 0.8], [0, 0.35, 1.15], [1.3, 0.05, 0.9]] as const) {
      const puff = mesh(new THREE.SphereGeometry(r, 20, 14), cloudMaterial, [cx + dx * s, cy + dy * s, cz]);
      puff.scale.setScalar(s);
      puff.castShadow = puff.receiveShadow = false;
      scene.add(puff);
    }
  }

  const sun = new THREE.DirectionalLight('#fff0d2', 2.6);
  sun.position.set(-9, 13, 9);
  sun.target.position.set(0, 0, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -14, near: 1, far: 60 });
  scene.add(sun, sun.target);

  return {
    scene,
    /** Punti su cui si può mettere a fuoco. */
    focus: {
      gatto: cat.position.clone().add(new THREE.Vector3(0, 0.8, 0.3)),
      girandola: pinwheel.position.clone(),
      faro: lighthouse.position.clone().add(new THREE.Vector3(0, 4, 0)),
    },
    /** Mette ogni cosa dove si trova all'istante `time`, in secondi. */
    update(time: number) {
      wheel.rotation.z = -time * PINWHEEL_TURNS_PER_SECOND * Math.PI * 2;
      boats.forEach((boat, i) => {
        boat.position.y = -0.3 + Math.sin(time * 1.3 + i * 2) * 0.05;
        boat.rotation.z = Math.sin(time * 1.1 + i) * 0.035;
      });
      balloon.position.x = 2.8 + Math.sin(time * 0.12) * 1.2;
      balloon.position.y = 8.6 + Math.sin(time * 0.3) * 0.25;
    },
  };
}

export type Village = ReturnType<typeof createVillage>;
