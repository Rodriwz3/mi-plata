// Cotizaciones. Son páginas públicas y gratuitas: la app solo PIDE precios; nunca manda ningún dato tuyo.
// - Dólar oficial (banco) y blue: dolarapi.com (precio de hoy) + argentinadatos.com (días anteriores).
// - Dólar mayorista y euro: Banco Central (BCRA).

const BASE = 'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/';
const VIVO = 'https://dolarapi.com/v1/dolares/';
const DIAS = 'https://api.argentinadatos.com/v1/cotizaciones/dolares/';
export const CASAS = ['oficial', 'blue', 'mayorista'];
const DIAS_ATRAS = 10;

const iso = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f ?? '');
const valido = (v) => Number.isFinite(v) && v > 0;

export function urlCotizacion(moneda, desde, hasta) {
  return `${BASE}${moneda}?fechadesde=${desde}&fechahasta=${hasta}`;
}

async function pedirJSON(url, fetchFn) {
  const r = await fetchFn(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`respondió ${r.status}`);
  return r.json();
}

// Arma { hoy, ayer, fecha, historia } a partir de una lista de días ordenada de viejo a nuevo.
function serie(historia) {
  if (!historia.length) throw new Error('Sin datos');
  const ultimo = historia.at(-1);
  const anterior = historia.at(-2) ?? ultimo;
  return { hoy: ultimo.valor, ayer: anterior.valor, fecha: ultimo.fecha, historia };
}

async function pedirBCRA(moneda, hoy, fetchFn) {
  const desde = new Date(hoy);
  desde.setDate(desde.getDate() - 20);
  const cuerpo = await pedirJSON(urlCotizacion(moneda, iso(desde), iso(hoy)), fetchFn);
  const historia = (cuerpo?.results ?? [])
    .map((dia) => ({ fecha: dia?.fecha, valor: Number(dia?.detalle?.[0]?.tipoCotizacion) }))
    .filter((h) => esFecha(h.fecha) && valido(h.valor))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return serie(historia);
}

// Oficial o blue: los días anteriores (uno por pedido, son chiquitos) + el precio de venta de hoy.
async function pedirCasa(casa, hoy, fetchFn) {
  const hoyISO = iso(hoy);
  const fechas = [];
  for (let i = 1; i <= DIAS_ATRAS; i++) {
    const d = new Date(hoy);
    d.setDate(d.getDate() - i);
    fechas.push(iso(d));
  }
  const [vivo, ...dias] = await Promise.allSettled([
    pedirJSON(`${VIVO}${casa}`, fetchFn),
    ...fechas.map((f) => pedirJSON(`${DIAS}${casa}/${f.replaceAll('-', '/')}`, fetchFn)),
  ]);
  const historia = dias
    .filter((r) => r.status === 'fulfilled')
    .map((r) => ({ fecha: r.value?.fecha, valor: Number(r.value?.venta) }))
    .filter((h) => esFecha(h.fecha) && h.fecha < hoyISO && valido(h.valor))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const venta = vivo.status === 'fulfilled' ? Number(vivo.value?.venta) : NaN;
  if (valido(venta)) historia.push({ fecha: hoyISO, valor: venta });
  return serie(historia);
}

// Devuelve { USD (el dólar elegido), EUR, dolares: {oficial, blue, mayorista}, casa, actualizado, offline }.
// Si algo falla, usa lo último que se guardó.
export async function obtenerCotizaciones({
  fetchFn = globalThis.fetch?.bind(globalThis), guardado = null, hoy = new Date(), dolar = 'oficial',
} = {}) {
  const casa = CASAS.includes(dolar) ? dolar : 'oficial';
  const [oficial, blue, mayorista, eur] = await Promise.allSettled([
    pedirCasa('oficial', hoy, fetchFn),
    pedirCasa('blue', hoy, fetchFn),
    pedirBCRA('USD', hoy, fetchFn),
    pedirBCRA('EUR', hoy, fetchFn),
  ]);
  const resultados = { oficial, blue, mayorista };
  const dolares = {};
  for (const c of CASAS) {
    dolares[c] = resultados[c].status === 'fulfilled' ? resultados[c].value : guardado?.dolares?.[c] ?? null;
  }
  const elegido = resultados[casa];
  const offline = elegido.status === 'rejected';
  return {
    USD: offline ? (guardado?.casa === casa || !guardado?.casa ? guardado?.USD ?? null : dolares[casa]) : elegido.value,
    EUR: eur.status === 'fulfilled' ? eur.value : guardado?.EUR ?? null,
    dolares,
    casa,
    actualizado: offline ? guardado?.actualizado ?? null : Date.now(),
    offline,
  };
}
