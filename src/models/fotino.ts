import * as THREE from 'three';
import { skyLight } from '../engine/environment';
import { ownLight, painted, soft } from '../engine/materials';
import { Clay } from '../engine/sculpt';

/**
 * Fotino, un fotone: una goccia di luce.
 * La coda sono i tre colori della luce (rosso, verde, blu) che intrecciati fanno il bianco,
 * e le pupille sono diaframmi a sette lamelle che si aprono e si chiudono.
 */
export type Mood = 'smile' | 'wow' | 'joy';

const EYE = { x: 0.385, y: 0.2, z: 0.72, size: [0.39, 0.5, 0.3] as const };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Un valore che insegue il suo bersaglio con un po' di rimbalzo. */
class Spring {
  value: number;
  target: number;
  private speed = 0;
  constructor(value: number, private readonly stiffness = 190, private readonly damping = 17) { this.value = this.target = value; }
  step(dt: number) {
    const slices = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < slices; i++) {
      this.speed += ((this.target - this.value) * this.stiffness - this.speed * this.damping) * (dt / slices);
      this.value += this.speed * (dt / slices);
    }
    return this.value;
  }
  get velocity() { return this.speed; }
}

interface Face { open: number; smile: number; wide: number; round: number; brow: number; tilt: number; lid: number; cheek: number; pupil: number }
const FACES: Record<Mood, Face> = {
  smile: { open: 0, smile: 0.62, wide: 0.56, round: 0, brow: 0, tilt: 0.05, lid: 0.04, cheek: 0.16, pupil: 0.5 },
  wow: { open: 0.85, smile: 0, wide: 0.27, round: 1, brow: 0.17, tilt: 0.12, lid: 0, cheek: 0, pupil: 0.68 },
  joy: { open: 0.95, smile: 0.75, wide: 0.66, round: 0, brow: 0.12, tilt: 0.08, lid: 0.05, cheek: 0.42, pupil: 0.62 },
};

/** Dà alla creta gialla la sua luce: chiara al centro, arancione sui bordi. */
function luminous(material: THREE.MeshStandardMaterial) {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float heart = pow(saturate(dot(normal, normalize(vViewPosition))), 1.3);
      outgoingLight = outgoingLight * 0.6 + diffuseColor.rgb * mix(vec3(0.66, 0.36, 0.12), vec3(0.74, 0.86, 1.25), heart);
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'luminous';
  return material;
}

const eyeMaterial = () => new THREE.ShaderMaterial({
  uniforms: { gaze: { value: new THREE.Vector3(0, 0, 1) }, pupil: { value: 0.5 }, side: { value: 1 }, dim: { value: 1 } },
  vertexShader: 'varying vec3 vBall; varying vec3 vN; void main(){ vBall = position; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 gaze; uniform float pupil; uniform float side; uniform float dim; varying vec3 vBall; varying vec3 vN;
    void main(){
      vec3 b = normalize(vBall);
      vec3 g = normalize(gaze);
      vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), g));
      vec3 v = cross(g, u);
      vec2 p = vec2(dot(b, u), dot(b, v));
      float r = dot(b, g) > 0.0 ? length(p) : 2.0;
      float a = atan(p.y, p.x);
      float aa = fwidth(r) * 1.2 + 0.002;
      vec3 white = mix(vec3(0.80, 0.80, 0.93), vec3(1.0), smoothstep(-0.9, 0.5, b.y + b.z * 0.9));
      white *= mix(0.72, 1.0, smoothstep(0.95, 0.25, b.y));
      // Iride: raggi chiari in basso, bordo scuro.
      const float R = 0.56;
      float ray = 0.5 + 0.5 * sin(a * 23.0 + sin(a * 7.0) * 2.0);
      vec3 iris = mix(vec3(0.02, 0.16, 0.42), vec3(0.10, 0.62, 0.86), smoothstep(0.28, -0.42, p.y) * 0.9 + 0.1);
      iris += vec3(0.10, 0.20, 0.16) * ray * smoothstep(R, 0.2, r) * smoothstep(0.35, -0.3, p.y);
      iris *= mix(1.0, 0.25, smoothstep(R * 0.78, R, r));
      // Pupilla: un diaframma a sette lamelle.
      float wedge = 6.2831853 / 7.0;
      float turn = mod(a + pupil * 1.2 + 0.2, wedge) - wedge * 0.5;
      float hole = mix(r, r * cos(turn) / cos(wedge * 0.5), 0.55);
      float size = R * mix(0.34, 0.92, pupil);
      float edge = smoothstep(size + aa, size - aa, hole);
      float blades = smoothstep(0.045, 0.0, abs(hole - size - 0.03)) * 0.55;
      iris = mix(iris * (1.0 - blades), vec3(0.012, 0.01, 0.035), edge);
      vec3 c = mix(white, iris, smoothstep(R + aa, R - aa, r));
      // Luci negli occhi: ferme rispetto a chi guarda.
      vec2 s = vN.xy;
      c = mix(c, vec3(1.0), smoothstep(0.215, 0.17, length((s - vec2(-0.24, 0.36)) * vec2(1.0, 0.9))));
      c = mix(c, vec3(0.75, 0.92, 1.0), 0.85 * smoothstep(0.1, 0.06, length(s - vec2(0.25, -0.24))));
      gl_FragColor = vec4(c * dim, 1.0);
      #include <colorspace_fragment>
    }`,
});

const mouthMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { open: { value: 0 }, smile: { value: 0.6 }, wide: { value: 0.5 }, round: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float open; uniform float smile; uniform float wide; uniform float round; varying vec2 vUv;
    void main(){
      vec2 p = vUv; float t = clamp(p.x / wide, -1.0, 1.0); float hump = sqrt(max(0.0, 1.0 - t * t));
      float middle = smile * 0.62 * t * t - smile * 0.2 + 0.16 * (1.0 - round);
      float top = middle + open * mix(0.05 * hump, 0.55 * hump, round);
      float bottom = middle - open * mix(0.95 * pow(hump, 1.15), 0.6 * hump, round);
      float line = 0.062;
      float out_x = max(0.0, abs(p.x) - wide);
      float d = max(max(p.y - top, bottom - p.y), 0.0);
      float shape = length(vec2(out_x * 1.55, d)) - line;
      float aa = fwidth(p.y) * 1.1;
      float mask = smoothstep(aa, -aa, shape);
      float inner = smoothstep(-aa, aa, min(top - p.y, p.y - bottom) + 0.004) * step(abs(p.x), wide);
      vec3 dark = vec3(0.10, 0.012, 0.045);
      vec3 throat = mix(vec3(0.22, 0.02, 0.07), vec3(0.42, 0.05, 0.10), smoothstep(top, bottom, p.y));
      float tongue = smoothstep(0.02, -0.02, length((p - vec2(0.0, bottom + 0.02 - 0.1 * (1.0 - open))) * vec2(0.75 / max(wide, 0.2) * 0.62, 1.0)) - 0.34 * open);
      vec3 inside = mix(throat, vec3(0.93, 0.26, 0.28), tongue);
      float teeth = smoothstep(aa, -aa, top - 0.2 * open - p.y) * 0.0 + smoothstep(top - 0.21 * open - aa, top - 0.21 * open + aa, p.y) * (1.0 - round) * smoothstep(0.35, 0.6, open);
      inside = mix(inside, vec3(1.0, 0.98, 0.94), teeth);
      vec3 c = mix(dark, inside, inner * smoothstep(0.06, 0.2, open));
      gl_FragColor = vec4(c, mask);
      #include <colorspace_fragment>
    }`,
});

const TAIL_COLOURS = ['#ff4b3e', '#33d17a', '#3f86ff'];

function createTail() {
  const RINGS = 48;
  const SIDES = 9;
  const params: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SIDES; j++) params.push(i / RINGS, (j / SIDES) * Math.PI * 2, 0);
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
    const [a, b] = [i * SIDES + j, i * SIDES + ((j + 1) % SIDES)];
    index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(params, 3));
  geometry.setIndex(index);
  const shared = { time: { value: 0 }, drift: { value: new THREE.Vector3(-0.75, -1.55, -0.35) }, spread: { value: 1 } };
  const group = new THREE.Group();
  TAIL_COLOURS.forEach((color, i) => {
    const strand = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...shared, color: { value: new THREE.Color(color) }, phase: { value: (i / 3) * Math.PI * 2 } },
      vertexShader: `uniform float time; uniform vec3 drift; uniform float spread; uniform float phase; varying float vT; varying vec3 vN; varying vec3 vEye;
        vec3 path(float t){
          vec3 p = vec3(0.0, -0.5, -0.12) + drift * t + vec3(0.0, -0.25 * sin(t * 3.14159), 0.0);
          p.x += sin(t * 4.6 - time * 3.1) * 0.24 * t; p.z += cos(t * 3.7 - time * 2.3) * 0.12 * t;
          float r = (0.13 + 0.12 * t) * sin(3.14159 * clamp(t * 1.15, 0.0, 1.0)) * spread + 0.09 * t; float a = t * 8.5 + phase - time * 1.7;
          return p + vec3(cos(a) * r, sin(a) * r * 0.45, sin(a) * r);
        }
        void main(){
          float t = position.x; vec3 c = path(t); vec3 along = normalize(path(t + 0.01) - path(t - 0.01));
          vec3 u = normalize(cross(along, vec3(0.0, 0.0, 1.0) + 0.001)); vec3 v = cross(along, u);
          vec3 n = u * cos(position.y) + v * sin(position.y);
          float thick = mix(0.3, 0.05, pow(t, 0.62)) * smoothstep(1.02, 0.9, t);
          vec4 eye = modelViewMatrix * vec4(c + n * thick, 1.0); vT = t; vN = normalize(normalMatrix * n); vEye = -eye.xyz; gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `uniform vec3 color; varying float vT; varying vec3 vN; varying vec3 vEye;
        void main(){
          float facing = abs(dot(normalize(vN), normalize(vEye)));
          vec3 c = mix(vec3(1.0, 0.72, 0.16), color, smoothstep(0.1, 0.45, vT));
          c = mix(c * 0.72, c * 1.15 + 0.06, facing) + pow(1.0 - facing, 3.0) * 0.35 + 0.12 * max(0.0, vN.y);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    strand.frustumCulled = false;
    group.add(strand);
  });
  return { group, shared };
}

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const fade = c.createRadialGradient(64, 64, 8, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,226,120,0.85)');
  fade.addColorStop(0.45, 'rgba(255,206,70,0.3)');
  fade.addColorStop(1, 'rgba(255,190,40,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Fotino {
  readonly group = new THREE.Group();
  /** Dove guarda: x e y da −1 a 1. */
  readonly look = new THREE.Vector2();
  readonly halo: THREE.Sprite;
  readonly tail = createTail();

  private readonly body = new THREE.Group();
  private readonly eyes: { ball: THREE.ShaderMaterial; upper: THREE.Mesh; lower: THREE.Mesh; brow: THREE.Mesh; side: number }[] = [];
  private readonly hands: THREE.Mesh[] = [];
  private readonly mouth = mouthMaterial();
  private readonly face = Object.fromEntries(Object.entries(FACES.smile).map(([name, value]) => [name, new Spring(value)])) as Record<keyof Face, Spring>;
  private readonly bounce = new Spring(0, 150, 9);
  private readonly gazeX = new Spring(0, 120, 18);
  private readonly gazeY = new Spring(0, 120, 18);
  private mood: Mood = 'smile';
  private talking = 0;
  private cheering = 0;
  private waving = 0;
  private blinkAt = 2;
  private blinkTime = 1;
  private syllable = 0;

  constructor() {
    const yellow = '#ffc62e';
    const clay = new Clay()
      .ball([0, 0.02, 0], [1, 1, 0.92], yellow)
      .ball([0.5, -0.33, 0.34], 0.46, '#ffbe2a', 0.5)
      .ball([-0.5, -0.33, 0.34], 0.46, '#ffbe2a', 0.5)
      .limb([0, -0.55, -0.1], [-0.16, -1.02, -0.2], 0.55, 0.2, '#ffb01f', 0.35)
      .curl([[-0.12, 0.8, 0], [-0.1, 1.14, 0.02], [0.14, 1.4, 0.05], [0.44, 1.4, 0.08], [0.5, 1.2, 0.1]], 0.3, 0.075, '#ffb82a', 0.2, 12)
      .paint([0.62, -0.2, 0.72], [0.2, 0.14, 0.4], '#ff8f3a', 0.09)
      .paint([-0.62, -0.2, 0.72], [0.2, 0.14, 0.4], '#ff8f3a', 0.09)
      .scoop([EYE.x, EYE.y, EYE.z + 0.22], [0.4, 0.51, 0.25], 0.08)
      .scoop([-EYE.x, EYE.y, EYE.z + 0.22], [0.4, 0.51, 0.25], 0.08);
    const skin = luminous(painted({ roughness: 0.42, rim: 0.5, room: ownLight }));
    this.body.add(new THREE.Mesh(clay.bake({ cell: 0.05, occlusion: 0.45, reach: 0.3 }), skin));

    const lidMaterial = luminous(soft('#ffb92a', { roughness: 0.5, rim: 0.3, room: ownLight, side: THREE.DoubleSide }));
    const dome = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    const browShape = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.2, -0.03, -0.03), new THREE.Vector3(0, 0.12, 0.05), new THREE.Vector3(0.2, -0.03, -0.03)), 14, 0.055, 10);
    const browMaterial = soft('#a94a12', { roughness: 0.6, room: ownLight });
    for (const side of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.set(side * EYE.x, EYE.y, EYE.z);
      socket.rotation.y = side * 0.16;
      socket.scale.set(...EYE.size);
      const ball = eyeMaterial();
      socket.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), ball));
      const upper = new THREE.Mesh(dome, lidMaterial);
      const lower = new THREE.Mesh(dome, lidMaterial);
      upper.scale.setScalar(1.06);
      lower.scale.setScalar(1.055);
      socket.add(upper, lower);
      const brow = new THREE.Mesh(browShape, browMaterial);
      for (const x of [-0.2, 0.2]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), browMaterial);
        cap.position.set(x, -0.03, -0.03);
        brow.add(cap);
      }
      this.body.add(socket, brow);
      this.eyes.push({ ball, upper, lower, brow, side });
    }

    const lips = new THREE.Mesh(clay.drape(1.15, 0.72, [0, -0.5, 1.3], 0.012), this.mouth);
    lips.renderOrder = 2;
    this.body.add(lips);

    const mitten = new Clay()
      .ball([0, 0, 0], [0.2, 0.19, 0.15], '#ffc02c')
      .ball([-0.12, 0.18, 0], [0.085, 0.13, 0.085], '#ffc02c', 0.08)
      .ball([0.02, 0.22, 0], [0.088, 0.14, 0.085], '#ffc02c', 0.07)
      .ball([0.15, 0.17, 0], [0.08, 0.12, 0.08], '#ffc02c', 0.08)
      .ball([-0.21, 0.0, 0.05], [0.13, 0.075, 0.075], '#ffc02c', 0.08, [0, 0, -0.5])
      .bake({ cell: 0.03, occlusion: 0.6, reach: 0.1 });
    for (const side of [-1, 1]) {
      const hand = new THREE.Mesh(mitten, skin);
      hand.scale.x = side;
      this.hands.push(hand);
      this.group.add(hand);
    }

    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
    this.halo.scale.setScalar(5);
    this.halo.position.z = -0.8;
    this.halo.renderOrder = -1;
    this.group.add(this.halo, this.tail.group, this.body);
  }

  feel(mood: Mood) {
    this.mood = mood;
    if (mood === 'wow') this.bounce.target = 0;
  }

  /** Muove la bocca per il tempo che ci vuole a leggere il testo. */
  talk(text: string) { this.talking = text ? Math.min(4.5, 0.5 + text.length * 0.032) : 0; }
  cheer() { this.cheering = 2.4; }
  wave() { this.waving = 2.4; }

  update(dt: number, time: number) {
    const calm = reduced();
    this.talking = Math.max(0, this.talking - dt);
    this.cheering = Math.max(0, this.cheering - dt);
    this.waving = Math.max(0, this.waving - dt);
    const mood = this.cheering > 0 ? 'joy' : this.mood;
    const wanted = { ...FACES[mood] };
    if (this.talking > 0 && !this.cheering && !calm) {
      this.syllable += dt * 11;
      const beat = Math.max(0, Math.sin(this.syllable) * 0.6 + Math.sin(this.syllable * 1.7 + 1) * 0.45);
      wanted.open = mood === 'wow' ? 0.35 + beat * 0.6 : 0.12 + beat * 0.62;
      wanted.wide *= 0.86 + 0.14 * Math.cos(this.syllable * 0.6);
      wanted.brow += 0.04 * Math.sin(this.syllable * 0.35);
    }
    const f = {} as Face;
    for (const name of Object.keys(this.face) as (keyof Face)[]) { this.face[name].target = wanted[name]; f[name] = this.face[name].step(dt); }

    // Battito di ciglia.
    this.blinkAt -= dt;
    if (this.blinkAt < 0) { this.blinkAt = 1.8 + Math.random() * 3.6; this.blinkTime = 0; }
    this.blinkTime = Math.min(1, this.blinkTime + dt / 0.19);
    const blink = Math.sin(this.blinkTime * Math.PI) ** 0.7;

    this.gazeX.target = this.look.x;
    this.gazeY.target = this.look.y;
    const gx = this.gazeX.step(dt);
    const gy = this.gazeY.step(dt);
    for (const { ball, upper, lower, brow, side } of this.eyes) {
      ball.uniforms.gaze!.value.set(gx * 0.5 - side * 0.1, gy * 0.42, 1);
      ball.uniforms.pupil!.value = THREE.MathUtils.clamp(f.pupil, 0, 1);
      upper.rotation.x = THREE.MathUtils.lerp(-1.02 + f.lid - gy * 0.2, 1.62, blink);
      lower.rotation.x = Math.PI - THREE.MathUtils.lerp(-1.2 + f.cheek * 1.6, 0.1, blink);
      brow.position.set(side * 0.42, 0.83 + f.brow - blink * 0.03, 0.66 - f.brow * 0.35);
      brow.rotation.set(-0.35, side * 0.42, -side * f.tilt * 2);
    }
    const mouth = this.mouth.uniforms;
    mouth.open!.value = THREE.MathUtils.clamp(f.open, 0, 1.1);
    mouth.smile!.value = f.smile;
    mouth.wide!.value = Math.max(0.15, f.wide);
    mouth.round!.value = THREE.MathUtils.clamp(f.round, 0, 1);

    // Corpo: galleggia, si schiaccia e si allunga.
    const hop = this.cheering > 0 && !calm ? Math.abs(Math.sin(this.cheering * 5.2)) : 0;
    this.bounce.target = hop * 0.5;
    const height = this.bounce.step(dt);
    const float = calm ? 0 : Math.sin(time * 1.9) * 0.07;
    const stretch = THREE.MathUtils.clamp(this.bounce.velocity * 0.045, -0.16, 0.2) + (calm ? 0 : Math.sin(time * 1.9 + 0.8) * 0.018) + f.open * 0.025;
    this.body.position.y = height + float;
    this.body.scale.set(1 - stretch * 0.55, 1 + stretch, 1 - stretch * 0.55);
    this.body.rotation.set(-gy * 0.16, gx * 0.34, (calm ? 0 : Math.sin(time * 1.3) * 0.045) - gx * 0.05);
    this.tail.group.position.copy(this.body.position);
    this.tail.shared.time.value = calm ? 0 : time;
    this.halo.position.y = this.body.position.y;
    (this.halo.material as THREE.SpriteMaterial).opacity = 0.42 + 0.06 * Math.sin(time * 2.6);

    this.hands.forEach((hand, i) => {
      const side = i ? 1 : -1;
      const drift = calm ? 0 : Math.sin(time * 1.9 - 0.7 + i) * 0.06;
      let [x, y, z, turn] = [1.2, -0.52 + drift, 0.42, -0.35];
      if (mood === 'wow' && !this.cheering) [x, y, z, turn] = [0.98, -0.42 + drift * 0.5, 0.78, 0.35];
      if (this.cheering > 0) [x, y, z, turn] = [1.28, 0.72 + Math.sin(time * 16 + i * 2) * 0.1, 0.3, -0.35];
      if (this.waving > 0 && side === 1) [x, y, z, turn] = [1.34, 0.5, 0.4, -0.25 + Math.sin(time * 11) * 0.42];
      if (this.talking > 0 && mood === 'smile' && side === 1 && !this.waving) [x, y, turn] = [1.24, -0.18 + drift * 2, -0.55 + Math.sin(this.syllable * 0.5) * 0.2];
      const ease = 1 - Math.exp(-dt * 11);
      hand.position.lerp(new THREE.Vector3(side * x, y + height * 0.9 + float * 0.6, z), ease);
      hand.rotation.z += (side * turn - hand.rotation.z) * (1 - Math.exp(-dt * 16));
      hand.rotation.y = side * -0.35;
    });
  }
}

/** Prepara le luci giuste per Fotino in una scena tutta sua. */
export function lightFotino(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  scene.environment = skyLight(renderer, { top: '#fff2d8', middle: '#ffdca6', bottom: '#ff9f6b' });
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight('#fff6e2', 1.5);
  key.position.set(-2, 3, 4);
  const back = new THREE.DirectionalLight('#ff9ad2', 1.6);
  back.position.set(3, 1.5, -3);
  scene.add(key, back);
}

/** Fotino dal vivo in un angolo della pagina, su una tela trasparente tutta sua. */
export class Companion {
  readonly fotino = new Fotino();

  constructor(spot: HTMLElement, { distance = 15, entrance = true } = {}) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor('#000', 0);
    const scene = new THREE.Scene();
    lightFotino(scene, renderer);
    scene.add(this.fotino.group);
    const camera = new THREE.PerspectiveCamera(20, 1, 1, 40);
    camera.position.set(0, 0.1, distance);
    spot.append(renderer.domElement);
    const resize = () => {
      // La tela è più larga del suo posto (lo dice il CSS): mani e coda possono sporgere.
      const { clientWidth: width, clientHeight: height } = renderer.domElement;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(spot);
    resize();

    const { look, group } = this.fotino;
    look.set(0.55, -0.35);
    const follow = (event: PointerEvent) => {
      const rect = spot.getBoundingClientRect();
      const reach = Math.max(innerWidth, innerHeight) * 0.45;
      look.set(
        THREE.MathUtils.clamp((event.clientX - rect.left - rect.width / 2) / reach, -1, 1),
        THREE.MathUtils.clamp(-(event.clientY - rect.top - rect.height / 2) / reach, -1, 1),
      );
    };
    addEventListener('pointermove', follow, { passive: true });
    addEventListener('pointerdown', follow, { passive: true });

    let arrival = entrance && !reduced() ? 0 : 1;
    let time = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;
      time += dt;
      arrival = Math.min(1, arrival + dt / 0.9);
      const away = (1 - arrival) ** 3;
      group.position.set(away * -4.5, 0.25 + away * 1.2, 0);
      group.rotation.z = away * -0.7;
      this.fotino.update(dt, time);
      renderer.render(scene, camera);
    };
    let onScreen = true;
    const run = () => { last = 0; renderer.setAnimationLoop(onScreen && !document.hidden ? tick : null); };
    new IntersectionObserver(([entry]) => { onScreen = entry?.isIntersecting ?? true; run(); }).observe(spot);
    document.addEventListener('visibilitychange', run);
    run();
  }
}
