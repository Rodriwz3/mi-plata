// Íconos propios de Mi Plata (dibujados acá, no son emojis ni logos de bancos).
// Cada uno es un dibujo de líneas en una grilla de 24×24 que va dentro de un cuadradito con degradé.

const NS = 'http://www.w3.org/2000/svg';

// Cada ícono: lista de [etiqueta, atributos].
// T = relleno translúcido (segundo tono), B = blanco lleno.
const T = { class: 'relleno' };
const B = { class: 'solido' };
const DIBUJOS = {
  billete: [
    ['rect', { x: 2.5, y: 6, width: 19, height: 12, rx: 2.5, ...T }],
    ['rect', { x: 5, y: 8.5, width: 14, height: 7, rx: 1.5, fill: 'none', 'stroke-width': 1, opacity: 0.6 }],
    ['circle', { cx: 12, cy: 12, r: 2.8, ...B }],
    ['path', { d: 'M12 10.6v2.8', stroke: 'currentColor', class: 'contra' }],
  ],
  tarjeta: [
    ['rect', { x: 2.5, y: 5, width: 19, height: 14, rx: 2.8, ...T }],
    ['path', { d: 'M2.5 9.3h19' }],
    ['rect', { x: 5.5, y: 12, width: 4.5, height: 3.4, rx: 0.9, ...B }],
    ['path', { d: 'M13.5 15.3h4' }],
  ],
  billetera: [
    ['path', { d: 'M5 7.5V7a2 2 0 0 1 2-2h9.5v2.5', fill: 'none' }],
    ['rect', { x: 3.5, y: 7.5, width: 17, height: 12, rx: 2.5, ...T }],
    ['path', { d: 'M20.5 11.3h-3.8a1.85 1.85 0 0 0 0 3.7h3.8z', ...B }],
  ],
  banco: [
    ['path', { d: 'M3 9.5 12 4l9 5.5z', ...T }],
    ['path', { d: 'M6 11.5v5.5M10 11.5v5.5M14 11.5v5.5M18 11.5v5.5' }],
    ['rect', { x: 3, y: 18.5, width: 18, height: 2.5, rx: 1, ...B }],
    ['circle', { cx: 12, cy: 7.4, r: 1.1, ...B }],
  ],
  monedas: [
    ['path', { d: 'M5 11.5v5c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-5', ...T }],
    ['path', { d: 'M5 6.5v5c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-5', ...T }],
    ['ellipse', { cx: 12, cy: 6.5, rx: 7, ry: 2.8, ...B }],
  ],
  caja: [
    ['rect', { x: 3, y: 3, width: 18, height: 16.5, rx: 3, ...T }],
    ['circle', { cx: 11, cy: 11.25, r: 4.2, ...B }],
    ['circle', { cx: 11, cy: 11.25, r: 1.4, class: 'contra-lleno' }],
    ['path', { d: 'M18 8.5v5.5M6.5 19.5v1.5M17.5 19.5v1.5' }],
  ],
  meta: [
    ['circle', { cx: 12, cy: 12, r: 8.5, ...T }],
    ['circle', { cx: 12, cy: 12, r: 4.8, fill: 'none' }],
    ['circle', { cx: 12, cy: 12, r: 1.8, ...B }],
  ],
  gasto: [['circle', { cx: 12, cy: 12, r: 8.5, ...T }], ['path', { d: 'M9 15l6-6M10.5 9H15v4.5' }]],
  ingreso: [['circle', { cx: 12, cy: 12, r: 8.5, ...T }], ['path', { d: 'M15 9l-6 6M13.5 15H9v-4.5' }]],
  movimiento: [['circle', { cx: 12, cy: 12, r: 8.5, ...T }], ['path', { d: 'M7.5 10h8l-2-2M16.5 14h-8l2 2' }]],
  ajuste: [['path', { d: 'M4.5 19.5h4l10-10-4-4-10 10z', ...T }], ['path', { d: 'M13 7l4 4' }]],
  check: [['path', { d: 'm5 12.5 4.5 4.5L19 7.5' }]],
  candado: [['rect', { x: 4.5, y: 10.5, width: 15, height: 10, rx: 2.5, ...T }], ['path', { d: 'M8 10.5V8a4 4 0 0 1 8 0v2.5' }], ['circle', { cx: 12, cy: 15.5, r: 1.6, ...B }]],
  chispa: [['path', { d: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6' }]],
};

// Solo el dibujo (para usar dentro de botones o textos).
export function svgIcono(nombre) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ico');
  for (const [etiqueta, attrs] of DIBUJOS[nombre] ?? DIBUJOS.monedas) {
    const nodo = document.createElementNS(NS, etiqueta);
    for (const [k, v] of Object.entries(attrs)) nodo.setAttribute(k, String(v));
    svg.append(nodo);
  }
  return svg;
}

// El dibujo dentro de un cuadradito con degradé del color elegido.
export function tile(nombre, color = 'verde', tamaño = '') {
  const span = document.createElement('span');
  span.className = `tile tile-${color} ico-${nombre} ${tamaño}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.append(svgIcono(nombre));
  return span;
}
