import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtenerCotizaciones, urlCotizacion } from '../public/cotizacion.js';

const fila = (fecha, valor, mon = 'USD') => ({ fecha, detalle: [{ codigoMoneda: mon, tipoCotizacion: valor }] });

function fetchFalso(porMoneda) {
  return async (url) => {
    const mon = url.includes('/EUR') ? 'EUR' : 'USD';
    const r = porMoneda[mon];
    if (r instanceof Error) throw r;
    return { ok: r.ok ?? true, json: async () => r.cuerpo };
  };
}

test('arma la URL del Banco Central con el rango de fechas', () => {
  assert.equal(
    urlCotizacion('USD', '2026-12-06', '2026-12-20'),
    'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/USD?fechadesde=2026-12-06&fechahasta=2026-12-20',
  );
});

test('toma el último día hábil como hoy y el anterior como ayer', async () => {
  const c = await obtenerCotizaciones({
    hoy: new Date(2026, 11, 20),
    fetchFn: fetchFalso({
      USD: { cuerpo: { results: [fila('2026-12-18', 1624), fila('2026-12-17', 1619), fila('2026-12-16', 1618)] } },
      EUR: { cuerpo: { results: [fila('2026-12-18', 1736.2, 'EUR'), fila('2026-12-17', 1734.7, 'EUR')] } },
    }),
  });
  assert.equal(c.offline, false);
  assert.deepEqual([c.USD.hoy, c.USD.ayer, c.USD.fecha], [1624, 1619, '2026-12-18']);
  assert.deepEqual(c.USD.historia.map((h) => h.valor), [1618, 1619, 1624]); // de más viejo a más nuevo
  assert.equal(c.EUR.hoy, 1736.2);
});

test('sin internet devuelve lo guardado y avisa', async () => {
  const guardado = { USD: { hoy: 1600, ayer: 1590, fecha: '2026-12-10', historia: [] }, EUR: null, actualizado: 1 };
  const c = await obtenerCotizaciones({ guardado, fetchFn: fetchFalso({ USD: new Error('red'), EUR: new Error('red') }) });
  assert.equal(c.offline, true);
  assert.equal(c.USD.hoy, 1600);
  assert.equal(c.actualizado, 1);
});

test('respuesta vacía o rara no rompe: usa lo guardado', async () => {
  const c = await obtenerCotizaciones({
    guardado: null,
    fetchFn: fetchFalso({ USD: { cuerpo: { results: [] } }, EUR: { ok: false, cuerpo: {} } }),
  });
  assert.equal(c.offline, true);
  assert.equal(c.USD, null);
  assert.equal(c.EUR, null);
});

test('un solo día disponible: ayer = hoy', async () => {
  const c = await obtenerCotizaciones({
    fetchFn: fetchFalso({ USD: { cuerpo: { results: [fila('2026-12-18', 1624)] } }, EUR: { cuerpo: { results: [] } } }),
  });
  assert.equal(c.USD.ayer, 1624);
  assert.equal(c.offline, false);
});
