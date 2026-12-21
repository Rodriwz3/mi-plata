// Toda la matemática de la plata. No toca la pantalla: así se puede probar con `npm test`.
// Los saldos nunca se guardan sueltos: salen de sumar todos los movimientos.
// Así, si borrás un movimiento equivocado, todo se recalcula solo.

export const MONEDAS = ['ARS', 'USD', 'EUR'];
export const EXTRANJERAS = ['USD', 'EUR'];
export const SIMBOLO = { ARS: '$', USD: 'US$', EUR: '€' };
export const TIPOS = ['gasto', 'ingreso', 'movimiento', 'ajuste'];
export const ICONOS_CUENTA = ['billete', 'tarjeta', 'billetera', 'banco', 'monedas', 'caja'];
export const COLORES = ['verde', 'violeta', 'celeste', 'laton', 'coral', 'rosa', 'gris'];
// Copias hechas cuando la app usaba emojis.
const EMOJI_A_ICONO = { '💵': 'billete', '🟣': 'tarjeta', '🔵': 'billetera', '🔒': 'caja', '🏦': 'banco', '👛': 'monedas', '💰': 'monedas' };
const COLOR_POR_ICONO = { billete: 'verde', tarjeta: 'violeta', billetera: 'celeste', caja: 'laton', banco: 'coral', monedas: 'rosa' };

export function estadoInicial() {
  return {
    version: 1,
    configurado: false,
    cuentas: [
      { id: 'efectivo', nombre: 'Efectivo', tipo: 'fisico', icono: 'billete', color: 'verde' },
      { id: 'brubank', nombre: 'Brubank', tipo: 'virtual', icono: 'tarjeta', color: 'violeta' },
      { id: 'mercadopago', nombre: 'Mercado Pago', tipo: 'virtual', icono: 'billetera', color: 'celeste' },
      { id: 'caja', nombre: 'Caja fuerte', tipo: 'caja', icono: 'caja', color: 'laton' },
    ],
    movimientos: [],
    pagos: [], // plata apartada para pagos que se vienen (gimnasio, inglés...)
    meta: null, // la elige Rodri (o ninguna)
    pin: null,
    ultimaCopia: null,
  };
}

function nuevoId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const redondear = (n) => Math.round(n * 100) / 100;

function hoyISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Arma un movimiento completo a partir de lo que cargó Rodri.
export function nuevoMovimiento(datos) {
  const ahora = new Date();
  const m = {
    id: nuevoId(),
    fecha: datos.fecha ?? hoyISO(ahora),
    hora: datos.hora ?? ahora.toTimeString().slice(0, 5),
    tipo: datos.tipo,
    cuenta: datos.cuenta,
    moneda: datos.moneda,
    monto: redondear(datos.monto),
    nota: (datos.nota ?? '').toString().slice(0, 120),
  };
  if (datos.tipo === 'movimiento') {
    m.destino = datos.destino;
    m.monedaDestino = datos.monedaDestino ?? datos.moneda;
    m.montoDestino = redondear(datos.montoDestino ?? datos.monto);
  }
  if (datos.retiroCaja) m.retiroCaja = true;
  if (typeof datos.precio === 'number' && datos.precio > 0) m.precio = datos.precio;
  if (typeof datos.cotizacionDia === 'number' && datos.cotizacionDia > 0) m.cotizacionDia = datos.cotizacionDia;
  return m;
}

// "20.000" → 20000, "1.650,50" → 1650.5. Devuelve null si no es un monto válido (> 0).
export function leerMonto(texto) {
  const crudo = String(texto ?? '');
  if (crudo.includes('-')) return null;
  let s = crudo.replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return redondear(n);
}

const vacio = () => ({ ARS: 0, USD: 0, EUR: 0 });

// Lo que entra y sale de cada cuenta por un movimiento: [[cuenta, moneda, ±monto], ...]
function efectos(m) {
  switch (m.tipo) {
    case 'ingreso':
    case 'ajuste':
      return [[m.cuenta, m.moneda, m.monto]];
    case 'gasto':
      return [[m.cuenta, m.moneda, -m.monto]];
    case 'movimiento':
      return [[m.cuenta, m.moneda, -m.monto], [m.destino, m.monedaDestino, m.montoDestino]];
    default:
      return [];
  }
}

export function saldos(estado) {
  const s = {};
  for (const c of estado.cuentas) s[c.id] = vacio();
  for (const m of estado.movimientos) {
    for (const [cuenta, moneda, monto] of efectos(m)) {
      s[cuenta] ??= vacio();
      s[cuenta][moneda] = redondear(s[cuenta][moneda] + monto);
    }
  }
  return s;
}

function enPesos(bolsa, cot) {
  if (!cot) return bolsa.USD || bolsa.EUR ? null : bolsa.ARS;
  let total = bolsa.ARS;
  for (const mon of EXTRANJERAS) {
    if (!bolsa[mon]) continue;
    const valor = cot[mon]?.hoy;
    if (!valor) return null;
    total += bolsa[mon] * valor;
  }
  return redondear(total);
}

// Totales separados por moneda + todo pasado a pesos con la cotización del Banco Central.
export function totales(estado, cot) {
  const s = saldos(estado);
  const tipoDe = Object.fromEntries(estado.cuentas.map((c) => [c.id, c.tipo]));
  const grupos = { disponible: vacio(), caja: vacio(), todo: vacio(), fisico: vacio(), virtual: vacio() };
  for (const [id, bolsa] of Object.entries(s)) {
    const tipo = tipoDe[id] ?? 'virtual';
    for (const mon of MONEDAS) {
      const v = bolsa[mon];
      grupos.todo[mon] += v;
      if (tipo === 'caja') grupos.caja[mon] += v;
      else {
        grupos.disponible[mon] += v;
        grupos[tipo === 'fisico' ? 'fisico' : 'virtual'][mon] += v;
      }
    }
  }
  const salida = {};
  for (const [nombre, bolsa] of Object.entries(grupos)) {
    for (const mon of MONEDAS) bolsa[mon] = redondear(bolsa[mon]);
    salida[nombre] = { ...bolsa, enPesos: enPesos(bolsa, cot) };
  }
  return salida;
}

// Precio (en pesos) al que entró cada divisa a la caja fuerte, si se sabe.
function precioDeEntrada(m, mon) {
  if (m.tipo === 'movimiento' && m.moneda === 'ARS' && m.monedaDestino === mon) return m.monto / m.montoDestino;
  return m.precio ?? m.cotizacionDia ?? null;
}

// Cuánto ganás o perdés en pesos por los dólares/euros de la caja fuerte.
// vsAyer: por cómo se movió la cotización desde el día hábil anterior.
// desdeCompra: contra lo que te costaron (costo promedio).
export function variacion(estado, cot) {
  if (!cot) return { vsAyer: null, desdeCompra: null };
  let vsAyer = 0;
  let desdeCompra = 0;
  for (const mon of EXTRANJERAS) {
    const hoy = cot[mon]?.hoy;
    if (!hoy) continue;
    let unidades = 0;
    let costo = 0;
    for (const m of estado.movimientos) {
      for (const [cuenta, moneda, monto] of efectos(m)) {
        if (cuenta !== 'caja' || moneda !== mon) continue;
        if (monto > 0) {
          unidades += monto;
          costo += monto * (precioDeEntrada(m, mon) ?? hoy);
        } else if (unidades > 0) {
          const sale = Math.min(-monto, unidades);
          costo -= costo * (sale / unidades);
          unidades -= sale;
        }
      }
    }
    if (unidades <= 0) continue;
    vsAyer += unidades * (hoy - (cot[mon].ayer ?? hoy));
    desdeCompra += unidades * hoy - costo;
  }
  return { vsAyer: redondear(vsAyer), desdeCompra: redondear(desdeCompra) };
}

// Revisa una copia de seguridad antes de usarla. Si algo no cierra, devuelve null.
// Con { reparar: true } no rechaza todo por un dato roto: saltea solo lo que está mal.
export function validarCopia(obj, { reparar = false } = {}) {
  if (!obj || typeof obj !== 'object' || (obj.version !== 1 && !reparar)) return null;
  if (!Array.isArray(obj.cuentas) || !Array.isArray(obj.movimientos)) return null;
  const cuentas = [];
  for (const c of obj.cuentas) {
    if (!c || typeof c.id !== 'string' || typeof c.nombre !== 'string') { if (reparar) continue; return null; }
    const tipo = c.id === 'caja' ? 'caja' : c.tipo === 'fisico' ? 'fisico' : 'virtual';
    const icono = tipo === 'caja' ? 'caja'
      : ICONOS_CUENTA.includes(c.icono) ? c.icono : EMOJI_A_ICONO[c.icono] ?? (tipo === 'fisico' ? 'monedas' : 'banco');
    const color = COLORES.includes(c.color) ? c.color : COLOR_POR_ICONO[icono];
    cuentas.push({ id: c.id.slice(0, 40), nombre: c.nombre.slice(0, 30), tipo, icono, color });
  }
  if (!cuentas.some((c) => c.id === 'caja')) cuentas.push(estadoInicial().cuentas.find((c) => c.id === 'caja'));
  const ids = new Set(cuentas.map((c) => c.id));
  const movimientos = [];
  for (const m of obj.movimientos) {
    const roto = !m || !TIPOS.includes(m.tipo) || !MONEDAS.includes(m.moneda)
      || typeof m.monto !== 'number' || !Number.isFinite(m.monto) || (m.monto < 0 && m.tipo !== 'ajuste')
      || !ids.has(m.cuenta) || !/^\d{4}-\d{2}-\d{2}$/.test(m.fecha)
      || (m.tipo === 'movimiento' && (!ids.has(m.destino) || !MONEDAS.includes(m.monedaDestino)
        || typeof m.montoDestino !== 'number' || !Number.isFinite(m.montoDestino)));
    if (roto) { if (reparar) continue; return null; }
    movimientos.push({ ...m, nota: String(m.nota ?? '').slice(0, 120), id: String(m.id ?? nuevoId()) });
  }
  const meta = obj.meta && typeof obj.meta.monto === 'number' && obj.meta.monto > 0 && MONEDAS.includes(obj.meta.moneda)
    ? { monto: obj.meta.monto, moneda: obj.meta.moneda } : null;
  const pagos = [];
  for (const p of Array.isArray(obj.pagos) ? obj.pagos : []) {
    const roto = !p || typeof p.nombre !== 'string' || typeof p.monto !== 'number' || !Number.isFinite(p.monto) || p.monto <= 0 || !MONEDAS.includes(p.moneda);
    if (roto) { if (reparar) continue; return null; }
    pagos.push(nuevoPago({ ...p, id: String(p.id ?? '') || undefined }));
  }
  return {
    version: 1,
    configurado: true,
    cuentas,
    movimientos,
    pagos,
    meta,
    pin: typeof obj.pin === 'string' ? obj.pin : null,
    ultimaCopia: typeof obj.ultimaCopia === 'number' ? obj.ultimaCopia : null,
    ultimaRevision: typeof obj.ultimaRevision === 'number' ? obj.ultimaRevision : null,
    nombre: typeof obj.nombre === 'string' ? obj.nombre.slice(0, 30) : '',
  };
}

// ---------- Pagos que se vienen (plata apartada) ----------

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function nuevoPago(datos) {
  const n = Number(datos.cuotas);
  const cuotas = Number.isInteger(n) && n > 0 && n <= 240 ? n : null;
  return {
    id: datos.id ?? nuevoId(),
    nombre: String(datos.nombre ?? '').trim().slice(0, 40) || 'Pago',
    monto: redondear(datos.monto),
    moneda: datos.moneda,
    fecha: FECHA.test(datos.fecha ?? '') ? datos.fecha : null,
    mensual: Boolean(datos.mensual) || cuotas != null,
    cuotas, // cuotas que faltan (tarjeta, préstamo); null si no tiene
    pagado: Boolean(datos.pagado), // mensual ya pagado este mes
  };
}

export const DIAS_ANTES = 15; // un mensual pagado se vuelve a apartar 15 días antes de vencer

// ¿Esta plata tiene que estar apartada hoy?
export function pendiente(p, hoy = new Date()) {
  if (!p.pagado) return true;
  const d = diasHasta(p.fecha, hoy);
  return d != null && d <= DIAS_ANTES;
}

// Cuánto está apartado para pagos, por moneda.
export function apartado(estado, hoy = new Date()) {
  const total = vacio();
  for (const p of estado.pagos ?? []) if (pendiente(p, hoy)) total[p.moneda] = redondear(total[p.moneda] + p.monto);
  return total;
}

// Lo disponible (sin caja fuerte) menos lo apartado: lo que de verdad podés gastar.
export function libre(estado, hoy = new Date()) {
  const disp = totales(estado, null).disponible;
  const ap = apartado(estado, hoy);
  const r = vacio();
  for (const m of MONEDAS) r[m] = redondear(disp[m] - ap[m]);
  return r;
}

// Mismo día del mes siguiente (si no existe, el último día: 31/01 → 28/02).
export function mesSiguiente(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const ultimo = new Date(a, m + 1, 0).getDate();
  const f = new Date(a, m, Math.min(d, ultimo));
  const p = (n) => String(n).padStart(2, '0');
  return `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}`;
}

export function diasHasta(iso, hoy = new Date()) {
  if (!iso) return null;
  const [a, m, d] = iso.split('-').map(Number);
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((new Date(a, m - 1, d) - base) / 864e5);
}

// Registra el pago como gasto. Si es mensual pasa al mes siguiente; si no, se quita.
export function pagar(estado, id, { cuenta, monto, fecha } = {}) {
  const p = estado.pagos.find((x) => x.id === id);
  if (!p) return null;
  const mov = nuevoMovimiento({ tipo: 'gasto', cuenta, moneda: p.moneda, monto: monto ?? p.monto, nota: p.nombre, fecha });
  mov.pagoAntes = { ...p }; // para poder deshacerlo si fue sin querer
  estado.movimientos.push(mov);
  if (p.cuotas != null && p.cuotas <= 1) {
    estado.pagos = estado.pagos.filter((x) => x.id !== id); // era la última cuota
  } else if (p.mensual) {
    if (p.cuotas != null) p.cuotas -= 1;
    p.fecha = mesSiguiente(p.fecha ?? fecha ?? hoyISO());
    p.pagado = true;
  }
  else estado.pagos = estado.pagos.filter((x) => x.id !== id);
  return mov;
}

// ---------- Revisar saldos ----------

// Anota un ajuste para que la cuenta quede en el saldo real. Si ya estaba bien, no hace nada.
export function ajustarA(estado, cuenta, moneda, real) {
  const actual = saldos(estado)[cuenta]?.[moneda] ?? 0;
  const dif = redondear(real - actual);
  if (!dif) return null;
  const m = nuevoMovimiento({ tipo: 'ajuste', cuenta, moneda, monto: dif, nota: 'Corrección de saldo' });
  estado.movimientos.push(m);
  return m;
}

// Qué preguntar al revisar: cada cuenta en pesos y en las monedas que tenga; la caja fuerte al final.
export function aRevisar(estado) {
  const s = saldos(estado);
  const orden = [...estado.cuentas.filter((c) => c.tipo !== 'caja'), ...estado.cuentas.filter((c) => c.tipo === 'caja')];
  return orden.flatMap((c) => MONEDAS.filter((m) => m === 'ARS' || s[c.id]?.[m]).map((m) => ({ cuenta: c.id, moneda: m, saldo: s[c.id]?.[m] ?? 0 })));
}

// Resumen de un mes ('AAAA-MM'): cuánto se gastó y entró por moneda, y en qué se fue la plata
// (gastos en pesos agrupados por nota; más de 6 rubros → los chicos van a "Otros").
export function resumenMes(estado, mes) {
  const delMes = estado.movimientos.filter((m) => m.fecha.startsWith(`${mes}-`));
  const gastos = delMes.filter((m) => m.tipo === 'gasto');
  const ingresos = delMes.filter((m) => m.tipo === 'ingreso');
  const gastado = {};
  const entro = {};
  for (const mon of MONEDAS) {
    gastado[mon] = redondear(gastos.filter((m) => m.moneda === mon).reduce((s, m) => s + m.monto, 0));
    entro[mon] = redondear(ingresos.filter((m) => m.moneda === mon).reduce((s, m) => s + m.monto, 0));
  }
  const grupos = new Map();
  for (const m of gastos.filter((x) => x.moneda === 'ARS')) {
    const nombre = (m.nota ?? '').trim() || 'Sin nota';
    const clave = nombre.toLocaleLowerCase('es');
    const g = grupos.get(clave) ?? { nombre: nombre.charAt(0).toLocaleUpperCase('es') + nombre.slice(1), total: 0, veces: 0 };
    g.total += m.monto;
    g.veces += 1;
    grupos.set(clave, g);
  }
  let categorias = [...grupos.values()].sort((a, b) => b.total - a.total);
  if (categorias.length > 6) {
    const resto = categorias.slice(5);
    categorias = [...categorias.slice(0, 5), {
      nombre: 'Otros', total: resto.reduce((s, c) => s + c.total, 0), veces: resto.reduce((s, c) => s + c.veces, 0),
    }];
  }
  for (const c of categorias) c.total = redondear(c.total);
  return { gastado, entro, categorias };
}

// Corrige un movimiento ya cargado. El monto se cambia en gastos, ingresos y movimientos en la
// misma moneda; en un cambio de moneda o un ajuste solo se cambia la nota. Devuelve si lo cambió.
export function editarMovimiento(estado, id, { monto, nota } = {}) {
  const m = estado.movimientos.find((x) => x.id === id);
  if (!m) return false;
  if (monto != null) {
    if (!(monto > 0)) return false;
    if (montoEditable(m)) {
      m.monto = redondear(monto);
      if (m.tipo === 'movimiento') m.montoDestino = m.monto;
    }
  }
  if (nota != null) m.nota = String(nota).trim().slice(0, 120);
  return true;
}

export function montoEditable(m) {
  return m.tipo === 'gasto' || m.tipo === 'ingreso' || (m.tipo === 'movimiento' && m.monedaDestino === m.moneda);
}

// Mismo día del mes anterior (si no existe, el último día).
function mesAnterior(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const ultimo = new Date(a, m - 1, 0).getDate();
  const f = new Date(a, m - 2, Math.min(d, ultimo));
  const p = (n) => String(n).padStart(2, '0');
  return `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}`;
}

// Pago viejo (de antes de poder deshacer): un mensual ya pagado con el mismo nombre que el gasto.
function pagoViejoDe(estado, m) {
  if (m.tipo !== 'gasto' || m.pagoAntes) return null;
  const nombre = (m.nota ?? '').trim().toLocaleLowerCase('es');
  return estado.pagos.find((p) => p.pagado && p.nombre.toLocaleLowerCase('es') === nombre && p.moneda === m.moneda) ?? null;
}

export function puedeDeshacerPago(estado, m) {
  return Boolean(m && m.tipo === 'gasto' && (m.pagoAntes || pagoViejoDe(estado, m)));
}

// Deshace un "Pagar": borra el gasto (la plata vuelve a la cuenta) y el pago queda como antes.
export function deshacerPago(estado, movId) {
  const m = estado.movimientos.find((x) => x.id === movId);
  if (!puedeDeshacerPago(estado, m)) return false;
  if (m.pagoAntes) {
    const antes = nuevoPago(m.pagoAntes);
    estado.pagos = [...estado.pagos.filter((p) => p.id !== antes.id), antes];
  } else {
    const p = pagoViejoDe(estado, m);
    if (p.fecha) p.fecha = mesAnterior(p.fecha);
    if (p.cuotas != null) p.cuotas += 1;
    p.pagado = false;
  }
  estado.movimientos = estado.movimientos.filter((x) => x.id !== movId);
  return true;
}

// Cuánta plata había en total (todas las cuentas y la caja, en pesos con la cotización de hoy)
// al cierre de cada mes, desde el primer movimiento hasta el mes actual. Como mucho los últimos 12.
export function plataPorMes(estado, cot, hoy = new Date()) {
  if (!estado.movimientos.length) return [];
  const p = (n) => String(n).padStart(2, '0');
  const primero = estado.movimientos.reduce((min, m) => (m.fecha < min ? m.fecha : min), '9999-12-31');
  let [a, m] = primero.split('-').map(Number);
  const fin = [hoy.getFullYear(), hoy.getMonth() + 1];
  const salida = [];
  while (a < fin[0] || (a === fin[0] && m <= fin[1])) {
    const mes = `${a}-${p(m)}`;
    const hasta = `${mes}-31`;
    const t = totales({ ...estado, movimientos: estado.movimientos.filter((x) => x.fecha <= hasta) }, cot).todo.enPesos;
    salida.push({ mes, total: t });
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return salida.slice(-12);
}
