# Créditos de imágenes y datos

## Datos de mapa
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licencia [ODbL](https://opendatacommons.org/licenses/odbl/).

## Texturas fotográficas usadas en el juego
La Casa de Cultura procede de Wikimedia Commons; la Catedral, de fotos del autor del proyecto. Al ser **CC BY-SA 4.0** (Commons), las versiones modificadas
(`public/assets/facades/*.webp`) se redistribuyen bajo la misma licencia.

| Edificio (OSM) | Archivo en el repo | Original | Autor | Licencia | Cambios |
|---|---|---|---|---|---|
| Casa Municipal de Cultura (`302936318`) | `public/assets/facades/302936318.webp` | [File:Casa de la Cultura 24 de Sep.jpg](https://commons.wikimedia.org/wiki/File:Casa_de_la_Cultura_24_de_Sep.jpg) | AriomPardo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | Recorte, corrección de perspectiva, 1024 px, WebP |
| Catedral Basílica Menor de San Lorenzo (`302935722`) | `public/assets/facades/302935722.webp`, `public/assets/catedral/*.webp` | Fotos `catedral1.jpg`, `catedral2.jpeg`, `catedral3.jpg` (carpeta `images/`, no versionada) | Yasser Talamás | Licencia del proyecto (MIT) | Recortes con perspectiva corregida (OpenCV), ampliados ×2, silueta transparente, teselas de ladrillo/teja/cúpula. Las fotos las aporta el autor del proyecto, que se hace responsable de los derechos sobre ellas. Scripts en `tools/catedral/` |

## Fotos usadas solo como referencia de forma/color (no incluidas en el repo)
Wikimedia Commons, licencias libres; se miraron para modelar volúmenes, colores y arcadas, sin copiar píxeles:
Casa de Gobierno de Santa Cruz de la Sierra (CC BY 2.0), Club Social 24 de Septiembre (CC BY-SA 4.0),
Alcaldiasczdls (dominio público), Plaza 24 de Septiembre – 2026 a1/b2 (CC BY 4.0),
Santacruzdelasierra.JPG y SCZBolPlaza.JPG (CC BY-SA 3.0), monumento a Warnes (CC BY-SA 2.0/4.0),
Mandela tribute at Plaza 24 de Septiembre (CC BY-SA 3.0) y otras de la categoría de la plaza.

## Procedural
Casa de Gobierno, Club Social, Shopping Bolívar, Edificio Argentina, comercios menores, pavimento, árboles,
monumento y farolas son geometría y texturas generadas por código; no usan imágenes externas.

## Mapillary
No se usa (no se necesitó ni se descargó nada).
