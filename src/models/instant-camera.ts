import * as THREE from 'three';
import { glass, soft } from '../engine/materials';
import { mesh } from '../lib/stage';
import { roundBox, turned } from './kit';

/**
 * Una macchina istantanea con un carattere: l'obiettivo è un occhio, con le palpebre,
 * e la fessura da cui esce la foto è la bocca. Guarda verso +z e poggia su y = 0.
 */
export function createInstantCamera() {
  const group = new THREE.Group();
  const shell = soft('#fff8ee', { roughness: 0.38, rim: 0.35, glow: 0.08 });
  const face = soft('#3d2a55', { roughness: 0.45, rim: 0.4 });
  group.add(mesh(roundBox(3.8, 1.0, 3.05, 0.34, 8), shell, [0, 0.55, 0]));
  group.add(mesh(roundBox(3.7, 2.35, 2.05, 0.62, 10), shell, [0, 1.78, -0.45]));
  group.add(mesh(roundBox(3.24, 1.66, 0.34, 0.17, 7), face, [0, 1.86, 0.46]));
  // Il nastro arcobaleno, come una cravatta.
  ['#ff5a4a', '#ff9d2e', '#ffd42a', '#4cc77a', '#3f97f0'].forEach((color, i) => {
    group.add(mesh(roundBox(0.12, 0.05, 0.86, 0.02, 2), soft(color, { roughness: 0.4 }), [-0.24 + i * 0.12, 1.045, 0.95]));
  });
  // La bocca: un labbro morbido intorno alla fessura.
  group.add(mesh(roundBox(2.7, 0.34, 0.18, 0.09, 5), soft('#ffe0bd', { roughness: 0.4 }), [0, 0.5, 1.5]));
  const mouth = mesh(roundBox(2.4, 0.15, 0.2, 0.07, 4), soft('#23122f', { roughness: 0.6, rim: 0 }), [0, 0.5, 1.51]);
  group.add(mouth);
  for (const side of [-1, 1]) group.add(mesh(new THREE.SphereGeometry(0.2, 24, 16), soft('#ff9f86', { rim: 0, glow: 0.2 }), [side * 1.56, 0.62, 1.42]));
  group.children.slice(-2).forEach((cheek) => cheek.scale.set(1, 0.75, 0.45));

  // L'occhio: ghiera, iride a lamelle, vetro e palpebre.
  const eye = new THREE.Group();
  eye.position.set(0, 1.86, 0.62);
  const ring = turned([[0, -0.1], [0.84, -0.1], [0.84, 0.12], [0.7, 0.24], [0.62, 0.24], [0.6, 0.1], [0, 0.1]], 0.06, 64);
  ring.rotateX(Math.PI / 2);
  eye.add(mesh(ring, soft('#fff3e0', { roughness: 0.35, rim: 0.3 })));
  const iris = new THREE.Mesh(new THREE.CircleGeometry(0.61, 64), new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), gaze: { value: new THREE.Vector2() }, open: { value: 0.5 } },
    vertexShader: `varying vec2 vP;
      #include <fog_pars_vertex>
      void main(){ vP = position.xy / 0.61; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      varying vec2 vP; uniform vec2 gaze; uniform float open;
      void main(){
        vec2 p = vP - gaze * 0.2; float r = length(p); float a = atan(p.y, p.x); float aa = fwidth(r) + 0.002;
        vec3 c = mix(vec3(0.02, 0.09, 0.3), vec3(0.1, 0.55, 0.95), smoothstep(0.7, -0.75, vP.y + vP.x * 0.3));
        c *= 0.86 + 0.14 * sin(a * 28.0 + r * 5.0);
        c *= mix(1.0, 0.2, smoothstep(0.72, 0.98, length(vP)));
        float wedge = 6.2831853 / 7.0; float turn = mod(a + open, wedge) - wedge * 0.5;
        float hole = r * mix(1.0, cos(turn) / cos(wedge * 0.5), 0.6);
        c = mix(c, vec3(0.01, 0.005, 0.03), smoothstep(aa, -aa, hole - mix(0.2, 0.7, open)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  iris.position.z = 0.13;
  const dome = mesh(new THREE.SphereGeometry(0.62, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), glass('#dff0ff', 0.14), [0, 0, 0.12], [Math.PI / 2, 0, 0]);
  dome.scale.y = 0.42;
  dome.castShadow = false;
  const spark = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) });
  const glints = [mesh(new THREE.SphereGeometry(0.1, 20, 14), spark, [-0.2, 0.25, 0.335]), mesh(new THREE.SphereGeometry(0.045, 14, 10), spark, [0.2, -0.2, 0.345])];
  for (const glint of glints) { glint.scale.z = 0.25; glint.castShadow = false; }
  eye.add(iris, dome, ...glints);
  const lidMaterial = soft('#ffe3c2', { roughness: 0.5, side: THREE.DoubleSide });
  const lids = [1, -1].map((side) => {
    const lid = mesh(new THREE.SphereGeometry(0.72, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), lidMaterial);
    lid.scale.z = 0.62;
    const hinge = new THREE.Group();
    hinge.position.z = 0.08;
    hinge.add(lid);
    hinge.scale.set(1, 1, 0.75);
    eye.add(hinge);
    return { hinge, lid, side };
  });
  group.add(eye);

  // Flash, mirino e pulsante.
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff4cf', emissive: '#ffe9a0', emissiveIntensity: 0.25, roughness: 0.25 });
  group.add(mesh(roundBox(0.92, 0.6, 0.3, 0.12, 5), soft('#fff3e0', { roughness: 0.35 }), [1.16, 2.86, 0.28]), mesh(roundBox(0.74, 0.42, 0.3, 0.08, 5), bulb, [1.16, 2.86, 0.33]));
  group.add(mesh(roundBox(0.52, 0.44, 0.2, 0.1, 5), soft('#fff3e0', { roughness: 0.35 }), [-1.22, 2.36, 0.6]), mesh(roundBox(0.34, 0.27, 0.2, 0.06, 4), soft('#170c22', { roughness: 0.08 }), [-1.22, 2.36, 0.63]));
  const buttonShape = turned([[0, -0.12], [0.25, -0.12], [0.25, 0.06], [0.15, 0.13], [0, 0.14]], 0.07, 40);
  buttonShape.rotateX(Math.PI / 2);
  const button = mesh(buttonShape, soft('#f5392b', { roughness: 0.25, glow: 0.15, rim: 0.4 }), [-1.22, 1.38, 0.72]);
  group.add(button);

  let blinkAt = 1.6;
  let blinking = 1;
  return {
    group, button, bulb, mouth,
    /** Strizza l'occhio per lo scatto. */
    blink() { blinking = 0; },
    /** `effort` da 0 a 1: lo sforzo di spingere fuori la foto. */
    update(dt: number, time: number, effort = 0) {
      blinkAt -= dt;
      if (blinkAt < 0) { blinkAt = 2 + Math.random() * 3; blinking = 0; }
      blinking = Math.min(1, blinking + dt / 0.24);
      const shut = Math.max(Math.sin(blinking * Math.PI) ** 0.7, effort * 0.55);
      for (const { hinge, lid, side } of lids) {
        // Aperte, le palpebre si nascondono dietro la ghiera.
        lid.rotation.x = side > 0 ? THREE.MathUtils.lerp(-0.92, 1.5, shut) : Math.PI - THREE.MathUtils.lerp(-1.12, 0.2, shut);
        hinge.visible = true;
      }
      const uniforms = iris.material.uniforms;
      uniforms.gaze!.value.set(Math.sin(time * 0.6) * 0.7, Math.sin(time * 0.43) * 0.35);
      uniforms.open!.value = 0.66 + Math.sin(time * 0.8) * 0.14;
      group.scale.set(1 + effort * 0.03, 1 + Math.sin(time * 2) * 0.006 - effort * 0.05 * (1 + Math.sin(time * 40) * 0.25), 1 + effort * 0.03);
    },
  };
}
