import * as THREE from 'three';
import fallback from '../assets/porticciolo.jpg';
import { progress } from './progress';

/** La foto scattata nella lezione 3 oppure, se non c'è ancora, una già pronta. */
export function myPhoto(): string {
  return progress().photo('scatto') ?? fallback.src;
}

/**
 * Carica la foto come texture. I valori restano quelli del file (sRGB):
 * gli shader di stampa e di sviluppo lavorano sui toni come li vede l'occhio.
 */
export function photoTexture(url = myPhoto()): THREE.Texture {
  const texture = new THREE.TextureLoader().load(url);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}
