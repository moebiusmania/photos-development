import * as THREE from 'three';

/** Rumore morbido in tre dimensioni, condiviso dai materiali. */
const NOISE = `
  float softHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float softNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(softHash(i), softHash(i + vec3(1,0,0)), f.x), mix(softHash(i + vec3(0,1,0)), softHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(softHash(i + vec3(0,0,1)), softHash(i + vec3(1,0,1)), f.x), mix(softHash(i + vec3(0,1,1)), softHash(i + 1.0), f.x), f.y), f.z); }`;

/** La luce della stanza: chi lavora al buio la abbassa, e con lei si spengono bordi e bagliori. */
export const houseLights = { value: new THREE.Color(1, 1, 1) };
/** Per chi brilla di luce propria, come Fotino. */
export const ownLight = { value: new THREE.Color(1, 1, 1) };

export interface SoftOptions extends THREE.MeshStandardMaterialParameters {
  /** Luce che accarezza i bordi, come una lampada messa dietro all'oggetto. */
  rim?: number;
  /** Luce che attraversa un po' il materiale: pelle, gomma, cera. */
  glow?: number;
  /** Granello di superficie (0 = liscio) e quanto è fine. */
  grain?: number;
  grainScale?: number | [number, number, number];
  room?: { value: THREE.Color };
}

/** Il materiale di quasi tutto: opaco, morbido, con i bordi accarezzati dalla luce. */
export function soft(color: THREE.ColorRepresentation = '#ffffff', options: SoftOptions = {}) {
  const { rim = 0.22, glow = 0.05, grain = 0, grainScale = 14, room = houseLights, ...parameters } = options;
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...parameters });
  const scale = typeof grainScale === 'number' ? [grainScale, grainScale, grainScale] : grainScale;
  const uniforms = { uRim: { value: rim }, uGlow: { value: glow }, uGrain: { value: grain }, uGrainScale: { value: new THREE.Vector3(...scale) }, uRoom: room };
  material.userData.soft = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClay = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vClay; uniform float uRim; uniform float uGlow; uniform float uGrain; uniform vec3 uGrainScale; uniform vec3 uRoom;\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float speck = 0.0;
        if (uGrain > 0.0) {
          speck = softNoise(vClay * uGrainScale) * 0.65 + softNoise(vClay * uGrainScale * 2.7) * 0.35 - 0.5;
          diffuseColor.rgb *= 1.0 + speck * uGrain;
          roughnessFactor = clamp(roughnessFactor + speck * uGrain * 0.6, 0.05, 1.0);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uGrain > 0.0) {
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1);
          vec3 slope = sign(det) * (dFdx(speck) * r1 + dFdy(speck) * r2);
          normal = normalize(abs(det) * normal + slope * uGrain * 0.05);
        }`)
      .replace('#include <opaque_fragment>', `
        float facing = saturate(dot(normal, normalize(vViewPosition)));
        float above = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 0.5 + 0.5;
        float edge = pow(1.0 - facing, 3.0);
        outgoingLight += uRoom * uRim * edge * (0.25 + 0.75 * above) * mix(vec3(1.0, 0.95, 0.88), diffuseColor.rgb, 0.45);
        outgoingLight += uRoom * diffuseColor.rgb * mix(diffuseColor.rgb, vec3(1.0), 0.15) * uGlow * (0.6 + 0.8 * (1.0 - facing));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'soft';
  return material;
}

/** Per le sculture di creta: il colore è già dipinto sulla superficie. */
export const painted = (options: SoftOptions = {}) => soft('#ffffff', { vertexColors: true, ...options });

export const metal = (color: THREE.ColorRepresentation = '#e6e9f0', roughness = 0.22) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });

export const glass = (color: THREE.ColorRepresentation = '#bfe4ff', opacity = 0.35) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.03, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, envMapIntensity: 1.6 });

/**
 * Pelo: tanti gusci sottili uno sopra l'altro, bucherellati in modo che restino solo i ciuffi.
 * Vuole una geometria con i colori dipinti sui vertici.
 */
export function fur(geometry: THREE.BufferGeometry, { length = 0.05, density = 70, layers = 18, droop = 0.25 } = {}) {
  const material = soft('#ffffff', { vertexColors: true, roughness: 0.95, rim: 0.5, glow: 0.1 });
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLayer;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLayer = float(gl_InstanceID) / ${(layers - 1).toFixed(1)};
        transformed += normalize(objectNormal + vec3(0.0, -${droop.toFixed(3)} * vLayer, 0.0)) * vLayer * ${length.toFixed(4)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLayer;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Lo spazio si gira e si increspa, altrimenti si vedrebbe la griglia dei peli.
        vec3 warp = vec3(softNoise(vClay * 23.0), softNoise(vClay * 23.0 + 7.0), softNoise(vClay * 23.0 + 19.0)) - 0.5;
        vec3 cell = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * (vClay + warp * 0.05) * ${density.toFixed(1)};
        vec3 id = floor(cell);
        float tall = 0.45 + 0.55 * softHash(id + 3.7);
        vec3 wobble = vec3(softHash(id), softHash(id + 11.0), softHash(id + 23.0)) - 0.5;
        float hair = length(fract(cell) - 0.5 - wobble * 0.5);
        if (vLayer > 0.0 && (vLayer > tall || hair > 0.62 * (1.0 - vLayer / tall) + 0.08)) discard;
        diffuseColor.rgb *= mix(0.62, 1.12, vLayer) * (0.88 + 0.24 * softHash(id + 5.0));`);
  };
  material.customProgramCacheKey = () => `fur-${length}-${density}-${layers}-${droop}`;
  const coat = new THREE.InstancedMesh(geometry, material, layers);
  const identity = new THREE.Matrix4();
  for (let i = 0; i < layers; i++) coat.setMatrixAt(i, identity);
  coat.receiveShadow = true;
  coat.castShadow = false;
  return coat;
}
