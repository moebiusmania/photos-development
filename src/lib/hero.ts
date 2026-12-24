import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Stage, reducedMotion } from './stage';
import { createVillage, lightVillage } from '../models/village';

/** La copertina: un negativo a colori che torna positivo sotto la lente. */
export function startHero(host: HTMLElement, loupe: HTMLElement) {
  const stage = new Stage(host, { aspect: 1.2, fov: 42, orbit: { yaw: 0, pitch: 0 } });
  const village = createVillage();
  stage.scene.add(village.scene);
  lightVillage(stage);
  void stage.fly([0, 1.9, 5.6], [0, 2.75, 0], 0);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const uniforms = {
    image: { value: target.texture },
    size: { value: new THREE.Vector2(1, 1) },
    centre: { value: new THREE.Vector2() },
    radius: { value: 1 },
  };
  const film = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D image; uniform vec2 size; uniform vec2 centre; uniform float radius; varying vec2 vUv;
      vec3 tone(vec2 uv){ return clamp(sRGBTransferOETF(vec4(texture2D(image, uv).rgb, 1.0)).rgb, 0.0, 1.0); }
      void main(){
        vec2 away = vUv * size - centre;
        float d = length(away) / radius;
        if (d < 1.0) {
          // Dentro la lente: positivo e un po’ ingrandito.
          gl_FragColor = vec4(tone((centre + away * (0.72 + 0.1 * d * d)) / size), 1.0);
        } else {
          // Fuori: negativo, con la maschera arancione delle pellicole a colori.
          vec3 negative = pow(1.0 - tone(vUv), vec3(1.9)) * vec3(0.98, 0.62, 0.34) + vec3(0.11, 0.035, 0.04);
          gl_FragColor = vec4(negative, 1.0);
        }
      }`,
    depthTest: false,
  }));

  const wanted = new THREE.Vector2(0.62, 0.56);
  const shown = wanted.clone();
  let guided = false;
  const follow = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    wanted.set((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    guided = true;
  };
  const area = host.parentElement ?? host;
  area.addEventListener('pointermove', follow);
  area.addEventListener('pointerdown', follow);

  let time = 0;
  stage.onFrame((dt) => {
    if (!reducedMotion()) time += dt;
    village.update(time);
    // Finché nessuno la prende, la lente passeggia da sola.
    if (!guided) wanted.set(0.6 + Math.sin(time * 0.35) * 0.24, 0.62 + Math.sin(time * 0.55) * 0.12);
    shown.lerp(wanted, 1 - Math.exp(-dt * (guided ? 12 : 3)));
    const { clientWidth: width, clientHeight: height } = host;
    const radius = loupe.offsetWidth / 2;
    loupe.style.transform = `translate(${shown.x * width - radius}px, ${shown.y * height - radius}px)`;
    uniforms.size.value.set(width, height);
    uniforms.centre.value.set(shown.x * width, (1 - shown.y) * height);
    uniforms.radius.value = radius;
  });

  stage.render = () => {
    const { renderer } = stage;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    renderer.setRenderTarget(target);
    renderer.render(stage.scene, stage.camera);
    renderer.setRenderTarget(null);
    film.render(renderer);
  };
  host.parentElement?.classList.add('is-ready');
}
