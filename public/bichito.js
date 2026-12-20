// Moni: la monedita que vive en la app, te saluda y te cuenta cómo va tu plata.
// Dibujo propio en SVG; respira, parpadea, mira, saluda con la mano y habla.
import { paraVoz } from './charla.js';

const NS = 'http://www.w3.org/2000/svg';
const CLAVE_VOZ = 'mi-plata-voz';

function s(tag, attrs = {}, ...hijos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...hijos);
  return n;
}

function dibujo() {
  return s('svg', { viewBox: '0 0 120 124', class: 'moni-svg', 'aria-hidden': 'true' },
    s('defs', {},
      s('radialGradient', { id: 'moni-oro', cx: '38%', cy: '30%', r: '75%' },
        s('stop', { offset: '0', 'stop-color': '#fff6cf' }),
        s('stop', { offset: '.45', 'stop-color': '#f3cd62' }),
        s('stop', { offset: '1', 'stop-color': '#c38f25' })),
      s('linearGradient', { id: 'moni-borde', x1: '0', y1: '0', x2: '0', y2: '1' },
        s('stop', { offset: '0', 'stop-color': '#e7b543' }),
        s('stop', { offset: '1', 'stop-color': '#94661a' }))),
    s('ellipse', { class: 'moni-sombra', cx: 60, cy: 117, rx: 26, ry: 4.5 }),
    s('g', { class: 'moni-saltador' },
      s('g', { class: 'moni-cuerpo' },
        // patitas
        s('ellipse', { cx: 47, cy: 104, rx: 8, ry: 4.5, fill: '#b07d1f' }),
        s('ellipse', { cx: 73, cy: 104, rx: 8, ry: 4.5, fill: '#b07d1f' }),
        // brotecito (la plata que crece)
        s('g', { class: 'moni-brote' },
          s('path', { d: 'M60 24c0-6 1-10 3-14', stroke: '#2f8a52', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }),
          s('path', { d: 'M62 13c-9-1-14-7-13-12 7 0 13 5 13 12z', fill: '#4fc37f' }),
          s('path', { d: 'M63 11c6-6 13-6 17-3-3 6-10 8-17 3z', fill: '#38a865' })),
        // bracitos
        s('path', { class: 'moni-brazo izq', d: 'M23 66c-7 2-11 8-10 14', stroke: '#b07d1f', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round' }),
        s('path', { class: 'moni-brazo der', d: 'M97 66c7 2 11 8 10 14', stroke: '#b07d1f', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round' }),
        // la moneda
        s('circle', { cx: 60, cy: 63, r: 40, fill: 'url(#moni-borde)' }),
        s('circle', { cx: 60, cy: 62, r: 36, fill: 'url(#moni-oro)' }),
        s('circle', { cx: 60, cy: 62, r: 31, fill: 'none', stroke: 'rgba(160,110,20,.35)', 'stroke-width': 1.5, 'stroke-dasharray': '2 3' }),
        s('path', { d: 'M34 44a32 32 0 0 1 22-14', stroke: 'rgba(255,255,255,.75)', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }),
        // cachetes
        s('ellipse', { class: 'moni-cachete', cx: 39, cy: 73, rx: 6, ry: 3.6 }),
        s('ellipse', { class: 'moni-cachete', cx: 81, cy: 73, rx: 6, ry: 3.6 }),
        // cejas (solo cuando se preocupa o presta atención)
        s('g', { class: 'moni-cejas' },
          s('path', { d: 'M41 45l11 3', stroke: '#5a3d0c', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
          s('path', { d: 'M79 45l-11 3', stroke: '#5a3d0c', 'stroke-width': 2.6, 'stroke-linecap': 'round' })),
        s('g', { class: 'moni-cejas-atento' },
          s('path', { d: 'M41 46l11-1', stroke: '#5a3d0c', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
          s('path', { d: 'M79 46l-11-1', stroke: '#5a3d0c', 'stroke-width': 2.6, 'stroke-linecap': 'round' })),
        s('path', { class: 'moni-triste', d: 'M53 80q7-5 14 0', stroke: '#5a3d0c', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }),
        // ojos
        s('g', { class: 'moni-ojos' },
          s('ellipse', { cx: 47, cy: 60, rx: 9, ry: 11, fill: '#fff' }),
          s('ellipse', { cx: 73, cy: 60, rx: 9, ry: 11, fill: '#fff' }),
          s('g', { class: 'moni-pupilas' },
            s('circle', { cx: 48, cy: 61, r: 5.6, fill: '#1c2a21' }),
            s('circle', { cx: 74, cy: 61, r: 5.6, fill: '#1c2a21' }),
            s('circle', { cx: 50, cy: 58.5, r: 2, fill: '#fff' }),
            s('circle', { cx: 76, cy: 58.5, r: 2, fill: '#fff' }))),
        // ojitos de festejo ^ ^
        s('g', { class: 'moni-ojos-felices' },
          s('path', { d: 'M39 63q8-10 16 0', stroke: '#1c2a21', 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' }),
          s('path', { d: 'M65 63q8-10 16 0', stroke: '#1c2a21', 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' })),
        // boca
        s('path', { class: 'moni-sonrisa', d: 'M52 77q8 7 16 0', stroke: '#5a3d0c', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }),
        s('g', { class: 'moni-boca' },
          s('ellipse', { cx: 60, cy: 79, rx: 6.5, ry: 5, fill: '#6b2a1a' }),
          s('ellipse', { cx: 60, cy: 81.5, rx: 4, ry: 2.2, fill: '#ff8a7a' })))),
    s('g', { class: 'moni-chispas' },
      ...[[14, 20], [104, 16], [8, 70], [112, 64], [60, 2]].map(([x, y], i) =>
        s('path', { d: `M${x} ${y - 5}v10M${x - 5} ${y}h10`, class: `chispa-${i}` }))));
}

export function preferenciaVoz() {
  try { return localStorage.getItem(CLAVE_VOZ) !== 'no'; } catch { return true; }
}
export function elegirVoz(si) {
  try { localStorage.setItem(CLAVE_VOZ, si ? 'si' : 'no'); } catch { /* sin espacio */ }
}

function vozEspañol() {
  const voces = window.speechSynthesis?.getVoices?.() ?? [];
  return voces.find((v) => v.lang === 'es-AR')
    ?? voces.find((v) => /^es-(US|MX|419)/.test(v.lang))
    ?? voces.find((v) => v.lang?.startsWith('es'));
}

// Monta a Moni en `lugar`. obtenerFrases() devuelve [{texto, animo}] con los datos de ese momento.
export function crearMoni(lugar, obtenerFrases) {
  const raiz = document.createElement('div');
  raiz.className = 'moni-fila';
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'moni feliz';
  boton.setAttribute('aria-label', 'Moni, tocalo para que te cuente algo');
  boton.append(dibujo());
  const globo = document.createElement('p');
  globo.className = 'moni-globo';
  globo.setAttribute('aria-live', 'polite');
  raiz.append(boton, globo);
  lugar.prepend(raiz);

  let indice = 0;
  let escribiendo = null;
  let siguiente = null;

  function animo(a) {
    boton.classList.remove('feliz', 'atento', 'preocupado', 'festejo');
    boton.classList.add(a ?? 'feliz');
  }
  function reanimar(clase) {
    boton.classList.remove(clase);
    void boton.getBoundingClientRect();
    boton.classList.add(clase);
  }

  function escribir(texto) {
    clearInterval(escribiendo);
    globo.textContent = '';
    reanimar('globo-nuevo');
    globo.classList.remove('globo-nuevo');
    void globo.getBoundingClientRect();
    globo.classList.add('globo-nuevo');
    if (document.body.classList.contains('calmo')) { globo.textContent = texto; return; }
    boton.classList.add('hablando');
    let i = 0;
    escribiendo = setInterval(() => {
      i += 1;
      globo.textContent = texto.slice(0, i);
      if (i >= texto.length) {
        clearInterval(escribiendo);
        if (!window.speechSynthesis?.speaking) boton.classList.remove('hablando');
      }
    }, 28);
  }

  function hablar(texto) {
    if (!preferenciaVoz() || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(paraVoz(texto));
      const v = vozEspañol();
      if (v) u.voice = v;
      u.lang = v?.lang ?? 'es-AR';
      u.pitch = 1.55;
      u.rate = 1.08;
      u.onstart = () => boton.classList.add('hablando');
      u.onend = () => boton.classList.remove('hablando');
      speechSynthesis.speak(u);
    } catch { /* sin voz, igual queda el globo */ }
  }

  // Dice algo. conVoz solo cuando viene de un toque (el iPhone no deja hablar solo).
  function decir({ texto, animo: a }, { conVoz = false } = {}) {
    clearTimeout(siguiente);
    animo(a);
    escribir(texto);
    if (a === 'festejo') reanimar('salta');
    if (conVoz) hablar(texto);
  }

  boton.addEventListener('click', () => {
    const lista = obtenerFrases();
    indice = (indice + 1) % lista.length;
    reanimar('salta');
    decir(lista[indice], { conVoz: true });
  });

  // Parpadeo, mirar a los costados y saludar con la mano, cada tanto.
  const pupilas = boton.querySelector('.moni-pupilas');
  function parpadear() {
    reanimar('parpadea');
    setTimeout(parpadear, 2500 + Math.random() * 3500);
  }
  function mirar() {
    const x = (Math.random() - 0.5) * 7;
    const y = (Math.random() - 0.5) * 4;
    pupilas.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    setTimeout(mirar, 1800 + Math.random() * 3200);
  }
  function saludarMano() {
    reanimar('saluda');
    setTimeout(saludarMano, 9000 + Math.random() * 7000);
  }
  setTimeout(parpadear, 1200);
  setTimeout(mirar, 2000);
  setTimeout(saludarMano, 600);

  // Los ojos siguen tu dedo cuando tocás la pantalla.
  window.addEventListener('pointerdown', (e) => {
    const r = boton.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1;
    pupilas.style.transform = `translate(${((dx / d) * 3.5).toFixed(1)}px, ${((dy / d) * 2.5).toFixed(1)}px)`;
  });

  return {
    // Al abrir: saluda y después cuenta lo más importante.
    presentarse() {
      const lista = obtenerFrases();
      indice = 0;
      decir(lista[0]);
      reanimar('saluda');
      if (lista[1]) siguiente = setTimeout(() => { indice = 1; decir(lista[1]); }, 3800);
    },
    // Reacciona a algo que acabás de hacer (viene de un toque, así que puede hablar).
    reaccionar(texto, a = 'feliz') {
      reanimar('salta');
      decir({ texto, animo: a }, { conVoz: true });
    },
  };
}
