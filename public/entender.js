// Entiende frases como "gasté 5 lucas en el súper con efectivo" y las pasa a movimientos.
// Todo pasa adentro del celular: no usa internet ni ninguna IA. No guarda nada: solo propone.
//
// entender(texto, ctx) devuelve uno de estos:
//   { acciones: [...] }                     lo que entendió, para confirmar
//   { pregunta, opciones: [{ texto, acciones }] }   necesita que elijas
//   { falta: 'monto' }                      sabe qué hiciste pero no cuánto
//   { deshacer: true }                      querés borrar lo último
//   { nada: true }                          no entendió
//
// ctx: { cuentas, pagos, saldos, cot: { USD: { hoy } }, preferida, hoy: Date }

// Minúsculas y sin acentos, letra por letra: queda del mismo largo que el original (sirve para recortar la nota).
export function normalizar(texto) {
  return [...texto].map((c) => {
    if (c === 'ñ' || c === 'Ñ') return 'n';
    const s = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return s.length === c.length ? s : c;
  }).join('');
}

// ---------- Montos ----------
const PALABRAS = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50,
  sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200,
  trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500,
  seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800,
  novecientos: 900, novecientas: 900, gamba: 100, medio: 0.5, media: 0.5,
};
const MULTIPLOS = { mil: 1e3, k: 1e3, luca: 1e3, lucas: 1e3, luquita: 1e3, luquitas: 1e3, palo: 1e6, palos: 1e6, millon: 1e6, millones: 1e6 };
export const DOLAR = 'dolares|dolar|usd|u\\$s|us\\$|u\\$d|verdes';
export const EURO = 'euros|euro|eur|€';

function literal(s) {
  let t = s;
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');
  else if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return Number(t);
}

function monedaCerca(n, desde, hasta) {
  const despues = n.slice(hasta).match(new RegExp(`^\\s*(?:de\\s+)?(?:(${DOLAR})|(${EURO})|(pesos?|ars|\\$))(?![a-z])`));
  if (despues) return { moneda: despues[1] ? 'USD' : despues[2] ? 'EUR' : 'ARS', hasta: hasta + despues[0].length, desde };
  const antes = n.slice(0, desde).match(new RegExp(`(?:(?<![a-z])(usd|u\\$s|us\\$|u\\$d)|(€)|(\\$))\\s*$`));
  if (antes) return { moneda: antes[1] ? 'USD' : antes[2] ? 'EUR' : 'ARS', desde: desde - antes[0].length, hasta };
  return { moneda: null, desde, hasta };
}

// Todos los montos de la frase: [{ valor, moneda (o null), desde, hasta }]
export function buscarMontos(n) {
  const fichas = [...n.matchAll(/\d+(?:[.,]\d+)*|[a-z]+/g)].map((m) => {
    const t = m[0];
    // "50k" llega como "50" + "k" pegados: la búsqueda ya los separa.
    if (/^\d/.test(t)) return { tipo: 'num', v: literal(t), digito: true, desde: m.index, hasta: m.index + t.length };
    if (t in MULTIPLOS) return { tipo: 'mult', v: MULTIPLOS[t], jerga: t !== 'mil', desde: m.index, hasta: m.index + t.length };
    if (t in PALABRAS) return { tipo: 'num', v: PALABRAS[t], medio: PALABRAS[t] === 0.5, desde: m.index, hasta: m.index + t.length };
    if (t === 'y') return { tipo: 'y', desde: m.index, hasta: m.index + t.length };
    return { tipo: 'otra', desde: m.index, hasta: m.index + t.length };
  });
  const pegadas = (a, b) => /^\s*$/.test(n.slice(a.hasta, b.desde));
  const montos = [];
  for (let i = 0; i < fichas.length; i += 1) {
    if (fichas[i].tipo !== 'num' && fichas[i].tipo !== 'mult') continue;
    let total = 0;
    let parcial = null;
    let ultimoMult = 0;
    let j = i;
    let ultima = null;
    let digito = false;
    for (; j < fichas.length; j += 1) {
      const f = fichas[j];
      if (ultima && !pegadas(ultima, f)) break;
      if (f.tipo === 'num') {
        if (f.medio && ultimoMult && parcial == null) { total += ultimoMult / 2; ultima = f; continue; } // "palo y medio"
        if (parcial != null) {
          // "ciento veinte", "treinta y cinco": solo se suman de mayor a menor y en palabras.
          if (f.digito || digito || f.v >= parcial || f.medio) break;
          parcial += f.v;
        } else {
          if (ultimoMult && f.v >= ultimoMult) break;
          parcial = f.v;
        }
        digito = Boolean(f.digito);
      } else if (f.tipo === 'mult') {
        if (parcial == null && ultimoMult) break;
        total += (parcial ?? 1) * f.v;
        parcial = null;
        digito = false;
        ultimoMult = f.v;
      } else if (f.tipo === 'y') {
        const sig = fichas[j + 1];
        const sirve = sig?.tipo === 'num' && !sig.digito && pegadas(f, sig)
          && ((sig.medio && ultimoMult && parcial == null) || (parcial >= 30 && parcial % 100 < 100 && parcial % 10 === 0 && sig.v < 10 && !sig.medio));
        if (!sirve) break;
      } else break;
      ultima = f;
    }
    if (ultima.tipo === 'y') { j -= 1; }
    const fin = fichas[j - 1];
    const valor = Math.round((total + (parcial ?? 0)) * 100) / 100;
    const c = monedaCerca(n, fichas[i].desde, fin.hasta);
    const resto = n.slice(fin.hasta);
    const previo = n.slice(0, fichas[i].desde);
    const enPalabras = !fichas.slice(i, j).some((f) => f.digito);
    const esFecha = !ultimoMult && !c.moneda && valor <= 31 && (/^\s*(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)/.test(resto) || /(?:^|\s)(?:el|dia|del)\s+$/.test(previo));
    const esOtraCosa = !c.moneda && /^\s*(?:cuotas?|%|por ciento|dias?|mes(?:es)?|semanas?|horas?|hs|kilos?|kg|litros?)(?![a-z])/.test(resto);
    const palabraSuelta = enPalabras && !c.moneda && valor < 100; // "un café", "dos pizzas"
    if (valor > 0 && !esFecha && !esOtraCosa && !palabraSuelta) montos.push({ valor, moneda: c.moneda, desde: c.desde, hasta: c.hasta, digito: !ultimoMult });
    i = Math.max(i, j - 1);
  }
  // "2 pizzas por 15.000": el 2 no es plata.
  if (montos.length > 1 && montos.some((m) => m.valor >= 100)) return montos.filter((m) => m.valor >= 100 || m.moneda || !m.digito);
  return montos;
}

// ---------- Cuentas ----------
const CASUAL = '(?:(?:el|la|los|las|mi|mis|un|una)\\s+)?';
const PREP = `(?:(de|del|desde|con|en|a|al|para|hacia|por)\\s+)?${CASUAL}`;

export function escapar(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Menciones de cuentas propias, en orden: [{ id, prep, desde, hasta, generica }]
export function buscarCuentas(n, ctx) {
  const lista = [];
  const agregar = (id, patron, generica = false) => {
    if (!id) return;
    for (const m of n.matchAll(new RegExp(`(?<![a-z])${PREP}(?:${patron})(?![a-z])`, 'g'))) {
      lista.push({ id, prep: m[1] ?? null, desde: m.index, hasta: m.index + m[0].length, generica });
    }
  };
  for (const c of ctx.cuentas) {
    const nombre = normalizar(c.nombre).trim();
    if (nombre.length > 1) agregar(c.id, escapar(nombre));
  }
  const hay = (id) => ctx.cuentas.some((c) => c.id === id);
  if (hay('mercadopago')) agregar('mercadopago', 'mercado\\s?pago|mercadopago|mp|meli');
  if (hay('brubank')) agregar('brubank', '[bv][rl]u\\s?ban[ck]o?k?|bru');
  agregar('caja', 'caja(?:\\s+fuerte)?|cajita|ahorros');
  agregar(ctx.cuentas.find((c) => c.tipo === 'fisico')?.id, 'efectivo|efvo|cash|billetes?|billetera fisica|mano');
  agregar(cuentaVirtual(ctx), 'transferencias?|transfer|transfe|debito|qr|banco|cajero(?:\\s+automatico)?|cuenta|virtual|digital|tarjeta', true);
  // "con la tarjeta" es cómo pagaste; "pagué la tarjeta" es qué pagaste.
  for (let i = lista.length - 1; i >= 0; i -= 1) if (/tarjeta$/.test(n.slice(lista[i].desde, lista[i].hasta)) && lista[i].generica && lista[i].prep !== 'con') lista.splice(i, 1);
  // Si dos se pisan queda la más larga; las genéricas pierden siempre ("transferencia de mercado pago").
  lista.sort((a, b) => a.generica - b.generica || (b.hasta - b.desde) - (a.hasta - a.desde));
  const limpias = [];
  for (const m of lista) if (!limpias.some((x) => m.desde < x.hasta && x.desde < m.hasta)) limpias.push(m);
  const sinRepetir = limpias.some((m) => !m.generica && esVirtual(m.id, ctx));
  return limpias.sort((a, b) => a.desde - b.desde).map((m) => ({ ...m, sobra: m.generica && sinRepetir }));
}

const tipoDe = (id, ctx) => ctx.cuentas.find((c) => c.id === id)?.tipo;
const esVirtual = (id, ctx) => tipoDe(id, ctx) === 'virtual';
function cuentaVirtual(ctx) {
  if (esVirtual(ctx.preferida, ctx)) return ctx.preferida;
  return ctx.cuentas.find((c) => c.tipo === 'virtual')?.id ?? null;
}
const cuentaFisica = (ctx) => ctx.cuentas.find((c) => c.tipo === 'fisico')?.id ?? null;
const opuesta = (id, ctx) => (tipoDe(id, ctx) === 'fisico' ? cuentaVirtual(ctx) : cuentaFisica(ctx));

// ---------- Fechas ----------
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const RE_FECHA = new RegExp(`(?<![a-z])(?:(anteayer|antes de ayer)|(ayer|anoche)|(hoy|recien|esta (?:manana|tarde|noche)|ahora)|(manana)|(?:el\\s+)?(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MESES.join('|')}|setiembre)|(?:el|los|al|dia|del)\\s+(?:dia\\s+)?(\\d{1,2})(?![\\d.,]*\\d|\\s*(?:mil|k|lucas?|palos?|pesos|${DOLAR}|${EURO})(?![a-z]))|(?:el\\s+)?(${DIAS.join('|')})(?:\\s+pasado)?)(?![a-z])`);

export function iso(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// futura: para pagos que se vienen. Lo que ya hiciste nunca puede quedar en el futuro.
export function buscarFecha(n, hoy, futura = false) {
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const hace = n.match(/(?<![a-z])hace\s+(\d{1,2}|un|una|dos|tres|cuatro|cinco|seis|siete)\s+(dias?|semanas?)(?![a-z])/);
  if (hace) {
    const k = (Number(hace[1]) || PALABRAS[hace[1]]) * (hace[2].startsWith('s') ? 7 : 1);
    return { fecha: iso(new Date(base.getFullYear(), base.getMonth(), base.getDate() - k)), desde: hace.index, hasta: hace.index + hace[0].length };
  }
  const fin = futura && n.match(/(?<![a-z])(?:a |para )?(?:fin|fines) de mes(?![a-z])/);
  if (fin) return { fecha: iso(new Date(base.getFullYear(), base.getMonth() + 1, 0)), desde: fin.index, hasta: fin.index + fin[0].length };
  const m = n.match(RE_FECHA);
  if (!m) return null;
  const mas = (k) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + k);
  let d = base;
  if (m[1]) d = mas(-2);
  else if (m[2]) d = mas(-1);
  else if (m[4]) d = futura ? mas(1) : base;
  else if (m[5]) {
    const mes = m[6] === 'setiembre' ? 8 : MESES.indexOf(m[6]);
    d = new Date(base.getFullYear(), mes, Number(m[5]));
    if (!futura && d > base) d = new Date(base.getFullYear() - 1, mes, Number(m[5]));
    if (futura && d < base) d = new Date(base.getFullYear() + 1, mes, Number(m[5]));
  } else if (m[7]) {
    const dia = Number(m[7]);
    if (dia < 1 || dia > 31) return null;
    const enMes = (k) => {
      const ultimo = new Date(base.getFullYear(), base.getMonth() + k + 1, 0).getDate();
      return new Date(base.getFullYear(), base.getMonth() + k, Math.min(dia, ultimo));
    };
    d = enMes(0);
    if (!futura && d > base) d = enMes(-1);
    if (futura && d < base) d = enMes(1);
  } else if (m[8]) {
    const dif = (base.getDay() - DIAS.indexOf(m[8]) + 7) % 7;
    d = futura ? mas((7 - dif) % 7) : mas(-dif);
  }
  return { fecha: iso(d), desde: m.index, hasta: m.index + m[0].length };
}

// ---------- Verbos ----------
const V = (p) => new RegExp(`(?<![a-z])(?:${p})(?![a-z])`);
// Un verbo en -ar dicho de cualquier forma: agregué, agregá, agregame, agregar, agregale, agregues...
const CLITICO = '(?:me|te|le|les|lo|la|los|las|melo|mela|selo|sela|nos)?';
const ar = (raiz, conE = raiz) => `(?:${raiz}(?:ar|amos|aste|ando|a)|${conE}(?:emos|es|e))${CLITICO}`;
export const VERBOS = {
  porPagar: V('(?:tengo|tenemos|hay|tendria) que pagar|(?:le |les )?debo|voy a (?:tener que )?pagar|me falta pagar|se me viene'),
  recibe: V(`${ar('cobr')}|cobro|recib(?:i|o|ir|imos|iste)|gan(?:e|o|ar|amos)|ingres[oea]|ingresar|ingresaron|entraron|entro|encontre|llego|llegaron|cayo|cayeron|(?:me|nos)\\s+(?:lo |la |los |las )?(?:pagaron|pago|paga|dieron|dio|da|transfirieron|transfirio|depositaron|deposito|devolvieron|devolvio|mandaron|mando|regalaron|regalo|prestaron|presto|pasaron|paso|giraron|giro|entraron|entro|enviaron|envio|llego|llegaron|cayo|cayeron)`),
  da: V('(?:le|les)\\s+(?:lo |la |los |las )?(?:di|pase|transferi|mande|pague|devolvi|preste|deposite|gire|envie|deje|regale)|se\\s+(?:lo|la|los|las)\\s+(?:di|pase|transferi|mande|pague|devolvi)'),
  compra: V(`(?:me )?${ar('compr')}|compro`),
  vende: V(`vend(?:i|o|e|er|imos|ele|elos)`),
  ahorra: V(`${ar('ahorr')}|ahorro|${ar('guard')}|${ar('separ')}|${ar('apart')}|${ar('reserv')}`),
  saca: V(`${ar('sac', 'saqu')}|${ar('retir')}|extra(?:je|er|e)`),
  resta: V(`${ar('quit')}|${ar('rest')}|${ar('descont')}|descuent[ae]${CLITICO}`),
  cambia: V(`(?:me )?${ar('cambi')}|${ar('intercambi')}|(?:me )?cambi(?:o|aron)|hice (?:un )?cambio`),
  mueve: V(`${ar('pas')}|mov(?:i|er|e|imos)${CLITICO}|muev[ea]${CLITICO}|met(?:i|er|e|imos)${CLITICO}|${ar('deposit')}|pus(?:e|imos)|pon(?:e|er|ga|gas)${CLITICO}|${ar('carg', 'cargu')}|transfer(?:i|ir|imos)${CLITICO}|transfier[ea]`),
  agrega: V(`${ar('agreg', 'agregu')}|${ar('sum')}|anadi(?:r)?${CLITICO}|${ar('anot')}|${ar('registr')}|${ar('aument')}|subi(?:r)?${CLITICO}|${ar('incorpor')}`),
  tiene: V('tengo|me quedan?|me quedaron|hay'),
  gasta: V(`${ar('gast')}|gasto|${ar('pag', 'pagu')}|pagado|pago|${ar('abon')}|di|deje|done|perdi|invite|preste|devolvi|mande|envie|gire|me cobraron|me costo|costo|me salio|me salieron|salio|se me fueron?|me descontaron|me debitaron`),
};
const RE_VERBO_CUALQUIERA = Object.values(VERBOS);

// ---------- Nota: lo que queda de la frase al sacar todo lo que ya se entendió ----------
const RELLENO = 'che|coin|hola|bueno|dale|unos|unas|como|aprox|aproximadamente|mas o menos|en total|total|plata|guita|pesos?|me|le|les|se|lo|los|la|las|y|tambien|despues|luego|ademas|que|ya|mas|otros?|otras?|recien|ella|ellos|quiero|queria|necesito|voy|para mi|por favor|porfa';
const BORDE = 'de|del|desde|con|en|a|al|para|hacia|por|el|la|los|las|un|una|unos|unas|mi|mis|y|e|que|lo';
function sacarNota(original, n, tramos) {
  const letras = [...original];
  if (letras.length !== n.length) letras.splice(0, letras.length, ...n);
  for (const [a, b] of tramos) for (let i = a; i < b; i += 1) letras[i] = ' ';
  let t = letras.join('').replace(/[.,;:!?¡¿"()]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let antes = null; antes !== t;) {
    antes = t;
    const s = normalizar(t);
    const i = s.match(new RegExp(`^(?:${RELLENO}|${BORDE})(?=\\s|$)\\s*`));
    if (i) { t = t.slice(i[0].length); continue; }
    const f = s.match(new RegExp(`(?:^|\\s+)(?:${RELLENO}|${BORDE})$`));
    if (f) t = t.slice(0, f.index);
  }
  t = t.trim().slice(0, 60);
  return t ? t.charAt(0).toLocaleUpperCase('es') + t.slice(1) : '';
}

// ---------- Pagos anotados en "Por pagar" ----------
// "Mercado Pago" tiene la palabra "pago" adentro, y no es que hayas pagado.
export const sinNombres = (n, ctx) => ['mercado pago', 'mercadopago', ...ctx.cuentas.map((c) => normalizar(c.nombre).trim())]
  .filter((x) => x.length > 3).reduce((t, x) => t.replaceAll(x, '_'.repeat(x.length)), n);
const PAGUE = V(`${ar('pag', 'pagu')}|pagado|${ar('abon')}`);
function buscarPago(n, ctx, yaPague = false) {
  if (!yaPague && !PAGUE.test(sinNombres(n, ctx))) return null;
  for (const p of ctx.pagos ?? []) {
    const nombre = normalizar(p.nombre).trim();
    const m = nombre.length > 2 && n.match(new RegExp(`(?<![a-z])${escapar(nombre)}(?![a-z])`));
    if (m) return p;
  }
  return null;
}

// ---------- Una sola acción ----------
function entenderParte(original, ctx, heredado = {}) {
  const n = normalizar(original);
  const montos = buscarMontos(n);
  const menciones = buscarCuentas(n, ctx).filter((m) => !m.sobra);
  // "gasté 30 en el cine" son 30 mil: nadie habla de 30 pesos. La tarjeta de confirmación lo muestra entero.
  // Si lo sacaste de la caja y ahí hay dólares, son dólares.
  const hablaDeDivisa = new RegExp(`(?<![a-z])(?:${DOLAR}|${EURO})(?![a-z])`).test(n);
  for (const x of montos) {
    if (x.moneda || !x.digito || x.valor >= 200 || hablaDeDivisa) continue;
    if (menciones.some((c) => c.id === 'caja') && (VERBOS.saca.test(n) || VERBOS.resta.test(n)) && (ctx.saldos?.caja?.USD ?? 0) >= x.valor) x.moneda = 'USD';
    else x.valor *= 1000;
  }
  const v = sinNombres(n, ctx);
  const es = Object.fromEntries(Object.entries(VERBOS).map(([k, r]) => [k, r.test(v)]));
  const sinVerbo = !Object.values(es).some(Boolean);
  // "agregá un pago de inglés de 30 lucas el 28", "apartá 30 lucas para inglés": se viene, todavía no salió.
  if (es.agrega && /(?<![a-z])(?:pago|vencimiento|deuda|cuotas?)(?![a-z])/.test(v) && !/pague|(?<![a-z])ya(?![a-z])/.test(v)) { es.porPagar = true; es.gasta = false; }
  if (es.ahorra && /(?<![a-z])(?:apart|separ|reserv)/.test(n) && /(?<![a-z])para(?![a-z])/.test(n) && !menciones.some((x) => x.id === 'caja')) { es.porPagar = true; es.gasta = false; }
  if (es.saca && /(?<![a-z])saca(?:r)?le(?![a-z])/.test(v)) es.resta = true;
  if (es.agrega && (es.ahorra || es.mueve || es.gasta || es.recibe || es.compra || es.vende || es.saca || es.resta)) es.agrega = false;
  if (sinVerbo && heredado.es) Object.assign(es, heredado.es);
  const deAntes = sinVerbo && heredado.es ? heredado.cuenta : null; // misma cuenta solo si sigue la misma lista
  if (es.porPagar && !/(?<![a-z])(?:pague|pagado|gaste)(?![a-z])/.test(v)) es.gasta = false;
  const fecha = buscarFecha(n, ctx.hoy, es.porPagar && !es.gasta);
  const extra = fecha ? { fecha: fecha.fecha } : heredado.fecha ? { fecha: heredado.fecha } : {};
  const tramos = [
    ...montos.map((m) => [m.desde, m.hasta]), ...menciones.map((m) => [m.desde, m.hasta]),
    ...(fecha ? [[fecha.desde, fecha.hasta]] : []),
    ...RE_VERBO_CUALQUIERA.flatMap((r) => [...n.matchAll(new RegExp(r.source, 'g'))].map((m) => [m.index, m.index + m[0].length])),
    ...[...n.matchAll(/(?<![a-z])(?:cada un[oa]|c\/u|mensual(?:es|mente)?|todos los meses|por mes|(?:de )?cada mes|(?:un |una |el |la |otro |otra )?(?:nuev[oa] )?(?:gasto|ingreso|pago|vencimiento|deuda)(?: nuev[oa])?(?: pendiente)?)(?![a-z])/g)].map((m) => [m.index, m.index + m[0].length]),
  ];
  for (const x of montos) { // la palabra pegada al monto ("por 3000", "5 mil y pico") no es la nota
    const a = n.slice(0, x.desde).match(/(?<![a-z])(?:a|por|con|de|en|como|unos|unas)\s+$/);
    if (a) tramos.push([a.index, x.desde]);
    const d = n.slice(x.hasta).match(/^\s+y (?:pico|algo)(?![a-z])/);
    if (d) tramos.push([x.hasta, x.hasta + d[0].length]);
  }
  if (es.porPagar) for (const x of n.matchAll(/(?<![a-z\d])(?:en )?(?:\d+|[a-z]+) cuotas(?: de)?(?![a-z])/g)) tramos.push([x.index, x.index + x[0].length]);
  for (const x of n.matchAll(/(?<![a-z])(?:me |nos )?(?:fui|fuimos|estuve|sali|salimos)(?![a-z])/g)) tramos.push([x.index, x.index + x[0].length]);
  const nota = () => sacarNota(original, n, tramos);
  const memoria = { es, paga: PAGUE.test(v) || (sinVerbo && Boolean(heredado.paga)), fecha: extra.fecha, cuenta: menciones[0]?.id ?? null, sinCuenta: !menciones.length, heredaVerbo: sinVerbo && Boolean(heredado.es) };
  // Si no dijiste con qué cuenta, se marca como supuesta: la app te la pregunta en vez de elegir sola.
  const supone = !menciones.some((x) => x.id !== 'caja') && !deAntes && (menciones.length > 0 || !/(?<![a-z])(?:transfer|transfir|deposit)/.test(n));
  const marcar = (a) => {
    if (supone && a.cuenta === ctx.preferida && (['gasto', 'ingreso', 'pago'].includes(a.tipo) || (a.tipo === 'movimiento' && a.destino === 'caja'))) a.supuesta = true;
    return a;
  };
  const listo = (...acciones) => ({ acciones: acciones.map(marcar), memoria });
  const m = montos[0];

  // Un pago que ya estaba en "Por pagar"
  const pago = buscarPago(n, ctx, sinVerbo && heredado.paga);
  if (pago && !es.porPagar) {
    const cuenta = menciones[0]?.id ?? ctx.preferida;
    return listo({ tipo: 'pago', pago: pago.id, nota: pago.nombre, cuenta, moneda: pago.moneda, monto: m?.valor ?? pago.monto, ...extra });
  }

  const foranea = montos.find((x) => x.moneda === 'USD' || x.moneda === 'EUR');
  const mencionForanea = n.match(new RegExp(`(?<![a-z])(?:(${DOLAR})|(${EURO}))(?![a-z])`));
  if (!m) {
    if (sinVerbo && !heredado.es) return { nada: true, memoria };
    return { falta: 'monto', memoria };
  }
  const moneda = m.moneda ?? 'ARS';

  // Pago a futuro
  if (es.porPagar) {
    const c = n.match(/(?<![a-z\d])(\d+|[a-z]+) cuotas(?![a-z])/);
    const cuotas = c ? Number(c[1]) || PALABRAS[c[1]] || null : null;
    // "120 lucas en 6 cuotas" es el total; "6 cuotas de 20 lucas" es cada una.
    const monto = cuotas > 1 && c.index > m.desde ? Math.round((m.valor / cuotas) * 100) / 100 : m.valor;
    return listo({ tipo: 'porPagar', nota: nota() || 'Pago', monto, moneda, fecha: fecha?.fecha ?? null, mensual: Boolean(cuotas) || /todos los meses|por mes|cada mes|mensual/.test(n), ...(cuotas ? { cuotas } : {}) });
  }

  // Compra o venta de dólares / euros
  const cambiaMoneda = (foranea || mencionForanea) && (es.compra || es.vende || es.cambia) && !(es.compra && foranea && /(?<![a-z])(?:con|por|a|en)\s+(?:usd|u\$s)?\s*$/.test(n.slice(0, foranea.desde)) && montos.length === 1);
  if (cambiaMoneda) {
    const mon = foranea ? foranea.moneda : mencionForanea[1] ? 'USD' : 'EUR';
    const hoyVale = ctx.cot?.[mon]?.hoy ?? null;
    const otro = montos.find((x) => x !== foranea);
    let cantidad = foranea?.valor ?? null;
    let pesos = null;
    let estimado = false;
    if (foranea && otro) {
      const conA = /(?<![a-z])a\s*\$?\s*$/.test(n.slice(0, otro.desde)) || /^\s*(?:cada un[oa]|c\/u)/.test(n.slice(otro.hasta));
      const r = hoyVale ? otro.valor / hoyVale : null;
      const esPrecio = cantidad === 1 || (r ? r > 0.4 && r < 2.5 : conA);
      pesos = esPrecio ? otro.valor * cantidad : otro.valor;
    } else if (foranea) {
      if (!hoyVale) return { falta: 'monto', memoria };
      pesos = foranea.valor * hoyVale;
      estimado = true;
    } else {
      if (!hoyVale) return { falta: 'monto', memoria };
      pesos = otro.valor;
      cantidad = Math.round((pesos / hoyVale) * 100) / 100;
      estimado = true;
    }
    pesos = Math.round(pesos * 100) / 100;
    const vende = es.vende || (es.cambia && Boolean(foranea) && !es.compra && !(otro && otro.desde < foranea.desde));
    const caja = menciones.find((x) => x.id === 'caja');
    const otraCuenta = menciones.find((x) => x.id !== 'caja');
    if (vende) {
      const tiene = (id) => (ctx.saldos?.[id]?.[mon] ?? 0) >= cantidad;
      const origen = caja || tiene('caja') ? 'caja' : ctx.cuentas.find((c) => tiene(c.id))?.id ?? 'caja';
      return listo({ tipo: 'movimiento', cuenta: origen, destino: otraCuenta?.id ?? cuentaFisica(ctx) ?? ctx.preferida, moneda: mon, monto: cantidad, monedaDestino: 'ARS', montoDestino: pesos, nota: 'Vendí dólares'.replace('dólares', mon === 'EUR' ? 'euros' : 'dólares'), estimado, ...extra });
    }
    return listo({ tipo: 'movimiento', cuenta: otraCuenta?.id ?? ctx.preferida, destino: 'caja', moneda: 'ARS', monto: pesos, monedaDestino: mon, montoDestino: cantidad, nota: mon === 'EUR' ? 'Compré euros' : 'Compré dólares', estimado, ...extra });
  }

  // Cambio con otra persona: "le di 20 lucas en efectivo y me transfirió"
  if ((es.da || V('di|transferi|pase|mande').test(n)) && es.recibe) {
    const pDa = (n.match(VERBOS.da) ?? n.match(V('di|transferi|pase|mande')));
    const pRec = n.match(VERBOS.recibe);
    const lado = (v, o) => {
      const fin = o.index > v.index ? o.index : n.length;
      const c = menciones.find((x) => x.desde >= v.index && x.desde < fin);
      if (c) return c.id;
      return /transf|deposit|gir/.test(v[0]) ? cuentaVirtual(ctx) : null;
    };
    let sale = lado(pDa, pRec);
    let entra = lado(pRec, pDa);
    if (sale && (!entra || entra === sale)) entra = opuesta(sale, ctx);
    else if (entra && !sale) sale = opuesta(entra, ctx);
    if (sale && entra && sale !== entra) return listo({ tipo: 'movimiento', cuenta: sale, destino: entra, moneda, monto: m.valor, nota: nota(), ...extra });
  }

  // "Tengo 50 lucas en Brubank": corrige el saldo
  if (es.tiene && !es.gasta && !es.recibe && !es.mueve && !es.saca && !es.ahorra && !es.da) {
    if (menciones.length) return listo({ tipo: 'saldo', cuenta: menciones[0].id, moneda, monto: m.valor });
  }

  // Ahorrar: a la caja fuerte
  const aCaja = menciones.find((x) => x.id === 'caja' && x.prep !== 'de' && x.prep !== 'del' && x.prep !== 'desde');
  if (es.ahorra || ((es.mueve || es.agrega) && aCaja)) {
    const destinoOtro = menciones.find((x) => x.id !== 'caja' && /^(?:en|a|al)$/.test(x.prep ?? '') && !aCaja && tipoDe(x.id, ctx) !== 'fisico');
    const origen = menciones.find((x) => x.id !== 'caja' && x !== destinoOtro);
    if (!destinoOtro) {
      const base = { tipo: 'movimiento', destino: 'caja', moneda, monto: m.valor, nota: nota(), ...extra };
      if (moneda !== 'ARS' && !origen) {
        const con = ctx.cuentas.find((c) => c.tipo !== 'caja' && (ctx.saldos?.[c.id]?.[moneda] ?? 0) >= m.valor);
        if (con) return listo({ ...base, cuenta: con.id });
        if (/(?<![a-z])(?:ya (?:los |las )?ten[ig]|no los compre|regal|me (?:los )?dieron|me (?:los )?dio|cobre|gane|encontre|solo (?:sum|agreg))/.test(n)) {
          return listo({ tipo: 'ingreso', cuenta: 'caja', moneda, monto: m.valor, nota: /regal/.test(n) ? 'Regalo' : 'Ahorro', ...extra });
        }
        const vale = ctx.cot?.[moneda]?.hoy;
        const precio = montos[1]?.valor;
        const yaTenia = { tipo: 'ingreso', cuenta: 'caja', moneda, monto: m.valor, nota: nota() || 'Ahorro', ...extra };
        const compro = { ...base, moneda: 'ARS', cuenta: ctx.preferida, monto: Math.round(m.valor * (precio ?? vale ?? 0) * 100) / 100, monedaDestino: moneda, montoDestino: m.valor, nota: moneda === 'EUR' ? 'Compré euros' : 'Compré dólares', estimado: !precio };
        if (!compro.monto) return listo(yaTenia);
        const opciones = [{ texto: 'Los compré con pesos', acciones: [marcar(compro)] }, { texto: 'Ya los tenía, solo sumalos', acciones: [yaTenia] }];
        if (precio) return listo(compro);
        return { pregunta: `¿Esos ${moneda === 'EUR' ? 'euros' : 'dólares'} los compraste con pesos o ya los tenías?`, opciones: es.agrega ? opciones.reverse() : opciones, memoria };
      }
      return listo({ ...base, cuenta: origen?.id ?? ctx.preferida, ...(origen ? {} : { sumable: true }) });
    }
    return listo({ tipo: 'movimiento', cuenta: origen?.id ?? opuesta(destinoOtro.id, ctx), destino: destinoOtro.id, moneda, monto: m.valor, nota: nota(), ...extra });
  }

  // "Agregá 5000 a efectivo"
  if (es.agrega) {
    const de = menciones.find((x) => /^(?:de|del|desde)$/.test(x.prep ?? ''));
    const a = menciones.find((x) => x !== de);
    if (a && de) return listo({ tipo: 'movimiento', cuenta: de.id, destino: a.id, moneda, monto: m.valor, nota: nota(), ...extra });
    if (a) return listo({ tipo: 'ingreso', cuenta: a.id, moneda, monto: m.valor, nota: nota(), ...extra });
    const base = { cuenta: ctx.preferida, moneda, monto: m.valor, nota: nota(), ...extra };
    return { pregunta: '¿Los gastaste o te entraron?', opciones: [{ texto: 'Los gasté', acciones: [marcar({ tipo: 'gasto', ...base })] }, { texto: 'Me entraron', acciones: [marcar({ tipo: 'ingreso', ...base })] }], memoria };
  }

  // "Restale 5000 a Brubank", "saqué 5000 de efectivo": salió de ahí, no fue al bolsillo.
  const unaSola = menciones.length === 1 && menciones[0].id !== 'caja' ? menciones[0] : null;
  if (unaSola && (es.resta || (es.saca && tipoDe(unaSola.id, ctx) === 'fisico' && /^(?:de|del|desde|a|al)$/.test(unaSola.prep ?? '')))) {
    return listo({ tipo: 'gasto', cuenta: unaSola.id, moneda, monto: m.valor, nota: nota(), ...extra });
  }

  // Sacar plata: de la caja fuerte o del cajero
  if (es.saca || (es.resta && menciones.some((x) => x.id === 'caja'))) {
    const caja = menciones.find((x) => x.id === 'caja');
    const otra = menciones.find((x) => x.id !== 'caja');
    const destino = otra && tipoDe(otra.id, ctx) === 'fisico' ? otra.id : cuentaFisica(ctx);
    let monCaja = m.moneda;
    if (!monCaja) monCaja = (ctx.saldos?.caja?.ARS ?? 0) < m.valor && (ctx.saldos?.caja?.USD ?? 0) >= m.valor ? 'USD' : 'ARS';
    const deCaja = (tipo, dest) => ({ tipo, cuenta: 'caja', ...(dest ? { destino: dest } : {}), moneda: monCaja, monto: m.valor, nota: nota(), ...extra });
    if (caja) {
      if (es.gasta || es.compra) return listo(deCaja('gasto'));
      if (otra) return listo(deCaja('movimiento', otra.id));
      return { pregunta: 'Lo que sacaste de la caja, ¿ya lo gastaste o lo tenés encima?', opciones: [{ texto: 'Lo tengo encima', acciones: [deCaja('movimiento', destino)] }, { texto: 'Ya lo gasté', acciones: [deCaja('gasto')] }], memoria };
    }
    const cajero = { tipo: 'movimiento', cuenta: otra && otra.id !== destino ? otra.id : cuentaVirtual(ctx), destino, moneda, monto: m.valor, nota: nota(), ...extra };
    if (otra) return listo(cajero);
    return { pregunta: '¿De dónde la sacaste?', opciones: [{ texto: 'Del cajero', acciones: [cajero] }, { texto: 'De la caja fuerte', acciones: [deCaja('movimiento', destino)] }], memoria };
  }

  // Mover entre cuentas propias
  const aOtraPersona = es.da || (es.mueve && !es.cambia && !menciones.some((x) => /^(?:a|al|en|hacia|para)$/.test(x.prep ?? '')) && menciones.length < 2);
  if (es.cambia || (es.mueve && !aOtraPersona && !es.gasta)) {
    let [a, b] = menciones;
    let sale = null;
    let entra = null;
    if (a && b) {
      const alReves = /^(?:a|al|hacia|para)$/.test(a.prep ?? '') || /^(?:de|del|desde)$/.test(b.prep ?? '');
      [sale, entra] = alReves ? [b.id, a.id] : [a.id, b.id];
    } else if (a) {
      const esDestino = es.cambia ? /^(?:a|al|por|hacia|para)$/.test(a.prep ?? '') : /^(?:a|al|en|hacia|para)$/.test(a.prep ?? '');
      if (esDestino) {
        entra = a.id;
        const otraVirtual = /(?<![a-z])(?:transf[a-z]+|carg[a-z]+)(?![a-z])/.test(n) && esVirtual(a.id, ctx)
          ? (ctx.preferida !== a.id && esVirtual(ctx.preferida, ctx) ? ctx.preferida : ctx.cuentas.find((c) => c.tipo === 'virtual' && c.id !== a.id)?.id) : null;
        sale = otraVirtual ?? opuesta(a.id, ctx);
      } else { sale = a.id; entra = opuesta(a.id, ctx); }
      b = null;
    }
    if (sale && entra && sale !== entra) return listo({ tipo: 'movimiento', cuenta: sale, destino: entra, moneda, monto: m.valor, nota: nota(), ...extra });
    if (es.cambia) {
      const mov = (x, y) => [{ tipo: 'movimiento', cuenta: x, destino: y, moneda, monto: m.valor, nota: '', ...extra }];
      return { pregunta: '¿Qué cambiaste?', opciones: [{ texto: 'Efectivo por transferencia', acciones: mov(cuentaFisica(ctx), cuentaVirtual(ctx)) }, { texto: 'Transferencia por efectivo', acciones: mov(cuentaVirtual(ctx), cuentaFisica(ctx)) }], memoria };
    }
  }

  // Lo que entra
  if ((es.recibe || es.vende) && !es.compra) {
    const porTransferencia = /transf|deposit|gir/.test(n.match(VERBOS.recibe)?.[0] ?? '') ? cuentaVirtual(ctx) : null;
    return listo({ tipo: 'ingreso', cuenta: menciones[0]?.id ?? porTransferencia ?? deAntes ?? ctx.preferida, moneda, monto: m.valor, nota: nota(), ...extra });
  }

  // Lo que sale. Sin verbo ("súper 5000") también es un gasto.
  const texto = nota();
  const sinPista = sinVerbo && !heredado.es;
  if (sinPista && !texto) {
    const cuenta = menciones[0]?.id ?? ctx.preferida;
    const base = { cuenta, moneda, monto: m.valor, nota: '', ...extra };
    return { pregunta: '¿Los gastaste o te entraron?', opciones: [{ texto: 'Los gasté', acciones: [marcar({ tipo: 'gasto', ...base })] }, { texto: 'Me entraron', acciones: [marcar({ tipo: 'ingreso', ...base })] }], memoria };
  }
  const transfiere = /(?<![a-z])transferi/.test(n) ? cuentaVirtual(ctx) : null;
  return listo({ tipo: 'gasto', cuenta: menciones[0]?.id ?? transfiere ?? deAntes ?? ctx.preferida, moneda, monto: m.valor, nota: texto, ...extra });
}

// ---------- Partir "gasté 5 en súper, 3 en nafta y cobré 20" en pedazos ----------
function partir(texto, ctx) {
  const n = normalizar(texto);
  const montos = buscarMontos(n);
  const cortes = [];
  for (const m of n.matchAll(/[,.;]+(?=\s|$)|\n+|(?<![a-z])(?:y|e|despues|luego|ademas|tambien|mas(?=\s+\$?\d))(?![a-z])/g)) {
    if (montos.some((x) => m.index >= x.desde && m.index < x.hasta)) continue;
    cortes.push([m.index, m.index + m[0].length]);
  }
  const trozos = [];
  let desde = 0;
  for (const [a, b] of [...cortes, [texto.length, texto.length]]) {
    trozos.push(texto.slice(desde, a));
    desde = b;
  }
  let paga = false; // "pagué inglés y el gimnasio": el segundo también es un pago
  const valeSolo = (t) => {
    const s = sinNombres(normalizar(t), ctx);
    if (PAGUE.test(s)) paga = true;
    else if (Object.values(VERBOS).some((v) => v.test(s))) paga = false;
    return buscarMontos(s).length > 0 || Boolean(buscarPago(normalizar(t), ctx, paga));
  };
  const partes = [];
  let suelto = '';
  for (const t of trozos) {
    if (!t.trim()) continue;
    if (!valeSolo(t)) {
      // Sin monto: completa al anterior ("...y los guardé en la caja") o al que viene ("ayer fui al súper, gasté 5000").
      if (partes.length) partes[partes.length - 1] += ` y ${t.trim()}`;
      else suelto += `${t.trim()} `;
      continue;
    }
    const previo = partes.at(-1);
    const s = normalizar(t);
    if (previo) {
      const a = normalizar(previo);
      const ma = buscarMontos(a);
      const mb = buscarMontos(s);
      // "le di 20 lucas en efectivo y me transfirió 20 lucas": es un solo cambio.
      const cambio = ma[0] && mb[0] && ma[0].valor === mb[0].valor && ((VERBOS.da.test(a) && VERBOS.recibe.test(s)) || (VERBOS.recibe.test(a) && VERBOS.da.test(s)));
      // "compré 100 dólares y pagué 165000" / "a 1650": también.
      const precio = ma.length === 1 && ma[0].moneda && ma[0].moneda !== 'ARS' && VERBOS.compra.test(a) && mb.length === 1 && mb[0].moneda !== ma[0].moneda && /^\s*(?:a|los pague|pague|me costaron|me salieron)\s*\$?\s*[\d.,a-z ]+(?:pesos|cada uno)?\s*$/.test(s);
      const venta = ma.length === 1 && ma[0].moneda && ma[0].moneda !== 'ARS' && (VERBOS.vende.test(a) || VERBOS.cambia.test(a)) && VERBOS.recibe.test(s) && mb.length === 1 && mb[0].moneda !== ma[0].moneda;
      if (cambio || precio || venta) { partes[partes.length - 1] += ` y ${t.trim()}`; continue; }
    }
    partes.push(suelto + t.trim());
    suelto = '';
  }
  if (suelto && !partes.length) partes.push(suelto.trim());
  return partes;
}

// ---------- Errores de tipeo ----------
const VERBOS_BIEN = ['gaste', 'gasto', 'pague', 'compre', 'cobre', 'ahorre', 'guarde', 'saque', 'cambie', 'agrega', 'agregue', 'agregar', 'agregale', 'transferi', 'deposite', 'retire', 'vendi', 'recibi', 'guarda', 'cuanto', 'borra', 'pagaron'];
const COSAS_BIEN = ['efectivo', 'dolares', 'transferencia', 'mercado', 'brubank'];
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
// "gsate 5 lucas en efectvo" → "gaste 5 lucas en efectivo". Solo toca verbos al principio y nombres de cuentas.
export function corregirTipeo(texto, ctx) {
  const n = normalizar(texto);
  const conVerbo = RE_VERBO_CUALQUIERA.some((v) => v.test(n));
  const cosas = [...COSAS_BIEN, ...ctx.cuentas.flatMap((c) => normalizar(c.nombre).split(/\s+/))].filter((c) => c.length >= 6);
  let orden = 0;
  const conLucas = texto.replace(/(\d\s*)(l[a-z]{2,5})(?![a-z])/gi, (todo, num, w) => (normalizar(w) !== 'luca' && distancia(normalizar(w), 'lucas') === 1 ? `${num}lucas` : todo));
  return conLucas.replace(/[\p{L}]+/gu, (palabra) => {
    const p = normalizar(palabra);
    orden += 1;
    if (['dolores', 'gato', 'gata', 'gatos', 'gastos', 'pagos', 'sauce', 'cobro', 'pasto'].includes(p)) return palabra;
    const parecida = (lista) => lista.find((v) => v !== p && v[0] === p[0] && distancia(v, p) <= (v.length >= 8 ? 2 : 1));
    if (!conVerbo && orden <= 2 && p.length >= 4 && !VERBOS_BIEN.includes(p)) return parecida(VERBOS_BIEN) ?? palabra;
    if (p.length >= 6 && !cosas.includes(p) && !RE_VERBO_CUALQUIERA.some((v) => v.test(p))) return parecida(cosas) ?? palabra;
    return palabra;
  });
}

export function entender(texto, ctxCrudo) {
  const limpio = String(texto ?? '').normalize('NFC').slice(0, 600).trim();
  if (!limpio) return { nada: true };
  const ctx = { hoy: new Date(), pagos: [], ...ctxCrudo };
  const n = normalizar(limpio);
  if (!buscarMontos(n).length && /(?<![a-z])(?:deshac[a-z]*|borra(?:lo|r|me)?|elimina(?:lo|r)?|anula(?:lo|r)?|cancela(?:lo|r)?|me equivoque|estaba mal)(?![a-z])/.test(n)) return { deshacer: true };

  const acciones = [];
  let previa = null;
  let grupo = []; // gastos seguidos con el mismo verbo: "5 en súper y 3 en nafta con efectivo"
  const partes = partir(limpio, ctx);
  for (const parte of partes) {
    const r = entenderParte(parte, ctx, previa ?? {});
    if (!r.acciones) {
      // Una duda sola se pregunta; en una lista larga se avisa cuál no se entendió.
      if (partes.length === 1) { const { memoria, ...resto } = r; return resto; }
      if (r.opciones) { acciones.push({ ...r.opciones[0].acciones[0], dudosa: true }); previa = { ...r.memoria }; grupo = []; continue; }
      acciones.push({ tipo: 'duda', texto: parte });
      continue;
    }
    const mem = r.memoria;
    if (!mem.heredaVerbo) grupo = [];
    if (mem.sinCuenta) grupo.push(...r.acciones.filter((a) => a.tipo === 'gasto' || a.tipo === 'ingreso'));
    else if (mem.heredaVerbo) { for (const a of grupo) { a.cuenta = mem.cuenta; delete a.supuesta; } grupo = []; }
    acciones.push(...r.acciones);
    previa = { es: mem.es, paga: mem.paga, fecha: mem.fecha, cuenta: mem.cuenta ?? (mem.heredaVerbo ? previa?.cuenta : null) };
  }
  const validas = acciones.filter((a) => a.tipo !== 'duda');
  if (!validas.length) return { nada: true };
  return { acciones };
}
