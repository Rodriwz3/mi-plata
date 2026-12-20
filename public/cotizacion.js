// Cotizaciones oficiales del Banco Central (BCRA). Es una página pública y gratuita:
// la app solo PIDE el precio del dólar y del euro; nunca manda ningún dato tuyo.

const BASE = 'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/';

const iso = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function urlCotizacion(moneda, desde, hasta) {
  return `${BASE}${moneda}?fechadesde=${desde}&fechahasta=${hasta}`;
}

async function pedirMoneda(moneda, desde, hasta, fetchFn) {
  const r = await fetchFn(urlCotizacion(moneda, desde, hasta), { cache: 'no-store' });
  if (!r.ok) throw new Error(`BCRA respondió ${r.status}`);
  const cuerpo = await r.json();
  const historia = (cuerpo?.results ?? [])
    .map((dia) => ({ fecha: dia?.fecha, valor: Number(dia?.detalle?.[0]?.tipoCotizacion) }))
    .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.fecha ?? '') && Number.isFinite(h.valor) && h.valor > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!historia.length) throw new Error('Sin datos');
  const ultimo = historia.at(-1);
  const anterior = historia.at(-2) ?? ultimo;
  return { hoy: ultimo.valor, ayer: anterior.valor, fecha: ultimo.fecha, historia };
}

// Devuelve { USD, EUR, actualizado, offline }. Si algo falla, usa lo último que se guardó.
export async function obtenerCotizaciones({ fetchFn = globalThis.fetch?.bind(globalThis), guardado = null, hoy = new Date() } = {}) {
  const desde = new Date(hoy);
  desde.setDate(desde.getDate() - 20);
  const [usd, eur] = await Promise.allSettled(
    ['USD', 'EUR'].map((m) => pedirMoneda(m, iso(desde), iso(hoy), fetchFn)),
  );
  const offline = usd.status === 'rejected';
  return {
    USD: usd.status === 'fulfilled' ? usd.value : guardado?.USD ?? null,
    EUR: eur.status === 'fulfilled' ? eur.value : guardado?.EUR ?? null,
    actualizado: offline ? guardado?.actualizado ?? null : Date.now(),
    offline,
  };
}
