# Recorta la hoja de poses de Coin (4 filas = modelos, 4 columnas = poses) hecha con ChatGPT
# y guarda cada pose como WebP liviana en public/coin/<modelo>-<pose>.webp
# Uso: python herramientas/recortar-coin.py "ruta/a/la/hoja.png" [--hoja2]
import sys
from pathlib import Path
from PIL import Image

MODELOS = ['clasico', 'sombrero', 'gorrita', 'facha']
# Hoja 1: saluda/salta/piensa/preocupado. Hoja 2 (pasar --hoja2): baila/duerme/pulgar/corre.
POSES = ['saluda', 'salta', 'piensa', 'preocupado']
if '--hoja2' in sys.argv:
    POSES = ['baila', 'duerme', 'pulgar', 'corre']
LADO = 320  # px finales (se ve a ~100 px en pantalla, x3 para pantallas retina)

hoja = Image.open(sys.argv[1]).convert('RGBA')
W, H = hoja.size
alfa = hoja.getchannel('A')
transparente = alfa.getextrema()[0] == 0
if transparente:
    # ChatGPT deja un poco de ruido casi invisible en el fondo: lo borramos del todo.
    hoja.putalpha(alfa.point(lambda v: 0 if v < 60 else v))
print('hoja', hoja.size, 'transparente' if transparente else 'SIN transparencia')

if not transparente:
    # Fondo liso (blanco o a cuadritos): lo que se parezca al color de la esquina pasa a transparente.
    import numpy as np
    a = np.array(hoja).astype(int)
    esquina = a[5, 5, :3]
    dist = np.abs(a[:, :, :3] - esquina).sum(axis=2)
    gris = (np.abs(a[:, :, 0] - a[:, :, 1]) < 10) & (np.abs(a[:, :, 1] - a[:, :, 2]) < 10) & (a[:, :, 0] > 180)
    fondo = (dist < 40) | gris
    a[:, :, 3] = np.where(fondo, 0, 255)
    hoja = Image.fromarray(a.astype('uint8'), 'RGBA')

salida = Path(__file__).resolve().parent.parent / 'public' / 'coin'
salida.mkdir(exist_ok=True)
# Cada mancha (silueta) se asigna a la celda donde cae su centro; así los pies que
# se meten en la celda de abajo siguen siendo del personaje correcto.
import numpy as np
from scipy import ndimage
arr = np.array(hoja)
mascara = arr[:, :, 3] > 60
etiquetas, n = ndimage.label(mascara)
centros = ndimage.center_of_mass(mascara, etiquetas, range(1, n + 1))
tamanos = ndimage.sum(mascara, etiquetas, range(1, n + 1))
grupos = {}
for i, ((cy, cx), t) in enumerate(zip(centros, tamanos), start=1):
    if t < 40:
        continue  # polvito suelto
    celda = (min(3, int(cy // (H / 4))), min(3, int(cx // (W / 4))))
    grupos.setdefault(celda, []).append(i)
celdas = {}
for f, modelo in enumerate(MODELOS):
    for c, pose in enumerate(POSES):
        ids = grupos.get((f, c))
        if not ids:
            print('vacía', modelo, pose)
            continue
        solo = np.isin(etiquetas, ids)
        ys, xs = np.nonzero(solo)
        recorte = arr.copy()
        recorte[~solo, 3] = 0
        celdas[(modelo, pose)] = Image.fromarray(recorte, 'RGBA').crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

# Misma escala para todas: el lienzo es tan grande como la pose más grande.
# Escala fija por casillero, así las poses de las dos hojas miden lo mismo.
lado = max(max(W, H) // 4, max(max(r.size) for r in celdas.values()) + 8)
for (modelo, pose), recorte in celdas.items():
    lienzo = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
    lienzo.paste(recorte, ((lado - recorte.width) // 2, lado - recorte.height))  # pies abajo de todo
    lienzo = lienzo.resize((LADO, LADO), Image.LANCZOS)
    destino = salida / f'{modelo}-{pose}.webp'
    lienzo.save(destino, 'WEBP', quality=88, method=6)
    print(destino.name, destino.stat().st_size // 1024, 'KB')
