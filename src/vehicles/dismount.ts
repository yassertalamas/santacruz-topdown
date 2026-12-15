import { CollisionWorld } from '../physics/CollisionWorld';

/**
 * Elige dónde aparece el conductor al bajar: el primer candidato (en orden de preferencia) donde un círculo
 * de `radius` no toca edificios. Si ninguno sirve, empuja desde (fx, fz) fuera de los edificios.
 */
export function pickDismountSpot(world: CollisionWorld, cands: [number, number][], fx: number, fz: number, radius: number): [number, number] {
  for (const [x, z] of cands) if (!world.collides(x, z, radius)) return [x, z];
  const r = world.resolve(fx, fz, radius);
  if (r) return [r.x, r.z];
  for (let d = 1; d < 40; d += 1) {
    for (let a = 0; a < 16; a++) {
      const x = fx + Math.cos((a / 16) * Math.PI * 2) * d, z = fz + Math.sin((a / 16) * Math.PI * 2) * d;
      if (!world.collides(x, z, radius)) return [x, z];
    }
  }
  return [fx, fz];
}
