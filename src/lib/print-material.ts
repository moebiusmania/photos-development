import * as THREE from 'three';
import { PAPER_GAMMA, PAPER_STRENGTH } from '../physics/darkroom';

/** Carta fotografica in bianco e nero: annerisce secondo `physics/darkroom.ts`. */
export function createPrintMaterial(photo: THREE.Texture) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      photo: { value: photo },
      /** Prodotto tra luce ricevuta e sviluppo: 1 = stampa perfetta. */
      strength: { value: 0 },
      /** Velo nero di una carta non fissata esposta alla luce. */
      fog: { value: 0 },
      /** Quanto si vede l'immagine proiettata dall'ingranditore. */
      projection: { value: 0 },
      light: { value: new THREE.Color('#ffffff') },
      /** Bordo bianco intorno all'immagine, in parti del foglio. */
      margin: { value: new THREE.Vector2(0.045, 0.06) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D photo; uniform vec2 margin; uniform float strength; uniform float fog; uniform float projection; uniform vec3 light;
      varying vec2 vUv;
      void main(){
        vec2 uv = (vUv - margin) / (1.0 - 2.0 * margin);
        bool inside = all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)));
        float scene = dot(texture2D(photo, uv).rgb, vec3(0.299, 0.587, 0.114));
        float through = inside ? 1.0 - scene : 0.0;
        float tone = exp(-${PAPER_STRENGTH.toFixed(3)} * pow(through, ${PAPER_GAMMA.toFixed(3)}) * strength - 5.0 * fog);
        vec3 color = tone * light + vec3(through) * projection;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Negativo in bianco e nero visto in trasparenza. */
export function createNegativeMaterial(photo: THREE.Texture) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { photo: { value: photo }, light: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D photo; uniform vec3 light; varying vec2 vUv;
      void main(){
        float scene = dot(texture2D(photo, vUv).rgb, vec3(0.299, 0.587, 0.114));
        gl_FragColor = vec4(light * (0.04 + 0.9 * pow(1.0 - scene, 1.6)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
