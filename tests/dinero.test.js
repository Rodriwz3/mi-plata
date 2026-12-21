import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoInicial, leerMonto, saldos, totales, variacion, validarCopia, nuevoMovimiento,
  nuevoPago, apartado, libre, pagar, diasHasta, pendiente, ajustarA, aRevisar, COLORES,
  resumenMes, editarMovimiento, deshacerPago, puedeDeshacerPago, plataPorMes,
} from '../public/dinero.js';

const COT = { USD: { hoy: 1624, ayer: 1610 }, EUR: { hoy: 1900, ayer: 1900 } };

function con(movs) {
  const e = estadoInicial();
  for (const m of movs) e.movimientos.push(nuevoMovimiento({ fecha: '2026-12-20', ...m }));
  return e;
}

test('leerMonto entiende números a la argentina', () => {
  assert.equal(leerMonto('20.000'), 20000);
  assert.equal(leerMonto('1.650,50'), 1650.5);
  assert.equal(leerMonto('1650,5'), 1650.5);
  assert.equal(leerMonto('100'), 100);
  assert.equal(leerMonto(' $ 30.000 '), 30000);
  assert.equal(leerMonto('abc'), null);
  assert.equal(leerMonto('0'), null);
  assert.equal(leerMonto('-5'), null);
  assert.equal(leerMonto(''), null);
});

test('el ejemplo de Rodri: 50.000, gasta 20.000, cobra 100.000', () => {
  const e = con([
    { tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 50000 },
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 20000, nota: 'Peluquería' },
  ]);
  assert.equal(saldos(e).brubank.ARS, 30000);
  e.movimientos.push(nuevoMovimiento({ fecha: '2026-12-20', tipo: 'ingreso', cuenta: 'brubank', moneda: 'ARS', monto: 100000 }));
  assert.equal(saldos(e).brubank.ARS, 130000);
});

test('mover entre cuentas y comprar dólares', () => {
  const e = con([
    { tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 200000 },
    { tipo: 'movimiento', cuenta: 'brubank', moneda: 'ARS', monto: 165000, destino: 'caja', monedaDestino: 'USD', montoDestino: 100 },
  ]);
  const s = saldos(e);
  assert.equal(s.brubank.ARS, 35000);
  assert.equal(s.caja.USD, 100);
});

test('la caja fuerte no cuenta en el disponible, pero sí en el total', () => {
  const e = con([
    { tipo: 'ajuste', cuenta: 'efectivo', moneda: 'ARS', monto: 100000 },
    { tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 30000 },
    { tipo: 'ajuste', cuenta: 'caja', moneda: 'ARS', monto: 200000 },
    { tipo: 'ajuste', cuenta: 'caja', moneda: 'USD', monto: 100, precio: 1650 },
  ]);
  const t = totales(e, COT);
  assert.deepEqual(t.disponible, { ARS: 130000, USD: 0, EUR: 0, enPesos: 130000 });
  assert.deepEqual(t.caja, { ARS: 200000, USD: 100, EUR: 0, enPesos: 362400 });
  assert.equal(t.todo.enPesos, 492400);
  assert.equal(t.todo.ARS, 330000);
  assert.equal(t.fisico.enPesos, 100000);
  assert.equal(t.virtual.enPesos, 30000);
});

test('totales sin cotización no da NaN', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'caja', moneda: 'USD', monto: 100 }]);
  const t = totales(e, null);
  assert.equal(t.caja.enPesos, null);
  assert.equal(t.caja.USD, 100);
});

test('variación: vs ayer y desde que se compró', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'caja', moneda: 'USD', monto: 100, precio: 1650 }]);
  const v = variacion(e, COT);
  assert.equal(v.vsAyer, 1400); // 100 × (1624 − 1610)
  assert.equal(v.desdeCompra, -2600); // 100 × (1624 − 1650)
});

test('variación usa el precio pagado al comprar con pesos y el costo promedio al sacar', () => {
  const e = con([
    { tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 400000 },
    { tipo: 'movimiento', cuenta: 'brubank', moneda: 'ARS', monto: 160000, destino: 'caja', monedaDestino: 'USD', montoDestino: 100 },
    { tipo: 'movimiento', cuenta: 'brubank', moneda: 'ARS', monto: 170000, destino: 'caja', monedaDestino: 'USD', montoDestino: 100 },
    { tipo: 'gasto', cuenta: 'caja', moneda: 'USD', monto: 50, retiroCaja: true, nota: 'urgencia' },
  ]);
  // costo promedio 1650; quedan 150 USD → 150 × (1624 − 1650)
  assert.equal(variacion(e, COT).desdeCompra, -3900);
});

test('variación sin cotización es null', () => {
  assert.deepEqual(variacion(estadoInicial(), null), { vsAyer: null, desdeCompra: null });
});

test('arranca sin meta ni saldos inventados', () => {
  const e = estadoInicial();
  assert.equal(e.meta, null);
  assert.equal(e.movimientos.length, 0);
  assert.equal(validarCopia({ version: 1, cuentas: [], movimientos: [], meta: null }).meta, null);
});

test('validarCopia rechaza basura y acepta un estado real', () => {
  assert.equal(validarCopia(null), null);
  assert.equal(validarCopia({ hola: 1 }), null);
  assert.equal(validarCopia({ version: 1, cuentas: 'x', movimientos: [] }), null);
  assert.equal(validarCopia({ version: 1, cuentas: [], movimientos: [{ monto: 'mucho' }] }), null);
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 5 }]);
  const copia = validarCopia(JSON.parse(JSON.stringify(e)));
  assert.equal(saldos(copia).brubank.ARS, 5);
  assert.ok(copia.cuentas.some((c) => c.id === 'caja'));
});

test('pagos apartados: lo libre para gastar descuenta lo que ya está comprometido', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 180000 }]);
  e.pagos.push(nuevoPago({ nombre: 'Gimnasio', monto: 40000, moneda: 'ARS', fecha: '2026-12-21', mensual: true }));
  e.pagos.push(nuevoPago({ nombre: 'Inglés', monto: 100000, moneda: 'ARS', fecha: null, mensual: true }));
  assert.deepEqual(apartado(e), { ARS: 140000, USD: 0, EUR: 0 });
  assert.equal(libre(e).ARS, 40000);
});

test('pagar un mensual lo descuenta y lo pasa al mes siguiente; uno único desaparece', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 180000 }]);
  const gym = nuevoPago({ nombre: 'Gimnasio', monto: 40000, moneda: 'ARS', fecha: '2026-01-31', mensual: true });
  const regalo = nuevoPago({ nombre: 'Regalo', monto: 10000, moneda: 'ARS', fecha: '2026-12-24', mensual: false });
  e.pagos.push(gym, regalo);
  pagar(e, gym.id, { cuenta: 'brubank', monto: 42000, fecha: '2026-12-21' });
  assert.equal(saldos(e).brubank.ARS, 138000);
  assert.equal(e.pagos.find((p) => p.id === gym.id).fecha, '2026-02-28'); // fin de mes respetado
  assert.equal(e.movimientos.at(-1).nota, 'Gimnasio');
  pagar(e, regalo.id, { cuenta: 'brubank', fecha: '2026-12-21' });
  assert.equal(e.pagos.length, 1);
  assert.equal(saldos(e).brubank.ARS, 128000);
});

test('un mensual pagado no se aparta hasta 15 días antes del próximo vencimiento', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 180000 }]);
  const gym = nuevoPago({ nombre: 'Gimnasio', monto: 40000, moneda: 'ARS', fecha: '2026-12-21', mensual: true });
  const ingles = nuevoPago({ nombre: 'Inglés', monto: 100000, moneda: 'ARS', mensual: true });
  e.pagos.push(gym, ingles);
  pagar(e, gym.id, { cuenta: 'brubank', fecha: '2026-12-21' });
  assert.equal(gym.fecha, '2027-01-21');
  assert.equal(libre(e, new Date(2026, 11, 21)).ARS, 40000); // 140.000 − 100.000 de inglés
  assert.equal(pendiente(gym, new Date(2027, 0, 5)), false);
  assert.equal(pendiente(gym, new Date(2027, 0, 6)), true);
  assert.equal(apartado(e, new Date(2027, 0, 6)).ARS, 140000);
});

test('diasHasta cuenta días calendario', () => {
  assert.equal(diasHasta('2026-12-21', new Date(2026, 11, 20, 23, 0)), 1);
  assert.equal(diasHasta('2026-12-18', new Date(2026, 11, 20)), -2);
  assert.equal(diasHasta(null, new Date()), null);
});

test('validarCopia conserva los pagos y tolera copias viejas sin pagos', () => {
  const e = estadoInicial();
  e.pagos.push(nuevoPago({ nombre: 'Inglés', monto: 100000, moneda: 'ARS', fecha: '2026-12-28', mensual: true }));
  assert.equal(validarCopia(JSON.parse(JSON.stringify(e))).pagos.length, 1);
  assert.deepEqual(validarCopia({ version: 1, cuentas: [], movimientos: [] }).pagos, []);
  assert.equal(validarCopia({ version: 1, cuentas: [], movimientos: [], pagos: [{ nombre: 'x', monto: 'mucho' }] }), null);
});

test('cuotas: cada pago descuenta una y al terminar desaparece', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 100000 }]);
  const tarjeta = nuevoPago({ nombre: 'Tarjeta (zapatillas)', monto: 25000, moneda: 'ARS', fecha: '2026-12-10', cuotas: 2 });
  assert.equal(tarjeta.mensual, true); // con cuotas siempre es mensual
  e.pagos.push(tarjeta);
  pagar(e, tarjeta.id, { cuenta: 'brubank', fecha: '2026-12-10' });
  assert.equal(tarjeta.cuotas, 1);
  assert.equal(tarjeta.fecha, '2027-01-10');
  pagar(e, tarjeta.id, { cuenta: 'brubank', fecha: '2027-01-10' });
  assert.equal(e.pagos.length, 0);
  assert.equal(saldos(e).brubank.ARS, 50000);
  assert.equal(nuevoPago({ nombre: 'x', monto: 1, moneda: 'ARS', cuotas: 0 }).cuotas, null);
  assert.equal(nuevoPago({ nombre: 'x', monto: 1, moneda: 'ARS', cuotas: 'abc' }).cuotas, null);
});

test('ajustarA anota solo la diferencia para llegar al saldo real', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 80000 }]);
  assert.equal(ajustarA(e, 'brubank', 'ARS', 80000), null); // ya estaba bien
  const m = ajustarA(e, 'brubank', 'ARS', 72500);
  assert.equal(m.monto, -7500);
  assert.equal(saldos(e).brubank.ARS, 72500);
  ajustarA(e, 'efectivo', 'USD', 20);
  assert.equal(saldos(e).efectivo.USD, 20);
});

test('aRevisar lista cada cuenta con sus monedas, la caja fuerte al final', () => {
  const e = con([
    { tipo: 'ajuste', cuenta: 'caja', moneda: 'USD', monto: 100 },
    { tipo: 'ajuste', cuenta: 'efectivo', moneda: 'USD', monto: 20 },
  ]);
  assert.deepEqual(aRevisar(e).map((x) => `${x.cuenta}:${x.moneda}`),
    ['efectivo:ARS', 'efectivo:USD', 'brubank:ARS', 'mercadopago:ARS', 'caja:ARS', 'caja:USD']);
});

test('las cuentas usan íconos propios (no emojis) y las copias viejas se migran', () => {
  const e = estadoInicial();
  assert.deepEqual(e.cuentas.map((c) => `${c.icono}/${c.color}`), ['billete/verde', 'tarjeta/violeta', 'billetera/celeste', 'caja/laton']);
  const vieja = validarCopia({ version: 1, movimientos: [], cuentas: [
    { id: 'efectivo', nombre: 'Efectivo', tipo: 'fisico', icono: '💵' },
    { id: 'uala-1', nombre: 'Ualá', tipo: 'virtual', icono: '🏦' },
    { id: 'chanchito', nombre: 'Chanchito', tipo: 'fisico', icono: '👛' },
  ] });
  assert.deepEqual(vieja.cuentas.map((c) => c.icono), ['billete', 'banco', 'monedas', 'caja']);
  assert.ok(vieja.cuentas.every((c) => COLORES.includes(c.color)));
});

test('resumen del mes: suma gastos e ingresos del mes y agrupa por nota', () => {
  const e = con([
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 5000, nota: 'Súper' },
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 3000, nota: 'súper ' },
    { tipo: 'gasto', cuenta: 'efectivo', moneda: 'ARS', monto: 2000, nota: '' },
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'USD', monto: 10, nota: 'Netflix' },
    { tipo: 'ingreso', cuenta: 'mercadopago', moneda: 'ARS', monto: 60000, nota: 'Sueldo' },
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 999, nota: 'Otro mes', fecha: '2026-11-30' },
  ]);
  const r = resumenMes(e, '2026-12');
  assert.equal(r.gastado.ARS, 10000);
  assert.equal(r.gastado.USD, 10);
  assert.equal(r.entro.ARS, 60000);
  assert.deepEqual(r.categorias.map((c) => [c.nombre, c.total, c.veces]), [['Súper', 8000, 2], ['Sin nota', 2000, 1]]);
  assert.equal(resumenMes(e, '2026-11').gastado.ARS, 999);
  assert.equal(resumenMes(e, '2026-10').categorias.length, 0);
});

test('resumen del mes: más de 6 rubros se juntan en "Otros"', () => {
  const e = con('abcdefgh'.split('').map((n, i) => ({ tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 100 * (8 - i), nota: n })));
  const r = resumenMes(e, '2026-12');
  assert.equal(r.categorias.length, 6);
  assert.deepEqual(r.categorias.at(-1), { nombre: 'Otros', total: 600, veces: 3 });
});

test('editar un movimiento cambia monto y nota, sin tocar los movimientos con cambio de moneda', () => {
  const e = con([
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 5000, nota: 'Súper' },
    { tipo: 'movimiento', cuenta: 'brubank', destino: 'efectivo', moneda: 'ARS', monto: 1000 },
    { tipo: 'movimiento', cuenta: 'brubank', destino: 'caja', moneda: 'ARS', monto: 165000, monedaDestino: 'USD', montoDestino: 100 },
  ]);
  const [g, mv, cambio] = e.movimientos;
  assert.equal(editarMovimiento(e, g.id, { monto: 5500, nota: '  Verdulería ' }), true);
  assert.equal(g.monto, 5500);
  assert.equal(g.nota, 'Verdulería');
  editarMovimiento(e, mv.id, { monto: 2000 });
  assert.equal(mv.montoDestino, 2000);
  editarMovimiento(e, cambio.id, { monto: 1, nota: 'Dólares' });
  assert.equal(cambio.monto, 165000);
  assert.equal(cambio.nota, 'Dólares');
  assert.equal(editarMovimiento(e, g.id, { monto: 0 }), false);
  assert.equal(g.monto, 5500);
  assert.equal(editarMovimiento(e, 'no-existe', { nota: 'x' }), false);
});

test('deshacer un pago devuelve la plata y deja el pago como estaba', () => {
  const e = con([{ tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 100000 }]);
  e.pagos.push(nuevoPago({ nombre: 'Gimnasio', monto: 40000, moneda: 'ARS', fecha: '2026-12-28', mensual: true }));
  e.pagos.push(nuevoPago({ nombre: 'Tarjeta', monto: 9000, moneda: 'ARS', fecha: '2026-12-22', cuotas: 1 }));
  const antes = structuredClone(e.pagos);
  const m1 = pagar(e, e.pagos[0].id, { cuenta: 'brubank' });
  const m2 = pagar(e, e.pagos[1].id, { cuenta: 'brubank' });
  assert.equal(saldos(e).brubank.ARS, 51000);
  assert.equal(puedeDeshacerPago(e, m1), true);
  assert.equal(deshacerPago(e, m2.id), true);
  assert.equal(deshacerPago(e, m1.id), true);
  assert.equal(saldos(e).brubank.ARS, 100000);
  assert.deepEqual(e.pagos.map((p) => [p.nombre, p.fecha, p.pagado, p.cuotas]).sort(), antes.map((p) => [p.nombre, p.fecha, p.pagado, p.cuotas]).sort());
  assert.equal(deshacerPago(e, m1.id), false);
});

test('deshacer un pago viejo (sin datos guardados) vuelve el mensual un mes para atrás', () => {
  const e = con([{ tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 40000, nota: 'Gimnasio' }]);
  e.pagos.push(nuevoPago({ nombre: 'Gimnasio', monto: 40000, moneda: 'ARS', fecha: '2027-01-28', mensual: true, cuotas: 5, pagado: true }));
  const m = e.movimientos[0];
  assert.equal(puedeDeshacerPago(e, m), true);
  assert.equal(deshacerPago(e, m.id), true);
  assert.equal(e.movimientos.length, 0);
  assert.deepEqual([e.pagos[0].fecha, e.pagos[0].pagado, e.pagos[0].cuotas], ['2026-12-28', false, 6]);
  const otro = con([{ tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 500, nota: 'Café' }]);
  assert.equal(puedeDeshacerPago(otro, otro.movimientos[0]), false);
});

test('con reparar, un dato roto no hace perder todo lo demás', () => {
  const e = con([{ tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 500, nota: 'Café' }]);
  const roto = structuredClone(e);
  roto.movimientos.push({ tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 'mil', fecha: '2026-12-20' });
  roto.pagos.push({ nombre: 'Malo', monto: 0, moneda: 'ARS' });
  assert.equal(validarCopia(roto), null);
  const r = validarCopia(roto, { reparar: true });
  assert.equal(r.movimientos.length, 1);
  assert.equal(r.movimientos[0].nota, 'Café');
  assert.equal(r.pagos.length, 0);
});

test('plata mes a mes: total al cierre de cada mes, en pesos, hasta el mes actual', () => {
  const e = con([
    { tipo: 'ajuste', cuenta: 'brubank', moneda: 'ARS', monto: 100000, fecha: '2026-10-05' },
    { tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 20000, fecha: '2026-10-20' },
    { tipo: 'ajuste', cuenta: 'caja', moneda: 'USD', monto: 10, fecha: '2026-12-01' },
  ]);
  const r = plataPorMes(e, COT, new Date(2026, 11, 20));
  assert.deepEqual(r, [
    { mes: '2026-10', total: 80000 },
    { mes: '2026-11', total: 80000 },
    { mes: '2026-12', total: 80000 + 10 * 1624 },
  ]);
  assert.deepEqual(plataPorMes(estadoInicial(), COT, new Date(2026, 11, 20)), []);
  assert.equal(plataPorMes(e, COT, new Date(2028, 0, 1)).length, 12); // como mucho el último año
});
