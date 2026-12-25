import * as THREE from 'three';
import { Building } from '../map/MapData';
import { Ctx, Face, Landmark, arcade, faceBox, facePlane, footprintPrism, hipRoof, lambert, mergeByMaterial, plazaFace } from './kit';
import { FacadeStyle, proceduralFacade } from './textures';

export interface FacadeCfg {
  id: number;
  name: string;
  height: number;
  floors: number;
  wall: string;
  trim: string;
  windowFrame?: string;
  glass?: string;
  windows: FacadeStyle['windows'];
  bays?: number;
  balconyColor?: string;
  groundH?: number;
  door?: boolean;
  topGallery?: boolean;
  /** arcada de columnas y arcos en la planta baja */
  arcade?: { height: number };
  tileRoof?: { color: string; rise: number };
  roofFlat?: string;
  /** torre/frontón central opcional sobre la fachada */
  centerTower?: { width: number; rise: number; roof: string };
  /** columnas del portal central (casa de gobierno) */
  portal?: boolean;
  /** ancho (m) de la cara frontal a usar; por defecto el de la arista elegida */
}

/** Caja orientada con la cara (OBB de la huella): centro, ancho a lo largo de la cara, fondo y giro. */
function obb(b: Building, f: Face) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < b.pts.length; i += 2) {
    const dx = b.pts[i] - f.cx, dz = b.pts[i + 1] - f.cz;
    const u = dx * f.rx + dz * f.rz, v = dx * f.nx + dz * f.nz;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
  const area = polyArea(b.pts);
  return {
    cx: f.cx + f.rx * mu + f.nx * mv, cz: f.cz + f.rz * mu + f.nz * mv,
    w: u1 - u0, d: v1 - v0, rotY: Math.atan2(-f.rz, f.rx),
    fill: area / ((u1 - u0) * (v1 - v0)),
  };
}
function polyArea(p: number[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return Math.abs(a) / 2;
}

export function facadeBuilding(cfg: FacadeCfg): Landmark {
  return {
    id: cfg.id,
    name: cfg.name,
    height: cfg.height + (cfg.centerTower?.rise ?? 0) + (cfg.tileRoof?.rise ?? 0),
    propio: (b, ctx) => ({ frentes: [plazaFace(b, ctx)], muro: cfg.wall, adorno: cfg.trim, altura: cfg.height }),
    build(b: Building, ctx: Ctx): THREE.Object3D {
      const g = new THREE.Group();
      const f = plazaFace(b, ctx);
      const H = cfg.height;
      const wallRoof = cfg.roofFlat ?? '#8f8a80';
      g.add(footprintPrism(b, H, cfg.wall, cfg.tileRoof ? cfg.tileRoof.color : wallRoof));

      const groundH = cfg.arcade?.height ?? cfg.groundH ?? H / cfg.floors;
      const tex = proceduralFacade({
        w: f.len, h: cfg.arcade ? H - groundH : H, floors: cfg.arcade ? cfg.floors - 1 : cfg.floors, groundH: cfg.arcade ? undefined : groundH,
        wall: cfg.wall, trim: cfg.trim, window: cfg.windowFrame ?? '#5a4636', glass: cfg.glass ?? '#2f3d4a',
        windows: cfg.windows, bays: cfg.bays ?? Math.max(2, Math.round(f.len / 3.2)),
        balconyColor: cfg.balconyColor, topGallery: cfg.topGallery, door: cfg.door && !cfg.arcade,
      });
      const mat = lambert('#ffffff', { map: tex });
      const y0 = cfg.arcade ? groundH : 0;
      const out = cfg.arcade ? 1.6 : 0; // la arcada sobresale de la huella; la planta alta vuela encima
      g.add(facePlane(f, 0, 1, y0, H, mat, 0.05 + out));

      const trim = lambert(cfg.trim);
      if (cfg.arcade) {
        const n = Math.max(3, Math.round(f.len / 3.4));
        g.add(arcade(f, 0.03, 0.97, n, groundH, trim, lambert('#35261f'), out - 0.25, 0.06));
        g.add(faceBox(f, 0.5, out / 2, groundH, f.len, H - groundH, out, lambert(cfg.wall))); // planta alta volada sobre la arcada
        g.add(faceBox(f, 0.5, out, groundH - 0.2, f.len + 0.2, 0.4, 0.55, trim)); // cornisa de entrepiso
      }
      g.add(faceBox(f, 0.5, 0.15 + out, H - 0.2, f.len + 0.3, 0.5, 0.6, trim)); // cornisa superior

      if (cfg.portal) {
        // portal de entrada: dos columnas y frontón sobre la puerta central
        const col = lambert(cfg.trim);
        for (const u of [0.5 - 1.6 / f.len, 0.5 + 1.6 / f.len]) {
          const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.4, 8), col);
          const px = f.cx + f.rx * (u - 0.5) * f.len + f.nx * 0.7, pz = f.cz + f.rz * (u - 0.5) * f.len + f.nz * 0.7;
          c.position.set(px, 2.2, pz); c.castShadow = true; g.add(c);
        }
        g.add(faceBox(f, 0.5, 0.7, 4.4, 4.6, 0.5, 1.2, col));
      }

      const o = obb(b, f);
      if (cfg.tileRoof && o.fill > 0.8) {
        g.add(hipRoof(o.cx, o.cz, o.w, o.d, H, cfg.tileRoof.rise, o.rotY, cfg.tileRoof.color, 0.5));
      } else {
        // azotea con parapeto bajo
        g.add(faceBox(f, 0.5, -o.d / 2 + 0.1, H, f.len, 0.5, 0.3, trim));
      }
      if (cfg.centerTower) {
        const t = cfg.centerTower;
        g.add(faceBox(f, 0.5, -1.2, H, t.width, t.rise, 3.0, lambert(cfg.wall)));
        g.add(faceBox(f, 0.5, -1.2, H + t.rise, t.width + 0.6, 0.4, 3.4, trim));
        g.add(facePlane(f, 0.5 - t.width / 2 / f.len, 0.5 + t.width / 2 / f.len, H + 0.5, H + t.rise - 0.4, lambert('#3a3a3a'), 0.4));
        g.add(hipRoof(...(() => { const [px, pz] = [f.cx - f.nx * 1.2, f.cz - f.nz * 1.2]; return [px, pz] as const; })(), t.width, 3.0, H + t.rise + 0.4, 1.8, o.rotY, t.roof, 0.4));
      }
      return mergeByMaterial(g);
    },
  };
}
