// Mi Plata — la interfaz. Los datos se guardan solo en este celular (localStorage).
// Seguridad: todo texto que escribe el usuario se pone con textContent, nunca con innerHTML (evita XSS).

import {
  estadoInicial, nuevoMovimiento, leerMonto, saldos, totales, variacion, validarCopia,
  nuevoPago, apartado, libre, pagar, diasHasta, pendiente, ajustarA, aRevisar, resumenMes, editarMovimiento, montoEditable, deshacerPago, puedeDeshacerPago, plataPorMes,
  MONEDAS, EXTRANJERAS, SIMBOLO,
} from './dinero.js';
import { obtenerCotizaciones } from './cotizacion.js';
const NOMBRE_DOLAR = { oficial: 'oficial', blue: 'blue', mayorista: 'mayorista del Banco Central' };
const CLAVE_DOLAR = 'mi-plata-dolar';
function preferenciaDolar() { try { return localStorage.getItem(CLAVE_DOLAR) ?? 'oficial'; } catch { return 'oficial'; } }
import { tile, svgIcono } from './iconos.js';
import { frases } from './charla.js';
import { sonar, despertarAudio, preferenciaSonido, elegirSonido } from './sonidos.js';
import { crearCoin, preferenciaVoz, elegirVoz, MODELOS, urlPose, modeloElegido } from './bichito.js';

const CLAVE = 'mi-plata-datos';
const CLAVE_COT = 'mi-plata-cot';
const NOMBRE_MONEDA = { ARS: 'Pesos', USD: 'Dólares', EUR: 'Euros' };
const SUGERENCIAS = {
  gasto: ['Comida', 'Súper', 'Transporte', 'Salida', 'Peluquería', 'Ropa', 'Servicios'],
  ingreso: ['Sueldo', 'Pago', 'Venta', 'Regalo'],
  movimiento: ['Compré dólares', 'Saqué del cajero', 'Ahorro'],
};

// ---------- Utilidades ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === false || valor == null) continue;
    if (clave === 'class') nodo.className = valor;
    else if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? '' : valor);
  }
  for (const h of hijos.flat()) if (h != null && h !== false) nodo.append(h);
  return nodo;
}

const svg = (etiqueta, atributos = {}) => {
  const nodo = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [k, v] of Object.entries(atributos)) nodo.setAttribute(k, v);
  return nodo;
};

const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
function fmt(n, moneda = 'ARS', { signo = false } = {}) {
  if (n == null || !Number.isFinite(n)) return '—';
  const s = n < 0 ? '−' : signo && n > 0 ? '+' : '';
  return `${s}${SIMBOLO[moneda]}\u00a0${nf.format(Math.abs(n))}`; // espacio que no corta la línea
}
// Animaciones: 'si' (siempre), 'no' (nunca) o lo que diga el celular (Reducir movimiento).
const CLAVE_ANIM = 'mi-plata-animaciones';
function preferenciaAnim() { try { return localStorage.getItem(CLAVE_ANIM); } catch { return null; } }
function reducido() {
  const p = preferenciaAnim();
  if (p === 'no') return true;
  if (p === 'celu') return matchMedia('(prefers-reduced-motion: reduce)').matches;
  return false; // por defecto: con movimiento (lo pidió Rodri)
}
function aplicarAnim() { document.body.classList.toggle('calmo', reducido()); }

function fechaLarga(iso, opciones = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', opciones);
}
function hoyISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

let temporizadorAviso;
function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => a.classList.remove('visible'), 2600);
}

// Vuelve a disparar una animación CSS aunque la clase ya estuviera puesta.
function reanimar(nodo, clase) {
  if (!nodo || reducido()) return;
  nodo.classList.remove(clase);
  void nodo.offsetWidth;
  nodo.classList.add(clase);
  nodo.addEventListener('animationend', () => nodo.classList.remove(clase), { once: true });
}

// Qué se acaba de tocar, para que esa parte "se mueva" en el próximo dibujo.
const resaltar = { cuentas: new Map(), mov: null, pago: null };
function limpiarResaltado() { resaltar.cuentas.clear(); resaltar.mov = null; resaltar.pago = null; }

function sacudir(nodo) {
  nodo.classList.remove('sacudir');
  void nodo.offsetWidth;
  nodo.classList.add('sacudir');
  navigator.vibrate?.(60);
  sonar.error();
}

// Número que "cuenta" hasta el valor nuevo.
function animarNumero(nodo, valor, formato) {
  const anterior = nodo._valor ?? 0;
  nodo._valor = valor;
  if (valor == null || reducido() || anterior === valor) { nodo.textContent = formato(valor); return; }
  reanimar(nodo, 'late');
  const inicio = performance.now();
  const duracion = 700;
  cancelAnimationFrame(nodo._anim);
  const paso = (t) => {
    const k = Math.min(1, (t - inicio) / duracion);
    const suave = 1 - (1 - k) ** 3;
    nodo.textContent = formato(k === 1 ? valor : Math.round(anterior + (valor - anterior) * suave));
    if (k < 1) nodo._anim = requestAnimationFrame(paso);
  };
  nodo._anim = requestAnimationFrame(paso);
}

// ---------- Datos ----------
// Nunca se tira lo guardado: si algo no se entiende, se guarda aparte una copia de rescate
// y se arranca con todo lo que sí está bien.
function cargar() {
  let crudo = null;
  try { crudo = localStorage.getItem(CLAVE); } catch { return estadoInicial(); }
  if (!crudo) return estadoInicial();
  let obj = null;
  try { obj = JSON.parse(crudo); } catch { /* roto */ }
  const ok = obj && validarCopia(obj);
  if (ok) return ok;
  try { localStorage.setItem(`${CLAVE}-rescate`, crudo); } catch { /* sin espacio */ }
  const reparado = obj && validarCopia(obj, { reparar: true });
  if (reparado) { reparado.configurado = true; setTimeout(() => avisar('Arreglé un dato roto. Tu plata sigue acá.'), 1500); return reparado; }
  return estadoInicial();
}
let estado = cargar();
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch { avisar('No se pudo guardar: el celular no tiene espacio'); }
}

let cot = (() => { try { return JSON.parse(localStorage.getItem(CLAVE_COT)); } catch { return null; } })();
const cotSimple = () => (cot?.USD || cot?.EUR ? { USD: cot.USD, EUR: cot.EUR } : null);

async function actualizarCotizacion(manual = false) {
  if (manual) $('#cot-actualizar').disabled = true;
  try {
    cot = await obtenerCotizaciones({ guardado: cot, dolar: preferenciaDolar() });
    try { localStorage.setItem(CLAVE_COT, JSON.stringify(cot)); } catch { /* no hay espacio: se usa en memoria */ }
    render();
    if (manual) avisar(cot.offline ? 'Sin conexión: uso la última cotización guardada' : 'Cotización actualizada');
  } finally {
    if (manual) $('#cot-actualizar').disabled = false;
  }
}

const cuenta = (id) => estado.cuentas.find((c) => c.id === id);
const nombreCuenta = (id) => cuenta(id)?.nombre ?? 'Cuenta borrada';

// ---------- Render ----------
function render() {
  renderArriba();
  renderInicio();
  renderCaja();
  renderHistorial();
  renderAjustes();
}

function renderArriba() {
  $('#fecha-hoy').textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const caja = $('#cotizaciones');
  if (!cot?.USD && !cot?.dolares) { caja.replaceChildren(el('span', { class: 'cot-cargando' }, cot ? 'Sin cotización' : 'Buscando dólar…')); return; }
  const elegido = cot.casa ?? 'oficial';
  const pastilla = (clave, rotulo, serie) => {
    if (!serie?.hoy) return null;
    const pct = serie.ayer ? ((serie.hoy - serie.ayer) / serie.ayer) * 100 : 0;
    const activa = clave === elegido;
    return el('button', {
      type: 'button', class: `pastilla${activa ? ' activa' : ''}`, 'data-dolar': clave,
      'aria-label': `${rotulo}: ${fmt(serie.hoy)}${activa ? ', es el que uso para calcular' : ''}`,
    },
    el('span', { class: 'pastilla-rotulo' }, rotulo),
    el('span', { class: 'pastilla-valor' }, fmt(serie.hoy)),
    pct ? el('span', { class: `pastilla-var ${pct > 0 ? 'sube' : 'baja'}` }, `${pct > 0 ? '▲' : '▼'}${nf.format(Math.abs(pct).toFixed(1))}%`) : null);
  };
  caja.replaceChildren(...[
    pastilla('oficial', 'Dólar oficial', cot.dolares?.oficial ?? (elegido === 'oficial' ? cot.USD : null)),
    pastilla('blue', 'Dólar blue', cot.dolares?.blue),
    elegido === 'mayorista' ? pastilla('mayorista', 'Mayorista', cot.USD) : null,
    pastilla('euro', 'Euro', cot.EUR),
  ].filter(Boolean));
}

// Partes en otras monedas: "US$ 100 · € 20"
function extras(bolsa) {
  return EXTRANJERAS.filter((m) => bolsa[m]).map((m) => fmt(bolsa[m], m)).join('  ·  ');
}

function renderInicio() {
  const t = totales(estado, cotSimple());
  const s = saldos(estado);

  const hayPagos = estado.pagos.length > 0;
  const lib = libre(estado);
  const ap = apartado(estado);
  $('#disp-rotulo').textContent = hayPagos ? 'Libre para gastar' : 'Disponible para usar';
  animarNumero($('#disp-ars'), hayPagos ? lib.ARS : t.disponible.ARS, (v) => fmt(v));
  $('#disp-ars').classList.toggle('negativo', hayPagos && lib.ARS < 0);
  const extra = extras(hayPagos ? lib : t.disponible);
  $('#disp-extra').textContent = extra ? `+ ${extra}` : '';
  const lineaAp = $('#disp-apartado');
  lineaAp.hidden = !hayPagos;
  if (hayPagos) {
    lineaAp.replaceChildren(
      'Tenés ', el('b', {}, fmt(t.disponible.ARS)), ' y ', el('b', {}, [fmt(ap.ARS), extras(ap) ? ` + ${extras(ap)}` : '']), ' están apartados para pagos.',
      lib.ARS < 0 ? ` Te faltan ${fmt(-lib.ARS)} para cubrirlos.` : '');
  }
  renderPagos();
  renderRevision();
  $('#tot-fisico').textContent = fmt(t.fisico.enPesos ?? t.fisico.ARS);
  $('#tot-virtual').textContent = fmt(t.virtual.enPesos ?? t.virtual.ARS);
  const f = Math.max(0, t.fisico.enPesos ?? t.fisico.ARS);
  const v = Math.max(0, t.virtual.enPesos ?? t.virtual.ARS);
  $('#reparto-fisico').style.width = f + v ? `${(f / (f + v)) * 100}%` : '0%';

  const lista = $('#lista-cuentas');
  lista.replaceChildren(...estado.cuentas.filter((c) => c.tipo !== 'caja').map((c) => {
    const b = s[c.id];
    const montos = MONEDAS.filter((m) => b[m] || m === 'ARS').map((m, i) => el('span', { class: `${i ? 'chico' : ''} ${b[m] < 0 ? 'negativo' : ''}` }, fmt(b[m], m)));
    return el('li', {},
      el('button', { class: `cuenta ${resaltar.cuentas.has(c.id) ? `flash-${resaltar.cuentas.get(c.id)}` : ''}`, type: 'button', onclick: () => corregirSaldo(c.id), 'aria-label': `${c.nombre}: corregir saldo` },
        tile(c.icono, c.color),
        el('span', {}, el('span', { class: 'cuenta-nombre' }, c.nombre), el('span', { class: 'cuenta-tipo' }, c.tipo === 'fisico' ? 'En la mano' : 'Virtual')),
        el('span', { class: 'cuenta-montos' }, montos)));
  }));

  const caja = t.caja;
  const partes = [caja.ARS ? fmt(caja.ARS) : null, extras(caja) || null].filter(Boolean);
  $('#mini-monto').textContent = partes.length ? partes.join(' + ') : 'Vacía';
  const prog = progresoMeta(t);
  $('#mini-meta').textContent = prog == null ? '' : `${Math.floor(prog * 100)}%`;
  $('#mini-anillo').style.strokeDashoffset = String(100.5 * (1 - (prog ?? 0)));

  animarNumero($('#todo-pesos'), t.todo.enPesos ?? t.todo.ARS, (x) => fmt(x));
  const ext = extras(t.todo);
  $('#todo-detalle').textContent = !ext ? 'Todo en pesos'
    : t.todo.enPesos == null ? `Son ${fmt(t.todo.ARS)} + ${ext} (falta la cotización para sumarlos)`
      : `Son ${fmt(t.todo.ARS)} + ${ext}, con el dólar ${NOMBRE_DOLAR[cot?.casa ?? 'oficial']}`;
}

function textoCuando(p) {
  const d = diasHasta(p.fecha);
  if (!pendiente(p)) return [`Pagado ✓ · el próximo es el ${fechaLarga(p.fecha, { day: 'numeric', month: 'long' })}`, 'pagado'];
  const rep = p.cuotas != null ? (p.cuotas === 1 ? ' · última cuota' : ` · faltan ${p.cuotas} cuotas`) : p.mensual ? ' · todos los meses' : '';
  if (d == null) return [rep ? rep.slice(3).replace(/^./, (c) => c.toUpperCase()) : 'Sin fecha', ''];
  if (d < 0) return [`Venció hace ${-d} ${d === -1 ? 'día' : 'días'}${rep}`, 'vencido'];
  if (d === 0) return [`Hoy${rep}`, 'urgente'];
  if (d === 1) return [`Mañana${rep}`, 'urgente'];
  if (d <= 7) return [`En ${d} días${rep}`, 'urgente'];
  return [`${fechaLarga(p.fecha, { day: 'numeric', month: 'long' })}${rep}`, ''];
}

function renderPagos() {
  const lista = $('#lista-pagos');
  if (!estado.pagos.length) {
    lista.replaceChildren(el('li', { class: 'pagos-vacio' }, 'Anotá lo que tenés que pagar (gimnasio, inglés…) y la app te separa esa plata.'));
    return;
  }
  const orden = [...estado.pagos].sort((a, b) => (pendiente(b) - pendiente(a)) || (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'));
  lista.replaceChildren(...orden.map((p) => {
    const [cuando, clase] = textoCuando(p);
    return el('li', { class: `pago ${p.id === resaltar.pago ? 'recien' : ''}` },
      el('button', { type: 'button', class: 'pago-info', onclick: () => abrirPago(p), 'aria-label': `Editar ${p.nombre}` },
        el('span', { class: 'pago-nombre' }, p.nombre),
        el('span', { class: `pago-cuando ${clase}` }, cuando)),
      el('span', { class: `pago-monto ${clase === 'pagado' ? 'pago-hecho' : ''}` }, fmt(p.monto, p.moneda)),
      clase === 'pagado' ? el('span', { class: 'pagar-listo', 'aria-hidden': 'true' }, svgIcono('check'))
        : el('button', { type: 'button', class: 'pagar', onclick: () => pagarPago(p) }, 'Pagar'));
  }));
}

// Cuánto de la meta está cubierto (0 a 1), pasando todo a la moneda de la meta.
function progresoMeta(t) {
  if (!estado.meta) return null;
  const { monto, moneda } = estado.meta;
  let tengo;
  if (moneda === 'ARS') tengo = t.caja.enPesos ?? t.caja.ARS;
  else {
    const valor = cot?.[moneda]?.hoy;
    tengo = valor && t.caja.enPesos != null ? t.caja.enPesos / valor : t.caja[moneda];
  }
  return Math.max(0, Math.min(1, tengo / monto));
}

function renderCaja() {
  const c = cotSimple();
  const t = totales(estado, c);
  const caja = t.caja;
  const prog = progresoMeta(t);

  $('#dial-progreso').style.strokeDashoffset = String(640.9 * (1 - (prog ?? 0)));
  $('#dial-porcentaje').textContent = prog == null ? 'Sin meta' : `${Math.floor(prog * 100)}%`;
  $('#dial-porcentaje').classList.toggle('sin-meta', prog == null);
  $('#dial-meta').textContent = prog == null ? 'Tocá para elegir una' : `de ${fmt(estado.meta.monto, estado.meta.moneda)}`;
  animarNumero($('#caja-total'), caja.enPesos ?? caja.ARS, (v) => fmt(v));

  const filas = MONEDAS.filter((m) => caja[m] || m === 'ARS').map((m) => el('li', {},
    el('span', {}, NOMBRE_MONEDA[m]),
    el('span', { class: 'valor' }, fmt(caja[m], m),
      m !== 'ARS' && c?.[m]?.hoy ? el('span', { class: 'equiv' }, `hoy son ${fmt(caja[m] * c[m].hoy)}`) : null)));
  $('#caja-separado').replaceChildren(...filas);

  const v = variacion(estado, c);
  const tieneDivisas = EXTRANJERAS.some((m) => caja[m] > 0);
  const caja2 = $('#caja-variacion');
  caja2.replaceChildren();
  if (tieneDivisas && v.vsAyer != null) {
    const dato = (titulo, n) => el('div', { class: 'dato' },
      el('p', {}, titulo),
      el('strong', { class: n > 0 ? 'sube' : n < 0 ? 'baja' : '' }, `${n > 0 ? '▲ ' : n < 0 ? '▼ ' : ''}${fmt(n, 'ARS', { signo: true })}`));
    caja2.append(
      dato('Hoy vs. el día anterior', v.vsAyer),
      dato(v.desdeCompra >= 0 ? 'Ganás desde que los guardaste' : 'Perdés desde que los guardaste', v.desdeCompra),
    );
  }

  renderGrafico();
}

function renderGrafico() {
  const fig = $('#grafico');
  const h = cot?.USD?.historia ?? [];
  if (h.length < 2) { fig.hidden = true; return; }
  fig.hidden = false;
  $('#grafico-titulo').textContent = `Dólar ${NOMBRE_DOLAR[cot.casa ?? 'oficial']}, últimos días`;
  const valores = h.map((x) => x.valor);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min || 1;
  const puntos = h.map((x, i) => [(i / (h.length - 1)) * 300, 72 - ((x.valor - min) / rango) * 64]);
  const linea = puntos.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
  const g = $('#grafico-svg');
  g.replaceChildren(
    svg('polygon', { class: 'area-graf', points: `0,80 ${linea} 300,80` }),
    svg('polyline', { class: 'linea-graf', points: linea }),
  );
  const corta = (iso) => fechaLarga(iso, { day: 'numeric', month: 'numeric' });
  $('#grafico-pie').replaceChildren(
    el('span', {}, `${corta(h[0].fecha)}: ${fmt(h[0].valor)}`),
    el('span', {}, `${corta(h.at(-1).fecha)}: ${fmt(h.at(-1).valor)}`),
  );
}

const ICONO_MOV = { gasto: ['gasto', 'coral'], ingreso: ['ingreso', 'verde'], movimiento: ['movimiento', 'celeste'], ajuste: ['ajuste', 'gris'] };
const NOMBRE_MOV = { gasto: 'Gasto', ingreso: 'Ingreso', movimiento: 'Movimiento', ajuste: 'Saldo inicial' };

// ---------- Resumen del mes (arriba del historial) ----------
const mesDe = (iso) => iso.slice(0, 7);
let mesVista = null; // 'AAAA-MM'; null = el mes actual
function moverMes(iso, delta) {
  const [a, m] = iso.split('-').map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function renderResumenMes() {
  const caja = $('#resumen-mes');
  const actual = mesDe(hoyISO());
  const primero = estado.movimientos.filter((m) => m.tipo === 'gasto' || m.tipo === 'ingreso')
    .reduce((min, m) => (mesDe(m.fecha) < min ? mesDe(m.fecha) : min), actual);
  caja.hidden = !estado.movimientos.some((m) => m.tipo === 'gasto' || m.tipo === 'ingreso');
  if (caja.hidden) return;
  if (!mesVista || mesVista > actual || mesVista < primero) mesVista = actual;
  const r = resumenMes(estado, mesVista);
  const nombre = new Date(`${mesVista}-15T12:00:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  $('#mes-nombre').textContent = mesVista === actual ? `Este mes · ${nombre.split(' ')[0]}` : nombre;
  $('#mes-antes').disabled = mesVista <= primero;
  $('#mes-despues').disabled = mesVista >= actual;
  const juntar = (bolsa) => MONEDAS.filter((m) => bolsa[m]).map((m) => fmt(bolsa[m], m)).join(' + ') || fmt(0);
  $('#mes-gastado').textContent = juntar(r.gastado);
  $('#mes-entro').textContent = juntar(r.entro);
  const max = r.categorias[0]?.total ?? 0;
  $('#mes-rubros').replaceChildren(...(r.categorias.length
    ? r.categorias.map((c) => {
      const barra = el('span', { class: 'rubro-barra' }, el('i', {}));
      barra.firstChild.style.width = `${Math.max(4, (c.total / max) * 100)}%`;
      return el('li', {},
        el('span', { class: 'rubro-nombre' }, c.nombre, c.veces > 1 ? el('small', {}, ` ×${c.veces}`) : null),
        el('span', { class: 'rubro-monto' }, fmt(c.total)),
        barra);
    })
    : [el('li', { class: 'ayuda' }, 'Este mes no anotaste gastos en pesos.')]));
}
$('#mes-antes').addEventListener('click', () => { mesVista = moverMes(mesVista, -1); renderResumenMes(); });
$('#mes-despues').addEventListener('click', () => { mesVista = moverMes(mesVista, 1); renderResumenMes(); });

// ---------- Gráfico: tu plata mes a mes ----------
// Un punto por mes (el total al cierre, en pesos). Se suma un punto nuevo solo cada mes.
const nombreMes = (mes, opciones = { month: 'long' }) => new Date(`${mes}-15T12:00:00`).toLocaleDateString('es-AR', opciones);
function renderGraficoPlata() {
  const caja = $('#grafico-plata');
  const datos = plataPorMes(estado, cotSimple()).filter((d) => d.total != null);
  caja.hidden = !datos.length;
  if (!datos.length) return;
  const g = $('#graf');
  const W = 320, H = 150, IZQ = 14, DER = 14, ARRIBA = 18, ABAJO = 26;
  const valores = datos.map((d) => d.total);
  let min = Math.min(...valores), max = Math.max(...valores);
  if (min === max) { min -= Math.abs(min) * 0.2 || 1; max += Math.abs(max) * 0.2 || 1; }
  const pad = (max - min) * 0.12;
  min -= pad; max += pad;
  const x = (i) => (datos.length === 1 ? W / 2 : IZQ + (i * (W - IZQ - DER)) / (datos.length - 1));
  const y = (v) => ARRIBA + ((max - v) / (max - min)) * (H - ARRIBA - ABAJO);
  const base = H - ABAJO;
  const puntos = datos.map((d, i) => [x(i), y(d.total)]);
  const linea = puntos.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const hijos = [];
  const defs = svg('defs');
  const grad = svg('linearGradient', { id: 'graf-relleno', x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svg('stop', { offset: '0', class: 'graf-stop-a' }), svg('stop', { offset: '1', class: 'graf-stop-b' }));
  defs.append(grad);
  hijos.push(defs, svg('line', { x1: 0, x2: W, y1: base, y2: base, class: 'graf-base' }));
  if (datos.length > 1) {
    hijos.push(svg('path', { d: `${linea} L${puntos.at(-1)[0].toFixed(1)},${base} L${puntos[0][0].toFixed(1)},${base} Z`, class: 'graf-area' }));
    hijos.push(svg('path', { d: linea, class: 'graf-linea' }));
  }
  const marcas = puntos.map(([px, py], i) => svg('circle', { cx: px, cy: py, r: i === datos.length - 1 ? 5 : 4, class: 'graf-punto' }));
  hijos.push(...marcas);
  const etiquetas = datos.map((d, i) => {
    const t = svg('text', { x: x(i), y: H - 8, class: 'graf-mes', 'text-anchor': datos.length === 1 ? 'middle' : i === 0 ? 'start' : i === datos.length - 1 ? 'end' : 'middle' });
    t.textContent = nombreMes(d.mes, { month: 'short' }).replace('.', '');
    return t;
  });
  // Con muchos meses, mostrar solo algunos nombres para que no se pisen.
  const paso = Math.ceil(datos.length / 6);
  hijos.push(...etiquetas.filter((_, i) => i % paso === 0 || i === datos.length - 1));
  const elegir = (i) => {
    marcas.forEach((m, j) => m.classList.toggle('activo', j === i));
    const d = datos[i];
    const antes = datos[i - 1];
    const dif = antes ? d.total - antes.total : null;
    const cuando = i === datos.length - 1 ? `Hoy (${nombreMes(d.mes)})` : `Fin de ${nombreMes(d.mes)}`;
    $('#graf-detalle').replaceChildren(...[
      el('span', {}, cuando), el('strong', {}, fmt(d.total)),
      dif != null ? el('small', { class: dif >= 0 ? 'sube' : 'baja' }, `${dif >= 0 ? '+' : '−'}${fmt(Math.abs(dif))} vs ${nombreMes(antes.mes)}`) : null,
    ].filter(Boolean));
  };
  // Zonas de toque anchas (más grandes que el punto).
  puntos.forEach(([px], i) => {
    const ancho = datos.length === 1 ? W : (W - IZQ - DER) / (datos.length - 1);
    const zona = svg('rect', { x: px - ancho / 2, y: 0, width: ancho, height: H, class: 'graf-zona' });
    zona.addEventListener('click', () => { elegir(i); sonar.toque(); });
    hijos.push(zona);
  });
  g.replaceChildren(...hijos);
  elegir(datos.length - 1);
  const nota = $('#graf-nota');
  nota.hidden = datos.length > 1;
  nota.textContent = `El gráfico se arma solo, mes a mes: cuando termine ${nombreMes(datos[0].mes)} aparece el segundo punto y la línea.`;
}

function renderHistorial() {
  renderGraficoPlata();
  renderResumenMes();
  const cont = $('#historial');
  const movs = [...estado.movimientos].reverse()
    .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
  if (!movs.length) {
    cont.replaceChildren(el('p', { class: 'vacio' }, 'Todavía no cargaste nada. Tocá el + para anotar tu primer gasto.'));
    return;
  }
  const dias = new Map();
  for (const m of movs) { if (!dias.has(m.fecha)) dias.set(m.fecha, []); dias.get(m.fecha).push(m); }
  const hoy = hoyISO();
  const ayerD = new Date(); ayerD.setDate(ayerD.getDate() - 1);
  const ayer = `${ayerD.getFullYear()}-${String(ayerD.getMonth() + 1).padStart(2, '0')}-${String(ayerD.getDate()).padStart(2, '0')}`;

  cont.replaceChildren(...[...dias].map(([fecha, lista]) => {
    const gastado = lista.filter((m) => m.tipo === 'gasto' && m.moneda === 'ARS').reduce((s, m) => s + m.monto, 0);
    return el('section', { class: 'dia' },
      el('p', { class: 'dia-titulo' },
        el('span', {}, fecha === hoy ? 'Hoy' : fecha === ayer ? 'Ayer' : fechaLarga(fecha)),
        gastado ? el('span', {}, `Gastaste ${fmt(gastado)}`) : null),
      lista.map(filaMovimiento));
  }));
}

function filaMovimiento(m) {
  let monto;
  let clase = '';
  let detalle = nombreCuenta(m.cuenta);
  if (m.tipo === 'gasto') { monto = fmt(-m.monto, m.moneda); clase = 'baja'; }
  else if (m.tipo === 'ingreso') { monto = fmt(m.monto, m.moneda, { signo: true }); clase = 'sube'; }
  else if (m.tipo === 'ajuste') { monto = fmt(m.monto, m.moneda, { signo: m.monto < 0 }); }
  else {
    monto = fmt(m.monto, m.moneda);
    detalle = `${nombreCuenta(m.cuenta)} → ${nombreCuenta(m.destino)}`;
  }
  const cambio = m.tipo === 'movimiento' && m.monedaDestino !== m.moneda
    ? el('span', { class: 'chico' }, `→ ${fmt(m.montoDestino, m.monedaDestino)} (a ${fmt(m.monto / m.montoDestino)})`) : null;
  return el('button', { type: 'button', class: `mov ${m.retiroCaja ? 'retiro' : ''} ${m.id === resaltar.mov ? 'nuevo' : ''}`, onclick: () => abrirMovimiento(m) },
    m.retiroCaja ? tile('candado', 'coral', 'tile-chico') : tile(...ICONO_MOV[m.tipo], 'tile-chico'),
    el('span', { class: 'mov-texto' },
      el('span', { class: 'mov-nota' }, m.nota || NOMBRE_MOV[m.tipo]),
      el('span', { class: 'mov-cuenta' }, `${detalle} · ${m.hora}`),
      m.retiroCaja ? el('span', { class: 'sello' }, 'Tocaste la caja fuerte') : null),
    el('span', { class: `mov-monto ${clase}` }, monto, cambio));
}

function renderAjustes() {
  const lista = $('#ajustes-cuentas');
  const usadas = new Set(estado.movimientos.flatMap((m) => [m.cuenta, m.destino]));
  lista.replaceChildren(...estado.cuentas.map((c) => el('li', {},
    el('span', { class: 'con-tile' }, tile(c.icono, c.color, 'tile-chico'), c.nombre),
    c.tipo === 'caja' ? el('small', { class: 'ayuda' }, 'No se toca') : el('span', { class: 'acciones-cuenta' },
      el('button', { class: 'mini', type: 'button', onclick: () => cambiarTipo(c) }, c.tipo === 'fisico' ? 'En la mano' : 'Virtual'),
      el('button', { class: 'mini', type: 'button', onclick: () => renombrar(c) }, 'Nombre'),
      el('button', { class: 'mini', type: 'button', disabled: usadas.has(c.id), title: usadas.has(c.id) ? 'No se puede borrar: tiene movimientos' : null, onclick: () => borrarCuenta(c) }, 'Borrar'),
    ))));

  const fn = $('#form-moni').elements.nombre;
  if (document.activeElement !== fn) fn.value = estado.nombre ?? '';

  const fm = $('#form-meta');
  if (document.activeElement !== fm.elements.monto) fm.elements.monto.value = estado.meta ? nf.format(estado.meta.monto) : '';
  fm.elements.moneda.value = estado.meta?.moneda ?? 'USD';

  $('#pin-estado').textContent = estado.pin
    ? 'La app pide PIN al abrirla. Es una traba para que nadie mire si agarra tu celu, no un candado de banco.'
    : 'Sin PIN: cualquiera que agarre tu celu desbloqueado puede ver tu plata.';
  $('#pin-sacar').hidden = !estado.pin;
  $('#pin-poner').textContent = estado.pin ? 'Cambiar PIN' : 'Poner PIN';

  const dias = estado.ultimaCopia ? Math.floor((Date.now() - estado.ultimaCopia) / 864e5) : null;
  $('#copia-estado').textContent = dias == null
    ? 'Todavía no guardaste ninguna copia. Si se borran los datos del navegador, perdés todo.'
    : dias === 0 ? 'Última copia: hoy.' : `Última copia: hace ${dias} ${dias === 1 ? 'día' : 'días'}.`;

  const det = $('#cot-detalle');
  if (!cot?.USD) det.textContent = 'Todavía no hay cotización. Necesitás internet la primera vez.';
  else {
    const d = cot.dolares ?? {};
    const partes = [
      d.oficial && `oficial ${fmt(d.oficial.hoy)}`,
      d.blue && `blue ${fmt(d.blue.hoy)}`,
      d.mayorista && `mayorista ${fmt(d.mayorista.hoy)}`,
      cot.EUR && `euro ${fmt(cot.EUR.hoy)}`,
    ].filter(Boolean).join(', ');
    det.textContent = `Hoy: ${partes}. Tu plata en dólares se pasa a pesos con el dólar ${NOMBRE_DOLAR[cot.casa ?? 'oficial']}. El oficial y el blue son el precio de venta (lo que pagás al comprar).${cot.offline ? ' Sin conexión: es la última guardada.' : ''}`;
  }
}

// ---------- Navegación ----------
const VISTAS = ['inicio', 'caja', 'historial', 'ajustes'];
function irA(vista, { animar = true } = {}) {
  if (!VISTAS.includes(vista)) vista = 'inicio';
  const antes = $$('.vista').find((v) => !v.hidden)?.dataset.vista;
  for (const s of $$('.vista')) s.hidden = s.dataset.vista !== vista;
  if (animar && antes !== vista) reanimar($(`#vista-${vista}`), 'entrando');
  for (const b of $$('.tabs [data-ir]')) b.classList.toggle('activa', b.dataset.ir === vista);
  if (location.hash.slice(1) !== vista) history.replaceState(null, '', `#${vista}`);
  window.scrollTo(0, 0);
  if (vista === 'caja' && animar) animarDial();
}

function animarDial() {
  if (reducido()) return;
  {
    const p = $('#dial-perilla');
    p.classList.remove('gira');
    void p.getBoundingClientRect();
    p.classList.add('gira');
    p.addEventListener('animationend', () => p.classList.remove('gira'), { once: true });
    const d = $('#dial-progreso');
    const destino = d.style.strokeDashoffset;
    d.style.transition = 'none';
    d.style.strokeDashoffset = '640.9';
    void d.getBoundingClientRect();
    d.style.transition = '';
    requestAnimationFrame(() => { d.style.strokeDashoffset = destino; });
  }
}
$$('.tabs [data-ir]').forEach((b) => b.addEventListener('click', () => irA(b.dataset.ir)));
$('#caja-mini').addEventListener('click', () => irA('caja'));
$('#dial').addEventListener('click', () => {
  if (estado.meta) return;
  irA('ajustes');
  setTimeout(() => $('#form-meta').elements.monto.focus(), 100);
});
window.addEventListener('hashchange', () => irA(location.hash.slice(1)));
$('#cotizaciones').addEventListener('click', (e) => {
  const b = e.target.closest('.pastilla');
  if (!b) return;
  if (b.dataset.dolar === 'euro') { avisar(`Euro del Banco Central: ${fmt(cot.EUR.hoy)}`); return; }
  elegirDolar(b.dataset.dolar);
});
function elegirDolar(casa) {
  try { localStorage.setItem(CLAVE_DOLAR, casa); } catch { /* sin espacio */ }
  $('#dolar-elegido').value = casa;
  const serie = cot?.dolares?.[casa];
  if (cot && serie) { cot = { ...cot, USD: serie, casa }; render(); }
  sonar.toque();
  avisar(`Ahora calculo tu plata con el dólar ${NOMBRE_DOLAR[casa]}`);
  actualizarCotizacion();
}
$('#dolar-elegido').value = preferenciaDolar();
$('#dolar-elegido').addEventListener('change', (e) => elegirDolar(e.target.value));

// Dial de la bóveda: estrías del borde, rayitas y números del 0 al 90.
(() => {
  const punto = (a, r) => [(110 + Math.sin(a) * r).toFixed(2), (110 - Math.cos(a) * r).toFixed(2)];
  const estrias = $('#estrias');
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const [x1, y1] = punto(a, 86.5);
    const [x2, y2] = punto(a, 91.5);
    estrias.append(svg('line', { x1, y1, x2, y2 }));
  }
  const marcas = $('#marcas');
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2;
    const tipo = i % 10 === 0 ? 'larga' : i % 5 === 0 ? 'media' : '';
    const [x1, y1] = punto(a, tipo === 'larga' ? 71 : tipo === 'media' ? 74 : 77);
    const [x2, y2] = punto(a, 81);
    marcas.append(svg('line', { x1, y1, x2, y2, class: tipo }));
  }
  const numeros = $('#numeros');
  for (let i = 0; i < 100; i += 10) {
    const a = (i / 100) * Math.PI * 2;
    const [x, y] = punto(a, 62);
    const t = svg('text', { x, y, transform: `rotate(${(i / 100) * 360} ${x} ${y})` });
    t.textContent = String(i);
    numeros.append(t);
  }
})();

// ---------- Modal genérico ----------
function preguntar({ titulo, texto = '', si = 'Sí', no = 'Cancelar', peligro = false, campo = null, opciones = null, elegida = null, botones = false }) {
  const modal = $('#modal');
  $('#modal-titulo').textContent = titulo;
  $('#modal-texto').textContent = texto;
  $('#modal-si').textContent = si;
  $('#modal-no').textContent = no;
  modal.classList.toggle('peligro', peligro);
  const input = $('#modal-campo');
  input.hidden = !campo;
  input.value = campo?.valor ?? '';
  input.placeholder = campo?.placeholder ?? '';
  input.inputMode = campo?.modo ?? 'text';
  const select = $('#modal-select');
  select.hidden = !opciones;
  if (opciones) select.replaceChildren(...opciones.map(([v, t]) => el('option', { value: v }, t)));
  if (opciones && elegida) select.value = elegida;
  // Botones grandes en vez de la lista: se ve clarito qué está elegido.
  const caja = $('#modal-botones');
  caja.hidden = !(opciones && botones);
  if (opciones && botones) {
    select.hidden = true;
    const pintar = () => caja.querySelectorAll('button').forEach((b) => b.classList.toggle('activo', b.dataset.v === select.value));
    caja.replaceChildren(...opciones.map(([v, t, d]) => el('button', { type: 'button', class: 'opcion-boton', 'data-v': v,
      onclick: () => { select.value = v; pintar(); sonar.toque(); } }, el('span', {}, t), d ? el('small', {}, d) : null)));
    pintar();
  }
  return new Promise((resolver) => {
    modal.returnValue = '';
    modal.showModal();
    if (campo) setTimeout(() => input.focus(), 50);
    modal.addEventListener('close', () => {
      const ok = modal.returnValue === 'si';
      resolver(!ok ? null : { valor: input.value.trim(), opcion: select.value });
    }, { once: true });
  });
}

// ---------- Hoja de carga ----------
const hoja = { tipo: 'gasto', moneda: 'ARS', cuenta: null, destino: null, monedaDestino: 'ARS', texto: '' };

function cuentaPreferida() {
  return estado.cuentas.find((c) => c.id === 'brubank')?.id ?? estado.cuentas.find((c) => c.tipo !== 'caja')?.id;
}

function abrirHoja(opciones = {}) {
  Object.assign(hoja, { tipo: 'gasto', moneda: 'ARS', cuenta: cuentaPreferida(), destino: null, monedaDestino: 'ARS', texto: '' }, opciones);
  if (hoja.tipo === 'movimiento' && !hoja.destino) hoja.destino = estado.cuentas.find((c) => c.id !== hoja.cuenta)?.id;
  $('#campo-nota').value = '';
  $('#campo-cambio').value = '';
  $('#campo-precio').value = '';
  renderHoja();
  $('#hoja').showModal();
  $('#boton-mas').classList.add('abierto');
  sonar.abrir();
}

function textoVisor(texto) {
  if (!texto) return '0';
  const [entero, dec] = texto.split(',');
  const conPuntos = (entero || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec !== undefined ? `${conPuntos},${dec}` : conPuntos;
}

function chips(contenedor, items, activo, alElegir) {
  $(contenedor).replaceChildren(...items.map(([id, texto, clase = '']) => el('button', {
    type: 'button', class: `chip ${clase} ${id === activo ? 'activo' : ''}`, 'aria-pressed': String(id === activo), onclick: () => { sonar.toque(); alElegir(id); },
  }, texto)));
  $(contenedor).querySelector('.activo')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function renderHoja() {
  const { tipo } = hoja;
  for (const b of $$('#segmentos button')) b.classList.toggle('activo', b.dataset.tipo === tipo);
  $('#visor-moneda').textContent = SIMBOLO[hoja.moneda];
  $('#visor-monto').textContent = textoVisor(hoja.texto);

  chips('#chips-moneda', MONEDAS.map((m) => [m, NOMBRE_MONEDA[m]]), hoja.moneda, (m) => { hoja.moneda = m; if (tipo !== 'movimiento') hoja.monedaDestino = m; renderHoja(); });

  $('#etiqueta-cuenta').textContent = tipo === 'gasto' ? '¿De dónde salió?' : tipo === 'ingreso' ? '¿A dónde entró?' : '¿De dónde sale?';
  const todas = estado.cuentas.map((c) => [c.id, [tile(c.icono, c.color, 'tile-mini'), c.nombre], c.tipo === 'caja' ? 'caja' : '']);
  chips('#chips-cuenta', todas, hoja.cuenta, (id) => {
    hoja.cuenta = id;
    if (hoja.destino === id) hoja.destino = estado.cuentas.find((c) => c.id !== id)?.id;
    renderHoja();
  });

  const esMov = tipo === 'movimiento';
  $('#bloque-destino').hidden = !esMov;
  if (esMov) {
    chips('#chips-destino', todas.filter(([id]) => id !== hoja.cuenta), hoja.destino, (id) => { hoja.destino = id; renderHoja(); });
    chips('#chips-moneda-destino', MONEDAS.map((m) => [m, NOMBRE_MONEDA[m]]), hoja.monedaDestino, (m) => { hoja.monedaDestino = m; renderHoja(); });
    const cambia = hoja.monedaDestino !== hoja.moneda;
    $('#bloque-cambio').hidden = !cambia;
    if (cambia) {
      $('#etiqueta-cambio').textContent = `¿Cuántos ${NOMBRE_MONEDA[hoja.monedaDestino].toLowerCase()} recibiste?`;
      actualizarPrecioImplicito();
    }
  }

  const extranjeraEnCaja = tipo === 'ingreso' && hoja.cuenta === 'caja' && hoja.moneda !== 'ARS';
  $('#bloque-precio').hidden = !extranjeraEnCaja;

  chips('#sugerencias', SUGERENCIAS[tipo].map((s) => [s, s]), null, (s) => { $('#campo-nota').value = s; });

  const sale = tipo === 'gasto' || esMov;
  const deCaja = sale && hoja.cuenta === 'caja';
  $('#hoja-guardar').textContent = deCaja ? 'Sacar de la caja' : tipo === 'gasto' ? 'Guardar gasto' : tipo === 'ingreso' ? 'Guardar ingreso' : 'Mover plata';
  $('#hoja-guardar').classList.toggle('boton-peligro', deCaja);
  $('#hoja-guardar').classList.toggle('boton-principal', !deCaja);

  const monto = leerMonto(hoja.texto);
  const aviso = $('#aviso-negativo');
  const actual = saldos(estado)[hoja.cuenta]?.[hoja.moneda] ?? 0;
  if (sale && monto && actual - monto < 0) {
    aviso.hidden = false;
    aviso.textContent = `${nombreCuenta(hoja.cuenta)} quedaría en ${fmt(actual - monto, hoja.moneda)}`;
  } else aviso.hidden = true;
}

function actualizarPrecioImplicito() {
  const monto = leerMonto(hoja.texto);
  const recibe = leerMonto($('#campo-cambio').value);
  const p = $('#precio-implicito');
  if (monto && recibe && hoja.moneda === 'ARS') p.textContent = `Pagaste ${fmt(monto / recibe)} por cada ${hoja.monedaDestino === 'USD' ? 'dólar' : 'euro'}.`;
  else if (monto && recibe && hoja.monedaDestino === 'ARS') p.textContent = `Te dieron ${fmt(recibe / monto)} por cada ${hoja.moneda === 'USD' ? 'dólar' : 'euro'}.`;
  else p.textContent = '';
}
$('#campo-cambio').addEventListener('input', actualizarPrecioImplicito);
$('#form-mov').addEventListener('submit', (e) => e.preventDefault());
$('#modal-campo').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); $('#modal').close('si'); }
});

function tecla(t) {
  if (t === '⌫') hoja.texto = hoja.texto.slice(0, -1);
  else if (t === ',' || t === '.') { if (!hoja.texto.includes(',')) hoja.texto = `${hoja.texto || '0'},`; }
  else if (/^\d$/.test(t)) {
    const [entero, dec] = hoja.texto.split(',');
    if (dec !== undefined && dec.length >= 2) return;
    if (dec === undefined && entero.replace(/^0+/, '').length >= 12) return;
    hoja.texto = hoja.texto === '0' ? t : hoja.texto + t;
  }
  renderHoja();
  reanimar($('#visor-monto'), 'pop');
  sonar.tecla();
}
$$('#teclado button').forEach((b) => b.addEventListener('click', () => tecla(b.textContent)));
$$('#segmentos button').forEach((b) => b.addEventListener('click', () => {
  hoja.tipo = b.dataset.tipo;
  sonar.toque();
  if (hoja.tipo === 'movimiento') {
    hoja.destino = estado.cuentas.find((c) => c.id !== hoja.cuenta)?.id;
    hoja.monedaDestino = hoja.moneda;
  }
  renderHoja();
}));
$('#hoja-cancelar').addEventListener('click', () => { sonar.cerrar(); $('#hoja').close(); });
$('#hoja').addEventListener('close', () => $('#boton-mas').classList.remove('abierto'));
$('#boton-mas').addEventListener('click', () => abrirHoja());
document.addEventListener('keydown', (e) => {
  if (!$('#hoja').open || e.target.matches('input, textarea, select')) return;
  if (/^[\d,.]$/.test(e.key)) tecla(e.key);
  else if (e.key === 'Backspace') tecla('⌫');
  else if (e.key === 'Enter') { e.preventDefault(); guardarHoja(); }
});

async function confirmarRetiro(monto, moneda) {
  const uno = await preguntar({
    titulo: '¿Sacar plata de la caja fuerte?',
    texto: `Vas a sacar ${fmt(monto, moneda)}. Esta plata era para no tocarla.`,
    si: 'Sí, la necesito', peligro: true,
  });
  if (!uno) return null;
  const dos = await preguntar({
    titulo: '¿Para qué la sacás?',
    texto: 'Queda anotado en el historial, marcado en rojo.',
    si: 'Sacar igual', peligro: true,
    campo: { placeholder: 'Ej: emergencia médica' },
  });
  if (!dos) return null;
  if (!dos.valor) { avisar('Escribí el motivo para poder sacarla'); return null; }
  return dos.valor;
}

async function guardarHoja() {
  if (!$('#hoja').open) return; // evita guardar dos veces con un doble toque
  const monto = leerMonto(hoja.texto);
  if (!monto) { sacudir($('#visor')); return; }
  const { tipo } = hoja;
  const datos = { tipo, cuenta: hoja.cuenta, moneda: hoja.moneda, monto, nota: $('#campo-nota').value.trim() };
  if (!hoja.cuenta) { avisar('Elegí una cuenta'); return; }

  if (tipo === 'movimiento') {
    if (!hoja.destino || hoja.destino === hoja.cuenta) { avisar('Elegí a dónde va la plata'); return; }
    datos.destino = hoja.destino;
    datos.monedaDestino = hoja.monedaDestino;
    if (hoja.monedaDestino !== hoja.moneda) {
      const recibe = leerMonto($('#campo-cambio').value);
      if (!recibe) { avisar(`Poné cuántos ${NOMBRE_MONEDA[hoja.monedaDestino].toLowerCase()} recibiste`); $('#campo-cambio').focus(); return; }
      datos.montoDestino = recibe;
    }
    const monDest = hoja.monedaDestino;
    if (monDest !== 'ARS' && cot?.[monDest]?.hoy) datos.cotizacionDia = cot[monDest].hoy;
  }
  if (tipo === 'ingreso' && hoja.moneda !== 'ARS') {
    const precio = leerMonto($('#campo-precio').value);
    if (precio && hoja.cuenta === 'caja') datos.precio = precio;
    if (cot?.[hoja.moneda]?.hoy) datos.cotizacionDia = cot[hoja.moneda].hoy;
  }

  const sale = tipo === 'gasto' || tipo === 'movimiento';
  if (sale && hoja.cuenta === 'caja') {
    $('#hoja').close();
    const motivo = await confirmarRetiro(monto, hoja.moneda);
    if (!motivo) { avisar('La caja fuerte quedó intacta'); return; }
    datos.retiroCaja = true;
    datos.nota = motivo;
  }

  const nuevo = nuevoMovimiento(datos);
  estado.movimientos.push(nuevo);
  guardar();
  if ($('#hoja').open) $('#hoja').close();
  resaltar.mov = nuevo.id;
  resaltar.cuentas.set(hoja.cuenta, tipo === 'ingreso' ? 'sube' : 'baja');
  if (tipo === 'movimiento') resaltar.cuentas.set(hoja.destino, 'sube');
  render();
  limpiarResaltado();

  const queda = saldos(estado)[hoja.cuenta]?.[hoja.moneda] ?? 0;
  if (tipo === 'movimiento' && hoja.destino === 'caja') { avisar('Guardado en la caja fuerte'); irA('caja', { animar: false }); moneda('entra'); sonar.cajaEntra(); }
  else if (datos.retiroCaja) { avisar('Retiro anotado. Quedó marcado en rojo.'); irA('caja', { animar: false }); moneda('sale'); sonar.cajaSale(); }
  else if (tipo === 'gasto') {
    sonar.gasto();
    const texto = `Anotado${datos.nota ? ` ${datos.nota}` : ''}: ${fmt(monto, hoja.moneda)}. Te quedan ${fmt(queda, hoja.moneda)} en ${nombreCuenta(hoja.cuenta)}.`;
    if (enInicio()) moni.reaccionar(texto, queda < 0 ? 'preocupado' : 'bien'); else avisar(texto);
  } else if (tipo === 'ingreso') {
    sonar.ingreso();
    lluviaMonedas();
    const texto = `¡Bien! Entraron ${fmt(monto, hoja.moneda)}. Ahora tenés ${fmt(queda, hoja.moneda)} en ${nombreCuenta(hoja.cuenta)}.`;
    if (enInicio()) moni.reaccionar(texto, 'festejo'); else avisar(texto);
  }
  else { avisar('Plata movida'); sonar.ok(); }
}
$('#hoja-guardar').addEventListener('click', guardarHoja);

// Botones de la caja fuerte
$('#guardar-caja').addEventListener('click', () => abrirHoja({ tipo: 'movimiento', destino: 'caja', moneda: 'ARS', monedaDestino: 'USD' }));
$('#sacar-caja').addEventListener('click', () => {
  const s = saldos(estado).caja ?? {};
  const moneda = MONEDAS.find((m) => s[m] > 0 && m === 'USD') ?? MONEDAS.find((m) => s[m] > 0) ?? 'USD';
  abrirHoja({ tipo: 'gasto', cuenta: 'caja', moneda });
});

// ---------- Acciones sobre datos ----------
// ---------- Editar un movimiento (al tocarlo en el historial) ----------
let movEditando = null;
function abrirMovimiento(m) {
  movEditando = m;
  const f = $('#form-mov-editar');
  $('#mov-titulo').textContent = m.nota || NOMBRE_MOV[m.tipo];
  const donde = m.tipo === 'movimiento' ? `${nombreCuenta(m.cuenta)} → ${nombreCuenta(m.destino)}` : nombreCuenta(m.cuenta);
  $('#mov-detalle').textContent = `${NOMBRE_MOV[m.tipo]} · ${donde} · ${fechaLarga(m.fecha, { day: 'numeric', month: 'long' })}, ${m.hora}`;
  const editable = montoEditable(m);
  $('#mov-etiqueta-monto').hidden = !editable;
  $('#mov-aviso-monto').hidden = editable || m.tipo === 'ajuste';
  f.elements.monto.value = editable ? nf.format(m.monto) : '';
  f.elements.nota.value = m.nota ?? '';
  $('#mov-deshacer-pago').hidden = !puedeDeshacerPago(estado, m);
  sonar.abrir();
  $('#dialog-mov').showModal();
}
$('#mov-cancelar').addEventListener('click', () => { sonar.cerrar(); $('#dialog-mov').close(); });
$('#mov-deshacer-pago').addEventListener('click', async () => {
  const m = movEditando;
  $('#dialog-mov').close();
  if (!m) return;
  const r = await preguntar({
    titulo: `¿Deshacer el pago de ${m.nota || 'este gasto'}?`,
    texto: `Los ${fmt(m.monto, m.moneda)} vuelven a ${nombreCuenta(m.cuenta)} y el pago queda otra vez en "Por pagar", como antes.`,
    si: 'Deshacer',
  });
  if (!r || !deshacerPago(estado, m.id)) return;
  guardar();
  resaltar.cuentas.set(m.cuenta, 'sube');
  render();
  limpiarResaltado();
  sonar.ok();
  avisar('Pago deshecho: la plata volvió');
});
$('#mov-borrar').addEventListener('click', () => { $('#dialog-mov').close(); if (movEditando) borrarMovimiento(movEditando); });
$('#form-mov-editar').addEventListener('submit', (e) => {
  e.preventDefault();
  const m = movEditando;
  if (!m || !$('#dialog-mov').open) return;
  const f = e.target;
  let monto = null;
  if (montoEditable(m)) {
    monto = leerMonto(f.elements.monto.value);
    if (!monto) { sacudir(f.elements.monto); avisar('Poné un monto mayor a cero'); return; }
  }
  editarMovimiento(estado, m.id, { monto, nota: f.elements.nota.value });
  guardar();
  $('#dialog-mov').close();
  render();
  sonar.ok();
  avisar('Movimiento corregido');
});

async function borrarMovimiento(m) {
  const r = await preguntar({
    titulo: '¿Borrar este movimiento?',
    texto: `${m.nota || NOMBRE_MOV[m.tipo]} — ${fmt(m.monto, m.moneda)}\nLos saldos se recalculan solos.`,
    si: 'Borrar', peligro: true,
  });
  if (!r) return;
  estado.movimientos = estado.movimientos.filter((x) => x.id !== m.id);
  guardar();
  render();
  sonar.borrar();
  avisar('Movimiento borrado');
}

async function corregirSaldo(id) {
  const s = saldos(estado)[id];
  const r = await preguntar({
    titulo: `¿Cuánto hay en ${nombreCuenta(id)}?`,
    texto: 'Poné el saldo real y la app anota la diferencia.',
    si: 'Corregir',
    opciones: MONEDAS.map((m) => [m, `${NOMBRE_MONEDA[m]} (ahora ${fmt(s[m], m)})`]),
    campo: { placeholder: 'Saldo real', modo: 'decimal' },
  });
  if (!r) return;
  const real = r.valor.trim() === '0' ? 0 : leerMonto(r.valor);
  if (real == null) { avisar('Ese monto no se entiende'); return; }
  const dif = Math.round((real - s[r.opcion]) * 100) / 100;
  if (!dif) { avisar('Ya estaba bien'); return; }
  estado.movimientos.push(nuevoMovimiento({ tipo: 'ajuste', cuenta: id, moneda: r.opcion, monto: dif, nota: 'Corrección de saldo' }));
  guardar();
  render();
  sonar.ok();
  avisar(`${nombreCuenta(id)}: ${fmt(real, r.opcion)}`);
}

function cambiarTipo(c) {
  c.tipo = c.tipo === 'fisico' ? 'virtual' : 'fisico';
  guardar();
  render();
}

async function renombrar(c) {
  const r = await preguntar({ titulo: 'Nuevo nombre', si: 'Guardar', campo: { valor: c.nombre } });
  if (!r?.valor) return;
  c.nombre = r.valor.slice(0, 30);
  guardar();
  render();
}

async function borrarCuenta(c) {
  const r = await preguntar({ titulo: `¿Borrar ${c.nombre}?`, si: 'Borrar', peligro: true });
  if (!r) return;
  estado.cuentas = estado.cuentas.filter((x) => x.id !== c.id);
  guardar();
  render();
}

function crearCuenta(nombre, tipo) {
  const id = `${nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20) || 'cuenta'}-${Date.now().toString(36)}`;
  const usados = new Set(estado.cuentas.map((c) => c.color));
  const color = ['coral', 'rosa', 'gris', 'celeste', 'violeta', 'verde'].find((x) => !usados.has(x)) ?? 'gris';
  estado.cuentas.splice(estado.cuentas.length - 1, 0, { id, nombre: nombre.slice(0, 30), tipo, icono: tipo === 'fisico' ? 'monedas' : 'banco', color });
  return id;
}

$('#agregar-cuenta').addEventListener('click', async () => {
  const r = await preguntar({
    titulo: 'Nueva cuenta', si: 'Agregar',
    campo: { placeholder: 'Ej: Ualá, Naranja X, alcancía' },
    opciones: [['virtual', 'Virtual (app o banco)'], ['fisico', 'En la mano (efectivo)']],
  });
  if (!r?.valor) return;
  crearCuenta(r.valor, r.opcion);
  guardar();
  render();
  avisar('Cuenta agregada');
});

$('#form-meta').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.currentTarget.elements;
  const monto = leerMonto(f.monto.value);
  if (!f.monto.value.trim()) {
    estado.meta = null;
    guardar(); f.monto.blur(); render();
    avisar('Caja fuerte sin meta');
    return;
  }
  if (!monto) { avisar('Ese monto no se entiende'); return; }
  estado.meta = { monto, moneda: f.moneda.value };
  guardar();
  f.monto.blur();
  render();
  sonar.ok();
  avisar(`Meta: ${fmt(monto, f.moneda.value)}`);
});

$('#cot-actualizar').addEventListener('click', () => actualizarCotizacion(true));

$('#borrar-todo').addEventListener('click', async () => {
  const r = await preguntar({ titulo: '¿Borrar todo?', texto: 'Se borran todas las cuentas y movimientos de este celular. No se puede deshacer.', si: 'Borrar todo', peligro: true });
  if (!r) return;
  estado = estadoInicial();
  guardar();
  render();
  mostrarInicio();
});

// ---------- Revisar saldos ----------
function renderRevision() {
  const est = $('#revision-estado');
  const boton = $('#revisar');
  const r = estado.ultimaRevision;
  const dias = r ? Math.floor((Date.now() - r) / 864e5) : null;
  est.textContent = dias == null ? 'Nunca revisaste los saldos' : dias === 0 ? 'Saldos revisados hoy ✓' : `Revisados hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
  boton.classList.toggle('atencion', estado.movimientos.length > 0 && (dias == null || dias >= 7));
}

const rev = { lista: [], i: 0, cambios: 0 };

function abrirRevision() {
  rev.lista = aRevisar(estado);
  if (!rev.lista.length) { avisar('No hay cuentas para revisar'); return; }
  rev.i = 0;
  rev.cambios = 0;
  mostrarPasoRevision();
  $('#dialog-revisar').showModal();
}

function mostrarPasoRevision() {
  const { lista, i } = rev;
  const item = lista[i];
  $('#rev-paso').textContent = `${i + 1} de ${lista.length}`;
  $('#rev-barra').style.width = `${(i / lista.length) * 100}%`;
  const c = cuenta(item.cuenta);
  $('#rev-titulo').replaceChildren(tile(c?.icono ?? 'monedas', c?.color ?? 'gris', 'tile-chico'), ` ¿${c?.nombre ?? 'Esta cuenta'} sigue en`);
  $('#rev-monto').textContent = `${fmt(item.saldo, item.moneda)}?`;
  $('#rev-real').value = '';
  reanimar($('#rev-monto'), 'pop');
}

function siguienteRevision() {
  rev.i += 1;
  if (rev.i < rev.lista.length) { mostrarPasoRevision(); return; }
  terminarRevision(true);
}

function terminarRevision(completa) {
  if (completa) estado.ultimaRevision = Date.now();
  guardar();
  $('#dialog-revisar').close();
  render();
  limpiarResaltado();
  if (completa) sonar.ok();
  if (completa) avisar(rev.cambios ? `Listo: corregiste ${rev.cambios} ${rev.cambios === 1 ? 'saldo' : 'saldos'}` : 'Todo al día ✓');
}

$('#revisar').addEventListener('click', abrirRevision);
$('#rev-si').addEventListener('click', siguienteRevision);
$('#rev-salir').addEventListener('click', () => terminarRevision(false));
$('#rev-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const texto = $('#rev-real').value.trim();
  const real = /^0+([.,]0*)?$/.test(texto) ? 0 : leerMonto(texto);
  if (real == null) { sacudir($('#rev-real')); avisar('Escribí el saldo real, por ejemplo 72.500'); return; }
  const item = rev.lista[rev.i];
  const m = ajustarA(estado, item.cuenta, item.moneda, real);
  if (m) { rev.cambios += 1; resaltar.cuentas.set(item.cuenta, m.monto > 0 ? 'sube' : 'baja'); }
  siguienteRevision();
});

// ---------- Pagos que se vienen ----------
let pagoEditando = null;
const PAGOS_RAPIDOS = ['Tarjeta', 'Gimnasio', 'Inglés', 'Alquiler', 'Celular', 'Internet', 'Netflix', 'Spotify', 'YouTube', 'iCloud'];

function abrirPago(p = null) {
  pagoEditando = p;
  const f = $('#form-pago');
  f.reset();
  $('#pago-titulo').textContent = p ? 'Editar pago' : 'Nuevo pago';
  $('#pago-borrar').hidden = !p;
  if (p) {
    f.elements.nombre.value = p.nombre;
    f.elements.monto.value = nf.format(p.monto);
    f.elements.moneda.value = p.moneda;
    f.elements.fecha.value = p.fecha ?? '';
    f.elements.mensual.checked = p.mensual;
    f.elements.cuotas.value = p.cuotas ?? '';
  }
  chips('#pagos-rapidos', PAGOS_RAPIDOS.map((n) => [n, n]), null, (n) => {
    f.elements.nombre.value = n;
    if (n !== 'Otro') f.elements.mensual.checked = true;
    (f.elements.monto.value ? f.elements.fecha : f.elements.monto).focus();
  });
  $('#dialog-pago').showModal();
}

$('#agregar-pago').addEventListener('click', () => abrirPago());
$('#pago-cancelar').addEventListener('click', () => $('#dialog-pago').close());
$('#form-pago').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.currentTarget.elements;
  const monto = leerMonto(f.monto.value);
  if (!f.nombre.value.trim()) { avisar('Poné qué tenés que pagar'); f.nombre.focus(); return; }
  if (!monto) { avisar('Poné cuánto es'); f.monto.focus(); return; }
  const cuotasTexto = f.cuotas.value.trim();
  const cuotas = cuotasTexto ? Number(cuotasTexto) : null;
  if (cuotasTexto && !(Number.isInteger(cuotas) && cuotas > 0 && cuotas <= 240)) { avisar('Las cuotas tienen que ser un número entero'); f.cuotas.focus(); return; }
  const datos = { nombre: f.nombre.value, monto, moneda: f.moneda.value, fecha: f.fecha.value || null, mensual: f.mensual.checked, cuotas };
  if (pagoEditando) Object.assign(pagoEditando, nuevoPago({ ...datos, id: pagoEditando.id, pagado: pagoEditando.pagado }));
  else estado.pagos.push(nuevoPago(datos));
  guardar();
  $('#dialog-pago').close();
  render();
  sonar.ok();
  avisar(pagoEditando ? 'Pago actualizado' : `Apartados ${fmt(monto, datos.moneda)} para ${datos.nombre.trim()}`);
});
$('#pago-borrar').addEventListener('click', async () => {
  const p = pagoEditando;
  $('#dialog-pago').close();
  const ultimo = estado.movimientos.filter((m) => m.pagoAntes?.id === p.id).at(-1);
  const r = await preguntar({
    titulo: `¿Borrar ${p.nombre}?`,
    texto: ultimo ? `Ya pagaste ${fmt(ultimo.monto, ultimo.moneda)} desde ${nombreCuenta(ultimo.cuenta)}. ¿Esa plata vuelve a la cuenta?` : 'Esa plata deja de estar apartada.',
    si: 'Borrar', peligro: true,
    opciones: ultimo ? [['devolver', 'Sí, que vuelva la plata'], ['dejar', 'No, lo pagué de verdad']] : null,
    elegida: 'devolver', botones: true,
  });
  if (!r) return;
  if (ultimo && r.opcion === 'devolver') estado.movimientos = estado.movimientos.filter((m) => m.id !== ultimo.id);
  estado.pagos = estado.pagos.filter((x) => x.id !== p.id);
  guardar();
  render();
  sonar.borrar();
  avisar('Pago borrado');
});

async function pagarPago(p) {
  const cuentas = estado.cuentas.filter((c) => c.tipo !== 'caja');
  const s = saldos(estado);
  const r = await preguntar({
    titulo: `Pagar ${p.nombre}`,
    texto: `¿Con qué pagaste? Tocá la cuenta. Si pagaste otro monto, cambialo.${p.cuotas === 1 ? '\nEs la última cuota: después desaparece de la lista.' : p.mensual ? '\nLa plata del mes que viene se vuelve a apartar 15 días antes.' : ''}`,
    si: 'Pagado',
    opciones: cuentas.map((c) => [c.id, c.nombre, fmt(s[c.id][p.moneda], p.moneda)]),
    botones: true,
    campo: { valor: nf.format(p.monto), modo: 'decimal' },
    elegida: [...cuentas].sort((a, b) => s[b.id][p.moneda] - s[a.id][p.moneda])[0]?.id,
  });
  if (!r) return;
  const monto = leerMonto(r.valor);
  if (!monto) { avisar('Ese monto no se entiende'); return; }
  const mov = pagar(estado, p.id, { cuenta: r.opcion, monto });
  guardar();
  resaltar.pago = p.id;
  resaltar.mov = mov?.id;
  resaltar.cuentas.set(r.opcion, 'baja');
  render();
  limpiarResaltado();
  sonar.pagado();
  lluviaMonedas(10);
  avisar('Pagado. Si fue sin querer, tocalo en Historial y deshacelo.');
  moni.reaccionar(`¡Pagaste ${p.nombre}! Uno menos. Te quedan ${fmt(saldos(estado)[r.opcion][p.moneda], p.moneda)} en ${nombreCuenta(r.opcion)}.`, 'festejo');
}

// ---------- Copias de seguridad ----------
const contenidoCopia = () => JSON.stringify(estado);

function marcarCopia() { estado.ultimaCopia = Date.now(); guardar(); render(); }

// En el iPhone, compartir el archivo (Guardar en Archivos, WhatsApp, mail) anda mejor que descargarlo.
async function guardarCopiaEnArchivo() {
  const nombre = `coin-copia-${hoyISO()}.json`;
  const archivo = new File([contenidoCopia()], nombre, { type: 'application/json' });
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: 'Copia de Coin' });
      marcarCopia();
      avisar('Copia guardada');
    } catch { /* cerró sin guardar */ }
    return;
  }
  $('#copia-descargar').click();
}

$('#copia-descargar').addEventListener('click', (e) => {
  if (e.isTrusted && navigator.canShare) { guardarCopiaEnArchivo(); return; }
  const url = URL.createObjectURL(new Blob([contenidoCopia()], { type: 'application/json' }));
  el('a', { href: url, download: `mi-plata-${hoyISO()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  marcarCopia();
  avisar('Copia descargada');
});

async function restaurar(texto) {
  if (texto.length > 5_000_000) { avisar('La copia es demasiado grande'); return; }
  let nuevo;
  try { nuevo = validarCopia(JSON.parse(texto)); } catch { nuevo = null; }
  if (!nuevo) { avisar('Esa copia no es de esta app o está rota. No cambié nada.'); return; }
  const r = await preguntar({ titulo: '¿Restaurar la copia?', texto: `Tiene ${nuevo.movimientos.length} movimientos. Reemplaza lo que hay ahora.`, si: 'Restaurar', peligro: true });
  if (!r) return;
  estado = nuevo;
  guardar();
  render();
  avisar('Copia restaurada');
}

$('#copia-archivo').addEventListener('change', async (e) => {
  const archivo = e.target.files?.[0];
  e.target.value = '';
  if (archivo) restaurar(await archivo.text());
});

$('#copia-copiar').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(contenidoCopia());
    marcarCopia();
    avisar('Copia copiada. Guardala en Notas.');
  } catch { avisar('No se pudo copiar'); }
});

$('#copia-pegar').addEventListener('click', async () => {
  let texto = '';
  try { texto = await navigator.clipboard.readText(); } catch { /* Safari puede negarlo: pido que lo pegue a mano */ }
  if (!texto) {
    const r = await preguntar({ titulo: 'Pegá la copia', si: 'Restaurar', campo: { placeholder: 'Mantené apretado y Pegar' } });
    texto = r?.valor ?? '';
  }
  if (texto) restaurar(texto);
});

// ---------- Primera vez: contar la plata ----------
function mostrarInicio() {
  const form = $('#form-inicio');
  const grupos = estado.cuentas.map((c) => el('div', { class: 'grupo-inicio' },
    el('h2', { class: 'con-tile' }, tile(c.icono, c.color, 'tile-chico'), c.nombre),
    el('div', { class: 'campos' },
      el('label', {}, 'Pesos', el('input', { class: 'campo', name: `${c.id}|ARS`, inputmode: 'decimal', autocomplete: 'off' })),
      el('label', {}, 'Dólares', el('input', { class: 'campo', name: `${c.id}|USD`, inputmode: 'decimal', autocomplete: 'off' })),
      c.tipo === 'caja' ? el('label', {}, '¿A cuánto compraste los dólares?', el('input', { class: 'campo', name: 'precio', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Opcional' })) : null)));
  const meta = el('div', { class: 'grupo-inicio' },
    el('h2', { class: 'con-tile' }, tile('meta', 'laton', 'tile-chico'), 'Meta de la caja fuerte'),
    el('p', { class: 'ayuda' }, '¿Hasta cuánto querés juntar? Si todavía no sabés, dejalo vacío y lo ponés después en Ajustes.'),
    el('div', { class: 'campos' },
      el('label', {}, 'Monto', el('input', { class: 'campo', name: 'meta-monto', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Sin meta' })),
      el('label', {}, 'Moneda', el('select', { class: 'campo', name: 'meta-moneda' },
        MONEDAS.map((m) => el('option', { value: m, selected: m === 'USD' }, NOMBRE_MONEDA[m]))))));
  const quien = el('div', { class: 'grupo-inicio' },
    el('h2', {}, '¿Cómo te llamás?'),
    el('p', { class: 'ayuda' }, 'Para que Coin, la monedita de la app, te salude. Es opcional.'),
    el('input', { class: 'campo', name: 'nombre', autocomplete: 'given-name', maxlength: 30, 'aria-label': 'Tu nombre' }));
  form.replaceChildren(quien, ...grupos, meta,
    el('button', { class: 'boton boton-principal', type: 'submit' }, 'Listo, contar mi plata'));
  $('#pantalla-inicio').hidden = false;
}

$('#form-inicio').addEventListener('submit', (e) => {
  e.preventDefault();
  const datos = new FormData(e.currentTarget);
  const precio = leerMonto(datos.get('precio'));
  const metaMonto = leerMonto(datos.get('meta-monto'));
  estado.meta = metaMonto ? { monto: metaMonto, moneda: datos.get('meta-moneda') } : null;
  estado.nombre = String(datos.get('nombre') ?? '').trim().slice(0, 30);
  for (const [clave, valor] of datos) {
    if (clave === 'precio' || clave === 'nombre' || clave.startsWith('meta-')) continue;
    const monto = leerMonto(valor);
    if (!monto) continue;
    const [cuentaId, moneda] = clave.split('|');
    const extra = {};
    if (moneda !== 'ARS') {
      if (cuentaId === 'caja' && precio) extra.precio = precio;
      if (cot?.[moneda]?.hoy) extra.cotizacionDia = cot[moneda].hoy;
    }
    estado.movimientos.push(nuevoMovimiento({ tipo: 'ajuste', cuenta: cuentaId, moneda, monto, nota: 'Saldo inicial', ...extra }));
  }
  estado.configurado = true;
  guardar();
  $('#pantalla-inicio').hidden = true;
  render();
  moni.presentarse();
  setTimeout(async () => {
    const r = await preguntar({
      titulo: '¿Guardamos una copia ahora?',
      texto: 'Así, si algún día se borra el celu o la app, recuperás todo en un toque. Guardala en Archivos o mandátela por WhatsApp.',
      si: 'Guardar copia', no: 'Después',
    });
    if (r) guardarCopiaEnArchivo();
  }, 2500);
});

// ---------- PIN ----------
async function hashPin(pin) {
  const datos = new TextEncoder().encode(`mi-plata:${pin}`);
  const h = await crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let pinModo = null; // 'abrir' | 'nuevo' | 'repetir'
let pinTexto = '';
let pinPrimero = '';

function mostrarPin(modo) {
  pinModo = modo;
  pinTexto = '';
  $('#pin-titulo').textContent = modo === 'abrir' ? 'Poné tu PIN' : modo === 'nuevo' ? 'Elegí un PIN de 4 números' : 'Repetilo';
  $('#pin-cancelar').hidden = modo === 'abrir';
  pintarPuntos();
  $('#pantalla-pin').hidden = false;
}
function pintarPuntos() { $$('#pin-puntos i').forEach((p, i) => p.classList.toggle('lleno', i < pinTexto.length)); }

async function teclaPin(t) {
  if (t === '⌫') pinTexto = pinTexto.slice(0, -1);
  else if (/^\d$/.test(t) && pinTexto.length < 4) pinTexto += t;
  pintarPuntos();
  if (pinTexto.length < 4) return;
  const pin = pinTexto;
  if (pinModo === 'abrir') {
    if (await hashPin(pin) === estado.pin) { marcarDesbloqueo(); sonar.candado(); $('#pantalla-pin').hidden = true; pinModo = null; moni.presentarse(); }
    else { sacudir($('#pin-puntos')); pinTexto = ''; setTimeout(pintarPuntos, 300); }
  } else if (pinModo === 'nuevo') {
    pinPrimero = pin;
    mostrarPin('repetir');
  } else if (pinModo === 'repetir') {
    if (pin === pinPrimero) {
      estado.pin = await hashPin(pin);
      guardar();
      $('#pantalla-pin').hidden = true;
      pinModo = null;
      render();
      sonar.candado();
      avisar('PIN guardado');
    } else { avisar('No coinciden. Probá de nuevo.'); mostrarPin('nuevo'); }
  }
}
$$('#teclado-pin button').forEach((b) => b.addEventListener('click', () => teclaPin(b.textContent)));
document.addEventListener('keydown', (e) => {
  if ($('#pantalla-pin').hidden) return;
  if (/^\d$/.test(e.key)) teclaPin(e.key);
  else if (e.key === 'Backspace') teclaPin('⌫');
});
$('#pin-cancelar').addEventListener('click', () => { $('#pantalla-pin').hidden = true; pinModo = null; });
$('#pin-poner').addEventListener('click', () => {
  if (!crypto?.subtle) { avisar('El PIN funciona en la app publicada (https)'); return; }
  mostrarPin('nuevo');
});
$('#pin-sacar').addEventListener('click', async () => {
  const r = await preguntar({ titulo: '¿Sacar el PIN?', texto: 'La app se va a abrir sin pedir nada.', si: 'Sacar PIN', peligro: true });
  if (!r) return;
  estado.pin = null;
  guardar();
  render();
});

// Si la app estuvo en segundo plano más de un minuto, pide el PIN de nuevo.
// Recargar (tirar para actualizar) no lo pide si la desbloqueaste hace menos de 2 minutos.
const CLAVE_DESBLOQUEO = 'mi-plata-desbloqueo';
function marcarDesbloqueo() { try { sessionStorage.setItem(CLAVE_DESBLOQUEO, String(Date.now())); } catch { /* nada */ } }
function desbloqueadaHacePoco() {
  try { return Date.now() - Number(sessionStorage.getItem(CLAVE_DESBLOQUEO) ?? 0) < 2 * 60_000; } catch { return false; }
}
addEventListener('pagehide', () => { if (estado.pin && $('#pantalla-pin').hidden) marcarDesbloqueo(); });
let ocultaDesde = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ocultaDesde = Date.now(); if ($('#pantalla-pin').hidden) marcarDesbloqueo(); }
  else {
    if (estado.pin && ocultaDesde && Date.now() - ocultaDesde > 60_000) mostrarPin('abrir');
    if (!cot?.actualizado || Date.now() - cot.actualizado > 30 * 60_000) actualizarCotizacion();
  }
});

// Una moneda de latón que cae dentro de la caja fuerte (o sale, si sacaste plata).
function moneda(sentido) {
  if (reducido()) return;
  const dial = $('#dial');
  const m = el('span', { class: `moneda moneda-${sentido}`, 'aria-hidden': 'true' }, '$');
  dial.append(m);
  m.addEventListener('animationend', () => {
    m.remove();
    if (sentido === 'entra') { animarDial(); reanimar($('.puerta'), 'golpe'); }
    else reanimar($('.puerta'), 'temblor');
  }, { once: true });
}

// Monedas y signos $ que suben flotando por el fondo.
(() => {
  const caja = $('#particulas');
  for (let i = 0; i < 20; i++) {
    const moneda = i % 3 !== 0;
    const p = el('span', { class: moneda ? 'particula moneda-fondo' : 'particula signo' }, moneda ? '' : i % 2 ? '$' : '€');
    const dur = 18 + Math.random() * 16;
    p.style.setProperty('--x', `${Math.random() * 100}%`);
    p.style.setProperty('--deriva', `${(Math.random() - 0.5) * 120}px`);
    p.style.setProperty('--tam', `${10 + Math.random() * 16}px`);
    p.style.setProperty('--dur', `${dur}s`);
    p.style.setProperty('--retraso', `${-Math.random() * dur}s`);
    p.style.setProperty('--op', String(0.12 + Math.random() * 0.2));
    caja.append(p);
  }
  // Estrellitas que titilan en lugares fijos.
  for (let i = 0; i < 18; i++) {
    const e = el('span', { class: 'estrellita' });
    e.style.setProperty('--x', `${Math.random() * 100}%`);
    e.style.setProperty('--y', `${Math.random() * 100}%`);
    e.style.setProperty('--dur', `${2.5 + Math.random() * 3}s`);
    e.style.setProperty('--retraso', `${-Math.random() * 5}s`);
    e.style.setProperty('--tam', `${4 + Math.random() * 6}px`);
    caja.append(e);
  }
})();

// ---------- Coin, la monedita ----------
const enInicio = () => !$('#vista-inicio').hidden;
function frasesAhora() {
  const t = totales(estado, cotSimple());
  const hoy = new Date();
  const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  const v = variacion(estado, cot);
  const gastado = estado.movimientos.filter((m) => m.tipo === 'gasto' && m.fecha === hoyISO && m.moneda === 'ARS').reduce((a, m) => a + m.monto, 0);
  const prog = progresoMeta(t);
  return frases({
    hora: hoy.getHours(),
    nombre: estado.nombre,
    hayMovimientos: estado.movimientos.length > 0,
    pagos: estado.pagos.filter((p) => pendiente(p)).map((p) => ({ nombre: p.nombre, monto: fmt(p.monto, p.moneda), dias: diasHasta(p.fecha) })),
    vsAyer: v.vsAyer ? fmt(Math.abs(v.vsAyer)) : null,
    subio: (v.vsAyer ?? 0) > 0,
    progreso: prog,
    meta: estado.meta ? fmt(estado.meta.monto, estado.meta.moneda) : null,
    gastadoHoy: gastado ? fmt(gastado) : null,
    diasRevision: estado.ultimaRevision ? Math.floor((Date.now() - estado.ultimaRevision) / 864e5) : null,
    diasCopia: estado.ultimaCopia ? Math.floor((Date.now() - estado.ultimaCopia) / 864e5) : null,
    libreNegativo: estado.pagos.length > 0 && libre(estado).ARS < 0,
  });
}
const moni = crearCoin($('#vista-inicio'), frasesAhora);

// Elegir el modelo de Coin con miniaturas.
function pintarModelos() {
  const actual = modeloElegido();
  $('#coin-modelos').replaceChildren(...MODELOS.map(([id, nombre]) => el('button', {
    type: 'button', class: `modelo${id === actual ? ' activo' : ''}`, 'data-modelo': id, 'aria-pressed': String(id === actual),
  }, el('img', { src: urlPose(id, 'saluda'), alt: '', loading: 'lazy' }), el('span', {}, nombre))));
}
$('#coin-modelos').addEventListener('click', (e) => {
  const b = e.target.closest('.modelo');
  if (!b) return;
  moni.cambiarModelo(b.dataset.modelo);
  pintarModelos();
  avisar(`Coin ahora es: ${MODELOS.find(([id]) => id === b.dataset.modelo)[1]}`);
});
pintarModelos();

$('#form-moni').elements.nombre.value = estado.nombre ?? '';
$('#form-moni').elements.voz.value = preferenciaVoz();
$('#form-moni').addEventListener('submit', (e) => {
  e.preventDefault();
  estado.nombre = e.currentTarget.elements.nombre.value.trim().slice(0, 30);
  guardar();
  avisar(estado.nombre ? `Listo, Coin te va a decir ${estado.nombre}` : 'Listo, Coin te saluda sin nombre');
});
$('#form-moni').elements.voz.addEventListener('change', (e) => {
  elegirVoz(e.target.value);
  avisar({ real: 'Coin lee en voz alta cuando lo tocás', no: 'Coin habla solo con globitos' }[e.target.value]);
  moni.reaccionar('¡Hola! Así sueno ahora.', 'feliz');
});

// ---------- Sonidos ----------
$('#sonidos').value = preferenciaSonido() ? 'si' : 'no';
$('#sonidos').addEventListener('change', (e) => {
  elegirSonido(e.target.value === 'si');
  if (e.target.value === 'si') { despertarAudio(); sonar.ok(); avisar('Sonidos prendidos'); } else avisar('Sonidos apagados');
});
// Botones para escuchar cada sonido.
const MUESTRAS = [['ok', 'Ding'], ['ingreso', 'Entra plata'], ['gasto', 'Gasto'], ['pagado', 'Pago hecho'],
  ['cajaEntra', 'Caja fuerte'], ['cajaSale', 'Sacar de la caja'], ['festejo', 'Festejo'], ['tecla', 'Teclado'], ['error', 'Error']];
$('#probar-sonidos').replaceChildren(...MUESTRAS.map(([k, t]) => el('button', { type: 'button', class: 'chip', onclick: () => {
  despertarAudio();
  if (!preferenciaSonido()) { avisar('Primero prendé los sonidos'); return; }
  setTimeout(() => sonar[k](), 60);
} }, t)));

// El iPhone solo deja sonar después de un toque: el primero "despierta" el audio.
window.addEventListener('pointerdown', despertarAudio, { once: true, capture: true });

// Lluvia de monedas que caen por toda la pantalla (cuando entra plata o pagás algo).
function lluviaMonedas(cantidad = 16) {
  if (reducido()) return;
  const capa = el('div', { class: 'lluvia', 'aria-hidden': 'true' });
  for (let i = 0; i < cantidad; i++) {
    const m = el('i', { class: 'moneda-lluvia' });
    m.style.setProperty('--x', `${Math.random() * 100}%`);
    m.style.setProperty('--d', `${Math.random() * 0.6}s`);
    m.style.setProperty('--dur', `${1.1 + Math.random() * 0.8}s`);
    m.style.setProperty('--giro', `${(Math.random() - 0.5) * 720}deg`);
    m.style.setProperty('--tam', `${14 + Math.random() * 14}px`);
    capa.append(m);
  }
  document.body.append(capa);
  setTimeout(() => capa.remove(), 2800);
}

// El fondo se mueve un poquito con el scroll (efecto de profundidad).
{
  const fondo = $('.fondo');
  let pendienteScroll = false;
  window.addEventListener('scroll', () => {
    if (pendienteScroll || reducido()) return;
    pendienteScroll = true;
    requestAnimationFrame(() => { fondo.style.setProperty('--scroll', String(window.scrollY)); pendienteScroll = false; });
  }, { passive: true });
}

// ---------- Arranque ----------
aplicarAnim();
$('#animaciones').value = preferenciaAnim() ?? 'si';
$('#animaciones').addEventListener('change', (e) => {
  try {
    if (e.target.value === 'si') localStorage.removeItem(CLAVE_ANIM);
    else localStorage.setItem(CLAVE_ANIM, e.target.value);
  } catch { /* sin almacenamiento */ }
  aplicarAnim();
  if (!reducido()) { reanimar($('#vista-ajustes'), 'entrando'); avisar('Animaciones activadas'); }
  else avisar('Animaciones apagadas');
});
if (!reducido()) {
  document.body.classList.add('intro');
  setTimeout(() => document.body.classList.remove('intro'), 1400);
}
render();
$$('#vista-inicio > *').forEach((n, i) => n.style.setProperty('--i', i));
$$('#lista-cuentas > li').forEach((n, i) => n.style.setProperty('--i', i + 2));
irA(location.hash.slice(1), { animar: false });
if (estado.pin && !desbloqueadaHacePoco()) mostrarPin('abrir');
if (!estado.configurado && !estado.movimientos.length) mostrarInicio();
else if (!estado.pin) setTimeout(() => moni.presentarse(), 500);
actualizarCotizacion();

// Que el iPhone no borre los datos por falta de espacio o por no usarla un tiempo.
navigator.storage?.persist?.().catch(() => {});

// En el iPhone, Safari y la app del ícono guardan los datos por separado: avisar si está abierta en Safari.
(() => {
  const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalada = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  $('#banda-safari').hidden = !(esIphone && !instalada);
})();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ---------- Tirar para actualizar ----------
// El iPhone no lo trae en las apps instaladas: arriba de todo, tirás para abajo, aparece Coin y al soltar recarga.
(() => {
  const caja = $('#tirar');
  const texto = $('#tirar-texto');
  const UMBRAL = 70;
  let inicio = null;
  let tirado = 0;
  const mover = (y) => { caja.style.transform = `translate(-50%, ${y - 70}px)`; caja.style.opacity = String(Math.min(1, y / UMBRAL)); };
  document.addEventListener('touchstart', (e) => {
    const hayVentana = document.querySelector('dialog[open]') || !$('#pantalla-pin').hidden;
    inicio = window.scrollY <= 0 && !hayVentana && e.touches.length === 1 ? e.touches[0].clientY : null;
    tirado = 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (inicio == null) return;
    const dy = e.touches[0].clientY - inicio;
    if (dy <= 0 || window.scrollY > 0) { tirado = 0; mover(0); return; }
    tirado = Math.min(dy * 0.5, 110);
    caja.classList.add('tirando');
    caja.classList.toggle('listo', tirado >= UMBRAL);
    texto.textContent = tirado >= UMBRAL ? 'Soltá para actualizar' : 'Tirá para actualizar';
    mover(tirado);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (inicio == null) return;
    inicio = null;
    caja.classList.remove('tirando');
    if (tirado >= UMBRAL) {
      texto.textContent = 'Actualizando…';
      caja.classList.add('cargando');
      mover(UMBRAL);
      setTimeout(() => location.reload(), 350);
    } else mover(0);
  });
})();

// ---------- Contarle a Coin ----------
// Escribís (o dictás con el micrófono del teclado) lo que hiciste y Coin lo anota.
// La frase se entiende adentro del celular (entender.js): no se manda a ningún lado.
(() => {
  const form = $('#contar-form');
  const campo = $('#contar-texto');
  const zona = $('#contar-respuesta');
  const EJEMPLOS = ['Gasté 5 lucas en el súper', 'Agregá 100 dólares a la caja fuerte', 'Cambié 10 mil de efectivo por transferencia',
    'Tengo que pagar 30 lucas de inglés el 28', 'Cambiá el último gasto a 6000', 'Agregá la cuenta Ualá', '¿Cuánto gasté este mes?', 'Usá el dólar blue'];
  let propuestas = [];
  let ordenPendiente = null; // cambio de la app esperando el "dale"
  let sinMonto = ''; // "gasté en el súper": falta el monto
  let ultimoLote = null; // lo último que anotó Coin, para deshacerlo
  let opcionesAbiertas = null; // botones en pantalla: también se pueden contestar escribiendo

  // Se carga aparte: si un celu viejo no la soporta, el resto de la app sigue andando.
  let modulo = null;
  const cargarEntender = () => (modulo ??= import('./ordenes.js').catch(() => { modulo = null; return null; }));
  campo.addEventListener('focus', cargarEntender, { once: true });

  const limpiar = () => zona.replaceChildren();
  const crecer = () => { campo.style.height = 'auto'; campo.style.height = `${Math.min(campo.scrollHeight, 132)}px`; };
  const botonChip = (texto, alTocar) => el('button', { type: 'button', class: 'chip', onclick: alTocar }, texto);

  function contexto() {
    return { cuentas: estado.cuentas, movimientos: estado.movimientos, pagosTodos: estado.pagos, meta: estado.meta, pendiente: propuestas.length > 0, pagos: estado.pagos.filter((p) => pendiente(p)), saldos: saldos(estado), cot: cotSimple(), preferida: cuentaPreferida(), hoy: new Date() };
  }

  function mostrarEjemplos() {
    zona.replaceChildren(el('div', { class: 'contar-ejemplos' }, EJEMPLOS.map((t) => botonChip(t, () => { campo.value = t; crecer(); campo.focus(); }))));
  }

  const listaPlata = (bolsa) => MONEDAS.filter((m) => bolsa[m]).map((m) => fmt(bolsa[m], m)).join(' + ') || fmt(0);
  const sinAcentos = (t) => (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function sumar(movs) {
    const bolsa = {};
    for (const m of movs) bolsa[m.moneda] = Math.round(((bolsa[m.moneda] ?? 0) + m.monto) * 100) / 100;
    return bolsa;
  }
  function responder(r) {
    const t = totales(estado, cotSimple());
    const enRango = (tipo) => estado.movimientos.filter((m) => m.tipo === tipo && m.fecha >= r.desde && m.fecha <= r.hasta);
    const c = r.consulta;
    if (c === 'saldo') {
      return r.cuenta ? `En ${nombreCuenta(r.cuenta)} tenés ${listaPlata(saldos(estado)[r.cuenta] ?? {})}.` : `Para usar tenés ${listaPlata(t.disponible)}, y en la caja fuerte ${listaPlata(t.caja)}.`;
    }
    if (c === 'caja') return `En la caja fuerte tenés ${listaPlata(t.caja)}.`;
    if (c === 'libre') return `Sacando lo apartado para pagos, te quedan libres ${listaPlata(libre(estado))}.`;
    if (c === 'gasto') {
      const que = sinAcentos(r.que);
      const raiz = que.replace(/s$/, '');
      const movs = enRango('gasto').filter((m) => !raiz || sinAcentos(m.nota).includes(raiz));
      if (!movs.length) return `${r.texto} no gastaste nada${r.que ? ` en ${r.que}` : ''}, según lo que anotamos.`;
      return `${r.texto} gastaste ${listaPlata(sumar(movs))}${r.que ? ` en ${r.que}` : ''}, en ${movs.length} ${movs.length === 1 ? 'vez' : 'veces'}.`;
    }
    if (c === 'ingreso') return `${r.texto} te entraron ${listaPlata(sumar(enRango('ingreso')))}.`;
    if (c === 'top') {
      const grupos = {};
      for (const m of enRango('gasto')) if (m.moneda === 'ARS') { const k = m.nota || 'Sin nota'; grupos[k] = (grupos[k] ?? 0) + m.monto; }
      const orden = Object.entries(grupos).sort((x, y) => y[1] - x[1]).slice(0, 3);
      return orden.length ? `${r.texto}, lo que más te llevó: ${orden.map(([k, v]) => `${k} ${fmt(v)}`).join(', ')}.` : `${r.texto} no hay gastos anotados.`;
    }
    if (c === 'cotizacion') {
      const d = cot?.dolares ?? {};
      const partes = [d.oficial && `oficial ${fmt(d.oficial.hoy)}`, d.blue && `blue ${fmt(d.blue.hoy)}`, cot?.EUR && `euro ${fmt(cot.EUR.hoy)}`].filter(Boolean);
      return partes.length ? `Hoy: ${partes.join(', ')}.` : 'Todavía no tengo la cotización. Necesito internet la primera vez.';
    }
    if (c === 'convertir') {
      const vale = cotSimple()?.[r.desde === 'ARS' ? r.a : r.desde]?.hoy;
      if (!vale) return 'Todavía no tengo la cotización. Necesito internet la primera vez.';
      return `${fmt(r.monto, r.desde)} son ${fmt(Math.round((r.desde === 'ARS' ? r.monto / vale : r.monto * vale) * 100) / 100, r.a)}, a ${fmt(vale)}.`;
    }
    if (c === 'porPagar') {
      const lista = estado.pagos.filter((p) => pendiente(p)).sort((x, y) => (x.fecha ?? '9').localeCompare(y.fecha ?? '9'));
      return lista.length ? `Te falta pagar ${lista.slice(0, 5).map((p) => `${p.nombre} ${fmt(p.monto, p.moneda)}`).join(', ')}${lista.length > 5 ? ` y ${lista.length - 5} más` : ''}. En total, ${listaPlata(apartado(estado))}.` : 'No tenés nada por pagar. ¡Bien ahí!';
    }
    if (c === 'meta') {
      if (!estado.meta) return 'No tenés meta. Decime “meta de 1000 dólares” y la pongo.';
      const falta = estado.meta.monto * (1 - progresoMeta(t));
      return falta ? `Tu meta es ${fmt(estado.meta.monto, estado.meta.moneda)}. Te faltan ${fmt(Math.round(falta * 100) / 100, estado.meta.moneda)}.` : '¡Ya llegaste a la meta!';
    }
    if (c === 'ultimos') {
      const lista = estado.movimientos.slice(-3).reverse();
      return lista.length ? `Lo último: ${lista.map((m) => `${m.nota || NOMBRE_MOV[m.tipo]} ${fmt(m.monto, m.moneda)}`).join(', ')}.` : 'Todavía no hay nada anotado.';
    }
    mostrarEjemplos();
    return 'Anoto gastos, cobros, ahorros y cambios, corrijo o borro lo cargado, y toco los ajustes. Por ejemplo:';
  }

  // ----- Cambios de la app -----
  const nombreMov = (m) => `${m.nota || NOMBRE_MOV[m.tipo]}, ${fmt(m.monto, m.moneda)}`;
  const cuando = (iso) => fechaLarga(iso, { day: 'numeric', month: 'long' });
  // Lo que se cambia con un toque en Ajustes se hace directo; lo que toca tus datos se muestra antes.
  function hacerDirecto(o) {
    const cambiarSelect = (id, valor) => { const s = $(id); s.value = valor; s.dispatchEvent(new Event('change')); };
    if (o.tipo === 'sonidos') { cambiarSelect('#sonidos', o.v ? 'si' : 'no'); return o.v ? 'Listo, vuelven los sonidos.' : 'Listo, me quedo calladito.'; }
    if (o.tipo === 'animaciones') { cambiarSelect('#animaciones', o.v ? 'si' : 'no'); return o.v ? 'Animaciones prendidas.' : 'Animaciones apagadas.'; }
    if (o.tipo === 'voz') { elegirVoz(o.v ? 'real' : 'no'); $('#moni-voz').value = o.v ? 'real' : 'no'; return o.v ? 'Listo. Tocame y te leo en voz alta.' : 'Listo, hablo solo con globitos.'; }
    if (o.tipo === 'dolar') { elegirDolar(o.casa); return `Listo, calculo tu plata con el dólar ${NOMBRE_DOLAR[o.casa]}.`; }
    if (o.tipo === 'modelo') { moni.cambiarModelo(o.id); pintarModelos(); return '¿Qué tal me queda?'; }
    if (o.tipo === 'nombre') { estado.nombre = o.valor; guardar(); renderAjustes(); return `¡Dale, ${o.valor}!`; }
    if (o.tipo === 'ir') { irA(o.vista); return ''; }
    if (o.tipo === 'cotizacion') { actualizarCotizacion(true); return 'Buscando la cotización de hoy.'; }
    if (o.tipo === 'revisar') { abrirRevision(); return 'Vamos cuenta por cuenta.'; }
    if (o.tipo === 'ponerPin') { $('#pin-poner').click(); return 'Elegí tu PIN.'; }
    if (o.tipo === 'sacarPin') { if (!estado.pin) return 'No tenés ningún PIN puesto.'; $('#pin-sacar').click(); return 'Confirmame y lo saco.'; }
    if (o.tipo === 'borrarTodo') { $('#borrar-todo').click(); return 'Ojo, esto borra todo. Pensalo bien.'; }
    if (o.tipo === 'restaurar') { irA('ajustes'); $('#copia-estado').scrollIntoView({ block: 'center' }); return ''; }
    if (o.tipo === 'copia') {
      // El iPhone solo deja compartir archivos desde un toque.
      zona.replaceChildren(el('div', { class: 'contar-ejemplos' }, botonChip('Guardar la copia', () => { limpiar(); guardarCopiaEnArchivo(); })));
      return 'Tocá el botón y elegí dónde guardarla.';
    }
    return null;
  }
  const DIRECTAS = ['sonidos', 'animaciones', 'voz', 'dolar', 'modelo', 'nombre', 'ir', 'cotizacion', 'revisar', 'ponerPin', 'sacarPin', 'borrarTodo', 'restaurar', 'copia'];

  // Qué va a pasar, en palabras. { error } si no se puede.
  function describir(o) {
    if (o.tipo === 'crearCuenta') return { titulo: `Agregar la cuenta ${o.nombre}`, detalle: [o.fisico ? 'Plata en la mano' : 'Cuenta virtual', o.saldo ? `empieza con ${fmt(o.saldo, o.moneda)}` : ''], boton: 'Agregar' };
    if (o.tipo === 'renombrarCuenta') return { titulo: `${nombreCuenta(o.cuenta)} pasa a llamarse ${o.nombre}`, detalle: ['Los movimientos y el saldo quedan igual'], boton: 'Cambiar' };
    if (o.tipo === 'borrarCuenta') {
      if (estado.movimientos.some((m) => m.cuenta === o.cuenta || m.destino === o.cuenta)) return { error: `${nombreCuenta(o.cuenta)} tiene movimientos: si la borro, se pierde esa historia. Si querés, le cambio el nombre o la dejo en cero.` };
      if (estado.cuentas.filter((c) => c.tipo !== 'caja').length === 1) return { error: 'Es tu única cuenta. Agregá otra antes de borrarla.' };
      return { titulo: `Borrar la cuenta ${nombreCuenta(o.cuenta)}`, detalle: ['No tiene movimientos'], boton: 'Borrar', peligro: true };
    }
    if (o.tipo === 'meta') return o.meta ? { titulo: `Meta de ${fmt(o.meta.monto, o.meta.moneda)}`, detalle: ['Para la caja fuerte'], boton: 'Poner meta' } : estado.meta ? { titulo: 'Sacar la meta', detalle: [`Era de ${fmt(estado.meta.monto, estado.meta.moneda)}`], boton: 'Sacar' } : { error: 'No tenés ninguna meta puesta.' };
    if (o.tipo === 'editarPago' || o.tipo === 'borrarPago') {
      const p = estado.pagos.find((x) => x.id === o.pago);
      if (!p) return { error: 'Ese pago ya no está.' };
      if (o.tipo === 'borrarPago') return { titulo: `Borrar ${p.nombre} de Por pagar`, detalle: [`${fmt(p.monto, p.moneda)} dejan de estar apartados`, 'lo que ya pagaste queda en el historial'], boton: 'Borrar', peligro: true };
      const c = o.cambios;
      return { titulo: `Cambiar ${p.nombre}`, detalle: [
        c.nombre && `se llama ${c.nombre}`,
        c.monto && `de ${fmt(p.monto, p.moneda)} a ${fmt(c.monto, c.moneda ?? p.moneda)}`,
        c.fecha && `vence el ${cuando(c.fecha)}`,
        c.mensual != null && (c.mensual ? 'todos los meses' : 'una sola vez')], boton: 'Cambiar' };
    }
    if (o.tipo === 'borrarMovs') {
      const movs = o.movs.map((id) => estado.movimientos.find((m) => m.id === id)).filter(Boolean);
      if (!movs.length) return { error: 'Eso ya no está en el historial.' };
      return { titulo: movs.length === 1 ? 'Borrar del historial' : `Borrar ${movs.length} del historial`, detalle: [movs.map((m) => `${nombreMov(m)} (${cuando(m.fecha)})`).join('; ')], boton: 'Borrar', peligro: true };
    }
    if (o.tipo === 'editarMov') {
      const m = estado.movimientos.find((x) => x.id === o.mov);
      if (!m) return { error: 'Eso ya no está en el historial.' };
      const c = o.cambios;
      if (m.tipo === 'ajuste' && (c.monto || c.cuenta)) return { error: 'Eso es una corrección de saldo. Decime cuánto hay de verdad, por ejemplo: “tengo 50 lucas en Brubank”.' };
      if (c.monto && !montoEditable(m)) return { error: 'Ese es un cambio de moneda. Mejor borralo y contámelo de nuevo.' };
      if (c.moneda && c.moneda !== m.moneda) return { error: 'No le puedo cambiar la moneda. Mejor borralo y contámelo de nuevo.' };
      if (c.cuenta === 'caja' && m.cuenta !== 'caja' && m.tipo !== 'ingreso') return { error: 'Para sacar de la caja fuerte necesito el motivo. Borrá ese y contámelo de nuevo.' };
      if (c.cuenta && c.cuenta === m.destino) return { error: 'La plata saldría y entraría en la misma cuenta.' };
      return { titulo: `Corregir ${m.nota || NOMBRE_MOV[m.tipo]}`, detalle: [
        c.monto && `de ${fmt(m.monto, m.moneda)} a ${fmt(c.monto, m.moneda)}`,
        c.cuenta && `${m.tipo === 'ingreso' ? 'entró en' : 'salió de'} ${nombreCuenta(c.cuenta)}, no ${m.tipo === 'ingreso' ? 'en' : 'de'} ${nombreCuenta(m.cuenta)}`,
        c.fecha && `fue el ${cuando(c.fecha)}`,
        c.nota && `la nota queda “${c.nota}”`], boton: 'Corregir' };
    }
    return { error: 'Eso todavía no lo sé hacer.' };
  }
  function pedirOrden(o) {
    propuestas = [];
    if (DIRECTAS.includes(o.tipo)) {
      const dice = hacerDirecto(o);
      if (dice) moni.reaccionar(dice, 'feliz');
      return;
    }
    const d = describir(o);
    limpiar();
    if (d.error) { moni.reaccionar(d.error, 'atento'); return; }
    ordenPendiente = o;
    const detalle = d.detalle.filter(Boolean).join(', ');
    zona.replaceChildren(
      el('div', { class: `contar-lista contar-orden${d.peligro ? ' contar-caja' : ''}` }, el('strong', {}, d.titulo), detalle ? el('p', { class: 'contar-detalle' }, detalle) : null),
      el('div', { class: 'contar-botones' },
        el('button', { type: 'button', class: 'boton boton-suave', onclick: descartar }, 'Cancelar'),
        el('button', { type: 'button', class: `boton ${d.peligro ? 'boton-peligro' : 'boton-principal'}`, onclick: hacerOrden }, d.boton)));
    $('.contar-botones').scrollIntoView({ block: 'nearest', behavior: reducido() ? 'auto' : 'smooth' });
    moni.reaccionar('¿Lo hago?', 'atento');
  }
  function descartar() {
    limpiar();
    propuestas = [];
    ordenPendiente = null;
    opcionesAbiertas = null;
    moni.reaccionar('Listo, no toqué nada.', 'feliz');
  }
  function hacerOrden() {
    const o = ordenPendiente;
    ordenPendiente = null;
    if (!o) return;
    const d = describir(o); // de nuevo: algo pudo cambiar mientras tanto
    if (d.error) { limpiar(); moni.reaccionar(d.error, 'atento'); return; }
    const antes = JSON.stringify(estado);
    if (o.tipo === 'crearCuenta') {
      const id = crearCuenta(o.nombre, o.fisico ? 'fisico' : 'virtual');
      if (o.saldo) estado.movimientos.push(nuevoMovimiento({ tipo: 'ajuste', cuenta: id, moneda: o.moneda, monto: o.saldo, nota: 'Saldo inicial' }));
    } else if (o.tipo === 'renombrarCuenta') cuenta(o.cuenta).nombre = o.nombre;
    else if (o.tipo === 'borrarCuenta') estado.cuentas = estado.cuentas.filter((c) => c.id !== o.cuenta);
    else if (o.tipo === 'meta') estado.meta = o.meta;
    else if (o.tipo === 'borrarPago') estado.pagos = estado.pagos.filter((p) => p.id !== o.pago);
    else if (o.tipo === 'editarPago') {
      const p = estado.pagos.find((x) => x.id === o.pago);
      Object.assign(p, nuevoPago({ ...p, ...o.cambios }));
    } else if (o.tipo === 'borrarMovs') {
      for (const id of o.movs) {
        const m = estado.movimientos.find((x) => x.id === id);
        // Si era un pago, vuelve a "Por pagar"; si no, se borra y listo.
        if (!m || (m.pagoAntes && deshacerPago(estado, id))) continue;
        estado.movimientos = estado.movimientos.filter((x) => x.id !== id);
      }
    } else if (o.tipo === 'editarMov') {
      const m = estado.movimientos.find((x) => x.id === o.mov);
      const c = o.cambios;
      editarMovimiento(estado, o.mov, { monto: c.monto, nota: c.nota });
      if (c.fecha) m.fecha = c.fecha;
      if (c.cuenta && c.cuenta !== m.cuenta) { m.cuenta = c.cuenta; delete m.retiroCaja; }
    }
    guardar();
    render();
    if (d.peligro) sonar.borrar(); else sonar.ok();
    ultimoLote = { antes, despues: JSON.stringify(estado) };
    zona.replaceChildren(el('div', { class: 'contar-ejemplos' }, botonChip('Deshacer', deshacer)));
    moni.reaccionar('¡Hecho!', 'bien');
  }

  // ----- Tarjetas para confirmar -----
  const TITULO = { gasto: 'Gastaste', ingreso: 'Te entraron', movimiento: 'Moviste', pago: 'Pagaste', porPagar: 'Tenés que pagar', saldo: 'Tenés' };
  function titulo(a) {
    if (a.tipo !== 'movimiento') return TITULO[a.tipo];
    if (a.moneda !== a.monedaDestino && a.monedaDestino) return a.moneda === 'ARS' ? 'Compraste' : 'Vendiste';
    if (a.destino === 'caja') return 'Guardaste';
    if (a.cuenta === 'caja') return 'Sacaste de la caja';
    return 'Moviste';
  }
  function selector(a, clave, rotulo) {
    const s = el('select', { 'aria-label': rotulo, onchange: (e) => { a[clave] = e.target.value; pintar(); } },
      estado.cuentas.map((c) => el('option', { value: c.id }, c.nombre)));
    s.value = a[clave];
    return el('label', { class: 'contar-cuenta' }, el('span', { class: 'contar-rotulo' }, rotulo), s);
  }
  // No dijo con qué: lo elige con un toque. Vale para todas las que quedaron sin cuenta.
  function elegirCuenta(a) {
    const primera = propuestas.find((x) => x.supuesta) === a;
    if (!primera) return el('p', { class: 'contar-detalle' }, 'Con la misma cuenta que elijas arriba');
    return el('div', { class: 'contar-elegir' },
      el('p', {}, a.tipo === 'ingreso' ? '¿Dónde te entraron?' : a.tipo === 'movimiento' ? '¿De dónde salieron?' : '¿Con qué pagaste?'),
      el('div', { class: 'opciones-botones' }, estado.cuentas.filter((c) => c.tipo !== 'caja').map((c) => el('button', {
        type: 'button', class: 'opcion-boton', onclick: () => {
          for (const x of propuestas) if (x.supuesta) { x.cuenta = c.id; x.supuesta = false; }
          sonar.tecla();
          pintar();
        },
      }, c.nombre))),
      a.sumable && a.moneda === 'ARS' && validas().length === 1 ? el('button', { type: 'button', class: 'chip', onclick: () => {
        propuestas = [{ tipo: 'ingreso', cuenta: 'caja', moneda: a.moneda, monto: a.monto, nota: a.nota || 'Ahorro', fecha: a.fecha }];
        pintar();
      } }, 'No salió de ninguna, solo sumalo') : null);
  }
  function tarjeta(a) {
    if (a.tipo === 'duda') return el('li', { class: 'contar-tarjeta contar-duda' }, el('p', {}, `Esto no lo entendí: “${a.texto}”. Contámelo aparte.`));
    const cambio = a.tipo === 'movimiento' && a.monedaDestino && a.monedaDestino !== a.moneda;
    const grande = cambio && a.moneda === 'ARS' ? fmt(a.montoDestino, a.monedaDestino) : fmt(a.monto, a.moneda);
    const detalle = [];
    if (cambio) {
      const pesos = a.moneda === 'ARS' ? a.monto : a.montoDestino;
      const divisa = a.moneda === 'ARS' ? a.montoDestino : a.monto;
      detalle.push(`${a.moneda === 'ARS' ? 'Pagaste' : 'Te dieron'} ${fmt(pesos)}, a ${fmt(pesos / divisa)} cada uno${a.estimado ? '. Es el precio de hoy. Si fue otro, escribime “a 1600”, por ejemplo' : ''}`);
    } else if (a.nota) detalle.push(a.nota);
    if (a.fecha && a.tipo === 'porPagar') detalle.push(`para el ${fechaLarga(a.fecha, { day: 'numeric', month: 'long' })}`);
    else if (a.fecha && a.fecha !== hoyISO()) detalle.push(fechaLarga(a.fecha));
    if (a.cuotas) detalle.push(`${a.cuotas} cuotas de ${fmt(a.monto, a.moneda)}`);
    else if (a.mensual) detalle.push('todos los meses');
    const cuentas = a.tipo === 'porPagar' ? []
      : a.supuesta ? [elegirCuenta(a)]
      : a.tipo === 'movimiento' ? [selector(a, 'cuenta', 'De'), selector(a, 'destino', 'A')]
        : [selector(a, 'cuenta', a.tipo === 'ingreso' || a.tipo === 'saldo' ? 'En' : 'Con')];
    return el('li', { class: `contar-tarjeta ${a.cuenta === 'caja' && a.tipo !== 'ingreso' && a.tipo !== 'saldo' ? 'contar-caja' : ''}` },
      el('div', { class: 'contar-linea' },
        el('span', {}, titulo(a)),
        el('strong', {}, grande),
        el('button', { type: 'button', class: 'contar-sacar', 'aria-label': 'Sacar esto de la lista', onclick: () => { propuestas = propuestas.filter((x) => x !== a); if (validas().length) pintar(); else limpiar(); } }, '×')),
      detalle.length ? el('p', { class: 'contar-detalle' }, detalle.join(', ')) : null,
      a.dudosa ? el('p', { class: 'contar-detalle' }, 'No estoy seguro de esta: fijate las cuentas.') : null,
      cuentas.length ? el('div', { class: 'contar-cuentas' }, cuentas) : null);
  }
  const validas = () => propuestas.filter((a) => a.tipo !== 'duda');
  function pintar() {
    const n = validas().length;
    zona.replaceChildren(
      el('ul', { class: 'contar-lista' }, propuestas.map(tarjeta)),
      el('div', { class: 'contar-botones' },
        el('button', { type: 'button', class: 'boton boton-suave', onclick: descartar }, 'Cancelar'),
        el('button', { type: 'button', class: 'boton boton-principal', onclick: anotar }, n > 1 ? `Anotar las ${n}` : 'Anotar')));
  }
  function proponer(acciones) {
    const unica = estado.cuentas.filter((c) => c.tipo !== 'caja').length === 1;
    propuestas = acciones.map((a) => ({ ...a, supuesta: Boolean(a.supuesta) && !unica }));
    const n = validas().length;
    pintar();
    $('.contar-botones').scrollIntoView({ block: 'nearest', behavior: reducido() ? 'auto' : 'smooth' });
    if (propuestas.some((a) => a.supuesta)) { moni.reaccionar(n > 1 ? `Entendí ${n} cosas. Decime la cuenta y las anoto.` : 'Entendido. Decime la cuenta y lo anoto.', 'atento'); return; }
    moni.reaccionar(n > 1 ? `Entendí ${n} cosas. ¿Las anoto?` : '¿Lo anoto así?', 'atento');
  }

  // ----- Anotar de verdad -----
  let anotando = false;
  async function anotar() {
    if (anotando) return;
    const lista = validas();
    if (!lista.length) return;
    if (lista.some((a) => a.supuesta)) { avisar('Elegí la cuenta'); sacudir($('.contar-elegir')); return; }
    const mal = lista.find((a) => a.tipo === 'movimiento' && a.cuenta === a.destino);
    if (mal) { avisar('Elegí dos cuentas distintas'); return; }
    anotando = true;
    try {
      // La caja fuerte sigue pidiendo un motivo, como siempre.
      for (const a of lista) {
        if (a.cuenta !== 'caja' || !['gasto', 'movimiento', 'pago'].includes(a.tipo)) continue;
        const venta = a.tipo === 'movimiento' && a.monedaDestino && a.monedaDestino !== a.moneda;
        const r = await preguntar({
          titulo: '¿Sacar plata de la caja fuerte?',
          texto: `Van a salir ${fmt(a.monto, a.moneda)}. Contame para qué, así queda anotado.`,
          si: 'Sacar igual', peligro: true, campo: { placeholder: 'Ej: emergencia médica', valor: venta ? '' : a.nota },
        });
        if (!r) { moni.reaccionar('La caja fuerte quedó intacta. No anoté nada.', 'bien'); return; }
        if (!r.valor) { avisar('Escribí el motivo para poder sacarla'); return; }
        a.nota = r.valor;
        a.retiroCaja = true;
      }
      const lote = [];
      const vale = (mon) => cotSimple()?.[mon]?.hoy;
      for (const a of lista) {
        if (a.tipo === 'pago') {
          const m = pagar(estado, a.pago, { cuenta: a.cuenta, monto: a.monto, fecha: a.fecha });
          if (m) { if (a.retiroCaja) m.retiroCaja = true; lote.push({ pago: m.id }); }
        } else if (a.tipo === 'porPagar') {
          const p = nuevoPago({ nombre: a.nota, monto: a.monto, moneda: a.moneda, fecha: a.fecha, mensual: a.mensual, cuotas: a.cuotas });
          estado.pagos.push(p);
          lote.push({ porPagar: p.id });
        } else if (a.tipo === 'saldo') {
          const m = ajustarA(estado, a.cuenta, a.moneda, a.monto);
          if (m) lote.push({ mov: m.id });
        } else {
          const entra = a.tipo === 'movimiento' ? a.monedaDestino ?? a.moneda : a.moneda;
          const m = nuevoMovimiento({ ...a, monedaDestino: a.monedaDestino ?? a.moneda, montoDestino: a.montoDestino ?? a.monto, cotizacionDia: a.tipo !== 'gasto' && entra !== 'ARS' ? vale(entra) : undefined });
          estado.movimientos.push(m);
          lote.push({ mov: m.id });
        }
        if (a.cuenta) resaltar.cuentas.set(a.cuenta, a.tipo === 'ingreso' ? 'sube' : 'baja');
        if (a.destino) resaltar.cuentas.set(a.destino, 'sube');
      }
      guardar();
      render();
      limpiarResaltado();
      propuestas = [];
      ultimoLote = lote;
      festejar(lista);
      zona.replaceChildren(lote.length ? el('div', { class: 'contar-ejemplos' }, botonChip('Deshacer lo que anotaste', deshacer)) : '');
    } finally { anotando = false; }
  }

  function festejar(lista) {
    const a = lista[0];
    const s = saldos(estado);
    const negativa = lista.flatMap((x) => (['gasto', 'pago', 'movimiento'].includes(x.tipo) && s[x.cuenta]?.[x.moneda] < 0 ? [x] : []))[0];
    if (lista.some((x) => x.destino === 'caja')) sonar.cajaEntra();
    else if (lista.some((x) => x.tipo === 'ingreso')) { sonar.ingreso(); lluviaMonedas(); } else if (lista.some((x) => x.tipo === 'pago')) sonar.pagado();
    else if (lista.some((x) => x.tipo === 'gasto')) sonar.gasto(); else sonar.ok();
    if (negativa) { moni.reaccionar(`Anotado, pero ${nombreCuenta(negativa.cuenta)} quedó en ${fmt(s[negativa.cuenta][negativa.moneda], negativa.moneda)}. ¿Seguro que salió de ahí?`, 'preocupado'); return; }
    if (lista.length > 1) { moni.reaccionar(`Listo, anoté las ${lista.length} cosas.`, 'bien'); return; }
    const queda = a.cuenta ? `${fmt(s[a.cuenta]?.[a.moneda] ?? 0, a.moneda)} en ${nombreCuenta(a.cuenta)}` : '';
    if (a.tipo === 'ingreso') moni.reaccionar(`¡Bien! Ahora tenés ${queda}.`, 'festejo');
    else if (a.tipo === 'porPagar') moni.reaccionar(`Anotado. Te aparto ${fmt(a.monto, a.moneda)} para ${a.nota}.`, 'bien');
    else if (a.tipo === 'saldo') moni.reaccionar(`Corregido: ${queda}.`, 'bien');
    else if (a.destino === 'caja') moni.reaccionar(`¡Guardado en la caja fuerte! Te quedan ${queda}.`, 'festejo');
    else if (a.tipo === 'movimiento') moni.reaccionar(`Listo. Quedan ${queda} y ${fmt(s[a.destino]?.[a.monedaDestino ?? a.moneda] ?? 0, a.monedaDestino ?? a.moneda)} en ${nombreCuenta(a.destino)}.`, 'bien');
    else moni.reaccionar(`Anotado. Te quedan ${queda}.`, 'bien');
  }

  function sacarLote(lote) {
    for (const x of [...lote].reverse()) {
      if (x.pago) deshacerPago(estado, x.pago);
      else if (x.porPagar) estado.pagos = estado.pagos.filter((p) => p.id !== x.porPagar);
      else estado.movimientos = estado.movimientos.filter((m) => m.id !== x.mov);
    }
    guardar();
    render();
    sonar.borrar();
    limpiar();
    moni.reaccionar('Deshecho. Quedó todo como estaba antes.', 'bien');
  }
  async function deshacer() {
    if (ultimoLote?.antes) {
      const { antes, despues } = ultimoLote;
      ultimoLote = null;
      if (JSON.stringify(estado) !== despues) { limpiar(); moni.reaccionar('Después de eso cambiaste otras cosas, así que no lo deshago para no pisarlas.', 'atento'); return; }
      estado = JSON.parse(antes);
      guardar();
      render();
      sonar.borrar();
      limpiar();
      moni.reaccionar('Deshecho. Quedó todo como estaba antes.', 'bien');
      return;
    }
    if (ultimoLote?.length) { const l = ultimoLote; ultimoLote = null; sacarLote(l); return; }
    const m = estado.movimientos.at(-1);
    if (!m) { moni.reaccionar('Todavía no hay nada anotado.', 'atento'); return; }
    const r = await preguntar({ titulo: '¿Borro lo último?', texto: `${m.nota || NOMBRE_MOV[m.tipo]}, ${fmt(m.monto, m.moneda)}. Los saldos se acomodan solos.`, si: 'Borrar', peligro: true });
    if (r) sacarLote([puedeDeshacerPago(estado, m) ? { pago: m.id } : { mov: m.id }]);
  }

  // ----- Lo que le decís -----
  async function decirle() {
    const texto = campo.value.trim();
    if (!texto) { mostrarEjemplos(); campo.focus(); return; }
    const mod = await cargarEntender();
    if (!mod) { avisar('No pude cargar esta parte. Usá el botón + mientras tanto.'); return; }
    const ctx = contexto();
    let r = mod.interpretar(texto, ctx);
    const vaciar = () => { campo.value = ''; crecer(); campo.blur(); };
    // Contesta escribiendo en vez de tocar los botones.
    if (opcionesAbiertas) {
      const dicho = sinAcentos(texto).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
      const puntos = opcionesAbiertas.map((o) => dicho.filter((w) => sinAcentos(o.rotulo).split(/[^a-z0-9]+/).includes(w)).length);
      const mejor = Math.max(...puntos);
      if (mejor > 0 && puntos.filter((x) => x === mejor).length === 1 && (r.nada || dicho.length <= 5)) { vaciar(); opcionesAbiertas[puntos.indexOf(mejor)].elegir(); return; }
    }
    if (r.si) {
      if (propuestas.length) { vaciar(); anotar(); return; }
      if (ordenPendiente) { vaciar(); hacerOrden(); return; }
      vaciar(); moni.reaccionar('¡Dale! Contame qué hacemos.', 'feliz'); return;
    }
    if (r.no) { vaciar(); descartar(); return; }
    if (r.charla) { vaciar(); moni.reaccionar(r.charla === 'gracias' ? '¡De nada! Para eso estoy.' : `¡Hola${estado.nombre ? `, ${estado.nombre}` : ''}! Contame qué hiciste con la plata.`, 'feliz'); return; }
    // Compró dólares sin decir a cuánto y ahora contesta "a 1600": corrige el precio.
    const precio = propuestas.length === 1 && propuestas[0].estimado && /^(?:no,?\s*)?(?:(?:fue|eran?|los pague|los pagué)\s+)?(?:a\s+)?\$?\s*[\d.,]+\s*(?:pesos)?$/i.test(texto)
      ? leerMonto(texto.match(/[\d.,]*\d/)[0]) : null;
    if (precio) {
      const [a] = propuestas;
      const compra = a.moneda === 'ARS';
      const total = Math.round((compra ? a.montoDestino : a.monto) * precio * 100) / 100;
      campo.value = '';
      crecer();
      proponer([{ ...a, estimado: false, [compra ? 'monto' : 'montoDestino']: total }]);
      return;
    }
    if (r.corregir) {
      const c = r.corregir;
      if (propuestas.length) {
        // Corrige lo que está por anotarse.
        vaciar();
        proponer(propuestas.map((a, i) => {
          const b = { ...a };
          if (c.cuenta && (a.supuesta || propuestas.length === 1)) { b.cuenta = c.cuenta; b.supuesta = false; }
          if (propuestas.length === 1 || i === propuestas.length - 1) {
            if (c.monto) {
              const cambio = a.monedaDestino && a.monedaDestino !== a.moneda;
              // "eran 200 dólares": mismo precio, otra cantidad.
              if (cambio) {
                const enDestino = c.moneda === a.monedaDestino || (!c.moneda && a.monedaDestino === 'ARS');
                const k = c.monto / (enDestino ? a.montoDestino : a.monto);
                const redondo = (x) => Math.round(x * 100) / 100;
                if (c.moneda && c.moneda !== 'ARS') { b.monto = redondo(a.monto * k); b.montoDestino = redondo(a.montoDestino * k); b.estimado = a.estimado; } else { b[enDestino ? 'montoDestino' : 'monto'] = c.monto; b.estimado = false; }
              } else { delete b.montoDestino; b.monto = c.monto; }
            }
            if (c.moneda && !a.monedaDestino) b.moneda = c.moneda;
            if (c.fecha) b.fecha = c.fecha;
            if (c.nota) b.nota = c.nota;
          }
          return b;
        }));
        return;
      }
      const ultimo = estado.movimientos.at(-1);
      vaciar();
      if (!ultimo) { moni.reaccionar('Todavía no hay nada anotado para corregir.', 'atento'); return; }
      pedirOrden({ tipo: 'editarMov', mov: ultimo.id, cambios: c });
      return;
    }
    if (sinMonto && texto.length < 30 && !r.consulta && !r.deshacer && !r.orden && !r.aviso) {
      const junto = mod.interpretar(`${sinMonto} ${texto}`, ctx);
      if (junto.acciones || junto.opciones) r = junto;
    }
    sinMonto = '';
    propuestas = [];
    ordenPendiente = null;
    opcionesAbiertas = null;
    limpiar();
    if (r.falta === 'monto') {
      sinMonto = texto;
      campo.value = '';
      crecer();
      campo.focus();
      moni.reaccionar('¿Cuánta plata fue?', 'atento');
      return;
    }
    if (r.nada) {
      moni.reaccionar('Esa no la entendí. Probá con otras palabras, como en estos ejemplos.', 'atento');
      mostrarEjemplos();
      return; // la frase queda escrita para poder corregirla
    }
    campo.value = '';
    crecer();
    campo.blur();
    if (r.deshacer) { deshacer(); return; }
    if (r.aviso) { moni.reaccionar(r.aviso, 'atento'); return; }
    if (r.consulta) { moni.reaccionar(responder(r), 'feliz'); return; }
    if (r.orden) { pedirOrden(r.orden); return; }
    if (r.opciones) {
      moni.reaccionar(r.pregunta, 'atento');
      opcionesAbiertas = r.opciones.map((o) => {
        const m = o.mov && estado.movimientos.find((x) => x.id === o.mov);
        return { rotulo: o.texto ?? `${nombreMov(m)}, ${cuando(m.fecha)}`, elegir: () => { opcionesAbiertas = null; if (o.orden) pedirOrden(o.orden); else proponer(o.acciones); } };
      });
      zona.replaceChildren(el('div', { class: 'contar-ejemplos' }, opcionesAbiertas.map((o) => botonChip(o.rotulo, o.elegir))));
      return;
    }
    proponer(r.acciones);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); decirle(); });
  campo.addEventListener('input', crecer);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); decirle(); } });
})();
