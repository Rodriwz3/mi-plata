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
  cargarGrabados();
}

// Sonidos grabados (pack libre CC0 de Kenney, en public/sonidos/). Se cargan con el primer toque.
const ARCHIVOS = ['toque', 'tecla', 'borrar-tecla', 'pestana', 'abrir', 'cerrar', 'monedas', 'monedas2', 'cerrojo',
  'clic-metal', 'puerta-cierra', 'puerta-abre', 'crujido', 'ok', 'pagado', 'festejo', 'error', 'borrar', 'boing',
  'pop', 'vuelta', 'paso1', 'paso2', 'brillo'];
const grabados = {};
let cargando = false;
function cargarGrabados() {
  if (cargando || !ctx) return;
  cargando = true;
  for (const n of ARCHIVOS) {
    fetch(`./sonidos/${n}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => new Promise((ok, mal) => ctx.decodeAudioData(b, ok, mal)))
      .then((buf) => { grabados[n] = buf; })
      .catch(() => { /* sin ese sonido: se usa el de respaldo */ });
  }
}
// Reproduce un sonido grabado. Devuelve false si todavía no está cargado.
function tocar(nombre, { t = 0, vol = 1, vel = 1 } = {}) {
  const c = audio();
  const buf = grabados[nombre];
  if (!c || !buf) return false;
  const s = c.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = vel;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(g).connect(maestro);
  s.start(c.currentTime + t);
  return true;
}
// Un poquito distinto cada vez, para que no suene repetido.
const variar = () => 0.94 + Math.random() * 0.12;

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
  toque() { tocar('toque', { vel: variar() }) || nota({ tipo: 'sine', f: 880, f2: 660, dur: 0.06, vol: 0.18 }); },
  tecla() { tocar('tecla', { vol: 0.8, vel: variar() }) || nota({ tipo: 'triangle', f: 1200, dur: 0.045, vol: 0.16 }); },
  borrarTecla() { tocar('borrar-tecla', { vol: 0.8 }) || nota({ tipo: 'triangle', f: 500, f2: 380, dur: 0.06, vol: 0.16 }); },
  pestaña() { tocar('pestana', { vol: 0.7, vel: variar() }) || nota({ tipo: 'sine', f: 520, f2: 780, dur: 0.09, vol: 0.18 }); },
  abrir() { tocar('abrir', { vol: 0.7 }) || nota({ tipo: 'sine', f: 400, f2: 900, dur: 0.16, vol: 0.2 }); },
  cerrar() { tocar('cerrar', { vol: 0.7 }) || nota({ tipo: 'sine', f: 800, f2: 380, dur: 0.14, vol: 0.16 }); },
  // Gasto: monedas que se van.
  gasto() { tocar('monedas2', { vel: variar() }) || nota({ tipo: 'triangle', f: 990, f2: 520, dur: 0.22, vol: 0.28 }); },
  // Ingreso: puñado de monedas + brillo.
  ingreso() { if (!tocar('monedas', { vel: variar() })) { moneda(0); return; } tocar('brillo', { t: 0.25, vol: 0.6 }); tocar('ok', { t: 0.35, vol: 0.6 }); },
  // Plata a la caja fuerte: monedas, puerta que cierra y cerrojo.
  cajaEntra() { if (!tocar('monedas')) { moneda(0); return; } tocar('puerta-cierra', { t: 0.5 }); tocar('cerrojo', { t: 0.85 }); },
  // Sacar de la caja: cerrojo, puerta que cruje y se abre.
  cajaSale() { if (!tocar('cerrojo')) { nota({ tipo: 'sawtooth', f: 440, f2: 330, dur: 0.15, vol: 0.12 }); return; } tocar('puerta-abre', { t: 0.15 }); tocar('crujido', { t: 0.3, vol: 0.6 }); },
  pagado() { if (!tocar('pagado')) { [523, 659, 784, 1047].forEach((f, i) => nota({ tipo: 'triangle', f, t: i * 0.08, dur: 0.25, vol: 0.22 })); return; } tocar('monedas2', { t: 0.15, vol: 0.7 }); },
  error() { tocar('error', { vol: 0.8 }) || nota({ tipo: 'square', f: 160, dur: 0.12, vol: 0.12 }); },
  ok() { tocar('ok') || nota({ tipo: 'sine', f: 660, dur: 0.1, vol: 0.2 }); },
  borrar() { tocar('borrar') || nota({ tipo: 'sine', f: 600, f2: 120, dur: 0.3, vol: 0.22 }); },
  // Dial de la caja fuerte: clics de cerradura que giran.
  dial() { if (!grabados['clic-metal']) return; for (let i = 0; i < 4; i++) tocar('clic-metal', { t: i * 0.12, vol: 0.5, vel: 1.3 + i * 0.1 }); tocar('cerrojo', { t: 0.55, vol: 0.7 }); },
  candado() { tocar('cerrojo') || ruido({ dur: 0.03, vol: 0.3, filtro: 2200 }); },
  // Coin "habla" con soniditos (como los personajes de los juegos): cada letra un blip con su tono.
  charla(letra = 'a') {
    if (!/[a-záéíóúñü0-9]/i.test(letra)) return;
    const vocal = /[aeiouáéíóú]/i.test(letra);
    const base = vocal ? 620 : 480;
    const f = base * (0.9 + ((letra.toLowerCase().charCodeAt(0) * 37) % 23) / 70);
    nota({ tipo: 'triangle', f, f2: f * 1.18, dur: 0.055, vol: 0.13, ataque: 0.004 });
    nota({ tipo: 'sine', f: f * 2, dur: 0.04, vol: 0.04 });
  },
  // Coin
  boing() { tocar('boing', { vel: variar() }) || nota({ tipo: 'sine', f: 220, f2: 660, dur: 0.18, vol: 0.28 }); },
  pop() { tocar('pop', { vol: 0.5, vel: variar() }) || nota({ tipo: 'sine', f: 700, f2: 1100, dur: 0.07, vol: 0.14 }); },
  ronquido() { nota({ tipo: 'sine', f: 110, f2: 90, dur: 0.6, vol: 0.12, ataque: 0.2 }); },
  vuelta() { tocar('vuelta', { vel: variar() }) || nota({ tipo: 'sine', f: 300, f2: 1200, dur: 0.35, vol: 0.18 }); },
  baile() { [392, 494, 587, 494, 392, 587].forEach((f, i) => nota({ tipo: 'triangle', f, t: i * 0.2, dur: 0.15, vol: 0.12 })); },
  corre() { if (!grabados.paso1) return; for (let i = 0; i < 6; i++) tocar(i % 2 ? 'paso2' : 'paso1', { t: i * 0.13, vol: 0.5, vel: 1.4 }); },
  festejo() { if (!tocar('festejo')) { moneda(0); return; } tocar('brillo', { t: 0.2, vol: 0.6 }); },
};
