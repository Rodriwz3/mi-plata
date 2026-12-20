// Soniditos de la app, hechos con código (Web Audio): no hay archivos de audio ni nada que bajar.
// En iPhone solo suenan después de un toque y si el celu no está en silencio (la tecla del costado).

const CLAVE = 'mi-plata-sonidos';
let ctx = null;
let maestro = null;
let tocado = false; // hasta el primer toque no se crea el audio (el navegador no lo deja)

export function preferenciaSonido() {
  try { return localStorage.getItem(CLAVE) !== 'no'; } catch { return true; }
}
export function elegirSonido(si) {
  try { localStorage.setItem(CLAVE, si ? 'si' : 'no'); } catch { /* sin espacio */ }
}

function audio() {
  if (!preferenciaSonido() || !tocado) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    maestro = ctx.createGain();
    maestro.gain.value = 0.35;
    maestro.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// El iPhone necesita que el primer sonido salga de un toque: lo "despertamos" con el primer toque.
export function despertarAudio() {
  tocado = true;
  const c = audio();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  g.gain.value = 0;
  o.connect(g).connect(maestro);
  o.start();
  o.stop(c.currentTime + 0.01);
}

// Una nota con envolvente: tipo de onda, frecuencia (puede deslizar), cuándo, cuánto dura, volumen.
function nota({ tipo = 'sine', f, f2 = null, t = 0, dur = 0.15, vol = 0.5, ataque = 0.005 }) {
  const c = audio();
  if (!c) return;
  const ahora = c.currentTime + t;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(f, ahora);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, ahora + dur);
  g.gain.setValueAtTime(0.0001, ahora);
  g.gain.exponentialRampToValueAtTime(vol, ahora + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, ahora + dur);
  o.connect(g).connect(maestro);
  o.start(ahora);
  o.stop(ahora + dur + 0.02);
}

// Ruido corto (para golpes metálicos y "chas").
function ruido({ t = 0, dur = 0.08, vol = 0.3, filtro = 3000 }) {
  const c = audio();
  if (!c) return;
  const ahora = c.currentTime + t;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource();
  s.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = filtro;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(bp).connect(g).connect(maestro);
  s.start(ahora);
}

// Moneda: dos notas brillantes rápidas.
function moneda(t = 0, base = 1568) {
  nota({ tipo: 'square', f: base * 0.63, t, dur: 0.08, vol: 0.12 });
  nota({ tipo: 'square', f: base, t: t + 0.07, dur: 0.32, vol: 0.12 });
  nota({ tipo: 'sine', f: base * 2, t: t + 0.07, dur: 0.25, vol: 0.06 });
}

export const sonar = {
  toque() { nota({ tipo: 'sine', f: 880, f2: 660, dur: 0.06, vol: 0.18 }); },
  tecla() { nota({ tipo: 'triangle', f: 1200 + Math.random() * 200, dur: 0.045, vol: 0.16 }); },
  borrarTecla() { nota({ tipo: 'triangle', f: 500, f2: 380, dur: 0.06, vol: 0.16 }); },
  pestaña() { nota({ tipo: 'sine', f: 520, f2: 780, dur: 0.09, vol: 0.18 }); },
  abrir() { nota({ tipo: 'sine', f: 400, f2: 900, dur: 0.16, vol: 0.2 }); },
  cerrar() { nota({ tipo: 'sine', f: 800, f2: 380, dur: 0.14, vol: 0.16 }); },
  // Gasto: "chin" que baja.
  gasto() { nota({ tipo: 'triangle', f: 990, f2: 520, dur: 0.22, vol: 0.28 }); ruido({ dur: 0.05, vol: 0.12, filtro: 5000 }); },
  // Ingreso: cha-ching de caja registradora.
  ingreso() { ruido({ dur: 0.06, vol: 0.25, filtro: 4000 }); moneda(0.05); moneda(0.2, 2093); },
  // Plata a la caja fuerte: moneda + golpe metálico grave.
  cajaEntra() { moneda(0); nota({ tipo: 'sine', f: 120, f2: 60, t: 0.45, dur: 0.35, vol: 0.5 }); ruido({ t: 0.45, dur: 0.12, vol: 0.3, filtro: 1800 }); },
  // Sacar de la caja: alarma suave.
  cajaSale() { [0, 0.18, 0.36].forEach((t) => nota({ tipo: 'sawtooth', f: 440, f2: 330, t, dur: 0.15, vol: 0.12 })); },
  // Pago hecho: fanfarria cortita.
  pagado() { [523, 659, 784, 1047].forEach((f, i) => nota({ tipo: 'triangle', f, t: i * 0.08, dur: 0.25, vol: 0.22 })); },
  // Error o monto vacío.
  error() { nota({ tipo: 'square', f: 160, dur: 0.12, vol: 0.12 }); nota({ tipo: 'square', f: 130, t: 0.13, dur: 0.16, vol: 0.12 }); },
  ok() { nota({ tipo: 'sine', f: 660, dur: 0.1, vol: 0.2 }); nota({ tipo: 'sine', f: 990, t: 0.08, dur: 0.18, vol: 0.2 }); },
  borrar() { nota({ tipo: 'sine', f: 600, f2: 120, dur: 0.3, vol: 0.22 }); ruido({ dur: 0.2, vol: 0.08, filtro: 1200 }); },
  // Dial de la caja fuerte: clics de cerradura.
  dial() { for (let i = 0; i < 6; i++) ruido({ t: i * 0.07, dur: 0.02, vol: 0.25, filtro: 2500 + i * 150 }); nota({ tipo: 'sine', f: 1800, t: 0.45, dur: 0.08, vol: 0.12 }); },
  candado() { ruido({ dur: 0.03, vol: 0.3, filtro: 2200 }); nota({ tipo: 'sine', f: 1400, t: 0.05, dur: 0.1, vol: 0.15 }); },
  // Coin
  boing() { nota({ tipo: 'sine', f: 220, f2: 660, dur: 0.18, vol: 0.28 }); nota({ tipo: 'sine', f: 660, f2: 330, t: 0.18, dur: 0.15, vol: 0.18 }); },
  pop() { nota({ tipo: 'sine', f: 700, f2: 1100, dur: 0.07, vol: 0.14 }); },
  ronquido() { nota({ tipo: 'sine', f: 110, f2: 90, dur: 0.6, vol: 0.12, ataque: 0.2 }); },
  vuelta() { nota({ tipo: 'sine', f: 300, f2: 1200, dur: 0.35, vol: 0.18 }); },
  baile() { [392, 494, 587, 494, 392, 587].forEach((f, i) => nota({ tipo: 'triangle', f, t: i * 0.2, dur: 0.15, vol: 0.12 })); },
  corre() { for (let i = 0; i < 6; i++) ruido({ t: i * 0.11, dur: 0.03, vol: 0.18, filtro: 900 }); },
  festejo() { [784, 988, 1175, 1568].forEach((f, i) => nota({ tipo: 'square', f, t: i * 0.07, dur: 0.18, vol: 0.07 })); moneda(0.3, 2093); },
};
