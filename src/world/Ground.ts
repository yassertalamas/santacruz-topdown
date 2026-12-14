import * as THREE from 'three';
import { MapData, Polygon } from '../map/MapData';
import { PALETTE } from './colors';

function flatPolygon(p: Polygon, color: string, y: number): THREE.Mesh | null {
  const pts = (arr: number[]) => {
    const out: THREE.Vector2[] = [];
    for (let i = 0; i < arr.length; i += 2) out.push(new THREE.Vector2(arr[i], -arr[i + 1]));
    return out;
  };
  try {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts(p.pts)));
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  } catch {
    return null;
  }
}

/** Suelo verde/tierra (con margen alrededor del mapa), parques y la Plaza 24 de Septiembre. */
export function createGround(map: MapData): THREE.Group {
  const group = new THREE.Group();
  const margin = 400;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(map.width + margin * 2, map.height + margin * 2),
    new THREE.MeshLambertMaterial({ color: PALETTE.ground }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(map.width / 2, 0, map.height / 2);
  plane.receiveShadow = true;
  group.add(plane);

  for (const park of map.parks) {
    const m = flatPolygon(park, PALETTE.park, 0.02);
    if (m) group.add(m);
  }
  const plaza = flatPolygon(map.plaza, PALETTE.plaza, 0.03);
  if (plaza) group.add(plaza);
  return group;
}

/** Cartel flotante con el nombre de la plaza. */
export function createPlazaLabel(map: MapData): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 14; ctx.strokeStyle = '#1d3a12'; ctx.strokeText('Plaza 24 de Septiembre', 512, 80);
  ctx.fillStyle = '#ffffff'; ctx.fillText('Plaza 24 de Septiembre', 512, 80);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sprite.scale.set(28, 28 * (160 / 1024), 1);
  sprite.position.set(map.plazaCenter[0], 11, map.plazaCenter[1]);
  return sprite;
}
