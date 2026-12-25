# Roadmap

> El 2D (Phaser) está congelado en el tag `v0.1-2d`. El desarrollo continúa en 3D (Three.js) en la rama `feat/3d`.

## Bug conocido (pendiente): el personaje 2D entra a veces en edificios

No se arregla en el 2D. Causas identificadas en el diagnóstico (detalle en la sección siguiente):
- **Colisión (Phaser):** solo se comprueba la posición final de cada frame; con deltas grandes (lag, pestaña en segundo plano) atraviesa edificios finos.
- **Datos (corregido en `main`):** el script ignoraba los edificios multipolígono (relaciones OSM).
- Posible origen compartido con el 3D: datos/proyección. Si el 3D revela otra causa en esa capa, se avisa antes de tocarla.

## Requisitos para la versión 3D (hallazgos del diagnóstico de colisiones)

Estos puntos pertenecen a la capa de **colisión específica de Phaser** (`src/map/Collision.ts`, `src/player/Player.ts`) y **no se arreglan en 2D**: hay que resolverlos en la versión 3D.

1. **Colisión continua (swept / subpasos).** Hoy el movimiento solo comprueba la posición final de cada frame. Medido en el navegador (corriendo a 240 px/s, apuntando contra el centro de cada edificio):
   | delta por frame | edificios atravesados |
   |---|---|
   | 16.7 ms (60 fps) | 0 / 1789 |
   | 50 ms | 0 / 1640 |
   | 100 ms | 4 / 1630 |
   | 200 ms | 401 / 1699 |
   | 1000 ms | 888 / 1973 |

   Con 60 fps no ocurre, pero un pico de lag o volver a la pestaña tras estar en segundo plano sí puede hacer que el personaje atraviese paredes. En 3D: dividir el movimiento en subpasos de menos de `radio` píxeles, o hacer barrido (swept circle) contra los segmentos, y limitar el `delta` máximo.
2. **Huecos interiores (patios).** Los 50 edificios multipolígono con huecos se dibujan con su patio, pero la colisión usa solo el anillo exterior, así que los patios son sólidos. En 3D: tratar los huecos como zonas transitables (o como interiores) si se quiere acceso.
3. **Polígonos que salen del bbox.** 40 edificios cruzan el borde del bbox (coordenadas negativas o mayores que el mapa). La rejilla espacial indexa con `cy * cols + cx`, lo que aliasaría celdas con índices fuera de rango. No se detectaron colisiones fantasma (0 en 60 000 sondeos), pero conviene recortar los polígonos al bbox o usar una clave segura.
4. **Radio y forma del jugador:** el círculo de 6 px es una aproximación; en 3D definir una cápsula real.

## Datos (capa compartida con 3D)

- ✅ Corregido: el script ignoraba los edificios que son **relaciones multipolígono** (56 relaciones → 60 polígonos, 50 con huecos). Ahora se ensamblan los anillos y se incluyen.
- ⚠️ Pendiente de verificar: **21 ways `building:part`** no se descargan. Si son partes de edificios que ya tienen contorno no importa; si no tienen contorno, faltarían edificios. Overpass estaba saturado y no se pudo comprobar; revisar al regenerar.
- OSM no está completo: manzanas enteras sin edificios mapeados (patios, solares) se ven como terreno libre. Eso no es un error del juego.

## Próximos pasos

1. **Bug de colisiones 2D** (pendiente, congelado en `v0.1-2d`): ver arriba. El 3D lo resuelve con subpasos + depenetración y una prueba automática.
2. **Auto**: vehículo conducible; implementar `Rideable` (`src/vehicles/Rideable.ts`) y añadirlo al `VehicleManager`: la tecla E, el HUD, la cámara y el frenado al bajar ya funcionan con cualquier vehículo. ✅ La patineta eléctrica ya usa este sistema (rama `feat/patineta`).
3. **Tráfico**: coches de IA siguiendo la red de calles de OSM.
4. **Primera misión**.
5. **Despliegue en AWS** (S3 + CloudFront desde la CI).

## Notas del 3D

- Los requisitos de colisión listados arriba (subpasos, patios, polígonos fuera del bbox) quedaron **resueltos en `src/physics/CollisionWorld.ts`** y cubiertos por `npm run test:collision`.
- Mejoras posibles: texturas/ventanas procedurales en fachadas, LOD o instancing para más zona, recorte de polígonos al bbox.

## Patineta: pendientes conocidos
- Los bordillos son **lógicos** (frontera calzada ↔ acera/plaza según las calles de OSM, `src/vehicles/Surface.ts`); el suelo sigue siendo plano y no hay geometría de bordillo/acera con altura.
- Fuera de alcance por ahora: trucos, sonido, varias patinetas, NPCs y tráfico.
- Rodillas del camba: la postura de patinador las simula bajando el cuerpo y abriendo las piernas (las piernas del modelo son una pieza sin articulación).

## Catedral: pendientes
- Nave y capillas simples (sin contrafuertes ni arcada ciega); se pueden refinar con más geometría.

## Plaza viva (rama `feat/plaza-vida`)
- [x] Fase 1: corredor sin árboles entre el monumento y la fachada de la Catedral + setos bajos (`src/config/plaza.ts`).
- [x] Fase 2: mobiliario en `src/plaza/` (30 bancos con 3 asientos, 4 asientos de lustrar con banquito, 4 mesas de ajedrez con 2 taburetes), instanciado y con colisión; troncos de árboles con colisión. Puntos de asiento en `Seat` (`game.seats`).
- [x] Fase 3: sistema base de NPCs (`src/npc/`): modelo parametrizable, máquina de estados, navegación A*, reservas de asiento y reacción al jugador. 8 NPCs de prueba (`PLAZA.npc.prueba`).
- [x] Fase 4: lustrabotas (1), vendedores de café con carrito (5), gente (26: bancos, ajedrez con espectadores, paseo en pareja, café, entradas/salidas por los bordes) y gendarmes (2 parejas) con rutas distintas. Reparto y pesos en `PLAZA.npc`.
- [x] Fase 5: rendimiento (render sin asignaciones, LOD de lógica), F1 con NPCs por tipo/estado, asientos libres, rutas de gendarmes y estado del NPC apuntado; parámetros en `src/config/plaza.ts`.
- [ ] Pendientes de la plaza: más gente cerca de la Catedral y de las veredas (las fotos tienen mucha más), más palmeras alineadas, caras de los NPCs, sonido y diálogos (fuera de alcance por ahora).

- [x] Piso de la plaza pavimentado (losetas claras) con pasto solo en canteros; suelo de la ciudad sin verde; gendarmes en caqui como en las fotos.

## Tráfico (feat/trafico)
- [x] Paso 0: calles identificadas y sentido confirmado (Libertad ↓ sur, 24 de Septiembre ↑ norte).
- [x] Paso 1: carriles desde OSM, aparición/desaparición, conteo 10–20 autos y 4–6 motos, seguimiento del de adelante, F1 con carriles.
- [x] Paso 2: calles peatonales con piso de losetas, bolardos y macetones en las esquinas, cruces peatonales, vehículos que frenan ante NPCs/jugador/patineta y ceden en el cruce, NPCs que cruzan mirando y esperando.
- [x] Paso 3: modelos low-poly (5 autos con conductor visible, 3 motos con motociclista con casco), ruedas que giran y luces de freno.
- [x] Interacción con el jugador: los vehículos son sólidos (jugador, NPCs y patineta no los atraviesan); choque en patineta a velocidad = caída; a pie frenan, esperan 5 s y rodean despacio por el otro carril si hay hueco.
- [x] Paso 5: rendimiento (tráfico ≈0,35 ms/frame, ~59 fps con plaza + NPCs + 25 vehículos, ~270–330 draw calls) y F1 completo (carriles con flechas, calles peatonales, cruces libres/ocupados, conteo autos/motos y estado de cada vehículo).
- [x] Que el jugador pueda subirse a un auto (rama `feat/interacciones`).

## Ambiente (feat/ambiente)
- [x] Fase 1: sonido ambiente (campanas a la hora, motores, pasos, patineta, conversaciones; M silencia). Solo suena con grabaciones propias en `sounds/`; lo sintético se apagó.
- [x] Fase 2: ciclo día/noche (sol y cielo, farolas, ventanas, Catedral iluminada, faros, menos gente de noche, T +1 h, hora en el HUD).
- [ ] Pendiente: sonido nocturno (grillos, menos pájaros) cuando haya grabaciones propias en `sounds/`; clima (fuera de alcance).


## Interacciones (feat/interacciones)
- [x] Sentarse en los bancos, comprar café y manejar un auto propio.
- [ ] Pendiente: formas de ganar dinero, guardar la partida, sonido del auto (cuando haya grabaciones).

## Encargos (feat/misiones) — ELIMINADOS en `feat/correcciones-1` (Yasser los quitó; las misiones nuevas se revisan después)
- [x] Paso 1: un vendedor ofrece un encargo (E) y hay que llevar el café a alguien sentado en un banco.
- [x] Paso 2: marcador sobre el destino, punto en el minimapa (amarillo = encargo, verde = entrega) y objetivo en el HUD.
- [x] Paso 3: pago de Bs 3 y propina de hasta Bs 3 mientras el café siga caliente.
- [x] Paso 4: el dinero y la hora quedan guardados en el navegador.
- [ ] Pendiente: probar a mano, más tipos de encargo y en qué gastar el dinero.

## Puestos de comida (feat/snacks)
- [x] Salteñas y jugos en la fachada sur del edificio de la esquina de Junín y Libertad (donde está el Banco de la Nación Argentina, Junín 22).
- [ ] Pendiente: que Yasser confirme la esquina (mencionó la calle España) y, si hay fotos, ajustar la fachada del banco.

## Controles táctiles (feat/tactil)
- [x] Joystick, botón de acción, mapa y sonido, cámara con arrastre y pellizco (`src/game/TouchControls.ts`).
- [ ] Pendiente: probar en un celular real.

## Pantalla de inicio (feat/menu)
- [x] Nombre del juego: **Santa Block de la Sierra**. Menú sobre la plaza y la Catedral: Iniciar partida, Continuar, Cómo jugar y Créditos.
- [x] «Continuar» carga la partida (dinero, hora, energía); «Iniciar partida» empieza de cero y pide tocar dos veces si hay algo guardado. No se guarda mientras se está en la portada.

## Pausa y energía (feat/ciclo-juego)
- [x] Pausa con **P** o botón «Pausa» táctil: Reanudar, Guardar y salir (recarga y vuelve a la portada), Cómo jugar, Créditos.
- [x] Barra de energía (`src/config/energia.ts`, `src/game/Energia.ts`): correr gasta 5/s; sin comer se recupera sola: caminando +0,5/s, parado +1,2/s, sentado +2,5/s; salteña +35, jugo +20, café +10 (por bocados). Sin energía no se corre hasta recuperar 8.
- [ ] Probado en navegador de escritorio (no en celular real). Falta afinar los números jugando.

## Hablar con la gente (feat/dialogos)
- [x] E sobre una persona cercana: globo de texto con frases en camba (`src/config/dialogos.ts`, lógica en `src/interaccion/dialogo.ts`, globos en `src/game/Globos.ts`). Varían por tipo, por hora, si estás cansado o llevás un pedido; el vendedor responde al venderte.
- [ ] Las frases las escribí yo: Yasser debe corregir los modismos. Sin voces (haría falta grabarlas en `sounds/`). Ideas: conversaciones con opciones, que den encargos hablando, frases según clima.

## Palomas (feat/palomas)
- [x] 6 bandadas (~24 palomas) en suelo libre de la plaza y el atrio de la Catedral: picotean y caminan; si te acercás salen volando (más lejos cuanto más rápido venís, también en patineta o auto) y aterrizan a 9–18 m. La bandada entera se asusta. De noche duermen (no se ven). Config en `src/config/palomas.ts`.
- [ ] Ideas: que se asusten también de la gente y los autos, que se posen en bancos y en la Catedral, migas de salteña que las atraen, arrullo (si hay sonido).

## Ronda de correcciones (`feat/correcciones-1`)
- [x] Encargos de café eliminados (UI, marcador, minimapa, diálogos, pruebas). La compra a vendedores sigue igual.
- [x] Energía: correr gasta la mitad (`ENERGIA.correr` = 2.5 por segundo en `src/config/energia.ts`; antes 5).
- [x] Vendedores de somó (carrito redondo) y raspadillos (cajón con hielo y sombrilla): mismo sistema que el café (`src/config/vendedores.ts`, `src/npc/Carritos.ts`).
- [x] Monopatín eléctrico (plataforma, dos ruedas, poste y manubrio) en lugar de la patineta; el camba va de pie con las manos en el manubrio; el botón de subir/bajar aparece solo cuando sirve.
- [x] Subir a cualquier auto o moto del tráfico (`src/vehicles/TomaVehiculo.ts`): solo si va a menos de 4 m/s; el conductor baja con las manos arriba, se aleja a pie, y el vehículo se queda donde lo dejás (máximo 6 dejados).
- [x] Feria en el patio de la Manzana Uno (`src/landmarks/feria.ts`, `src/ambiente/Feria.ts`, `src/config/feria.ts`): 10 kioscos (cuadros, plantas, artesanías), banderines, pista de baile, 26 personas. `npm run test:feria` comprueba que no bloquea el paso.
- [x] Casa Municipal de Cultura rehecha con geometría (sin la foto pegada).
- [x] Auto y moto: giro de la moto más suave; pueden ir por cualquier suelo (acera, plaza, Manzana Uno), solo los frenan edificios y objetos.
- [x] Choques (`src/vehicles/Impactos.ts`, `src/ambiente/Escombros.ts`): los kioscos de la feria se rompen en pedazos al chocarlos a más de 1.5 m/s (se rearman solos a los 60 s si no hay un vehículo encima; `IMPACTO.rearmarEn`) y la gente por la que se pasa de cerca sale despedida, cae y se levanta (`Npc.lanzar/volar`). Todo ajustable en `IMPACTO`.

## Fachadas generadas (`feat/fachadas-centro`, sin mergear)
- [x] Todo edificio sin fachada propia (y las caras sin fachada de los modelados) lo viste `src/world/fachadas/`: puertas, ventanas, zócalo, cornisa o alero de teja, galerías con horcones, balcones, toldos y letreros. Colores distintos entre vecinos. Un solo material con atlas dibujado por código (sin fotos), fusionado por sectores; galerías y balcones solo se dibujan a menos de 320 m (`DETALLE_HASTA`).
- [x] `npm run test:fachadas`: 0 edificios con pared lisa hacia la calle; horcones fuera de la calzada y sin cerrar pasos.
- [ ] Ajustes finos con Yasser (mezcla de estilos en `estilo.ts`, letreros en `atlas.ts`). No son fieles a edificios reales. Sin probar en celular.

## Continuar desde aquí (para una sesión nueva)

**Estado de la rama (leer primero):** el trabajo más reciente está en la rama **`feat/correcciones-1`** (pushed, **sin mergear a `main`**: Yasser lo pedirá). Incluye la ronda de 7 correcciones (encargos eliminados, energía a la mitad, somó/raspadillos, monopatín, subir a cualquier auto o moto, feria de la Manzana Uno, Casa de Cultura modelada) y, después, por pedido de Yasser: moto con giro suave; auto y moto pueden ir por cualquier suelo (acera, plaza, Manzana Uno; solo los frenan edificios y objetos); los kioscos de la feria se rompen al chocarlos y se rearman a los 60 s; la gente por la que se pasa de cerca sale despedida, cae y se levanta (cartoon, sin heridas). Todo ajustable en `src/vehicles/Impactos.ts` (`IMPACTO`), `src/vehicles/Auto.ts` (`MOTO`) y `src/config/energia.ts`. Pendiente de que Yasser pruebe a mano (celular incluido) y diga qué ajustar; no probé la moto con teclado ni el rendimiento de la feria en el celular. Yasser prefiere cambios pequeños y que se le avise de lo que se toca.

**Hecho y en `main` (todo mergeado, nada publicado: Yasser dijo «todavía no publicarlo»); lo de abajo ya incluye lo nuevo de la rama:** mapa 3D del centro (OSM), Catedral, plaza con mobiliario, NPCs, monopatín eléctrico, tráfico, ciclo día/noche, sonido (solo con grabaciones propias en `sounds/`), bancos, café, auto propio (y cualquier auto o moto del tráfico), vendedores de café, somó y raspadillos, feria de la Manzana Uno, puestos de comida (salteñas y jugos), controles táctiles, pantalla de inicio (Iniciar / Continuar), pausa (P o botón táctil), barra de energía (correr gasta; comer, caminar, parado y sentado recuperan), hablar con la gente (E, globos con frases en camba en `src/config/dialogos.ts`) y palomas.

**Decisión de Yasser:** NADA fuera de la plaza (no ampliar el mapa). Próximo trabajo: mejorar la plaza y su entorno inmediato.

**Próximo trabajo (aprobado a grandes rasgos, falta el plan detallado y el OK):**
1. **Aceras** en las dos calles con tráfico de la plaza: Calle Libertad (oeste) y Calle 24 de Septiembre (este). Hoy la calzada es un plano oscuro pegado al piso de la plaza, sin bordillo visible. Idea: franja elevada ~15 cm, ~3 m de ancho, bordillo y baldosa de otro tono, rampas en los cruces; alinearla con `src/vehicles/Surface.ts` (calzada vs acera, usada por patineta, NPCs y tráfico) y no romper los cruces/bolardos de `src/traffic/calles.ts`.
2. **Fachadas más fieles, manzana por manzana.** Yasser definió la **«manzana 1» = la parte de atrás de la Alcaldía**. Antes de modelar hay que identificar con Yasser qué edificio de OSM es la Alcaldía (no aparece con ese nombre en `public/data/centro.geojson`) y qué edificios forman esa manzana. Se muestra el resultado de cada manzana y Yasser aprueba antes de pasar a la siguiente.
   - Las fotos son SOLO referencia (color, proporciones, ventanas, galerías, techos); nunca textura. Estilo low-poly de colores planos (ver CLAUDE.md). Fuentes: `images/` (de Yasser; revisar primero `images/plaza24`) y fotos de internet para lo que falte (Wikimedia Commons, etc.; solo mirarlas, no copiarlas al repo).
   - Los landmarks se hacen con `facadeBuilding` (`src/landmarks/generic.ts`) y datos en `src/landmarks/minor.ts` o un archivo propio (ejemplo: `casaGobierno.ts`).

**Por probar a mano (Yasser no pudo, está en remote-control):** el auto al doblar, tomar autos y motos del tráfico, la feria, el monopatín y todo lo nuevo en un celular real (táctil, pausa, energía, diálogos, palomas).

**Ideas para después (sin decidir; excluyen salir de la plaza):** álbum de fotos de lugares, migas para las palomas, perros callejeros, más tipos de encargo, lluvia y surazo, mejoras con la plata, logros, Carnaval, sonidos propios en `sounds/`, controles con mando, publicar en GitHub Pages.

**Cómo comprobar:** `npm run lint`, `npm run build` y los `npm run test:*` (todos en la CI). Para ver el juego: `npx vite --port 5199 --strictPort` y Claude in Chrome (`window.__game`, `__shot` en DEV).
