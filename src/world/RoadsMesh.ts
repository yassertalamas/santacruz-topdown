import * as THREE from 'three';
import { Road } from '../map/MapData';
import { PALETTE } from './colors';

interface Tier { maxWidth: number; y: number; color: string }
// Cada nivel a distinta altura (pocos cm) para evitar z-fighting: las vías grandes quedan encima.
const TIERS: Tier[] = [
  { maxWidth: 4, y: 0.05, color: PALETTE.footway },
  { maxWidth: 9, y: 0.07, color: PALETTE.roadMinor },
  { maxWidth: 13, y: 0.09, color: PALETTE.roadMedium },
  { maxWidth: Infinity, y: 0.11, color: PALETTE.roadMajor },
];
const DISC_SEGMENTS = 10;

/** Calles como cintas planas sobre el suelo, con discos en uniones/extremos para curvas sin huecos. */
export function createRoads(roads: Road[]): THREE.Group {
  const pos: number[][] = TIERS.map(() => []);

  const quad = (arr: number[], ax: number, az: number, bx: number, bz: number, hw: number, y: number) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    const nx = (-dz / len) * hw, nz = (dx / len) * hw;
    const p = [ax + nx, az + nz, ax - nx, az - nz, bx - nx, bz - nz, bx + nx, bz + nz];
    // dos triángulos con normal hacia +y
    for (const [i, j, k] of [[0, 2, 1], [0, 3, 2]] as const) {
      for (const idx of [i, j, k]) arr.push(p[idx * 2], y, p[idx * 2 + 1]);
    }
  };
  const disc = (arr: number[], cx: number, cz: number, r: number, y: number) => {
    for (let i = 0; i < DISC_SEGMENTS; i++) {
      const a0 = (i / DISC_SEGMENTS) * Math.PI * 2, a1 = ((i + 1) / DISC_SEGMENTS) * Math.PI * 2;
      arr.push(cx, y, cz, cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r, cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r);
    }
  };

  for (const r of roads) {
    const t = TIERS.findIndex((tt) => r.width <= tt.maxWidth);
    const { y } = TIERS[t];
    const arr = pos[t];
    const hw = r.width / 2;
    const p = r.pts;
    for (let i = 2; i < p.length; i += 2) quad(arr, p[i - 2], p[i - 1], p[i], p[i + 1], hw, y);
    for (let i = 0; i < p.length; i += 2) {
      let bend = true;
      if (i > 0 && i < p.length - 2) {
        const a = Math.atan2(p[i + 1] - p[i - 1], p[i] - p[i - 2]);
        const b = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]);
        bend = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.12;
      }
      if (bend) disc(arr, p[i], p[i + 1], hw, y);
    }
  }

  const group = new THREE.Group();
  TIERS.forEach((tier, i) => {
    if (!pos[i].length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos[i], 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: tier.color, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    group.add(m);
  });
  return group;
}
