import * as THREE from 'three';

interface SoftBox { from: [number, number, number]; size: number; color: THREE.ColorRepresentation; power: number }

export interface Sky {
  top: THREE.ColorRepresentation;
  middle: THREE.ColorRepresentation;
  bottom: THREE.ColorRepresentation;
  /** Grandi pannelli luminosi, come in uno studio di animazione. */
  boxes?: SoftBox[];
}

/** Due pannelli che vanno bene quasi sempre: uno caldo davanti, uno freddo dietro. */
export const STUDIO_BOXES: SoftBox[] = [
  { from: [-0.7, 0.7, 0.6], size: 0.5, color: '#fff9ee', power: 5 },
  { from: [0.9, 0.45, 0.2], size: 0.3, color: '#ffeef6', power: 2.2 },
  { from: [0.2, 0.5, -1], size: 0.4, color: '#bcdcff', power: 4 },
];

const MAX_BOXES = 4;

/** Dipinge un cielo immaginario e lo trasforma in luce che arriva da tutte le parti. */
export function skyLight(renderer: THREE.WebGLRenderer, { top, middle, bottom, boxes = STUDIO_BOXES }: Sky): THREE.Texture {
  const used = boxes.slice(0, MAX_BOXES);
  const pad = <T>(values: T[], empty: T) => [...values, ...Array.from({ length: MAX_BOXES - values.length }, () => empty)];
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(top) }, middle: { value: new THREE.Color(middle) }, bottom: { value: new THREE.Color(bottom) },
      from: { value: pad(used.map((box) => new THREE.Vector4(...new THREE.Vector3(...box.from).normalize().toArray(), Math.cos(box.size))), new THREE.Vector4(0, 1, 0, 2)) },
      light: { value: pad(used.map((box) => new THREE.Color(box.color).multiplyScalar(box.power)), new THREE.Color(0, 0, 0)) },
    },
    vertexShader: 'varying vec3 vDirection; void main(){ vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 middle; uniform vec3 bottom; uniform vec4 from[${MAX_BOXES}]; uniform vec3 light[${MAX_BOXES}]; varying vec3 vDirection;
      void main(){
        vec3 d = normalize(vDirection);
        vec3 color = d.y > 0.0 ? mix(middle, top, smoothstep(0.0, 0.8, d.y)) : mix(middle, bottom, smoothstep(0.0, 0.45, -d.y));
        for (int i = 0; i < ${MAX_BOXES}; i++) color += light[i] * smoothstep(from[i].w, from[i].w + 0.09, dot(d, from[i].xyz));
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), material);
  const world = new THREE.Scene();
  world.add(dome);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(world, 0.02);
  generator.dispose();
  dome.geometry.dispose();
  material.dispose();
  return texture;
}
