// Íconos propios de Mi Plata (dibujados acá, no son emojis ni logos de bancos).
// Cada uno es un dibujo de líneas en una grilla de 24×24 que va dentro de un cuadradito con degradé.

const NS = 'http://www.w3.org/2000/svg';

// Cada ícono: lista de [etiqueta, atributos].
const DIBUJOS = {
  billete: [['rect', { x: 2.5, y: 6, width: 19, height: 12, rx: 2.5 }], ['circle', { cx: 12, cy: 12, r: 2.6 }], ['path', { d: 'M6 9.5h.01M18 14.5h.01' }]],
  tarjeta: [['rect', { x: 2.5, y: 5, width: 19, height: 14, rx: 2.8 }], ['path', { d: 'M2.5 9.5h19M6.5 15h4' }]],
  billetera: [['path', { d: 'M5 7.5V7a2 2 0 0 1 2-2h9.5v2.5' }], ['rect', { x: 3.5, y: 7.5, width: 17, height: 12, rx: 2.5 }], ['path', { d: 'M20.5 11.5h-3.8a1.75 1.75 0 0 0 0 3.5h3.8' }]],
  banco: [['path', { d: 'M3 9.5 12 4l9 5.5M5.5 10.5v6.5M10 10.5v6.5M14 10.5v6.5M18.5 10.5v6.5M3.5 20h17' }]],
  monedas: [['ellipse', { cx: 12, cy: 6.5, rx: 7, ry: 2.8 }], ['path', { d: 'M5 6.5v5c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-5M5 11.5v5c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-5' }]],
  caja: [['rect', { x: 3, y: 3, width: 18, height: 16.5, rx: 3 }], ['circle', { cx: 12, cy: 11.25, r: 4 }], ['path', { d: 'M12 7.25v1.3M16 11.25h-1.3M12 15.25v-1.3M8 11.25h1.3M6.5 19.5v1.5M17.5 19.5v1.5' }]],
  meta: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['circle', { cx: 12, cy: 12, r: 4.5 }], ['circle', { cx: 12, cy: 12, r: 1.2, fill: 'currentColor' }]],
  gasto: [['path', { d: 'M7 17 17 7M9.5 7H17v7.5' }]],
  ingreso: [['path', { d: 'M17 7 7 17M14.5 17H7V9.5' }]],
  movimiento: [['path', { d: 'M4 8.5h14l-3.5-3.5M20 15.5H6l3.5 3.5' }]],
  ajuste: [['path', { d: 'M4.5 19.5h4l10-10-4-4-10 10zM13 7l4 4' }]],
  check: [['path', { d: 'm5 12.5 4.5 4.5L19 7.5' }]],
  candado: [['rect', { x: 4.5, y: 10.5, width: 15, height: 10, rx: 2.5 }], ['path', { d: 'M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2' }]],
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
  span.className = `tile tile-${color} ${tamaño}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.append(svgIcono(nombre));
  return span;
}
