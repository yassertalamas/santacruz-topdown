# Reglas del proyecto

- La carpeta `images/` es la carpeta de entrada de Yasser. Ahí dejará fotos de edificios, lugares u objetos. Cuando pida trabajar con un elemento, revisa primero `images/` y busca fotos con su nombre (ej. `catedral1.jpg`).
- Todas las fotos de `images/` son de autoría de Yasser. Se pueden usar libremente como referencia de forma y proporciones, sin preguntar (NO como textura: ver Estilo visual).
- `sounds/` es la carpeta de audios de Yasser, de su autoría, uso libre (misma regla que `images/`). Si hay archivos con los nombres `murmullo`, `pajaros`, `conversacion`, `campana`, `paso_baldosa`, `paso_calle`, `patineta`, `grillos` (.ogg/.mp3/.wav), el juego los usa en lugar de los sonidos procedurales. Está en `.gitignore`.
- `images/` está en `.gitignore` (originales pesados): no se publican.
- **Estilo visual (decisión de Yasser):** todo el juego es estilo videojuego low-poly con **colores planos y geometría**, sin texturas fotográficas. No pegar fotos (ni recortes, ni teselas derivadas de fotos) en edificios, suelos ni objetos. El relieve (arcos, cornisas, columnas, paneles) se modela como geometría y se colorea con materiales planos (`lambert`) en la paleta del mapa. Las fotos de `images/` sirven solo como referencia de forma y proporciones. Referencia del resultado esperado: `src/landmarks/Catedral.ts`.

## Forma de trabajo
- Responder siempre en español.
- Para funciones grandes: mostrar el plan y esperar el OK; rama `feat/...`, commit y push por paso; merge a `main` y borrar la rama solo cuando Yasser lo pida.
- Estado actual e ideas pendientes: sección «Continuar desde aquí» de `ROADMAP.md`.
