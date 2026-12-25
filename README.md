# Santa Block de la Sierra

Juego ambientado en el **casco viejo de Santa Cruz de la Sierra, Bolivia** (dentro del Primer Anillo), construido con datos reales de OpenStreetMap. Ahora en **3D** (Three.js): caminas por el centro con un camba clásico, con cámara en tercera persona y colisiones contra los edificios reales.

![Captura 3D](docs/captura-3d.jpg)

> La versión 2D top-down (Phaser) quedó congelada en el tag [`v0.1-2d`](../../releases/tag/v0.1-2d) / `git checkout v0.1-2d`. En `feat/3d` el código 2D (`src/scenes/`, `src/map/MapRenderer.ts`, `Collision.ts`) sigue en el árbol pero ya no se usa.

## Controles

| Tecla | Acción |
|---|---|
| WASD / flechas | Mover (relativo a la cámara) |
| Shift | Correr |
| Clic + ratón | Capturar el ratón (pointer lock) y girar la cámara; Esc lo libera |
| Rueda | Acercar / alejar la cámara |
| Q / E | Girar la cámara con el teclado |
| E | Subir o bajar (monopatín eléctrico, tu auto, o cualquier auto o moto del tráfico que vaya despacio o parado: el conductor baja y se va), sentarse en un banco, comprar café, somó, raspadillos, salteñas y jugos (el dinero y la hora se guardan en el navegador) |
| N | Minimapa: zona cercana → mapa completo (con la plaza marcada) → oculto |
| M | Silenciar el sonido |
| T | Adelantar el reloj una hora |
| F1 | Depuración: contornos de colisión, círculo del jugador, FPS, posición, draw calls |

Apareces en la Plaza 24 de Septiembre. El HUD muestra la calle más cercana.

En el celular: joystick a la izquierda (estirarlo más allá del borde = correr), botón de acción a la derecha, arrastrar para girar la cámara y pellizcar para acercarla. `?tactil=1` los muestra en una computadora.

## Instalación y ejecución

Requisitos: Node.js 20+ y npm.

```bash
npm install
npm run dev             # http://localhost:5173
npm run build           # genera dist/ (web estática, rutas relativas)
npm run preview
npm run lint
npm run test:collision  # prueba de colisiones sobre los datos reales
```

## Regenerar los datos de OSM

```bash
npm run fetch-osm
```

`scripts/fetch-osm.ts` consulta Overpass **una vez** y escribe `public/data/centro.geojson`: calles (`highway=*`), edificios (`building=*`, ways **y relaciones multipolígono con huecos**, con sus tags `height` y `building:levels`) y parques. El archivo está commiteado; el juego no llama a Overpass en ejecución.

## Decisiones técnicas (3D)

- **Three.js + Vite + TypeScript**, sin modelos ni texturas externas.
- **Escala**: 1 unidad = 1 metro; el suelo es el plano XZ (x = este, z = sur). Se reutiliza `MapData` y la proyección equirectangular local del 2D (parametrizada con `mpp`).
- **Edificios**: cada polígono se extruye (`ExtrudeGeometry`, con patios como huecos). Altura = `height` de OSM, o `building:levels` × 3 m, o un valor por defecto de 4–10 m (3 m las casetas) determinista por id. Fachada pastel y techo ~40 % más oscuro mediante color por vértice. Se **fusionan en chunks de 256 m** (≈ 116 mallas): pocas draw calls y *frustum culling*.
- **Calles**: cintas planas a ras de suelo, ancho según tipo de vía, en 4 niveles de altura (milímetros) para evitar *z-fighting*; discos en uniones para curvas sin huecos.
- **Luz**: ambiente + sol direccional con sombras (PCF, mapa 2048) que sigue al jugador; niebla para el borde del mundo.
- **Personaje** (`src/player/CambaModel.ts`): solo primitivas — sombrero de saó, camisa y pantalón blancos, abarcas, piel morena y faja. Animación de piernas y brazos, más rápida y amplia al correr.
- **Colisiones** (`src/physics/CollisionWorld.ts`): círculo contra los **polígonos reales** (plano XZ) con rejilla espacial. El movimiento se divide en **subpasos ≤ radio/2** y se **depenetra** contra la pared (desliza sin atascarse), por lo que no se atraviesan muros ni con picos de lag. El límite del mapa es parte de la colisión. Los patios (huecos) son transitables.
- **Prueba automática** (`npm run test:collision`, también en CI): sobre los datos reales, ataca cada edificio con pasos de 0,15 a 50 m por frame y hace caminatas aleatorias con deltas de hasta 2 s; exige 0 violaciones. (En el 2D la misma idea atravesaba 401 de 1699 edificios con deltas de 200 ms.)
- **Cámara**: tercera persona con seguimiento suave del punto de mira; se acerca al jugador si un edificio se interpone.

## Datos y licencias

- Código: [MIT](LICENSE).
- Mapa: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), bajo [ODbL](https://opendatacommons.org/licenses/odbl/). Derivados de `public/data/centro.geojson` deben conservar la atribución y la licencia.

## Estructura

```
src/game/      bucle del juego, minimapa (M), F1 debug
src/world/     edificios extruidos, calles, suelo, colores
src/player/    CambaModel, PlayerController (+ cámara)
src/physics/   CollisionWorld
src/map/       MapData, proyección, StreetFinder (compartido con el 2D)
scripts/       fetch-osm.ts, test-collision.ts
```

Ver [ROADMAP.md](ROADMAP.md).

## Plaza 24 de Septiembre «real» (rama `feat/plaza-real`)
La plaza y los edificios que dan a ella (`src/landmarks/`, un módulo por edificio) se modelan con la huella real de OSM
y se texturizan con fotos de **Wikimedia Commons** con licencia libre (rectificadas con OpenCV, máx. 1K, en
`public/assets/facades/<osm_id>.webp`) o, si no hay foto libre utilizable, con fachadas procedurales basadas en fotos de referencia.
Créditos completos en [ASSETS.md](ASSETS.md) y dentro del juego con la tecla **C**. Las texturas de `public/assets/` conservan
su propia licencia (CC BY-SA 4.0); el código sigue siendo MIT.

## Patineta eléctrica (rama `feat/patineta`)
Una patineta eléctrica aparece aparcada en la calle junto a la plaza (cuadrito cian en el minimapa).
- **E**: subir (a menos de 2 m, a pie) / bajar (montado). El panel lateral izquierdo muestra ambas teclas; la de subir se ilumina solo cuando estás cerca.
- **W** acelera, **S** frena (parado: marcha atrás), **A/D** giran (más abierto a más velocidad), **Shift** turbo. HUD con km/h y batería.
- Choque suave: rebota; choque fuerte de frente: el camba se cae, se levanta a los ~2 s y la patineta se queda ahí. Bordillos: se suben despacio, a alta velocidad se rebota.
- Si bajas rápido, primero frena sola.
- Todos los parámetros en `src/config/patineta.ts`. El sistema genérico está en `src/vehicles/` (`Rideable`, `VehicleManager`) que también usa el auto.
- `npm run test:patineta`: prueba headless (no atraviesa edificios, choque fuerte/suave, bordillos, batería, punto de bajada libre).
- F1 muestra además estado, velocidad, batería y la zona de interacción (círculo amarillo; verde si estás dentro).

## Interacciones del jugador (tecla E)
- **Bancos** (`src/interaccion/`): junto a un asiento libre, E te sienta; E o caminar te levanta. El asiento queda reservado y los NPCs no lo ocupan.
- **Café**: junto a un cafetero con carrito, E compra un café (Bs 2; empiezas con Bs 20, se reinicia al recargar). El camba lo bebe a sorbos. De 21:00 a 6:30 no hay cafeteros.
- **Auto** (`src/vehicles/Auto.ts`, parámetros en `src/config/auto.ts`): un sedán estacionado en una calle sin tráfico cerca de la plaza. WASD para manejar, Shift turbo, E para subir y bajar. Solo circula por calzada no peatonal, choca con edificios y vehículos, y frena solo ante las personas.
- Pruebas: `npm run test:interacciones` y `npm run test:auto`.

## Catedral
`src/landmarks/Catedral.ts` modela la Catedral en estilo videojuego: solo geometría low-poly y colores planos (sin fotos), con la huella real de OSM.
Dos torres iguales de cuatro cuerpos con cúpula, linterna y cruz; cuerpo central con tres portadas, columnas, frontón y remate; nave con techo de teja.
Las fotos de `images/` (carpeta local no versionada, ver `CLAUDE.md`) se usaron solo como referencia de forma. En desarrollo, `window.__shot(...)` guarda capturas desde una cámara libre.

## Mobiliario de la plaza
`src/plaza/mobiliario.ts`: bancos de hierro y madera, asientos de lustrabotas (sillón verde con acolchado rojo, reposapiés y banquito) y mesas de ajedrez de granito rojo con tablero y piezas.
Se colocan según los caminos y los árboles reales (`src/plaza/layout.ts`), con parámetros en `src/config/plaza.ts`. Un `InstancedMesh` por tipo, color por vértice.
Todo tiene colisión (jugador y patineta), igual que los troncos. Cada mueble expone puntos de asiento (`Seat`: posición, orientación y ocupante) para los NPCs.

## NPCs (`src/npc/`)
- `look.ts`: aspecto parametrizable (altura, complexión, tono de piel, pelo, ropa, sombrero/gorra, mochila) sin modelos externos.
- `NpcRenderer.ts`: todos los NPCs en un solo `InstancedMesh` de cajas (color por instancia); la pose se calcula a mano (marcha, sentarse, gesticular, beber).
- `Navigation.ts`: rejilla de 0.8 m con A* y alisado de ruta; prefiere caminos y aceras, evita calzada y usa la misma colisión que el jugador (edificios, troncos, mobiliario).
- `Npc.ts`: máquina de estados (`idle`, `caminar`, `sentarse`, `sentado`, `levantarse`, `comprar`, `conversar`, `patrullar`) con órdenes `irA`, `sentarse`, `comprar`, `conversar`, `patrullar`; se esquivan entre sí, se apartan del jugador y dan un paso atrás si pasa rápido en patineta.
- `NpcManager.ts`: gestiona NPCs y reservas de asiento (un asiento, un NPC) y el comportamiento por defecto de paseante. Prueba headless: `npm run test:npc`.

### Reparto de la plaza (Fase 4)
- **Lustrabotas** sentado en su banquito; cuando alguien se sienta en el sillón, se inclina y lustra.
- **Vendedores de café** (carrito de dos ruedas con termos y vasitos): recorren la plaza despacio y paran a vender; un cliente se acerca, el vendedor sirve y el cliente se va con el vasito en la mano a beberlo caminando o sentado.
- **Gente** (26): sentados conversando o bebiendo, jugando ajedrez (con espectadores de pie), paseando solos o en pareja, comprando café, y entrando y saliendo por los bordes de la plaza para renovarse.
- **Gendarmes**: dos parejas de uniforme caqui/arena con botas negras (como en las fotos), cada una con su ruta (vuelta al pavimento central y perímetro), con paradas en las que miran alrededor. Se esperan entre sí.

### Rendimiento y depuración de los NPCs (Fase 5)
- Un solo `InstancedMesh` para todas las personas y otro para los carritos; la pose se calcula sin asignar memoria por frame. Medido: ~0.1 ms/frame de lógica y pose con 36 NPCs y ~0.2 ms con 60.
- LOD de lógica: los NPCs a más de 35 m del jugador se actualizan cada 2 frames y a más de 75 m cada 4 (con el dt acumulado). Parámetros en `PLAZA.npc.lod`.
- **F1** muestra: NPCs por tipo y estado, tiempo de lógica por frame, asientos libres/total por tipo, y, al apuntar con el centro de la pantalla a un NPC, su estado, nota, asiento, compañero y ruta. En el mundo dibuja las rutas de patrulla de los gendarmes (cian y amarillo) y los asientos libres (verde) y ocupados (rojo).

## Tráfico (`src/traffic/`)
- Dos calles con circulación junto a la Plaza 24 de Septiembre, de un solo sentido (confirmado): **Calle Libertad** (oeste, hacia el sur) y **Calle 24 de Septiembre** (este, hacia el norte). Frente a la Catedral (Calle Ayacucho) y el lado opuesto son peatonales: nunca entran vehículos.
- `Carril.ts`: a partir de las vías OSM (ids en `src/config/trafico.ts`, encadenadas en el sentido dibujado) recorta el tramo cercano a la plaza, lo suaviza con una spline Catmull-Rom y genera 2 carriles por calle.
- `TrafficManager.ts`: los vehículos aparecen al inicio del carril, avanzan manteniendo la distancia con el de adelante (IDM simplificado, aceleración y frenado progresivos) y desaparecen al final. Siempre 10–20 autos y 4–6 motos en total; reparto aleatorio entre calles, carriles y modelos.
- Todos los valores (calles, cantidades, velocidades, modelos y colores) están en `src/config/trafico.ts`.
- **F1**: carriles con flechas de sentido (naranja Libertad, celeste 24 de Septiembre), conteo de autos/motos, estados y datos del vehículo apuntado.
- Prueba: `npm run test:trafico`.

### Calles peatonales, cruces y comportamiento ante peatones (paso 2)
- **Peatonales** (`src/traffic/calles.ts`): el frente de la Catedral (Calle Ayacucho) y el lado opuesto se dibujan como calles de 6 m con piso de losetas como el de la plaza, sin líneas de carril. Los NPCs las usan como parte de la plaza. En OSM son veredas de 2 m; el ancho de 6 m se define en `src/config/trafico.ts`.
- **Esquinas**: en cada encuentro de una peatonal con una calle con tráfico hay una fila de 4 bolardos (poste con banda amarilla) y dos macetones, que cierran el paso a los autos, y un cruce peatonal pintado en la calle. El cruce se coloca hacia la plaza y se desplaza si no hay acera libre a ambos lados.
- **Vehículos**: frenan de forma progresiva ante cualquier NPC, el jugador a pie o montado en patineta que esté delante en su carril, y ceden el paso en un cruce ocupado (peatón que ya cruza o alguien sobre la calzada), deteniéndose antes del cruce.
- **NPCs**: algunos cruzan la calle (o entran y salen de la plaza por un cruce): van al borde de la calzada, miran a ambos lados y esperan a que no venga ningún vehículo (distancia de seguridad = base + velocidad × factor, ver `TRAFICO.cruce`) antes de cruzar. Quien se queda parado sobre la calzada vuelve a la acera.
- **F1**: calles peatonales en magenta, cruces en verde (libre) o rojo (ocupado) con sus puntos de espera, estado de cada cruce y de cada vehículo (avanzando, frenando, esperando y por qué).

### Modelos de los vehículos (paso 3)
- **Autos** (`src/traffic/modelos.ts`, solo cajas y cilindros de colores planos): sedán, hatchback, vagoneta, pickup (con caja de carga abierta) y taxi (amarillo, con cartel y franja). Cada uno con parabrisas inclinado, vidrios translúcidos, paragolpes, faros, placas, espejos y luces de freno. Varios colores de pintura por modelo (`TRAFICO.coloresAuto`).
- **Conductores** visibles dentro de los autos (cabeza y torso, en el lado izquierdo, con ropa y piel variadas).
- **Motos**: scooter, urbana y de trabajo (con parrilla y caja de reparto). El motociclista es un NPC del sistema de personas (`NpcRenderer`) sentado en la moto, con las manos en el manillar, casco de color y, en la de trabajo, chaleco reflectante.
- **Ruedas** que giran según la distancia recorrida (llanta con una barra para que se note el giro) y **luces de freno** que se encienden al frenar.
- Rendimiento: una malla instanciada por parte y modelo (pintura, detalles, vidrio, luces), una para todas las ruedas y otra para los conductores. Con la plaza, los NPCs y ~24 vehículos: 60 FPS y ~300 llamadas de dibujo.

### Interacción con el jugador
- Los vehículos son sólidos móviles de `CollisionWorld` (`setDinamicos`): el jugador, los NPCs y la patineta chocan con ellos como con un edificio. Si vas en patineta a velocidad contra uno, te caes igual que contra un muro.
- Un vehículo nunca se acerca a menos de 0,3 m de una persona (red de seguridad aparte del frenado progresivo); también anticipa hacia dónde camina quien viene a cruzar.
- Si te quedas delante, frena y espera; pasados 5 s (`TRAFICO.rodeo.espera`) te rodea despacio por el otro carril si está libre (sin vehículos cerca ni gente), y si no, sigue esperando.
- La patineta aparcada se deja junto al bordillo, no en mitad de la calzada.

## Sonido ambiente (`src/audio/`)
- El audio solo suena con **grabaciones propias** en `sounds/` (carpeta fuera del repo): `murmullo`, `pajaros`, `conversacion`, `campana`, `paso_baldosa`, `paso_calle`, `patineta`, `grillos` (.ogg/.mp3/.wav). Cada archivo activa solo su sonido; sin archivos el juego queda en silencio. Los sonidos sintéticos (`src/audio/sintesis.ts`) están apagados con `AUDIO.procedural = false` porque sonaban mal.
- Se activa con el primer clic ("Haz clic para empezar"); **M** silencia y **N** alterna el minimapa. Volúmenes y límites en `src/config/audio.ts`.
- Campanadas desde las torres de la Catedral a las horas en punto del reloj del juego (12 h), pasos según la superficie, ruedas de la patineta con tono según la velocidad, murmullo posicional de los grupos que conversan. Reloj del juego en `src/ambiente/Reloj.ts` (`src/config/ambiente.ts`: 20 min = 1 día, empieza a las 16:30). F1 muestra las fuentes de audio activas.

## Ciclo día/noche (`src/ambiente/`)
- Reloj del juego: un día = 20 min reales (`src/config/ambiente.ts`), empieza a las 16:30; **T** avanza 1 hora para probar; la hora y la fase (amanecer, día, atardecer, noche) se ven arriba a la derecha.
- Sol y luna: una sola luz direccional que sale por el este y se pone por el oeste (de noche es la luna, tenue); cielo, niebla y luz ambiente cambian por fotogramas de hora (amanecer, día, atardecer cálido, noche azul oscura).
- Noche sin luces dinámicas por objeto: farolas de las calles (cada ~30 m, OSM no trae `street_lamp`) y de la plaza con material emisivo y halo; ventanas encendidas al azar (semilla = id OSM del edificio) en una sola malla instanciada; faros de autos y motos con halo. Las únicas luces reales son dos: un foco cálido sobre la fachada de la Catedral y una luz tenue junto al jugador.
- Vida según la hora: de noche la gente baja a ~la mitad, cafeteros y lustrabotas se retiran a las 21:00 (vuelven a las 6:30), siguen los gendarmes y el tráfico baja a 6–12 autos y 2–4 motos. Todo en `src/config/ambiente.ts`.
- F1 muestra hora, fase, luces reales activas, farolas, ventanas y si los puestos están abiertos. Prueba: `npm run test:ambiente`.

