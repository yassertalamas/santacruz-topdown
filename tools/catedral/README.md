# Texturas de la Catedral

Generan `public/assets/catedral/*.webp` y `public/assets/facades/302935722.webp` a partir de `images/catedral3.jpg`
(foto aportada por el autor del proyecto; `images/` no se versiona). Requiere Python con `opencv-python-headless`, `numpy`:

```
mkdir -p tools/catedral/out
python tools/catedral/rectificar.py tools/catedral/cuadrilateros.json tools/catedral/out   # corrige la perspectiva de cada cara
python tools/catedral/texturas.py                                                          # sube a 2x, silueta transparente, teselas
```
Los cuadriláteros de `cuadrilateros.json` están en píxeles de la foto original (TL, TR, BR, BL).
