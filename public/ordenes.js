// Todo lo que le podés pedir a Coin además de anotar plata: preguntas, ajustes, y corregir o borrar lo cargado.
// Igual que entender.js, no guarda nada: devuelve qué hay que hacer y la app lo muestra o lo hace.
//
// interpretar(texto, ctx) devuelve lo mismo que entender(), o además:
//   { consulta, ... }   una pregunta
//   { orden: { tipo, ... } }   algo para cambiar en la app
//   { corregir: { monto, moneda, cuenta, fecha, nota } }   cambia lo que está por anotarse o lo último
//   { si: true } / { no: true }   respuesta corta
//   { aviso: 'texto' }   entendió, pero no corresponde anotar nada
import { entender, normalizar, buscarMontos, buscarCuentas, buscarFecha, corregirTipeo, sinNombres, escapar, iso, VERBOS, DOLAR, EURO } from './entender.js';

const V = (p) => new RegExp(`(?<![a-z])(?:${p})(?![a-z])`);
const CAMBIAR = 'cambia(?:r|le|me|lo|la|rle)?|modifica(?:r|le|me|lo|la)?|edita(?:r|le|me|lo|la)?|corregi(?:r|le|me|lo|la)?|actualiza(?:r|le|me|lo|la)?|arregla(?:r|le|me|lo|la)?|pone(?:r|le|me|lo|la)?|cambies|modifiques|corrijas|pongas';
const BORRAR = 'borr(?:a|ar|ame|alo|ala|arlo|arla|es|e)|elimin(?:a|ar|ame|alo|ala|arlo|es|e)|anul(?:a|ar|ame|alo|ala|es|e)|cancel(?:a|ar|ame|alo|ala|es|e)|quit(?:a|ar|ame|alo|ala|es|e)|sac(?:a|ar|ame|alo|ala)|saques';
const APAGAR = 'sac(?:a|ar|ale|ame|alos|alas)|saques|apag(?:a|ar|ues|ame|alos)|desactiv(?:a|ar|es|ame)|quit(?:a|ar|es|ame|ale)|silenci(?:a|ar|o)|mute(?:a|ar|alo)?|sin|no quiero|basta de';
const PRENDER = 'prend(?:e|er|as|eme|elos)|activ(?:a|ar|es|ame|alos)|pon(?:e|er|gas|eme|ele|elos)|encend(?:e|er)|con|quiero|volve(?:r)? a poner';

const limpiarPuntas = (t) => t.replace(/^[\s"'“”.,;:!?¡¿]+|[\s"'“”.,;:!?¡¿]+$/g, '');
const mayuscula = (t) => (t ? t.charAt(0).toLocaleUpperCase('es') + t.slice(1) : '');
const chicoEsMiles = (m) => (!m.moneda && m.digito && m.valor < 200 ? { ...m, valor: m.valor * 1000 } : m);

// "Che Coin, podrías agregar...": la cortesía no cambia lo que pedís.
export function sinCortesia(texto) {
  let t = limpiarPuntas(texto);
  for (let antes = null; antes !== t;) {
    antes = t;
    const m = normalizar(t).match(/^(?:che|hola|holis|buenas|ey|hey|coin|bueno|dale|ok|por favor|porfa|please|a ver|mira|escucha|te pido|(?:me )?(?:podes|podras|podrias|puedes)|(?:quiero|quisiera|necesito|me gustaria) que(?: me)?|(?:quiero|quisiera|necesito|me gustaria)(?= (?:ahorr|compr|vend|gast|agreg|sum|anot|cambi|borr|elimin|sac|quit|pon|ver|pas|modif|corr|edit|crear|abrir|guard|regist|activ|desac|prend|apag)))[\s,.:!]+/);
    if (m && m[0].length < t.length) t = limpiarPuntas(t.slice(m[0].length));
  }
  return t.replace(/[\s,]+(?:por favor|porfa|please|gracias|coin)$/i, '');
}

// ---------- Preguntas ----------
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function periodo(n, hoy) {
  const d = (a, m, x) => iso(new Date(a, m, x));
  const [a, m, x] = [hoy.getFullYear(), hoy.getMonth(), hoy.getDate()];
  if (V('ayer').test(n) && !V('antes de ayer').test(n)) return { desde: d(a, m, x - 1), hasta: d(a, m, x - 1), texto: 'Ayer' };
  if (V('hoy').test(n)) return { desde: d(a, m, x), hasta: d(a, m, x), texto: 'Hoy' };
  const lunes = x - ((hoy.getDay() + 6) % 7);
  if (/semana (?:pasada|anterior)/.test(n)) return { desde: d(a, m, lunes - 7), hasta: d(a, m, lunes - 1), texto: 'La semana pasada' };
  if (V('semana').test(n)) return { desde: d(a, m, lunes), hasta: d(a, m, x), texto: 'Esta semana' };
  if (/mes (?:pasado|anterior)/.test(n)) return { desde: d(a, m - 1, 1), hasta: d(a, m, 0), texto: 'El mes pasado' };
  const i = MESES.findIndex((q) => V(q).test(n));
  if (i >= 0) { const an = i > m ? a - 1 : a; return { desde: d(an, i, 1), hasta: d(an, i + 1, 0), texto: `En ${MESES[i]}` }; }
  if (/este ano/.test(n)) return { desde: d(a, 0, 1), hasta: d(a, m, x), texto: 'Este año' };
  if (/en total|desde siempre|hasta ahora/.test(n)) return { desde: '0000-01-01', hasta: d(a, m, x), texto: 'En total' };
  return { desde: d(a, m, 1), hasta: d(a, m, x), texto: 'Este mes' };
}
const PALABRAS_PERIODO = `hoy|ayer|(?:en )?(?:esta|la) semana(?: pasada| anterior)?|(?:en )?(?:este|el) mes(?: pasado| anterior)?|(?:en )?(?:${MESES.join('|')})|(?:en )?este ano|en total|hasta ahora|desde siempre`;

function consulta(n, ctx) {
  const moneda = n.match(new RegExp(`(?<![a-z])(?:(${DOLAR}|blue|oficial|mayorista)|(${EURO}))(?![a-z])`));
  const pregunta = V('cuant[oa]s?|que saldo|cual(?:es)?|como (?:vengo|estoy|ando|voy)|en que|que (?:es lo que )?(?:tengo|debo|hay|me falta|gaste|cobre|anotaste|cargue|fue)|a como|precio|cotizacion|decime|mostrame|resumen|resumime').test(n);
  if (!pregunta) return null;
  const montos = buscarMontos(n);
  if (moneda && V('cuant[oa]s?|convert(?:i|ir)').test(n) && montos.length === 1 && !V('gaste|cobre').test(n)) {
    const x = montos[0];
    return { consulta: 'convertir', monto: x.valor, desde: x.moneda ?? 'ARS', a: x.moneda && x.moneda !== 'ARS' ? 'ARS' : moneda[2] ? 'EUR' : 'USD' };
  }
  if (montos.length && !V('cuant[oa]s?').test(n)) return null;
  if (moneda && /(?:a cuanto|a como|cuanto (?:esta|vale|sale|cuesta|cotiza)|precio|cotizacion|como esta)/.test(n)) return { consulta: 'cotizacion' };
  if (/que (?:podes|sabes|puedo)|(?<![a-z])ayuda/.test(n)) return { consulta: 'ayuda' };
  if (/(?:tengo que pagar|debo|falta pagar|por pagar|vencimientos?|pagos? pendientes?|proximos? pagos?|mis pagos|los pagos|se me viene)/.test(n)) return { consulta: 'porPagar' };
  if (V('meta|objetivo').test(n)) return { consulta: 'meta' };
  if (/ultim[oa]s?|(?:cosas|que) (?:anotaste|cargue)/.test(n) && !V('cuant[oa]s?').test(n)) return { consulta: 'ultimos' };
  if (/(?:en que|donde|que es lo que) (?:mas )?(?:gaste|gasto|se me|gastamos)/.test(n) || /resumen|resumime/.test(n)) return { consulta: 'top', ...periodo(n, ctx.hoy) };
  if (V('gaste|gasto|gastamos|gastos|gastado|gastando|se me fue|pague').test(sinNombres(n, ctx))) {
    const que = n.match(/(?:gaste|gasto|gastado|gastando|fue|pague|gastamos)(?: yo)?\s+(?:en|de|con)\s+(.+)$/)?.[1]
      ?? n.match(/(?:en|de)\s+(.+?)\s+(?:gaste|gasto|llevo gastado|pague)/)?.[1];
    const limpio = (que ?? '').replace(new RegExp(`(?<![a-z])(?:${PALABRAS_PERIODO})(?![a-z])`, 'g'), '').trim().replace(/^(?:en|de|con)\s+/, '').replace(/^(?:el|la|los|las|mi|mis)\s+/, '').replace(/[?!.\s]+$/, '').trim();
    return { consulta: 'gasto', ...(limpio ? { que: limpio } : {}), ...periodo(n, ctx.hoy) };
  }
  if (V('cobre|gane|entro|ingreso|ingresos|me pagaron|recibi').test(n)) return { consulta: 'ingreso', ...periodo(n, ctx.hoy) };
  if (/(?:puedo gastar|libre|me queda para)/.test(n)) return { consulta: 'libre' };
  const c = buscarCuentas(n, ctx).find((x) => !x.sobra);
  if (c?.id === 'caja' || V('ahorre|ahorrado|ahorros|guardado').test(n)) return { consulta: 'caja' };
  if (V('cuant[oa]s?|que saldo|saldo|como (?:vengo|estoy|ando|voy)|tengo|hay').test(n)) return { consulta: 'saldo', cuenta: c && !c.generica ? c.id : null };
  return null;
}

// ---------- Encontrar lo que ya está cargado ----------
function buscarPagoCargado(n, ctx) {
  const lista = ctx.pagosTodos ?? ctx.pagos ?? [];
  const entero = lista.find((p) => V(escapar(normalizar(p.nombre).trim())).test(n));
  if (entero) return entero;
  return lista.find((p) => normalizar(p.nombre).split(/\s+/).some((w) => w.length >= 5 && V(escapar(w)).test(n))) ?? null;
}
const COMUNES = new Set(['pago', 'pagos', 'gasto', 'gastos', 'para', 'compre', 'dolares', 'saldo', 'correccion', 'inicial', 'cuenta', 'efectivo', 'plata', 'ultimo', 'movimiento', 'ingreso']);
// Devuelve los movimientos a los que te podés estar refiriendo, del más nuevo al más viejo.
function buscarMovs(n, ctx) {
  const todos = [...(ctx.movimientos ?? [])].reverse();
  const v = sinNombres(n, ctx);
  const tipo = V('gastos?').test(v) ? 'gasto' : V('ingresos?|cobros?').test(v) ? 'ingreso' : V('ahorros?|cambios?|pases?').test(v) ? 'movimiento' : null;
  let lista = tipo ? todos.filter((m) => m.tipo === tipo) : todos;
  const conNota = lista.filter((m) => normalizar(m.nota ?? '').split(/[^a-z0-9]+/).some((w) => w.length >= 3 && !COMUNES.has(w) && V(escapar(w)).test(n)));
  const montos = buscarMontos(n).map((m) => m.valor).flatMap((x) => (x < 200 ? [x, x * 1000] : [x]));
  const conMonto = lista.filter((m) => montos.includes(m.monto) || montos.includes(m.montoDestino));
  const f = buscarFecha(n, ctx.hoy);
  if (conNota.length) lista = conNota;
  if (conMonto.length) lista = lista.filter((m) => conMonto.includes(m)).length ? lista.filter((m) => conMonto.includes(m)) : conMonto;
  const conFecha = f ? lista.filter((m) => m.fecha === f.fecha) : [];
  if (conFecha.length) lista = conFecha;
  const algo = conNota.length || conMonto.length || conFecha.length;
  const ultimos = n.match(/ultim[oa]s\s+(\d+|dos|tres|cuatro|cinco)/);
  if (ultimos) return { movs: lista.slice(0, { dos: 2, tres: 3, cuatro: 4, cinco: 5 }[ultimos[1]] ?? Math.min(Number(ultimos[1]), 20)), varios: true };
  if (V('ultim[oa]').test(n)) return { movs: lista.slice(0, 1) };
  return { movs: algo ? lista.slice(0, 5) : [] };
}
// Si puede ser más de uno, pregunta cuál.
function conCual({ movs, varios }, armar, pregunta) {
  if (!movs.length) return null;
  if (varios || movs.length === 1) return { orden: armar(movs) };
  return { pregunta, opciones: movs.map((m) => ({ mov: m.id, orden: armar([m]) })) };
}

// Los datos nuevos de una corrección: "6000", "efectivo", "ayer".
function datosNuevos(t, ctx, futura = false) {
  // Lo que viene después de "no" o "en vez de" es lo viejo.
  const n = normalizar(t).replace(/(?:[\s,]+(?:y )?no|\s+en (?:vez|lugar) de)\s+.+$/, (x) => ' '.repeat(x.length));
  const salida = {};
  const m = buscarMontos(n).map(chicoEsMiles)[0];
  if (m) { salida.monto = m.valor; if (m.moneda) salida.moneda = m.moneda; }
  const c = buscarCuentas(n, ctx).find((x) => !x.sobra);
  if (c) salida.cuenta = c.id;
  const f = buscarFecha(n, ctx.hoy, futura);
  if (f) salida.fecha = f.fecha;
  let resto = n;
  for (const x of [m, c, f]) if (x) resto = resto.slice(0, x.desde) + ' '.repeat(x.hasta - x.desde) + resto.slice(x.hasta);
  return { datos: salida, resto: resto.replace(/[^a-z0-9]+/g, ' ').replace(/(?<![a-z])(?:a|al|de|del|en|con|por|el|la|lo|los|las|que|fue|fueron|era|eran|es|son|no|si|sino|y|pesos|desde|me|equivoque|perdon|mejor|realidad|cambialo|cambiala|corregilo|corregi|ponele|pone|ahora|sale|bien|mal|estaba|esta)(?![a-z])/g, ' ').replace(/\s+/g, ' ').trim() };
}

// ---------- Órdenes ----------
function nombreDicho(texto, desde) {
  return mayuscula(limpiarPuntas(texto.slice(desde)).replace(/\s+(?:con\s+\$?\d.*)$/i, '').slice(0, 30));
}

function orden(texto, n, ctx) {
  const montos = buscarMontos(n);
  const cuentaDicha = () => buscarCuentas(n, ctx).find((x) => !x.generica);
  const esBorrar = V(BORRAR).test(n);
  const esCambiar = V(CAMBIAR).test(n);
  let m;

  // --- Ajustes de la app
  if (/^(?:ayuda|help|que (?:podes|sabes|puedo) .*|como (?:funcionas?|te uso|se usa).*)$/.test(n)) return { consulta: 'ayuda' };
  if (!montos.length) {
    if (V('(?:borr|elimin)(?:a|ar|es|ame)\\s+(?:todo|toda la app|todos los datos)|empez(?:a|ar|emos) de (?:cero|nuevo)|resete(?:a|ar)|reinici(?:a|ar)').test(n)) return { orden: { tipo: 'borrarTodo' } };
    if (V('sonidos?|ruidos?|ruiditos?').test(n) || /^(?:callate|silencio)$/.test(n)) {
      if (V(`${APAGAR}|callate|silencio`).test(n)) return { orden: { tipo: 'sonidos', v: false } };
      if (V(PRENDER).test(n)) return { orden: { tipo: 'sonidos', v: true } };
    }
    if (V('animacion(?:es)?|movimiento del fondo').test(n)) {
      if (V(APAGAR).test(n)) return { orden: { tipo: 'animaciones', v: false } };
      if (V(PRENDER).test(n)) return { orden: { tipo: 'animaciones', v: true } };
    }
    if (/(?<![a-z])voz(?![a-z])|(?:habla|lee)(?:me)? en voz/.test(n) || /^(?:habla|hablame|no hables)$/.test(n)) {
      return { orden: { tipo: 'voz', v: !V(`${APAGAR}|no hables`).test(n) } };
    }
    if (V('pin').test(n) || (V('contrasena').test(n) && !V('gaste|pague').test(n))) {
      if (V(BORRAR).test(n) || V(APAGAR).test(n)) return { orden: { tipo: 'sacarPin' } };
      if (esCambiar || V(PRENDER).test(n) || V('crea(?:r)?|agrega(?:r)?').test(n)) return { orden: { tipo: 'ponerPin' } };
    }
    if (V('copia(?: de seguridad)?|backup|respaldo').test(n)) return { orden: { tipo: V('restaur(?:a|ar)|recuper(?:a|ar)|pega(?:r)?|carga(?:r)?').test(n) ? 'restaurar' : 'copia' } };
    if (/(?<![a-z])(?:actualiza|refresca|busca)\w*\s.*(?:cotizacion|dolar|euro|precio)/.test(n)) return { orden: { tipo: 'cotizacion' } };
    if (/(?<![a-z])(?:revis|control|chequ)\w*\s.*saldos?/.test(n)) return { orden: { tipo: 'revisar' } };
    m = n.match(/(?<![a-z])(blue|oficial|mayorista)(?![a-z])/);
    if (m && V('us(?:a|ar|es|ame|emos)|calcul(?:a|ar|es|ame)|cambi(?:a|ar|ame|es)|pon(?:e|er|eme|gas)|pas(?:a|ar|ame|es)|con|quiero').test(n) && !V('cuant[oa]s?|compre|vendi').test(n)) return { orden: { tipo: 'dolar', casa: m[1] } };
    const modelo = V('sombrero|paja|luffy').test(n) ? 'sombrero' : V('gorr(?:a|ita|o)').test(n) ? 'gorrita' : V('facha|fachero|lentes|anteojos').test(n) ? 'facha' : V('clasico|normal|original').test(n) ? 'clasico' : null;
    if (modelo && (V('pon(?:ete|e|er|erte|le|gas)|vesti(?:te)?|us(?:a|ar|es)|modelo|cambi(?:a|ate|ar|es)|quiero|sacate').test(n) || /^(?:modelo )?(?:clasico|gorrita|facha|sombrero(?: de paja)?)$/.test(n))) return { orden: { tipo: 'modelo', id: modelo } };
    m = n.match(/(?:^|\s)(?:llamame|decime(?= [a-z]+$)(?! (?:cuant|que|cual|como|si|el|la|los|mis|a ))|me llamo|mi nombre es|soy)\s+/);
    if (m && m.index === 0) return { orden: { tipo: 'nombre', valor: nombreDicho(texto, m.index + m[0].length) } };
    m = n.match(/^(?:anda(?:te)?|ir|vamos|llevame|mostra(?:me)?|abri(?:me)?|ver|quiero ver|veamos|entra(?:r)?)\s+(?:a |al |en )?(?:la |el |los |las |mis |mi )?(?:pantalla de |seccion de )?(historial|movimientos|grafico|ajustes|configuracion|caja(?: fuerte)?|inicio)$/);
    if (m) return { orden: { tipo: 'ir', vista: /histo|movi|graf/.test(m[1]) ? 'historial' : /ajus|conf/.test(m[1]) ? 'ajustes' : m[1].startsWith('caja') ? 'caja' : 'inicio' } };
  }

  // --- Meta de la caja fuerte
  if ((V('meta|objetivo').test(n) && !V('cuant[oa]s?|falta|llego|cual').test(n)) || /^(?:quiero )?(?:juntar|llegar a)\s/.test(n)) {
    if (esBorrar || V('sin meta').test(n)) return { orden: { tipo: 'meta', meta: null } };
    if (montos[0]) { const x = montos[0]; return { orden: { tipo: 'meta', meta: { monto: x.valor, moneda: x.moneda ?? (x.valor >= 100000 ? 'ARS' : ctx.meta?.moneda ?? 'USD') } } }; }
    return { aviso: '¿De cuánto querés la meta? Decime, por ejemplo: “meta de 1000 dólares”.' };
  }

  // --- Cuentas
  m = n.match(/^(?:crea(?:r|me)?|agrega(?:r|me)?|agregues|suma(?:r|me)?|abri(?:r|me)?|anadi(?:r|me)?|hace(?:r|me)?|nueva)\s+(?:una |otra |la )?(?:nueva )?(cuenta|billetera|alcancia)(?: nueva)?(?: (virtual|fisica|en la mano|de efectivo|de banco))?\s*/);
  if (m) {
    const resto = n.slice(m[0].length).match(/^(?:(?:que se llame|llamada|llamado|con (?:el )?nombre|de nombre|en|para|de|:)\s*)?/)[0].length;
    const nombre = nombreDicho(texto, m[0].length + resto) || (m[1] === 'cuenta' ? '' : mayuscula(m[1]));
    if (!nombre) return { aviso: '¿Cómo se llama la cuenta? Decime, por ejemplo: “agregá la cuenta Ualá”.' };
    if (ctx.cuentas.some((c) => normalizar(c.nombre) === normalizar(nombre))) return { aviso: `Ya tenés una cuenta ${nombre}.` };
    return { orden: { tipo: 'crearCuenta', nombre, fisico: m[1] === 'alcancia' || /fisica|mano|efectivo/.test(m[2] ?? '') || V('alcancia').test(n), ...(montos[0] ? { saldo: chicoEsMiles(montos[0]).valor, moneda: montos[0].moneda ?? 'ARS' } : {}) } };
  }
  m = n.match(/^renombra(?:r|me|le)?\s+(?:la cuenta |a |el pago |el )*(.+?)\s+(?:a|por|como)\s+/)
    ?? n.match(/^(?:cambia(?:r|le|me|rle)?|pone(?:r|le)?|modifica(?:r|le)?)\s+el nombre\s+(?:a |de |del |al )?(?:la cuenta |cuenta |pago )*(.+?)\s+(?:a|por|como)\s+/)
    ?? n.match(/^(?:que\s+)?(?:la cuenta\s+|a\s+)?(.+?)\s+(?:ahora\s+)?(?:se llama|se llame|llamalo|llamala|ponele de nombre)\s+/);
  if (m) {
    const nuevo = nombreDicho(texto, m[0].length);
    const c = buscarCuentas(m[1], ctx).find((x) => !x.generica);
    if (c?.id === 'caja') return { aviso: 'La caja fuerte no cambia de nombre, es la única fija.' };
    if (c && nuevo) return { orden: { tipo: 'renombrarCuenta', cuenta: c.id, nombre: nuevo } };
    const p = buscarPagoCargado(m[1], ctx);
    if (p && nuevo) return { orden: { tipo: 'editarPago', pago: p.id, cambios: { nombre: nuevo } } };
  }
  if (esBorrar && !montos.length && V('cuenta').test(n)) {
    const c = cuentaDicha();
    if (c?.id === 'caja') return { aviso: 'La caja fuerte no se puede borrar.' };
    if (c) return { orden: { tipo: 'borrarCuenta', cuenta: c.id } };
  }

  // --- "Brubank tiene 50 lucas", "poné efectivo en cero", "corregí el saldo de efectivo a 30 lucas"
  const nombradas = buscarCuentas(n, ctx).filter((x) => !x.generica);
  if (nombradas.length === 1 && (esCambiar || V('ajust(?:a|ar|ame|es)|dej(?:a|ar|ame)|saldo|tiene|quedo|quedaron').test(n)) && !V('gaste|pague|cobre').test(n)) {
    const cola = n.slice(nombradas[0].hasta);
    if (/^\s*(?:ahora\s+)?(?:a|en|tiene|con|hay|quedo(?: en)?|quedaron)\s/.test(cola)) {
      const x = buscarMontos(cola).map(chicoEsMiles)[0];
      const cero = /(?<![a-z\d])(?:cero|0)(?![\d.,])/.test(cola);
      if (x || cero) return { acciones: [{ tipo: 'saldo', cuenta: nombradas[0].id, moneda: x?.moneda ?? (new RegExp(`(?<![a-z])(?:${DOLAR})(?![a-z])`).test(cola) ? 'USD' : 'ARS'), monto: x?.valor ?? 0 }] };
    }
  }

  // --- Lo que está "Por pagar"
  const pago = buscarPagoCargado(n, ctx);
  const v = sinNombres(n, ctx);
  if (pago && !V('pague|pagado|gaste|compre|(?:gasto|movimiento|ingreso) (?:de|del)|ultim[oa]').test(v)) {
    if ((esBorrar && !VERBOS.saca.test(montos.length ? n : '')) || /(?<![a-z])(?:ya no (?:voy|pago|tengo|uso)|di de baja|dale de baja|baja de)/.test(n)) return { orden: { tipo: 'borrarPago', pago: pago.id } };
    const sube = V('aument(?:o|a|ar|ale|aron)|subi(?:o|r|le|eron)?|sum(?:a|ale|ar)|agreg(?:a|ale|ar)').test(n);
    const baja = V('baj(?:o|a|ar|ale|aron)|rest(?:a|ale)').test(n);
    const toca = esCambiar || sube || baja || /(?<![a-z])(?:ahora|vence|pasa(?:r|me|lo)?|sale|cuesta|vale|son|es)(?![a-z])/.test(n);
    if (toca && !VERBOS.porPagar.test(n)) {
      const { datos } = datosNuevos(texto.replace(/ahora|hoy/gi, (x) => ' '.repeat(x.length)), ctx, true);
      const cambios = {};
      if (datos.monto) {
        const suma = (sube || baja) && !/(?<![a-z])a\s+\$?\s*[a-z\d.,]+(?:\s+(?:mil|lucas?|k|pesos|palos?))*\s*$/.test(n);
        cambios.monto = suma ? Math.max(0, pago.monto + (baja ? -1 : 1) * datos.monto) : datos.monto;
        if (datos.moneda) cambios.moneda = datos.moneda;
      }
      if (datos.fecha) cambios.fecha = datos.fecha;
      if (/todos los meses|por mes|cada mes|mensual/.test(n)) cambios.mensual = !V('no').test(n);
      if (cambios.monto !== 0 && Object.keys(cambios).length) return { orden: { tipo: 'editarPago', pago: pago.id, cambios } };
    }
    // "Tengo que pagar 45 lucas de gimnasio" y el gimnasio ya estaba.
    if (VERBOS.porPagar.test(n) && montos.length) {
      const r = entender(texto, ctx);
      const a = r.acciones?.length === 1 && r.acciones[0].tipo === 'porPagar' ? r.acciones[0] : null;
      if (a) return { pregunta: `Ya tenés ${pago.nombre} en Por pagar. ¿Qué hago?`, opciones: [
        { texto: 'Cambiar el que está', orden: { tipo: 'editarPago', pago: pago.id, cambios: { monto: a.monto, moneda: a.moneda, ...(a.fecha ? { fecha: a.fecha } : {}) } } },
        { texto: 'Agregar otro aparte', acciones: r.acciones }] };
    }
  }

  // --- Movimientos ya cargados
  const nombraMov = /(?<![a-z])(?:ultim[oa]s?|gastos?|ingresos?|movimientos?|cobros?|(?:lo|el|la) de(?:l)?|nota|monto|fecha)(?![a-z])/.test(v);
  if (esBorrar && !VERBOS.agrega.test(n)) {
    const claro = V('borr(?:a|ar|ame|es|e)|elimin(?:a|ar|ame|es|e)|anul(?:a|ar|ame|es|e)').test(n);
    if (nombraMov || (claro && !/^(?:borralo|eliminalo)/.test(n))) {
      const cual = buscarMovs(n, ctx);
      if (!/^\S+\s+(?:lo|el)?\s*ultimo(?: que \S+)?$/.test(n)) {
        const r = conCual(cual, (movs) => ({ tipo: 'borrarMovs', movs: movs.map((x) => x.id) }), '¿Cuál borro?');
        if (r) return r;
        if (claro && cuentaDicha() && !montos.length && !nombraMov) return cuentaDicha().id === 'caja' ? { aviso: 'La caja fuerte no se puede borrar.' } : { orden: { tipo: 'borrarCuenta', cuenta: cuentaDicha().id } };
        if (claro && !V('ultim[oa]').test(n) && n.split(' ').length > 1) return { aviso: 'No encontré eso en el historial. Decime el monto o el nombre, por ejemplo: “borrá el gasto del súper”.' };
      }
    }
  }
  // "Cambiá el gasto del súper a 6000", "el último gasto fue con efectivo", "lo del súper eran 6000"
  m = n.match(/^(.*?)\s+(a|por|eran?|fue(?:ron)?|es|son|en realidad)\s+(.+)$/);
  if (m && (esCambiar || /^(?:eran?|fue|en real|son)/.test(m[2])) && !V(CAMBIAR).test(m[3])) {
    const izquierda = m[1];
    const selecciona = /(?<![a-z])(?:ultim[oa]|gasto|ingreso|movimiento|cobro|(?:lo|el|la) de(?:l)?|nota|monto|fecha)(?![a-z])/.test(sinNombres(izquierda, ctx));
    if (selecciona) {
      const cual = buscarMovs(izquierda, ctx);
      if (!cual.movs.length && ctx.movimientos?.length && !buscarMontos(izquierda).length && /^(?:\S+ )?(?:la |el )?(?:nota|monto|fecha|cuenta)(?: del? ultimo)?$/.test(izquierda)) cual.movs = [ctx.movimientos.at(-1)];
      const inicio = n.length - m[3].length;
      const { datos, resto } = datosNuevos(texto.slice(inicio), ctx);
      const cambios = V('nota|nombre|descripcion').test(izquierda) || (resto && !Object.keys(datos).length) ? { nota: nombreDicho(texto, inicio) } : datos;
      if (Object.keys(cambios).length) {
        const r = conCual(cual, (movs) => ({ tipo: 'editarMov', mov: movs[0].id, cambios }), '¿Cuál cambio?');
        if (r) return r;
        if (esCambiar) return { aviso: 'No encontré ese movimiento. Decime el nombre o el monto, como figura en el historial.' };
      }
    }
  }
  return null;
}

// "No, eran 6000", "fue con efectivo", "me equivoqué, fue ayer": corrige lo que está en pantalla o lo último.
function correccion(texto, n, ctx) {
  const empieza = /^(?:no[\s,]+(?!se|me|tengo|gaste|quiero)|perdon|en realidad|me equivoque|mejor|eran?\s|fue(?:ron)?\s|son\s|cambialo|cambiala|corregilo|corregi|ponele|estaba mal)/.test(n);
  const suelta = ctx.pendiente && /^(?:(?:con|de|desde|a|en|el|la|mi)\s+)*[a-z\d.,$ ]+$/.test(n) && n.split(' ').length <= 4;
  if (!empieza && !suelta) return null;
  const { datos, resto } = datosNuevos(texto, ctx);
  if (!Object.keys(datos).length) {
    const x = empieza && ctx.pendiente && n.match(/(?:fue|era|es)\s+(?:en|de|para)\s+(?:el |la |los |las )?/);
    return x ? { corregir: { nota: nombreDicho(texto, x.index + x[0].length) } } : null;
  }
  return resto ? null : { corregir: datos };
}

export function interpretar(crudo, ctxCrudo) {
  const original = String(crudo ?? '').normalize('NFC').slice(0, 600).replace(/\s+/g, ' ').trim();
  if (!original) return { nada: true };
  const ctx = { hoy: new Date(), pagos: [], movimientos: [], ...ctxCrudo };
  const texto = sinCortesia(original);
  const n = normalizar(texto);
  if (/^(?:si+|sip|dale|ok(?:ey)?|listo|de una|anota(?:lo|la|los)?|confirm(?:o|a|ar|alo)|correcto|exacto|perfecto|obvio|esta bien|hacelo|si[, ]+(?:dale|anotalo|por favor))$/.test(n)) return { si: true };
  if (/^(?:no+|nop|cancel(?:a|alo|ar)|deja(?:lo)?|olvidate|olvidalo|nada|no[, ]+(?:gracias|deja|cancela))$/.test(n)) return { no: true };
  if (/^(?:hola|buenas|hey|ey)[ ,]*(?:coin)?$/.test(normalizar(limpiarPuntas(original)))) return { charla: 'hola' };
  if (/^(?:gracias|muchas gracias|genial|sos un crack|sos lo mas|buenisimo|te quiero|hola|buenas|como estas|que onda|buen dia|buenas tardes|buenas noches)(?: coin)?$/.test(n)) return { charla: /gracias|genial|crack|mas$|buenisimo|quiero/.test(n) ? 'gracias' : 'hola' };

  const probar = (t) => {
    const s = normalizar(t);
    const c = correccion(t, s, ctx) ?? orden(t, s, ctx) ?? consulta(s, ctx);
    if (c) return c;
    if (/(?<![a-z])(?:me deben?|tengo que cobrar|me tienen? que pagar|me van a pagar|voy a cobrar)(?![a-z])/.test(s)) return { aviso: 'Esa plata todavía no entró. Cuando te la den, decime “me pagaron” y la sumo.' };
    return entender(t, ctx);
  };
  // Primero como lo escribiste; si hay un error de tipeo, corregido.
  const arreglado = corregirTipeo(texto, ctx);
  if (arreglado !== texto) {
    const r = probar(arreglado);
    if (!r.nada) return r;
  }
  return probar(texto);
}
