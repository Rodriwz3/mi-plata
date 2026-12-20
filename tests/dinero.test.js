import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoInicial, leerMonto, saldos, totales, variacion, validarCopia, nuevoMovimiento,
  nuevoPago, apartado, libre, pagar, diasHasta, pendiente, ajustarA, aRevisar, COLORES,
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
