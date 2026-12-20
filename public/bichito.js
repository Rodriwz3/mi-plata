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

function grad(tipo, id, attrs, paradas) {
  return s(tipo, { id, ...attrs }, ...paradas.map(([o, c]) => s('stop', { offset: o, 'stop-color': c })));
}

// Monedita en 3D: canto con estrías, borde en relieve, campo con puntitos y brillo metálico.
function dibujo() {
  const trazo = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  return s('svg', { viewBox: '0 0 124 132', class: 'moni-svg', 'aria-hidden': 'true' },
    s('defs', {},
      grad('linearGradient', 'm-canto', { x1: 0, y1: 0, x2: 1, y2: 0 }, [['0', '#7a5512'], ['.55', '#b8862a'], ['1', '#6b480c']]),
      grad('linearGradient', 'm-aro', { x1: '.2', y1: 0, x2: '.8', y2: 1 }, [['0', '#fff3c4'], ['.35', '#f0c656'], ['.7', '#b88422'], ['1', '#8a5f14']]),
      grad('radialGradient', 'm-campo', { cx: '.36', cy: '.3', r: '.8' }, [['0', '#fff8dc'], ['.35', '#f6d878'], ['.75', '#d9a53a'], ['1', '#b9861f']]),
      grad('linearGradient', 'm-bisel', { x1: '.8', y1: 1, x2: '.2', y2: 0 }, [['0', '#fff1bd'], ['1', '#8a6115']]),
      grad('linearGradient', 'm-brazo', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#e0aa3c'], ['1', '#9a6b17']]),
      grad('radialGradient', 'm-ojo', { cx: '.45', cy: '.35', r: '.7' }, [['0', '#ffffff'], ['.75', '#f4f6f4'], ['1', '#d5dcd8']]),
      grad('radialGradient', 'm-pupila', { cx: '.4', cy: '.35', r: '.7' }, [['0', '#4a3516'], ['.6', '#22180a'], ['1', '#0d0904']]),
      grad('linearGradient', 'm-zapa', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#3fbf78'], ['1', '#1d7a47']]),
      grad('linearGradient', 'm-reflejo', { x1: 0, y1: 0, x2: 1, y2: 0 }, [['0', 'rgba(255,255,255,0)'], ['.5', 'rgba(255,255,255,.75)'], ['1', 'rgba(255,255,255,0)']]),
      s('clipPath', { id: 'm-cara' }, s('circle', { cx: 58, cy: 58, r: 38 }))),

    // sombra en el piso, pegada a los pies
    s('ellipse', { class: 'moni-sombra', cx: 60, cy: 124, rx: 30, ry: 5 }),
    s('ellipse', { class: 'moni-sombra-contacto', cx: 60, cy: 123.5, rx: 19, ry: 2.6 }),

    s('g', { class: 'moni-saltador' },
      // piernitas y zapatillas
      s('g', { class: 'moni-piernas' },
        s('path', { d: 'M49 94v20M69 94v20', stroke: '#8f6214', 'stroke-width': 5.5, ...trazo }),
        s('path', { d: 'M48 95v17M68 95v17', stroke: '#d29d33', 'stroke-width': 2, ...trazo }),
        s('path', { d: 'M40 121c0-5 4-8 9-8s8 3 8 8z', fill: 'url(#m-zapa)' }),
        s('path', { d: 'M61 121c0-5 4-8 9-8s9 3 9 8z', fill: 'url(#m-zapa)' }),
        s('path', { d: 'M39 121h19M60 121h20', stroke: '#f4f7f2', 'stroke-width': 2.6, ...trazo }),
        s('path', { d: 'M45 115.5l4 2M66 115.5l4 2', stroke: 'rgba(255,255,255,.7)', 'stroke-width': 1.3, ...trazo })),

      s('g', { class: 'moni-cuerpo' },
        // brotecito (la plata que crece)
        s('g', { class: 'moni-brote' },
          s('path', { d: 'M60 21c0-6 1-10 3-14', stroke: '#2f8a52', 'stroke-width': 3, ...trazo }),
          s('path', { d: 'M62 10c-9-1-14-7-13-12 7 0 13 5 13 12z', fill: '#4fc37f' }),
          s('path', { d: 'M62.5 9.5c-6-2-9-5-10-9', stroke: '#2f8a52', 'stroke-width': 0.8, ...trazo }),
          s('path', { d: 'M63 8c6-6 13-6 17-3-3 6-10 8-17 3z', fill: '#38a865' })),
        // brazo de atrás (izquierdo)
        s('g', { class: 'moni-brazo izq' },
          s('path', { d: 'M23 63c-8 2-12 9-11 16', stroke: 'url(#m-brazo)', 'stroke-width': 6, ...trazo }),
          s('circle', { cx: 12.5, cy: 80, r: 4.6, fill: '#fff6dd', stroke: '#d7b46a', 'stroke-width': 1 })),
        // el canto (grosor de la moneda) con estrías
        s('circle', { cx: 64, cy: 59, r: 38, fill: 'url(#m-canto)' }),
        s('circle', { cx: 61, cy: 58.5, r: 38, fill: 'none', stroke: 'rgba(60,38,4,.5)', 'stroke-width': 6, 'stroke-dasharray': '1.1 1.5' }),
        // la cara: aro en relieve + campo
        s('circle', { cx: 58, cy: 58, r: 38, fill: 'url(#m-aro)' }),
        s('circle', { cx: 58, cy: 58, r: 32.5, fill: 'url(#m-campo)' }),
        s('circle', { cx: 58, cy: 58, r: 32.5, fill: 'none', stroke: 'url(#m-bisel)', 'stroke-width': 1.6 }),
        s('circle', { cx: 58, cy: 58, r: 29, fill: 'none', stroke: 'rgba(150,100,15,.55)', 'stroke-width': 1.8, 'stroke-dasharray': '0.1 3.6', 'stroke-linecap': 'round' }),
        s('path', { d: 'M31 41a34 34 0 0 1 22-15', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 3, ...trazo }),
        // brillo que recorre la moneda
        s('g', { 'clip-path': 'url(#m-cara)' },
          s('rect', { class: 'moni-reflejo', x: -10, y: 10, width: 22, height: 100, fill: 'url(#m-reflejo)', transform: 'rotate(25 58 58)' })),
        // cachetes
        s('ellipse', { class: 'moni-cachete', cx: 37, cy: 70, rx: 6, ry: 3.6 }),
        s('ellipse', { class: 'moni-cachete', cx: 79, cy: 70, rx: 6, ry: 3.6 }),
        // cejas
        s('g', { class: 'moni-cejas' },
          s('path', { d: 'M39 42l11 3', stroke: '#5a3d0c', 'stroke-width': 2.6, ...trazo }),
          s('path', { d: 'M77 42l-11 3', stroke: '#5a3d0c', 'stroke-width': 2.6, ...trazo })),
        s('g', { class: 'moni-cejas-atento' },
          s('path', { d: 'M39 43l11-1', stroke: '#5a3d0c', 'stroke-width': 2.6, ...trazo }),
          s('path', { d: 'M77 43l-11-1', stroke: '#5a3d0c', 'stroke-width': 2.6, ...trazo })),
        // ojos
        s('g', { class: 'moni-ojos' },
          s('ellipse', { cx: 46, cy: 57, rx: 9, ry: 11, fill: 'url(#m-ojo)', stroke: 'rgba(120,80,10,.35)', 'stroke-width': 0.8 }),
          s('ellipse', { cx: 70, cy: 57, rx: 9, ry: 11, fill: 'url(#m-ojo)', stroke: 'rgba(120,80,10,.35)', 'stroke-width': 0.8 }),
          s('g', { class: 'moni-pupilas' },
            s('circle', { cx: 47, cy: 58.5, r: 6, fill: 'url(#m-pupila)' }),
            s('circle', { cx: 71, cy: 58.5, r: 6, fill: 'url(#m-pupila)' }),
            s('circle', { cx: 49.3, cy: 55.8, r: 2.2, fill: '#fff' }),
            s('circle', { cx: 73.3, cy: 55.8, r: 2.2, fill: '#fff' }),
            s('circle', { cx: 45.3, cy: 61, r: 0.9, fill: 'rgba(255,255,255,.8)' }),
            s('circle', { cx: 69.3, cy: 61, r: 0.9, fill: 'rgba(255,255,255,.8)' }))),
        s('g', { class: 'moni-ojos-felices' },
          s('path', { d: 'M38 60q8-10 16 0', stroke: '#22180a', 'stroke-width': 3.4, ...trazo }),
          s('path', { d: 'M62 60q8-10 16 0', stroke: '#22180a', 'stroke-width': 3.4, ...trazo })),
        // boca
        s('path', { class: 'moni-sonrisa', d: 'M50 74q8 7 16 0', stroke: '#5a3d0c', 'stroke-width': 3, ...trazo }),
        s('path', { class: 'moni-triste', d: 'M51 77q7-5 14 0', stroke: '#5a3d0c', 'stroke-width': 3, ...trazo }),
        s('g', { class: 'moni-boca' },
          s('ellipse', { cx: 58, cy: 76, rx: 6.5, ry: 5, fill: '#5e2416' }),
          s('ellipse', { cx: 58, cy: 78.5, rx: 4, ry: 2.2, fill: '#ff8a7a' })),
        // brazo de adelante (derecho, el que saluda)
        s('g', { class: 'moni-brazo der' },
          s('path', { d: 'M100 63c8 2 12 9 11 16', stroke: 'url(#m-brazo)', 'stroke-width': 6, ...trazo }),
          s('circle', { cx: 111.5, cy: 80, r: 4.6, fill: '#fff6dd', stroke: '#d7b46a', 'stroke-width': 1 })))),

    s('g', { class: 'moni-chispas' },
      ...[[12, 20], [110, 14], [6, 66], [118, 60], [60, 2]].map(([x, y], i) =>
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
