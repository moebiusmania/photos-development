import * as THREE from 'three';

/** Una striscia di pellicola vergine: quattro fotogrammi e i buchini ai bordi. Si ripete in orizzontale. */
export function filmTexture(repeat = 1) {
  const strip = document.createElement('canvas');
  strip.width = 1024;
  strip.height = 256;
  const paint = strip.getContext('2d')!;
  paint.fillStyle = '#8a6cc9';
  paint.fillRect(0, 0, 1024, 256);
  paint.fillStyle = '#b79be8';
  for (let x = 4; x < 1024; x += 256) paint.fillRect(x + 4, 44, 240, 168);
  paint.globalCompositeOperation = 'destination-out';
  for (let x = 10; x < 1024; x += 32) for (const y of [12, 226]) { paint.beginPath(); paint.roundRect(x, y, 16, 18, 4); paint.fill(); }
  const texture = new THREE.CanvasTexture(strip);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = repeat;
  texture.anisotropy = 4;
  return texture;
}
