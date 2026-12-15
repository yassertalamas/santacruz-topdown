import * as THREE from 'three';
import { Game } from './Game';

/**
 * Solo en desarrollo: `window.__shot(nombre, [x,y,z], [mx,my,mz], fov, ancho, alto)` coloca una cámara libre,
 * renderiza y guarda un PNG. Si `VITE_SHOT_URL` está definido, lo envía por POST (para guardar capturas de comparación);
 * si no, lo descarga. `window.__trees(false)` oculta árboles instanciados para ver los edificios.
 */
export function installDevShot(game: Game): void {
  const w = window as unknown as Record<string, unknown>;
  w.__shot = async (name: string, pos: number[], look: number[], fov: number, width = 750, height = 1000) => {
    const { camera, renderer } = game;
    game.player.freeCamera = true;
    camera.position.set(pos[0], pos[1], pos[2]); camera.lookAt(look[0], look[1], look[2]);
    camera.fov = fov; camera.aspect = width / height; camera.updateProjectionMatrix();
    const old = renderer.getSize(new THREE.Vector2());
    renderer.setSize(width, height, false);
    await new Promise((r) => setTimeout(r, 600));
    renderer.render(game.scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    const target = import.meta.env.VITE_SHOT_URL as string | undefined;
    if (target) await fetch(`${target}?name=${encodeURIComponent(name)}`, { method: 'POST', body: url });
    else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
    renderer.setSize(old.x, old.y, false);
    camera.aspect = old.x / old.y; camera.updateProjectionMatrix();
    return `guardado ${name}`;
  };
  w.__trees = (on: boolean) => game.scene.traverse((o) => { if ((o as { isInstancedMesh?: boolean }).isInstancedMesh) o.visible = on; });
}
