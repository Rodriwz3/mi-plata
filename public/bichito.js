// Coin: la monedita de la app (diseño hecho con ChatGPT). Te saluda y te cuenta cómo va tu plata.
// Tiene 4 poses por modelo y se mueve: respira, se balancea, salta, rebota cuando habla y cambia de pose.
import { paraVoz } from './charla.js';
import { sonar } from './sonidos.js';

const CLAVE_VOZ = 'mi-plata-voz';
const CLAVE_MODELO = 'mi-plata-coin';
export const MODELOS = [
  ['clasico', 'Clásico'],
  ['sombrero', 'Sombrero de paja'],
  ['gorrita', 'Gorrita'],
  ['facha', 'Facha'],
];
const POSES = ['saluda', 'salta', 'piensa', 'preocupado', 'baila', 'duerme', 'pulgar', 'corre'];
const POSE_DE = { feliz: 'saluda', festejo: 'salta', atento: 'piensa', preocupado: 'preocupado', bien: 'pulgar' };
export const urlPose = (modelo, pose) => `./coin/${modelo}-${pose}.webp`;

// Voz: 'personaje' (soniditos tipo videojuego mientras escribe), 'real' (voz del celu) o 'no'.
export function preferenciaVoz() {
  try {
    const v = localStorage.getItem(CLAVE_VOZ);
    return v === 'real' || v === 'no' ? v : 'personaje'; // la voz vieja ('si') pasa a personaje
  } catch { return 'personaje'; }
}
export function elegirVoz(modo) {
  try { localStorage.setItem(CLAVE_VOZ, modo); } catch { /* sin espacio */ }
}
export function modeloElegido() {
  try {
    const m = localStorage.getItem(CLAVE_MODELO);
    return MODELOS.some(([id]) => id === m) ? m : 'clasico';
  } catch { return 'clasico'; }
}

// La mejor voz en español que tenga el celu: primero las "mejoradas" o "premium", y argentina si hay.
function vozEspañol() {
  const voces = (window.speechSynthesis?.getVoices?.() ?? []).filter((v) => v.lang?.toLowerCase().startsWith('es'));
  const puntos = (v) => (/premium|enhanced|mejorad|natural|neural/i.test(v.name) ? 100 : 0)
    + (/es-AR/i.test(v.lang) ? 30 : /es-(US|MX|419)/i.test(v.lang) ? 15 : 0)
    + (/google/i.test(v.name) ? 10 : 0) + (v.localService ? 2 : 0);
  return voces.sort((a, b) => puntos(b) - puntos(a))[0];
}

// Monta a Coin en `lugar`. obtenerFrases() devuelve [{texto, animo}] con los datos de ese momento.
export function crearCoin(lugar, obtenerFrases) {
  const raiz = document.createElement('div');
  raiz.className = 'coin-fila';
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'coin';
  boton.setAttribute('aria-label', 'Coin, tocalo para que te cuente algo');
  const sombra = document.createElement('span');
  sombra.className = 'coin-sombra';
  const saltador = document.createElement('span');
  saltador.className = 'coin-saltador';
  const img = document.createElement('img');
  img.className = 'coin-img';
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  saltador.append(img);
  boton.append(sombra, saltador);
  const globo = document.createElement('p');
  globo.className = 'coin-globo';
  globo.setAttribute('aria-live', 'polite');
  raiz.append(boton, globo);
  lugar.prepend(raiz);

  let modelo = modeloElegido();
  let poseBase = 'saluda';
  let indice = 0;
  let escribiendo = null;
  let siguiente = null;
  let vuelta = null;

  function precargar() {
    for (const p of POSES) { const i = new Image(); i.src = urlPose(modelo, p); }
  }
  function reanimar(nodo, clase) {
    nodo.classList.remove(clase);
    void nodo.getBoundingClientRect();
    nodo.classList.add(clase);
  }
  function mostrarPose(pose) {
    const url = urlPose(modelo, pose);
    if (img.getAttribute('src') !== url) {
      img.src = url;
      reanimar(saltador, 'cambia');
      sonar.pop();
    }
  }
  // Una pose por un rato y después vuelve a la de base.
  function poseMomentanea(pose, ms) {
    clearTimeout(vuelta);
    mostrarPose(pose);
    vuelta = setTimeout(() => mostrarPose(poseBase), ms);
  }

  function escribir(texto) {
    clearInterval(escribiendo);
    globo.textContent = '';
    reanimar(globo, 'globo-nuevo');
    if (document.body.classList.contains('calmo')) { globo.textContent = texto; return; }
    boton.classList.add('hablando');
    const conCharla = preferenciaVoz() === 'personaje';
    let i = 0;
    escribiendo = setInterval(() => {
      i += 1;
      globo.textContent = texto.slice(0, i);
      if (conCharla && i % 2 === 0) sonar.charla(texto[i - 1]);
      if (i >= texto.length) {
        clearInterval(escribiendo);
        if (!window.speechSynthesis?.speaking) boton.classList.remove('hablando');
      }
    }, 28);
  }

  function hablar(texto) {
    if (preferenciaVoz() !== 'real' || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(paraVoz(texto));
      const v = vozEspañol();
      if (v) u.voice = v;
      u.lang = v?.lang ?? 'es-AR';
      u.pitch = 1.05; // natural: la voz aguda sonaba a robot
      u.rate = 1.02;
      u.onstart = () => boton.classList.add('hablando');
      u.onend = () => boton.classList.remove('hablando');
      speechSynthesis.speak(u);
    } catch { /* sin voz, igual queda el globo */ }
  }

  // Dice algo. conVoz solo cuando viene de un toque (el iPhone no deja hablar solo).
  function decir({ texto, animo }, { conVoz = false } = {}) {
    clearTimeout(siguiente);
    clearTimeout(vuelta);
    poseBase = POSE_DE[animo] ?? 'saluda';
    mostrarPose(poseBase);
    if (animo === 'festejo') {
      reanimar(boton, 'salta');
      sonar.festejo();
      vuelta = setTimeout(() => { poseBase = 'saluda'; mostrarPose('saluda'); }, 2200);
    }
    escribir(texto);
    if (conVoz) hablar(texto);
  }

  boton.addEventListener('click', () => {
    despertar();
    const lista = obtenerFrases();
    indice = (indice + 1) % lista.length;
    reanimar(boton, 'salta');
    sonar.boing();
    decir(lista[indice], { conVoz: true });
  });

  // Vida propia: cada tanto hace algo distinto, sin repetir el anterior.
  let dormido = false;
  let ultimoToque = Date.now();
  const TRAVESURAS = [
    () => poseMomentanea('piensa', 2400),
    () => { poseMomentanea('salta', 900); reanimar(boton, 'salta'); sonar.boing(); },
    () => reanimar(boton, 'menea'),
    () => { poseMomentanea('baila', 2600); reanimar(boton, 'baila'); sonar.baile(); },
    () => { poseMomentanea('corre', 2200); reanimar(boton, 'corre'); sonar.corre(); },
    () => { poseMomentanea('pulgar', 1800); reanimar(boton, 'guino'); },
    () => { poseMomentanea('salta', 1100); reanimar(boton, 'vuelta'); sonar.vuelta(); },
  ];
  let ultima = -1;
  function travesura() {
    const libre = !document.body.classList.contains('calmo') && !boton.classList.contains('hablando') && poseBase === 'saluda' && !dormido;
    if (libre) {
      if (Date.now() - ultimoToque > 45000) {
        // Si no le das bola un rato, se queda dormido hasta que lo toques.
        dormido = true;
        clearTimeout(vuelta);
        mostrarPose('duerme');
        boton.classList.add('durmiendo');
        sonar.ronquido();
      } else {
        let i;
        do { i = Math.floor(Math.random() * TRAVESURAS.length); } while (i === ultima);
        ultima = i;
        TRAVESURAS[i]();
      }
    }
    setTimeout(travesura, 4000 + Math.random() * 4000);
  }
  function despertar() {
    ultimoToque = Date.now();
    if (dormido) { dormido = false; boton.classList.remove('durmiendo'); }
  }
  setTimeout(travesura, 6000);

  precargar();
  mostrarPose('saluda');

  return {
    presentarse() {
      despertar();
      const lista = obtenerFrases();
      indice = 0;
      decir(lista[0]);
      reanimar(boton, 'menea');
      if (lista[1]) siguiente = setTimeout(() => { indice = 1; decir(lista[1]); }, 3800);
    },
    reaccionar(texto, animo = 'feliz') {
      despertar();
      reanimar(boton, 'salta');
      decir({ texto, animo }, { conVoz: true });
    },
    cambiarModelo(nuevo) {
      modelo = nuevo;
      try { localStorage.setItem(CLAVE_MODELO, nuevo); } catch { /* sin espacio */ }
      precargar();
      despertar();
      clearTimeout(vuelta);
      mostrarPose('salta');
      reanimar(boton, 'salta');
      vuelta = setTimeout(() => mostrarPose(poseBase), 900);
    },
  };
}
