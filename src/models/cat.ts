import * as THREE from 'three';
import { fur, soft } from '../engine/materials';
import { Clay } from '../engine/sculpt';

/** Occhi da gatto: verdi, lucidi, con la pupilla allungata. */
const eyeMaterial = () => new THREE.ShaderMaterial({
  fog: true,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), gaze: { value: new THREE.Vector2(0, 0) }, open: { value: 1 } },
  vertexShader: `varying vec3 vBall; varying vec3 vN;
    #include <fog_pars_vertex>
    void main(){ vBall = position; vN = normalize(normalMatrix * normal); vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform vec2 gaze; uniform float open; varying vec3 vBall; varying vec3 vN;
    void main(){
      vec2 p = normalize(vBall).xy - gaze * 0.25; float r = length(p); float aa = fwidth(r) + 0.004;
      vec3 c = mix(vec3(0.42, 0.62, 0.06), vec3(0.86, 0.86, 0.14), smoothstep(0.5, -0.6, p.y));
      c *= 0.86 + 0.14 * sin(atan(p.y, p.x) * 26.0);
      c = mix(c, vec3(0.05, 0.02, 0.03), smoothstep(0.72, 0.92, r));
      c = mix(c, vec3(0.012, 0.006, 0.02), smoothstep(0.03 + aa, -aa, length(p * vec2(1.12, 1.0)) - 0.6));
      c = mix(c, vec3(1.0), smoothstep(0.24, 0.18, length(vN.xy - vec2(-0.26, 0.36))));
      c = mix(c, vec3(0.8, 0.9, 1.0), 0.8 * smoothstep(0.13, 0.08, length(vN.xy - vec2(0.28, -0.2))));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});

/** Micio, seduto e rivolto verso +z. Alto circa 1.2. */
export function createCat({ layers = 15 } = {}) {
  const ginger = '#f58a2c';
  const stripe = '#c9561a';
  const cream = '#fff0d8';
  const clay = new Clay()
    .ball([0, 0.33, -0.03], [0.25, 0.33, 0.26], ginger)
    .ball([0, 0.52, 0.04], [0.19, 0.2, 0.18], ginger, 0.15)
    .ball([0.18, 0.17, 0.02], [0.15, 0.17, 0.21], ginger, 0.1)
    .ball([-0.18, 0.17, 0.02], [0.15, 0.17, 0.21], ginger, 0.1);
  for (const side of [-1, 1]) {
    clay
      .limb([side * 0.095, 0.4, 0.17], [side * 0.1, 0.08, 0.25], 0.088, 0.075, ginger, 0.06)
      .ball([side * 0.1, 0.06, 0.29], [0.088, 0.062, 0.115], cream, 0.04)
      .ball([side * 0.24, 0.055, 0.18], [0.085, 0.055, 0.11], cream, 0.05);
  }
  clay
    .curl([[0.05, 0.12, -0.24], [0.3, 0.08, -0.3], [0.5, 0.14, -0.12], [0.53, 0.36, 0.02], [0.43, 0.52, 0.06], [0.36, 0.45, 0.08]], 0.075, 0.062, ginger, 0.06, 14)
    .ball([0, 0.85, 0.07], [0.335, 0.275, 0.265], ginger, 0.1);
  for (const side of [-1, 1]) {
    clay
      .limb([side * 0.2, 1.02, 0.04], [side * 0.275, 1.23, 0.0], 0.115, 0.022, ginger, 0.06)
      .ball([side * 0.23, 0.78, 0.16], [0.13, 0.1, 0.12], ginger, 0.08)
      .ball([side * 0.062, 0.765, 0.3], [0.085, 0.068, 0.07], cream, 0.04)
      .paint([side * 0.232, 1.1, 0.12], [0.05, 0.1, 0.08], '#ffb3a0', 0.025, [0, 0, -side * 0.3])
      .paint([side * 0.36, 0.86, 0.02], [0.12, 0.022, 0.16], stripe, 0.014, [0, 0, side * 0.25])
      .paint([side * 0.36, 0.77, 0.02], [0.12, 0.022, 0.16], stripe, 0.014, [0, 0, side * 0.05])
      .paint([side * 0.1, 1.1, 0.12], [0.022, 0.1, 0.17], stripe, 0.014, [0, 0, -side * 0.2]);
    for (const [y, tilt] of [[0.42, 0.35], [0.3, 0.2]] as const) clay.paint([side * 0.27, y, -0.05], [0.12, 0.024, 0.2], stripe, 0.016, [0, 0, side * tilt]);
    // Le orbite: gli occhi stanno un po' dentro.
    clay.scoop([side * 0.132, 0.875, 0.36], [0.085, 0.1, 0.06], 0.03);
  }
  clay
    .paint([0, 1.12, 0.12], [0.024, 0.13, 0.18], stripe, 0.014)
    .paint([0, 0.71, 0.3], [0.11, 0.05, 0.12], cream, 0.04)
    .paint([0, 0.45, 0.2], [0.13, 0.2, 0.13], cream, 0.05)
    .paint([0.39, 0.5, 0.07], [0.1, 0.09, 0.1], cream, 0.03);

  const group = new THREE.Group();
  const geometry = clay.bake({ cell: 0.027, occlusion: 0.75, reach: 0.12, floor: 0 });
  const coat = fur(geometry, { length: 0.042, density: 74, layers, droop: 0.35 });
  // Il pelo non fa ombra: la fa una sagoma invisibile, più leggera da disegnare.
  const shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  shadow.castShadow = true;
  group.add(coat, shadow);

  const eyes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  const lids: THREE.Mesh[] = [];
  const lidMaterial = soft('#ef8229', { roughness: 0.9, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const socket = new THREE.Group();
    socket.position.set(side * 0.13, 0.872, 0.272);
    socket.rotation.set(-0.06, side * 0.24, 0);
    socket.scale.set(0.1, 0.112, 0.08);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), eyeMaterial());
    const lid = new THREE.Mesh(new THREE.SphereGeometry(1.08, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), lidMaterial);
    socket.add(eye, lid);
    group.add(socket);
    eyes.push(eye);
    lids.push(lid);
  }
  const nose = new THREE.Mesh(new Clay().ball([0, 0, 0], [0.036, 0.022, 0.02], '#e8607a').ball([0, -0.014, 0.002], [0.016, 0.018, 0.014], '#e8607a', 0.02).bake({ cell: 0.006, occlusion: 0 }), soft('#ffffff', { vertexColors: true, roughness: 0.25 }));
  nose.position.set(0, 0.812, 0.375);
  group.add(nose);
  const dark = soft('#7a3216', { roughness: 0.8 });
  for (const side of [-1, 1]) {
    const smile = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.79, 0.388), new THREE.Vector3(side * 0.012, 0.758, 0.384), new THREE.Vector3(side * 0.05, 0.742, 0.385), new THREE.Vector3(side * 0.088, 0.758, 0.366)]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(smile, 14, 0.0065, 6), dark));
    for (const [dy, lift] of [[0, 0.05], [-0.024, 0.005], [-0.046, -0.045]] as const) {
      const whisker = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.11, 0.775 + dy, 0.345), new THREE.Vector3(side * 0.27, 0.785 + dy + lift * 0.7, 0.37), new THREE.Vector3(side * 0.42, 0.765 + dy + lift, 0.32)]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(whisker, 10, 0.0034, 4), soft('#fffaf0', { rim: 0 })));
    }
  }

  return {
    group,
    /** Batte le palpebre e guarda in giro, sempre uguale a parità di `time`: così le foto sono fedeli. */
    update(time: number) {
      const beat = time % 4.3;
      const shut = beat < 0.22 ? Math.sin((beat / 0.22) * Math.PI) : 0;
      const glance = THREE.MathUtils.smoothstep(Math.sin(time * 0.7), -0.25, 0.25) * 2 - 1;
      for (const lid of lids) lid.rotation.x = -0.72 + shut * 2.3;
      for (const eye of eyes) eye.material.uniforms.gaze!.value.set(glance * 0.35, 0.1);
      group.scale.set(1, 1 + Math.sin(time * 2.2) * 0.006, 1);
    },
  };
}
