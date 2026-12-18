import * as THREE from 'three';
import { DIALOGOS } from '../config/dialogos';
import { Npc } from '../npc/Npc';

interface Globo { el: HTMLDivElement; npc: Npc; t: number }

const V = new THREE.Vector3();

/** Globos de texto sobre la cabeza de la gente (HTML puesto sobre el canvas). Uno por persona. */
export class Globos {
  private readonly globos: Globo[] = [];

  mostrar(npc: Npc, texto: string): void {
    let g = this.globos.find((o) => o.npc === npc);
    if (!g) {
      const el = document.createElement('div');
      el.className = 'globo';
      document.body.append(el);
      g = { el, npc, t: 0 };
      this.globos.push(g);
    }
    g.el.textContent = texto; g.t = DIALOGOS.duracion;
  }

  update(dt: number, camera: THREE.Camera): void {
    for (let i = this.globos.length - 1; i >= 0; i--) {
      const g = this.globos[i];
      g.t -= dt;
      V.set(g.npc.x, g.npc.y + g.npc.look.altura + 0.35, g.npc.z).project(camera);
      if (g.t <= 0 || !g.npc.activo || V.z > 1 || Math.abs(V.x) > 1.2 || Math.abs(V.y) > 1.2) {
        if (g.t <= 0 || !g.npc.activo) { g.el.remove(); this.globos.splice(i, 1); } else g.el.style.display = 'none';
        continue;
      }
      g.el.style.display = '';
      g.el.style.transform = `translate(-50%, -100%) translate(${((V.x + 1) / 2 * innerWidth).toFixed(0)}px, ${((1 - V.y) / 2 * innerHeight).toFixed(0)}px)`;
    }
  }

  /** Quita todos (al abrir el menú). */
  limpiar(): void { for (const g of this.globos) g.el.remove(); this.globos.length = 0; }
}
