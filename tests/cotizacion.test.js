import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtenerCotizaciones, urlCotizacion } from '../public/cotizacion.js';

const fila = (fecha, valor, mon = 'USD') => ({ fecha, detalle: [{ codigoMoneda: mon, tipoCotizacion: valor }] });

// Simula las tres páginas: Banco Central, dolarapi (hoy en vivo) y argentinadatos (días anteriores).
function fetchFalso({ bcra = {}, vivo = {}, dias = {} } = {}) {
  return async (url) => {
    const ok = (cuerpo) => ({ ok: true, json: async () => cuerpo });
    const no = { ok: false, json: async () => ({}) };
    if (url.includes('api.bcra.gob.ar')) {
      const r = bcra[url.includes('/EUR') ? 'EUR' : 'USD'];
      if (r instanceof Error) throw r;
      return r ? ok({ results: r }) : no;
    }
    if (url.includes('dolarapi.com')) {
      const casa = url.split('/').at(-1);
      const r = vivo[casa];
      if (r instanceof Error) throw r;
      return r ? ok(r) : no;
    }
    const m = url.match(/dolares\/(\w+)\/(\d{4})\/(\d{2})\/(\d{2})$/);
    if (m) {
      const venta = dias[m[1]]?.[`${m[2]}-${m[3]}-${m[4]}`];
      if (venta instanceof Error) throw venta;
      return venta ? ok({ casa: m[1], compra: venta - 50, venta, fecha: `${m[2]}-${m[3]}-${m[4]}` }) : no;
    }
    return no;
  };
}

const REAL = {
  bcra: {
    USD: [fila('2026-12-18', 1624), fila('2026-12-17', 1619)],
    EUR: [fila('2026-12-18', 1736.2, 'EUR'), fila('2026-12-17', 1734.7, 'EUR')],
  },
  vivo: {
    oficial: { casa: 'oficial', compra: 1600, venta: 1650, fechaActualizacion: '2026-12-18T18:55:00.000Z' },
    blue: { casa: 'blue', compra: 1670, venta: 1690, fechaActualizacion: '2026-12-20T21:23:00.000Z' },
  },
  dias: {
    oficial: { '2026-12-17': 1645, '2026-12-18': 1650, '2026-12-19': 1650 },
    blue: { '2026-12-17': 1695, '2026-12-18': 1690, '2026-12-19': 1700 },
  },
};
const HOY = new Date(2026, 11, 20);

test('arma la URL del Banco Central con el rango de fechas', () => {
  assert.equal(
    urlCotizacion('USD', '2026-12-06', '2026-12-20'),
    'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/USD?fechadesde=2026-12-06&fechahasta=2026-12-20',
  );
});

test('por defecto calcula con el dólar oficial del banco (el que pagás), no el del Banco Central', async () => {
  const c = await obtenerCotizaciones({ hoy: HOY, fetchFn: fetchFalso(REAL) });
  assert.equal(c.casa, 'oficial');
  assert.equal(c.offline, false);
  assert.equal(c.USD.hoy, 1650);
  assert.equal(c.USD.ayer, 1650); // ayer = último dato anterior a hoy (19/12)
});

test('ayer es el último día anterior al dato de hoy, y la historia va de viejo a nuevo', async () => {
  const c = await obtenerCotizaciones({ hoy: HOY, dolar: 'blue', fetchFn: fetchFalso(REAL) });
  assert.equal(c.USD.hoy, 1690);
  assert.equal(c.USD.ayer, 1700); // en vivo es del 20/12, el último anterior es el 19/12
  assert.deepEqual(c.USD.historia.map((h) => h.valor), [1695, 1690, 1700, 1690]);
  assert.equal(c.USD.historia.at(-1).fecha, '2026-12-20');
});

test('muestra oficial, blue y euro juntos para la parte de arriba', async () => {
  const c = await obtenerCotizaciones({ hoy: HOY, fetchFn: fetchFalso(REAL) });
  assert.equal(c.dolares.oficial.hoy, 1650);
  assert.equal(c.dolares.blue.hoy, 1690);
  assert.equal(c.dolares.mayorista.hoy, 1624);
  assert.equal(c.EUR.hoy, 1736.2);
});

test('elegir "mayorista" usa el del Banco Central', async () => {
  const c = await obtenerCotizaciones({ hoy: HOY, dolar: 'mayorista', fetchFn: fetchFalso(REAL) });
  assert.deepEqual([c.USD.hoy, c.USD.ayer], [1624, 1619]);
});

test('si falla el precio en vivo, usa el último día guardado de la historia', async () => {
  const c = await obtenerCotizaciones({ hoy: HOY, fetchFn: fetchFalso({ ...REAL, vivo: {} }) });
  assert.equal(c.USD.hoy, 1650);
  assert.equal(c.USD.fecha, '2026-12-19');
  assert.equal(c.USD.ayer, 1650);
});

test('sin internet devuelve lo guardado y avisa', async () => {
  const guardado = { USD: { hoy: 1600, ayer: 1590, fecha: '2026-12-10', historia: [] }, EUR: null, dolares: {}, actualizado: 1 };
  const err = new Error('red');
  const c = await obtenerCotizaciones({
    hoy: HOY, guardado,
    fetchFn: async () => { throw err; },
  });
  assert.equal(c.offline, true);
  assert.equal(c.USD.hoy, 1600);
  assert.equal(c.actualizado, 1);
});

test('respuesta vacía o rara no rompe', async () => {
  const c = await obtenerCotizaciones({ hoy: HOY, fetchFn: fetchFalso({}) });
  assert.equal(c.offline, true);
  assert.equal(c.USD, null);
  assert.equal(c.EUR, null);
});
