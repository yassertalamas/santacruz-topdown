# santacruz-topdown

Prototipo mínimo de un juego **top-down** ambientado en el **casco viejo de Santa Cruz de la Sierra, Bolivia** (dentro del Primer Anillo), con el mapa construido a partir de datos reales de OpenStreetMap. Alcance actual: solo mapa + personaje caminando.

![Captura](docs/captura.jpg)

## Controles

| Tecla | Acción |
|---|---|
| WASD / flechas | Mover (8 direcciones) |
| Shift | Correr |
| M | Mostrar/ocultar minimapa |
| F1 | Depuración: dibuja los contornos reales de colisión |

El personaje aparece en la Plaza 24 de Septiembre, choca con los edificios y la cámara lo sigue. El HUD muestra el nombre de la calle más cercana.

## Instalación y ejecución

Requisitos: Node.js 20+ y npm.

```bash
npm install
npm run dev       # servidor de desarrollo (http://localhost:5173)
npm run build     # genera dist/ (web estática, rutas relativas)
npm run preview   # sirve dist/ localmente
npm run lint
```

El contenido de `dist/` se puede servir desde cualquier servidor estático (nginx, S3, etc.).

## Regenerar los datos de OSM

```bash
npm run fetch-osm
```

`scripts/fetch-osm.ts` consulta Overpass **una vez** y escribe `public/data/centro.geojson` (calles `highway=*`, edificios `building=*` —tanto ways como relaciones multipolígono, con sus huecos— y parques/jardines). Ese archivo está commiteado: el juego **no** llama a Overpass en tiempo de ejecución. El script prueba varios mirrors de Overpass en orden por si alguno falla.

## Decisiones técnicas

- **Phaser 3 + Vite + TypeScript**: arranque rápido, build estático sin backend.
- **Zona (bbox)**: en OSM no existe una vía única llamada «Primer Anillo»; solo hay la *Ciclovía/Senda Primer Anillo* (~50 tramos). Se usó la extensión de esa ciclovía más ~170 m de margen: `S -17.799, W -63.1905, N -17.773, E -63.170` (≈ 2.2 × 2.9 km). La plaza es el way OSM `440254832`, verificado vía Overpass.
- **Proyección**: equirectangular local con origen en la esquina noroeste; metros por píxel configurable en `src/map/config.ts` (`METERS_PER_PIXEL = 0.5`). Para esta extensión es precisa de sobra.
- **Rendimiento**: el mapa (~4350 × 5750 px) se pre-renderiza una sola vez en **chunks de 1024 px** con Canvas 2D; en ejecución solo se dibujan imágenes estáticas, así que mantiene ~60 fps.
- **Colisiones**: código propio con una **rejilla espacial** de polígonos y prueba círculo-vs-polígono. Arcade Physics solo maneja rectángulos y los edificios de OSM son irregulares. El movimiento por ejes separados permite deslizarse a lo largo de las paredes.
- **Calle más cercana**: distancia punto-segmento sobre las vías con nombre, refrescada 5 veces por segundo.
- **HUD, minimapa y crédito OSM** en DOM, por simplicidad y para que no les afecte el zoom de la cámara.
- **Personaje**: formas geométricas, sin assets externos.

## Datos y licencias

- Código: [MIT](LICENSE).
- Datos del mapa: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), disponibles bajo la licencia [ODbL](https://opendatacommons.org/licenses/odbl/). Cualquier derivado de `public/data/centro.geojson` debe mantener la atribución y la misma licencia.

## Estructura

```
src/scenes/   escena del juego y HUD
src/map/      datos, proyección, render por chunks, colisiones, buscador de calles
src/player/   personaje
scripts/      fetch-osm.ts
public/data/  centro.geojson
```

## Roadmap

Ver [ROADMAP.md](ROADMAP.md).
