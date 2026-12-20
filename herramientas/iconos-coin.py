# Arma los íconos de la app con Coin sobre el fondo verde de Mi Plata.
# Uso: python herramientas/iconos-coin.py   (lee public/coin/clasico-saluda.webp)
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

raiz = Path(__file__).resolve().parent.parent
coin = Image.open(raiz / 'public/coin/clasico-saluda.webp').convert('RGBA')
coin = coin.crop(coin.getbbox())

def fondo(lado):
    arriba, abajo = (44, 78, 56), (18, 36, 25)
    img = Image.new('RGBA', (lado, lado))
    d = ImageDraw.Draw(img)
    for y in range(lado):
        t = y / (lado - 1)
        d.line([(0, y), (lado, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(arriba, abajo)) + (255,))
    # brillo dorado suave detrás de Coin
    luz = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
    ImageDraw.Draw(luz).ellipse([lado * .18, lado * .14, lado * .82, lado * .78], fill=(214, 176, 92, 90))
    return Image.alpha_composite(img, luz.filter(ImageFilter.GaussianBlur(lado * .09)))

def icono(lado, ocupa):
    img = fondo(lado)
    escala = ocupa * lado / max(coin.size)
    c = coin.resize((round(coin.width * escala), round(coin.height * escala)), Image.LANCZOS)
    sombra = Image.new('RGBA', img.size, (0, 0, 0, 0))
    x, y = (lado - c.width) // 2, (lado - c.height) // 2 + round(lado * .01)
    sombra.paste((0, 0, 0, 110), (x, y + round(lado * .03)), c)
    img = Image.alpha_composite(img, sombra.filter(ImageFilter.GaussianBlur(lado * .02)))
    img.alpha_composite(c, (x, y))
    return img.convert('RGB')

carpeta = raiz / 'public/icons'
icono(180, .78).save(carpeta / 'apple-touch-icon.png', optimize=True)
icono(192, .78).save(carpeta / 'icon-192.png', optimize=True)
icono(512, .78).save(carpeta / 'icon-512.png', optimize=True)
icono(512, .62).save(carpeta / 'icon-maskable.png', optimize=True)  # Android recorta en círculo: Coin más chico
print('ok')
