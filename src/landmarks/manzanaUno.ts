import * as THREE from 'three';
import { Building } from '../map/MapData';
import { footprintPrism, gableRoof, lambert, Landmark, mergeByMaterial } from './kit';

/**
 * Manzana Uno Espacio de Arte (OSM way 288266786), en Calle Independencia, detrás de la Catedral.
 * Referencia: fotos de Google Maps (solo para mirar): edificio colonial blanco de dos plantas en L, con galería de
 * columnas blancas altas y barandas de hierro negro hacia el patio, techo de teja y un tabebuia rosado en el patio.
 * La manzana no tiene fachada sobre Calle Ingavi ni sobre Calle Independencia (al sur y oeste del patio): queda abierta.
 * Todo con geometría de colores planos.
 *
 * Se modela en un marco local (a = largo del brazo norte, b = hacia el sur) con origen en la esquina noroeste de la huella.
 * Brazo norte: a 0–55.6, b −2.3–11.5 (con un bloque hasta b 18.2 en a 44–55.6). Brazo oeste: a 0–10.1, b 0–49.5.
 * El patio queda al sureste de la L.
 */
const H = 9;
const C = {
  pared: '#f4f1ea', adorno: '#e4ded0', columna: '#fcfaf5', hierro: '#26231f', puerta: '#4a3428', vidrio: '#2b3640',
  teja: '#b24a2d', cemento: '#cfc8b8', maceta: '#f5f2ea', planta: '#3f8a48',
  tronco: '#6b4a35', rosa: '#e58fc0', rosaOscuro: '#c96aa3',
};

/** Marco local de la huella: origen = primer vértice; a sigue el lado norte; b es perpendicular, hacia el sur. */
function marco(b: Building) {
  const p = b.pts;
  const th = Math.atan2(-(p[5] - p[3]), p[4] - p[2]); // rumbo del lado norte (vértices 1→2)
  return { ox: p[0], oz: p[1], th };
}

const mat = (c: string) => lambert(c);

function box(g: THREE.Group, a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, color: string): void {
  const m = new THREE.Mesh(new THREE.BoxGeometry(a1 - a0, y1 - y0, b1 - b0), mat(color));
  m.position.set((a0 + a1) / 2, (y0 + y1) / 2, (b0 + b1) / 2);
  g.add(m);
}
function cyl(g: THREE.Group, a: number, b: number, y0: number, y1: number, r: number, color: string, seg = 8): void {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, y1 - y0, seg), mat(color));
  m.position.set(a, (y0 + y1) / 2, b);
  g.add(m);
}

export const manzanaUno: Landmark = {
  id: 288266786,
  name: 'Manzana Uno Espacio de Arte',
  height: H + 2.8,
  build(b: Building): THREE.Object3D {
    const root = new THREE.Group();
    const { ox, oz, th } = marco(b);
    root.add(footprintPrism(b, H, C.pared, C.teja));

    const g = new THREE.Group();
    g.position.set(ox, 0, oz); g.rotation.y = th;
    root.add(g);

    // cornisas y techos de teja (a dos aguas sobre cada brazo)
    box(g, -0.3, 56.0, -2.6, 11.8, H - 0.25, H + 0.15, C.adorno);
    g.add(gableRoof(27.85, 4.6, 55.6, 13.8, H + 0.1, 2.7, 0, C.teja, 0.9));
    box(g, -0.3, 10.4, 11.5, 49.8, H - 0.25, H + 0.15, C.adorno);
    g.add(gableRoof(5.05, 30.5, 38, 10.1, H + 0.1, 2.3, Math.PI / 2, C.teja, 0.9));

    // galerías hacia el patio: columnas altas, losa de entrepiso, baranda de hierro, viga superior y macetas
    const galeria = (eje: 'a' | 'b', desde: number, hasta: number, fijo: number, pared: number, signo: 1 | -1) => {
      const n = Math.round((hasta - desde) / 3.4) + 1;
      const paso = (hasta - desde) / (n - 1);
      const P = (t: number, f: number): [number, number] => (eje === 'a' ? [t, f] : [f, t]); // [a, b]
      const prof = Math.abs(fijo - pared);
      const [a0, b0] = P(desde - 0.5, Math.min(fijo, pared)), [a1, b1] = P(hasta + 0.5, Math.max(fijo, pared));
      box(g, Math.min(a0, a1), Math.max(a0, a1) + (eje === 'b' ? 0 : 0), Math.min(b0, b1), Math.max(b0, b1), 4.2, 4.6, C.columna); // losa de entrepiso
      box(g, Math.min(a0, a1), Math.max(a0, a1), Math.min(b0, b1), Math.max(b0, b1), H - 0.6, H - 0.25, C.columna); // viga superior
      for (let i = 0; i < n; i++) {
        const [ca, cb] = P(desde + i * paso, fijo);
        cyl(g, ca, cb, 0, H - 0.6, 0.3, C.columna);
        // maceta con planta al pie de cada columna (alternadas)
        if (i % 2 === 0) { const [pa, pb] = P(desde + i * paso + paso / 2, fijo - signo * 0.1); box(g, pa - 0.4, pa + 0.4, pb - 0.4, pb + 0.4, 0, 0.7, C.maceta); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), mat(C.planta)); s.position.set(pa, 1.1, pb); g.add(s); }
        // puerta (planta baja) y ventana (planta alta) en el muro, entre columnas
        if (i < n - 1) {
          const t = desde + (i + 0.5) * paso;
          const [da, db] = P(t, pared + signo * 0.03);
          const sa = eje === 'a' ? 1.5 : 0.1, sb = eje === 'a' ? 0.1 : 1.5;
          box(g, da - sa / 2, da + sa / 2, db - sb / 2, db + sb / 2, 0, 2.9, C.puerta);
          box(g, da - sa / 2, da + sa / 2, db - sb / 2, db + sb / 2, 5.4, 7.6, C.vidrio);
        }
      }
      // baranda: pasamanos, travesaño y balaustres
      const [r0a, r0b] = P(desde - 0.3, fijo - signo * 0.1), [r1a, r1b] = P(hasta + 0.3, fijo - signo * 0.1);
      const rail = (y0: number, y1: number) => box(g, Math.min(r0a, r1a) - (eje === 'b' ? 0.03 : 0), Math.max(r0a, r1a) + (eje === 'b' ? 0.03 : 0), Math.min(r0b, r1b) - (eje === 'a' ? 0.03 : 0), Math.max(r0b, r1b) + (eje === 'a' ? 0.03 : 0), y0, y1, C.hierro);
      rail(5.45, 5.52); rail(4.7, 4.76);
      const nb = Math.floor((hasta - desde) / 0.35);
      for (let i = 0; i <= nb; i++) { const [ba, bb] = P(desde - 0.3 + i * ((hasta - desde + 0.6) / nb), fijo - signo * 0.1); cyl(g, ba, bb, 4.6, 5.5, 0.018, C.hierro, 4); }
      void prof;
    };
    galeria('a', 11.2, 43.0, 13.6, 11.5, 1); // sur del brazo norte
    galeria('b', 16.0, 48.0, 12.6, 10.1, 1); // este del brazo oeste

    // fachadas hacia afuera: Calle Ayacucho (norte), Calle Independencia (oeste) y pasaje junto a la Catedral (este)
    const ventanas = (eje: 'a' | 'b', desde: number, hasta: number, fijo: number, signo: 1 | -1, puertaEn?: number) => {
      const n = Math.max(2, Math.round((hasta - desde) / 3.6));
      for (let i = 0; i < n; i++) {
        const t = desde + ((i + 0.5) * (hasta - desde)) / n;
        const [ca, cb] = eje === 'a' ? [t, fijo + signo * 0.04] : [fijo + signo * 0.04, t];
        const sa = eje === 'a' ? 1.3 : 0.12, sb = eje === 'a' ? 0.12 : 1.3;
        const esPuerta = puertaEn !== undefined && Math.abs(t - puertaEn) < 1.9;
        for (const [y0, y1] of esPuerta ? [[5.2, 7.5]] : [[1.2, 3.1], [5.2, 7.5]]) {
          const ma = eje === 'a' ? sa + 0.3 : 0.04, mb = eje === 'a' ? 0.04 : sb + 0.3; // marco más delgado que el vidrio (evita z-fighting)
          box(g, ca - ma / 2, ca + ma / 2, cb - mb / 2, cb + mb / 2, y0 - 0.12, y1 + 0.12, C.adorno);
          box(g, ca - sa / 2, ca + sa / 2, cb - sb / 2, cb + sb / 2, y0, y1, C.vidrio);
        }
        if (esPuerta) { const [pa, pb] = [ca, cb]; box(g, pa - (eje === 'a' ? 1.1 : 0.07), pa + (eje === 'a' ? 1.1 : 0.07), pb - (eje === 'a' ? 0.07 : 1.1), pb + (eje === 'a' ? 0.07 : 1.1), 0, 3.4, C.puerta); }
      }
    };
    ventanas('a', 4.5, 55.0, -2.3, -1, 27); // norte
    ventanas('b', 1.5, 48.5, 0.1, -1); // oeste
    ventanas('b', 0.0, 17.5, 55.6, 1); // este del bloque junto a la Catedral
    ventanas('a', 44.8, 55.0, 18.3, 1); // sur del bloque este
    // zócalo
    box(g, 0.0, 55.9, -2.5, 11.6, 0, 0.5, C.cemento);

    // el patio queda abierto hacia Calle Ingavi (sur) y Calle Independencia (oeste): no hay fachada ni muro sobre esas calles

    // patio: tabebuia rosado (el de la foto) y uno más chico
    for (const [a, bb, k] of [[24, 30, 1], [32, 58, 0.7]] as const) {
      cyl(g, a, bb, 0, 3.6 * k, 0.32 * k, C.tronco);
      for (const [dx, dy, dz, r, c] of [[0, 4.4, 0, 2.6, C.rosa], [-1.5, 3.8, 0.9, 1.9, C.rosaOscuro], [1.6, 4.0, -0.8, 2.0, C.rosa]] as const) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * k, 1), lambert(c, { flatShading: true }));
        m.position.set(a + dx * k, dy * k, bb + dz * k); g.add(m);
      }
    }
    return mergeByMaterial(root);
  },
};
