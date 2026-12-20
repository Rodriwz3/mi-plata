# Genera los sonidos de Mi Plata desde cero (originales, hechos con matemática, no copiados de ninguna app).
# Estilo: "ding" de campanita de vidrio, suave y brillante, y monedas metálicas chiquitas.
# Todos afinados en Mi mayor (E), para que suenen a una sola app.
# Uso: python herramientas/generar-sonidos.py   -> escribe public/sonidos/*.mp3 (necesita ffmpeg)
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve, butter, sosfilt

SR = 44100
rng = np.random.default_rng(7)  # misma semilla = mismos sonidos cada vez
SALIDA = Path(__file__).resolve().parent.parent / 'public' / 'sonidos'

# Notas (Hz)
E5, Gs5, B5, Cs6, E6, Gs6, B6, E7 = 659.3, 830.6, 987.8, 1108.7, 1318.5, 1661.2, 1975.5, 2637.0
E4, B4, A4, Fs5, A5 = 329.6, 493.9, 440.0, 740.0, 880.0


def silencio(seg):
    return np.zeros(int(SR * seg))


def t_(seg):
    return np.arange(int(SR * seg)) / SR


def mezclar(*capas):
    """capas: (inicio_seg, señal). Devuelve la suma."""
    largo = max(int(SR * ini) + len(s) for ini, s in capas)
    out = np.zeros(largo)
    for ini, s in capas:
        i = int(SR * ini)
        out[i:i + len(s)] += s
    return out


def env(t, ataque, caida):
    a = np.clip(t / max(ataque, 1e-4), 0, 1)
    return a * np.exp(-t / caida)


def campana(f, dur=1.4, brillo=1.0, caida=0.45):
    """Campanita de vidrio: parciales de campana, ataque muy suave (no pega, 'canta')."""
    t = t_(dur)
    parciales = [(1.0, 1.0, 1.0), (2.0, 0.35 * brillo, 0.6), (3.01, 0.12 * brillo, 0.4), (4.17, 0.06 * brillo, 0.25), (5.43, 0.03 * brillo, 0.18)]
    s = np.zeros_like(t)
    for r, a, k in parciales:
        s += a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.28)) * env(t, 0.004, caida * k)
    # un vibrato chiquito para que suene vivo
    return s * (1 + 0.004 * np.sin(2 * np.pi * 5 * t))


def marimba(f, dur=0.35, caida=0.09, vol=1.0):
    """Toque de madera suave (marimba): fundamental + 4ta armónica que se apaga rápido."""
    t = t_(dur)
    s = np.sin(2 * np.pi * f * t) * env(t, 0.002, caida)
    s += 0.25 * np.sin(2 * np.pi * f * 3.99 * t) * env(t, 0.001, caida * 0.25)
    s += 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * env(t, 0.0005, caida * 0.08)
    return vol * s


def moneda(f=None, dur=0.5, vol=1.0):
    """Monedita metálica: parciales inarmónicos agudos + un golpecito de ruido."""
    f = f or rng.uniform(2600, 4200)
    t = t_(dur)
    s = np.zeros_like(t)
    for r, a, k in [(1.0, 1.0, 0.16), (1.47, 0.7, 0.12), (2.09, 0.5, 0.09), (2.56, 0.35, 0.07), (3.33, 0.2, 0.05)]:
        s += a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.28)) * env(t, 0.0008, k)
    golpe = rng.normal(0, 1, len(t)) * env(t, 0.0003, 0.004)
    sos = butter(2, [3000, 9000], btype='bandpass', fs=SR, output='sos')
    return vol * (s * 0.5 + 0.6 * sosfilt(sos, golpe))


def monedas(n=6, ventana=0.35, vol=1.0, sube=False):
    capas = []
    for i in range(n):
        ini = (i / max(n - 1, 1)) * ventana * rng.uniform(0.8, 1.1) if sube else rng.uniform(0, ventana)
        f = (2600 + i * 220) if sube else None
        capas.append((ini, moneda(f, vol=vol * rng.uniform(0.5, 1.0))))
    return mezclar(*capas)


def golpe_grave(f=70, dur=0.5, vol=1.0):
    t = t_(dur)
    s = np.sin(2 * np.pi * (f + 40 * np.exp(-t * 30)) * t) * env(t, 0.002, 0.12)
    ruido = rng.normal(0, 1, len(t)) * env(t, 0.001, 0.03)
    sos = butter(2, 900, btype='lowpass', fs=SR, output='sos')
    return vol * (s + 0.4 * sosfilt(sos, ruido))


def clic(f=2400, vol=1.0):
    t = t_(0.05)
    r = rng.normal(0, 1, len(t)) * env(t, 0.0002, 0.003)
    sos = butter(2, [f * 0.7, f * 1.4], btype='bandpass', fs=SR, output='sos')
    return vol * (sosfilt(sos, r) + 0.3 * np.sin(2 * np.pi * f * t) * env(t, 0.0005, 0.008))


def barrido(f1, f2, dur=0.25, vol=1.0, tipo='sin'):
    t = t_(dur)
    f = f1 * (f2 / f1) ** (t / dur)
    fase = 2 * np.pi * np.cumsum(f) / SR
    return vol * np.sin(fase) * env(t, 0.005, dur * 0.35)


def sala(s, cantidad=0.18, largo=0.9):
    """Un poquito de eco de habitación para que no suene 'seco' de computadora."""
    t = t_(largo)
    ir = rng.normal(0, 1, len(t)) * np.exp(-t / (largo * 0.22))
    sos = butter(1, 5000, btype='lowpass', fs=SR, output='sos')
    ir = sosfilt(sos, ir)
    ir /= np.sqrt(np.sum(ir ** 2))
    mojado = fftconvolve(s, ir)[:len(s) + len(ir)]
    seco = np.concatenate([s, np.zeros(len(ir))])
    mojado = np.pad(mojado, (0, len(seco) - len(mojado)))
    return seco + cantidad * mojado


def guardar(nombre, s, nivel=0.7, eco=0.18):
    s = sala(s, eco)
    # cortar el silencio final
    umbral = np.max(np.abs(s)) * 0.008
    fin = np.nonzero(np.abs(s) > umbral)[0][-1] + int(SR * 0.02)
    s = s[:fin]
    s *= np.linspace(1, 0, len(s)) ** 0.15  # que termine limpito
    s = s / np.max(np.abs(s)) * nivel
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / 'x.wav'
        wavfile.write(wav, SR, (s * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-ac', '1', '-b:a', '96k', str(SALIDA / f'{nombre}.mp3')], check=True)
    print(f'{nombre:14s} {len(s) / SR:.2f}s')


SALIDA.mkdir(exist_ok=True)

# --- Toques de la interfaz: marimba suave y bajita ---
guardar('toque', marimba(B5, caida=0.05), nivel=0.35, eco=0.08)
guardar('tecla', marimba(E6, dur=0.15, caida=0.03), nivel=0.3, eco=0.05)
guardar('borrar-tecla', marimba(B5, dur=0.15, caida=0.03), nivel=0.28, eco=0.05)
guardar('pestana', mezclar((0, marimba(Gs5, caida=0.06)), (0.05, marimba(B5, caida=0.07, vol=0.7))), nivel=0.35, eco=0.1)
guardar('abrir', mezclar((0, marimba(E5, caida=0.08)), (0.06, marimba(B5, caida=0.1)), (0.12, campana(E6, dur=0.6, caida=0.2) * 0.3)), nivel=0.4)
guardar('cerrar', mezclar((0, marimba(B5, caida=0.08)), (0.06, marimba(E5, caida=0.1))), nivel=0.35)

# --- El "ding": campanita de vidrio, brillante y limpia (estilo pago confirmado) ---
ding = mezclar((0, campana(E6, caida=0.5)), (0.085, campana(B6, caida=0.55) * 0.8))
guardar('ok', ding, nivel=0.6, eco=0.22)
guardar('pagado', mezclar((0, campana(B5, caida=0.4) * 0.7), (0.09, campana(E6, caida=0.5)), (0.18, campana(Gs6, caida=0.6) * 0.8), (0.27, campana(B6, dur=1.8, caida=0.7))), nivel=0.6, eco=0.25)
guardar('festejo', mezclar((0, campana(E6, caida=0.3) * 0.6), (0.07, campana(Gs6, caida=0.3) * 0.6), (0.14, campana(B6, caida=0.3) * 0.6), (0.21, campana(E7, dur=1.6, caida=0.6)), (0.1, monedas(5, 0.4, 0.5, sube=True))), nivel=0.6, eco=0.25)
guardar('brillo', mezclar(*[(i * 0.045, campana(f, dur=0.6, caida=0.15, brillo=0.5) * 0.5) for i, f in enumerate([B6, Cs6 * 2, E7, Gs6 * 2])]), nivel=0.4, eco=0.3)

# --- Monedas ---
guardar('monedas', mezclar((0, monedas(9, 0.45, sube=True)), (0.42, ding * 0.9)), nivel=0.6, eco=0.2)   # entra plata: cascada + ding
guardar('monedas2', monedas(3, 0.12), nivel=0.45, eco=0.12)                                                # gasto: 3 moneditas
# --- Caja fuerte ---
guardar('puerta-cierra', mezclar((0, golpe_grave(65)), (0.0, clic(1800, 0.6))), nivel=0.6, eco=0.25)
guardar('cerrojo', mezclar((0, clic(2600)), (0.07, clic(1900, 0.8)), (0.09, marimba(E5, caida=0.06) * 0.4)), nivel=0.5, eco=0.1)
guardar('clic-metal', clic(3200), nivel=0.35, eco=0.05)
guardar('puerta-abre', mezclar((0, clic(2000)), (0.08, barrido(180, 120, 0.5, 0.6)), (0.1, marimba(B4, caida=0.15) * 0.5)), nivel=0.5, eco=0.25)
guardar('crujido', barrido(300, 220, 0.4, 0.4), nivel=0.25, eco=0.2)
# --- Avisos ---
guardar('error', mezclar((0, marimba(B4, caida=0.1)), (0.11, marimba(A4, caida=0.14))), nivel=0.4, eco=0.1)
guardar('borrar', mezclar((0, barrido(900, 300, 0.25, 0.5)), (0.05, marimba(E4 * 2, caida=0.08) * 0.6)), nivel=0.4, eco=0.15)
# --- Coin ---
guardar('boing', mezclar((0, barrido(250, 700, 0.12, 1.0)), (0.1, barrido(700, 420, 0.15, 0.6))), nivel=0.4, eco=0.08)
guardar('pop', barrido(500, 1300, 0.07, 1.0), nivel=0.3, eco=0.05)
guardar('vuelta', mezclar((0, barrido(400, 1600, 0.35, 0.7)), (0.3, campana(E7, dur=0.5, caida=0.12) * 0.3)), nivel=0.35, eco=0.15)
guardar('paso1', marimba(E4, dur=0.1, caida=0.02), nivel=0.25, eco=0.03)
guardar('paso2', marimba(B4 / 1.5, dur=0.1, caida=0.02), nivel=0.25, eco=0.03)
