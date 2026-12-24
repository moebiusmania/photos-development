import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Come viene «stampata» l'immagine finale. Ogni scena può cambiare questi valori. */
export interface Grade {
  exposure: number;
  /** Raggio, nelle unità della scena, in cui gli oggetti vicini si fanno ombra. */
  contact: number;
  contactStrength: number;
  bloom: number;
  /** Da che luminosità comincia l'alone. */
  threshold: number;
  saturation: number;
  contrast: number;
  vignette: number;
  /** Sfocatura dello sfondo: distanza a fuoco, quanto ci mette a sfocare, quanto sfoca. */
  focus: number;
  focusRange: number;
  blur: number;
}

const DEFAULTS: Grade = {
  exposure: 1.16, contact: 0.35, contactStrength: 0.85, bloom: 0.35, threshold: 1, saturation: 1.08, contrast: 1.06, vignette: 0.14,
  focus: 10, focusRange: 20, blur: 0,
};

/** Un mondo ancora in bianco e nero, dove la luce fa tornare i colori. */
export class Reveal {
  /** Zone a colori nello spazio: centro e raggio. */
  readonly places = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0));
  /** Zone a colori sullo schermo: x e y da 0 a 1, raggio rispetto all'altezza. */
  readonly spots = Array.from({ length: 2 }, () => new THREE.Vector3(0, 0, 0));
  /** 1 = colori dappertutto. */
  everywhere = 0;
}

/** 2 = tutto, 1 = senza ombre di contatto, 0 = il minimo per i dispositivi lenti. */
export type Quality = 0 | 1 | 2;
const RATIO: Record<Quality, number> = { 0: 1, 1: 1.5, 2: 2 };
const MIPS = 5;

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, depthTest: false, depthWrite: false, ...extra }));
const uniformsOf = (quad: FullScreenQuad) => (quad.material as THREE.ShaderMaterial).uniforms as Record<string, { value: any }>;

/** Il laboratorio di stampa: ombre di contatto, aloni, sfocatura e colori. */
export class Look {
  readonly grade: Grade = { ...DEFAULTS };
  quality: Quality = 2;
  reveal: Reveal | null = null;
  /** Chiamata quando la qualità scende, per ridimensionare il disegno. */
  onQuality = () => {};

  private readonly renderer: THREE.WebGLRenderer;
  private picture: THREE.WebGLRenderTarget;
  private readonly shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly shadeSoft = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly mips: THREE.WebGLRenderTarget[];
  private readonly size = new THREE.Vector2();
  private locked = false;
  private frames = 0;
  private elapsed = 0;

  private readonly contactPass = pass({
    depth: { value: null }, inverse: { value: new THREE.Matrix4() }, forward: { value: new THREE.Matrix4() }, radius: { value: 0.35 }, texel: { value: new THREE.Vector2() },
  }, `
    uniform sampler2D depth; uniform mat4 inverse; uniform mat4 forward; uniform float radius; uniform vec2 texel;
    vec3 at(vec2 uv){ vec4 p = inverse * vec4(vec3(uv, texture2D(depth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main(){
      if (texture2D(depth, vUv).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
      vec3 p = at(vUv);
      vec3 l = at(vUv - vec2(texel.x, 0.0)), r = at(vUv + vec2(texel.x, 0.0)), d = at(vUv - vec2(0.0, texel.y)), u = at(vUv + vec2(0.0, texel.y));
      vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p;
      vec3 dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
      vec3 n = normalize(cross(dx, dy));
      float reach = min(0.18, radius * forward[1][1] * 0.5 / -p.z);
      float spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float closed = 0.0;
      for (int i = 0; i < 12; i++) {
        float k = (float(i) + 0.5) / 12.0;
        float a = spin + float(i) * 2.399963;
        vec2 uv = vUv + vec2(cos(a) * forward[0][0] / forward[1][1], sin(a)) * reach * sqrt(k) ;
        vec3 v = at(uv) - p;
        float far = dot(v, v);
        closed += max(0.0, dot(v, n) - 0.012 * -p.z * 0.25) / (far + 0.0008) * sqrt(far) * smoothstep(radius * radius * 1.6, 0.0, far);
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - closed / 12.0 * 1.9, 0.0, 1.0)), 1.0);
    }`);

  private readonly smoothPass = pass({ image: { value: null }, depth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 100 } }, `
    uniform sampler2D image; uniform sampler2D depth; uniform vec2 texel; uniform float near; uniform float far;
    float line(vec2 uv){ float z = texture2D(depth, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
    void main(){
      float here = line(vUv); float sum = 0.0; float weight = 0.0;
      for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
        vec2 uv = vUv + vec2(float(x), float(y)) * texel;
        float w = exp(-abs(line(uv) - here) / (here * 0.02 + 0.001)) + 0.0001;
        sum += texture2D(image, uv).r * w; weight += w;
      }
      gl_FragColor = vec4(vec3(sum / weight), 1.0);
    }`);

  private readonly downPass = pass({ image: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0 } }, `
    uniform sampler2D image; uniform vec2 texel; uniform float threshold;
    vec3 take(vec2 o){ vec3 c = min(texture2D(image, vUv + o * texel).rgb, vec3(12.0)); if (threshold > 0.0) { float m = dot(c, vec3(0.35, 0.45, 0.2)); c *= smoothstep(threshold, threshold + 0.6, m); } return c; }
    void main(){
      vec3 c = take(vec2(0.0)) * 0.25;
      c += (take(vec2(-1.0, -1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, 1.0)) + take(vec2(1.0, 1.0))) * 0.125;
      c += (take(vec2(-2.0, 0.0)) + take(vec2(2.0, 0.0)) + take(vec2(0.0, -2.0)) + take(vec2(0.0, 2.0))) * 0.0625;
      gl_FragColor = vec4(c, 1.0);
    }`);

  private readonly upPass = pass({ image: { value: null }, texel: { value: new THREE.Vector2() } }, `
    uniform sampler2D image; uniform vec2 texel;
    void main(){
      vec3 c = texture2D(image, vUv).rgb * 0.25;
      for (int i = 0; i < 4; i++) { float s = i < 2 ? -1.0 : 1.0; float t = i == 0 || i == 2 ? -1.0 : 1.0; c += texture2D(image, vUv + vec2(s, t) * texel).rgb * 0.125; }
      c += (texture2D(image, vUv + vec2(texel.x, 0.0)).rgb + texture2D(image, vUv - vec2(texel.x, 0.0)).rgb + texture2D(image, vUv + vec2(0.0, texel.y)).rgb + texture2D(image, vUv - vec2(0.0, texel.y)).rgb) * 0.0625;
      gl_FragColor = vec4(c, 1.0);
    }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

  private readonly blurPass = pass({ image: { value: null }, texel: { value: new THREE.Vector2() } }, `
    uniform sampler2D image; uniform vec2 texel;
    void main(){ vec3 c = vec3(0.0);
      for (int i = 0; i < 20; i++) { float k = float(i) + 0.5; float a = k * 2.399963; c += min(texture2D(image, vUv + vec2(cos(a), sin(a)) * sqrt(k / 20.0) * texel * 4.5).rgb, vec3(6.0)); }
      gl_FragColor = vec4(c / 20.0, 1.0); }`);
  private readonly soft = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

  private readonly finalPass = pass({
    image: { value: null }, shade: { value: null }, halo: { value: null }, soft: { value: null }, depth: { value: null },
    exposure: { value: 1 }, shading: { value: 0 }, bloom: { value: 0 }, saturation: { value: 1 }, contrast: { value: 1 }, vignette: { value: 0 },
    near: { value: 0.1 }, far: { value: 100 }, focus: { value: new THREE.Vector3() }, aspect: { value: 1 },
    mono: { value: 0 }, world: { value: new THREE.Matrix4() }, places: { value: new Reveal().places }, spots: { value: new Reveal().spots },
  }, `
    uniform sampler2D image; uniform sampler2D shade; uniform sampler2D halo; uniform sampler2D soft; uniform sampler2D depth;
    uniform float exposure; uniform float shading; uniform float bloom; uniform float saturation; uniform float contrast; uniform float vignette;
    uniform float near; uniform float far; uniform vec3 focus; uniform float aspect;
    uniform float mono; uniform mat4 world; uniform vec4 places[6]; uniform vec3 spots[2];
    // Quanto colore c'è qui: il bordo avanza a macchie, come una foto nello sviluppo.
    float coloured(){
      float k = 0.0; float z = texture2D(depth, vUv).x;
      if (z < 1.0) {
        vec4 h = world * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); vec3 p = h.xyz / h.w;
        float patchy = sin(p.x * 1.7 + sin(p.z * 1.3)) * 0.45 + sin(p.z * 2.3 + p.y * 1.9 + sin(p.x * 2.1)) * 0.35;
        for (int i = 0; i < 6; i++) k = max(k, smoothstep(0.0, -0.9, distance(p, places[i].xyz) + patchy - places[i].w));
      }
      for (int i = 0; i < 2; i++) k = max(k, smoothstep(spots[i].z, spots[i].z * 0.55, length((vUv - spots[i].xy) * vec2(aspect, 1.0))));
      return k;
    }
    // Le alte luci si piegano dolcemente e i colori restano pieni (curva «PBR neutral» di Khronos).
    vec3 develop(vec3 c){
      float x = min(c.r, min(c.g, c.b)); c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
      float peak = max(c.r, max(c.g, c.b)); const float start = 0.8; if (peak < start) return c;
      float room = 1.0 - start; float top = 1.0 - room * room / (peak + room - start); c *= top / peak;
      return mix(c, vec3(top), 1.0 - 1.0 / (0.13 * (peak - top) + 1.0));
    }
    void main(){
      vec3 c = texture2D(image, vUv).rgb;
      if (focus.z > 0.0) {
        float z = texture2D(depth, vUv).x * 2.0 - 1.0; float metres = 2.0 * near * far / (far + near - z * (far - near));
        c = mix(c, texture2D(soft, vUv).rgb, focus.z * smoothstep(0.0, 1.0, (metres - focus.x) / focus.y));
      }
      if (shading > 0.0) { float open = mix(1.0, texture2D(shade, vUv).r, shading); vec3 tint = c / (max(c.r, max(c.g, c.b)) + 0.001); c *= pow(vec3(open), 1.35 - 0.6 * tint); }
      c = develop((c + texture2D(halo, vUv).rgb * bloom) * exposure);
      vec3 tone = sRGBTransferOETF(vec4(max(c, 0.0), 1.0)).rgb;
      tone = mix(vec3(dot(tone, vec3(0.299, 0.587, 0.114))), tone, saturation);
      tone = (tone - 0.5) * contrast + 0.5;
      if (mono > 0.0) {
        float grey = dot(tone, vec3(0.299, 0.587, 0.114));
        vec3 print = mix(vec3(0.13, 0.07, 0.2), vec3(0.985, 0.975, 1.0), smoothstep(-0.02, 1.0, grey));
        tone = mix(tone, print, mono * (1.0 - coloured()));
      }
      vec2 away = (vUv - 0.5) * vec2(min(aspect, 1.4), 1.0);
      tone *= 1.0 - vignette * smoothstep(0.25, 1.0, length(away) * 1.25);
      tone += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(tone, 0.0, 1.0), 1.0);
    }`);

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.picture = this.makePicture(4);
    this.mips = Array.from({ length: MIPS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    // `?resa=2` blocca la qualità: comodo per provare e per fare i ritratti.
    const wanted = new URLSearchParams(location.search).get('resa');
    if (wanted !== null) { this.quality = Math.min(2, Math.max(0, Number(wanted))) as Quality; this.locked = true; }
  }

  get pixelRatio() { return Math.min(devicePixelRatio, RATIO[this.quality]); }

  private makePicture(samples: number) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    target.depthTexture = new THREE.DepthTexture(1, 1);
    return target;
  }

  /** Se il dispositivo arranca, si toglie qualcosa. Non si risale: niente immagini che cambiano di continuo. */
  measure(dt: number) {
    if (this.locked || this.quality === 0) return;
    // I primi fotogrammi preparano shader e ombre: non contano.
    if (++this.frames <= 10) { this.elapsed = 0; return; }
    this.elapsed += dt;
    const counted = this.frames - 10;
    if (this.elapsed < 1.6 || counted < 4) return;
    const slow = this.elapsed / counted > 1 / 33;
    this.frames = 10;
    this.elapsed = 0;
    if (!slow) return;
    this.quality = (this.quality - 1) as Quality;
    this.frames = 0;
    if (this.quality === 0) { this.picture.dispose(); this.picture = this.makePicture(0); this.size.set(0, 0); }
    this.onQuality();
  }

  private resize() {
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.size.x === x && this.size.y === y) return;
    this.size.set(x, y);
    this.picture.setSize(x, y);
    const half = [Math.max(1, x >> 1), Math.max(1, y >> 1)] as const;
    for (const target of [this.shade, this.shadeSoft, this.soft]) target.setSize(...half);
    this.mips.forEach((mip, i) => mip.setSize(Math.max(1, x >> (i + 1)), Math.max(1, y >> (i + 1))));
  }

  private draw(quad: FullScreenQuad, target: THREE.WebGLRenderTarget | null, values: Record<string, unknown>) {
    const uniforms = uniformsOf(quad);
    for (const [name, value] of Object.entries(values)) uniforms[name]!.value = value;
    this.renderer.setRenderTarget(target);
    quad.render(this.renderer);
  }

  /** Disegna la scena e la stampa su `output` (lo schermo, se manca). */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, output: THREE.WebGLRenderTarget | null = null) {
    const { renderer, grade, picture, quality } = this;
    this.resize();
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    renderer.autoClear = false;
    const depth = picture.depthTexture;
    const { near, far } = camera;

    const shading = quality === 2 ? grade.contactStrength : 0;
    if (shading > 0) {
      const texel = new THREE.Vector2(1 / this.shade.width, 1 / this.shade.height);
      this.draw(this.contactPass, this.shade, { depth, inverse: camera.projectionMatrixInverse, forward: camera.projectionMatrix, radius: grade.contact, texel });
      this.draw(this.smoothPass, this.shadeSoft, { image: this.shade.texture, depth, texel, near, far });
    }
    const blur = quality > 0 ? grade.blur : 0;
    if (blur > 0) this.draw(this.blurPass, this.soft, { image: picture.texture, texel: new THREE.Vector2(1 / this.soft.width, 1 / this.soft.height) });

    const bloom = quality > 0 ? grade.bloom : 0;
    if (bloom > 0) {
      let source: THREE.WebGLRenderTarget = picture;
      this.mips.forEach((mip, i) => {
        this.draw(this.downPass, mip, { image: source.texture, texel: new THREE.Vector2(1 / source.width, 1 / source.height), threshold: i ? 0 : grade.threshold });
        source = mip;
      });
      for (let i = MIPS - 1; i > 0; i--) this.draw(this.upPass, this.mips[i - 1]!, { image: this.mips[i]!.texture, texel: new THREE.Vector2(1 / this.mips[i]!.width, 1 / this.mips[i]!.height) });
    }
    this.draw(this.finalPass, output, {
      image: picture.texture, shade: this.shadeSoft.texture, halo: this.mips[0]!.texture, soft: this.soft.texture, depth,
      exposure: grade.exposure, shading, bloom: bloom / MIPS * 2, saturation: grade.saturation, contrast: grade.contrast, vignette: grade.vignette,
      near, far, focus: new THREE.Vector3(grade.focus, grade.focusRange, blur), aspect: camera.aspect,
      mono: this.reveal ? 1 - this.reveal.everywhere : 0,
      ...(this.reveal && { world: new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse), places: this.reveal.places, spots: this.reveal.spots }),
    });
    renderer.autoClear = autoClear;
  }
}
