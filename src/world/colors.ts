import * as THREE from 'three';

/** Hash determinista [0,1) a partir de un entero (id OSM) para variar color/altura sin aleatoriedad. */
export function hash01(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export const FACADES = ['#f4e6c9', '#f0d9b5', '#ecc9bf', '#dbe7d1', '#cfe3ee', '#f5efe0', '#e8d4ea', '#f3d9a8', '#f7e1d0'];

export const PALETTE = {
  ground: '#c8c1ae', // suelo de la ciudad: pavimento/acera claro (el verde queda solo para parques y canteros de pasto)
  park: '#7ba657',
  plaza: '#d8d1bd', // piso de la plaza: losetas claras (el pasto va en canteros, ver plaza.ts)
  footway: '#c2b9a3',
  roadMinor: '#7b7b80',
  roadMedium: '#6a6b70',
  roadMajor: '#5b5c61',
  sky: '#a9d3f0',
};

export function facadeColor(id: number): THREE.Color {
  return new THREE.Color(FACADES[Math.floor(hash01(id) * FACADES.length)]);
}
