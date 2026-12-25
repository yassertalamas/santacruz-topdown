# Créditos de imágenes y datos

## Datos de mapa
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licencia [ODbL](https://opendatacommons.org/licenses/odbl/).

## Texturas fotográficas usadas en el juego
Ninguna: todo el juego es low-poly con colores planos y geometría. La foto de la Casa de Cultura que se usaba como textura se quitó; el edificio se modeló con volumen, ventanas y puertas (ver `src/landmarks/casaCultura.ts`).

## Fotos usadas solo como referencia de forma/color (no incluidas en el repo)
Wikimedia Commons, licencias libres; se miraron para modelar volúmenes, colores y arcadas, sin copiar píxeles:
Casa Municipal de Cultura (File:Casa de la Cultura 24 de Sep.jpg, AriomPardo, CC BY-SA 4.0), Casa de Gobierno de Santa Cruz de la Sierra (CC BY 2.0), Club Social 24 de Septiembre (CC BY-SA 4.0),
Alcaldiasczdls (dominio público), Plaza 24 de Septiembre – 2026 a1/b2 (CC BY 4.0),
Santacruzdelasierra.JPG y SCZBolPlaza.JPG (CC BY-SA 3.0), monumento a Warnes (CC BY-SA 2.0/4.0),
Mandela tribute at Plaza 24 de Septiembre (CC BY-SA 3.0) y otras de la categoría de la plaza.

## Procedural
Casa de Gobierno, Club Social, Shopping Bolívar, Edificio Argentina, comercios menores, pavimento, árboles,
monumento y farolas son geometría y texturas generadas por código; no usan imágenes externas.

## Mapillary
No se usa (no se necesitó ni se descargó nada).

## Sonido
El juego no incluye audio. Hay sonidos sintéticos (`src/audio/sintesis.ts`) pero están apagados. Sintéticos: pájaros, grillos, pasos, ruedas de la patineta, motores y campanas. No se incluye ningún audio externo ni de terceros, así que no hay licencias que atribuir.
Si Yasser deja grabaciones propias en `sounds/` (carpeta fuera del repo, en `.gitignore`), el juego las usa en lugar de las procedurales; nombres: `murmullo`, `pajaros`, `conversacion`, `campana`, `paso_baldosa`, `paso_calle`, `patineta`, `grillos` (`.ogg`, `.mp3` o `.wav`). Los motores siempre son procedurales.
Si más adelante se añade algún audio CC0 (p. ej. de Freesound), se registrará aquí con su origen y licencia.
