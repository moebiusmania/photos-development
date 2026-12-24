import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * Una pellicola virtuale. Invece di imitare mosso e sfocato, somma davvero tanti istanti
 * diversi visti da tanti punti diversi della lente: gli effetti nascono da soli, come nella realtà.
 */
export interface Shot {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Mette in posa la scena all'istante richiesto. */
  pose: (time: number) => void;
  time: number;
  shutterSeconds: number;
  /** Raggio della lente, nelle unità della scena. */
  apertureRadius: number;
  focusDistance: number;
  /** Stop in più (+) o in meno (−) rispetto all'esposizione giusta. */
  stops: number;
  /** Grana, da 0 a 1. */
  grain: number;
  /** Parte dell'altezza inquadrata che finisce nella foto (1 = tutta). */
  crop?: number;
  width?: number;
  height?: number;
  samples?: number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const halton = (index: number, base: number) => {
  let result = 0;
  let fraction = 1;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    fraction /= base;
    result += fraction * (i % base);
  }
  return result;
};

/** Quanti istanti servono: pochi se è tutto fermo e nitido, tanti se c'è mosso o sfocato da rendere liscio. */
export function samplesFor(shutterSeconds: number, apertureRadius: number, slow = false) {
  const moving = Math.min(1, shutterSeconds * 15);
  const blurry = Math.min(1, apertureRadius / 0.08);
  const samples = 16 + Math.round(6 * Math.max(moving, blurry)) * 8;
  return slow ? samples / 2 : samples;
}

/** Istanti per fotogramma: la foto si espone a rate, così la pagina non si blocca mai. */
const BATCH = 8;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export async function takePhoto(renderer: THREE.WebGLRenderer, shot: Shot): Promise<string> {
  const { scene, camera, crop = 1, width = 720, height = 540 } = shot;
  const samples = shot.samples ?? samplesFor(shot.shutterSeconds, shot.apertureRadius);
  const half = { type: THREE.HalfFloatType, depthBuffer: true };
  const sample = new THREE.WebGLRenderTarget(width, height, half);
  const sum = new THREE.WebGLRenderTarget(width, height, { ...half, depthBuffer: false });
  const developed = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });

  const add = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { image: { value: sample.texture }, weight: { value: 1 / samples } },
    vertexShader,
    fragmentShader: 'uniform sampler2D image; uniform float weight; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(image, vUv).rgb, 8.0) * weight, 1.0); }',
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  }));

  const develop = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { image: { value: sum.texture }, gain: { value: 2 ** shot.stops }, grain: { value: shot.grain } },
    vertexShader,
    fragmentShader: `uniform sampler2D image; uniform float gain; uniform float grain; varying vec2 vUv;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      void main(){
        vec3 light = texture2D(image, vUv).rgb * gain;
        // Le alte luci si comprimono come sulla pellicola, senza tagliarsi di colpo.
        light = mix(light, 1.0 - exp(-light * 1.25), smoothstep(0.45, 1.1, light));
        vec3 tone = mix(1.055 * pow(max(light, 0.0), vec3(1.0 / 2.4)) - 0.055, light * 12.92, step(light, vec3(0.0031308)));
        vec2 p = gl_FragCoord.xy;
        float speck = (noise(p * 0.62) + noise(p * 0.33 + 40.0)) - 1.0;
        tone += speck * grain * (0.55 - 0.35 * tone);
        float edge = length(vUv - 0.5);
        tone *= 1.0 - 0.32 * smoothstep(0.42, 0.78, edge);
        gl_FragColor = vec4(clamp(tone, 0.0, 1.0), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  }));

  // Copia della telecamera che si può spostare sul vetro della lente.
  camera.updateMatrixWorld();
  const eye = new THREE.PerspectiveCamera();
  const { near, far } = camera;
  const top = crop * near * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const right = top * (width / height);
  const pose = camera.matrixWorld.clone();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  pose.extractBasis(side, up, new THREE.Vector3());

  const previousTarget = renderer.getRenderTarget();
  const previousAutoClear = renderer.autoClear;
  const restore = () => { renderer.setRenderTarget(previousTarget); renderer.autoClear = previousAutoClear; };
  renderer.setRenderTarget(sum);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  // Le ombre si disegnano una volta sola: in una frazione di secondo non cambiano.
  const previousShadows = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  for (let i = 0; i < samples; i++) {
    if (i && i % BATCH === 0) { restore(); await nextFrame(); }
    shot.pose(shot.time + shot.shutterSeconds * ((i + 0.5) / samples));
    // Punti sparsi sulla lente (spirale di Vogel), mescolati rispetto al tempo.
    const k = (i * 17) % samples;
    const radius = shot.apertureRadius * Math.sqrt((k + 0.5) / samples);
    const dx = Math.cos(k * GOLDEN) * radius;
    const dy = Math.sin(k * GOLDEN) * radius;
    const shiftX = (dx * near) / shot.focusDistance + ((halton(i + 1, 2) - 0.5) * 2 * right) / width;
    const shiftY = (dy * near) / shot.focusDistance + ((halton(i + 1, 3) - 0.5) * 2 * top) / height;
    pose.decompose(eye.position, eye.quaternion, eye.scale);
    eye.position.addScaledVector(side, dx).addScaledVector(up, dy);
    eye.updateMatrixWorld();
    eye.projectionMatrix.makePerspective(-right - shiftX, right - shiftX, top - shiftY, -top - shiftY, near, far);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    renderer.autoClear = true;
    renderer.setRenderTarget(sample);
    renderer.render(scene, eye);
    renderer.autoClear = false;
    renderer.setRenderTarget(sum);
    add.render(renderer);
  }
  renderer.shadowMap.autoUpdate = previousShadows;

  renderer.setRenderTarget(developed);
  develop.render(renderer);
  const url = readTarget(renderer, developed);

  restore();
  for (const target of [sample, sum, developed]) target.dispose();
  for (const quad of [add, develop]) { (quad.material as THREE.Material).dispose(); quad.dispose(); }
  return url;
}

/** Trasforma un render target in un JPEG. */
export function readTarget(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): string {
  const { width, height } = target;
  const pixels = new Uint8Array(width * height * 4);
  renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  const row = width * 4;
  for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.86);
}
