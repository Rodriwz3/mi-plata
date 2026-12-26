import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscarMontos, normalizar } from '../public/entender.js';
import { interpretar as entender } from '../public/ordenes.js';
import { estadoInicial } from '../public/dinero.js';

const CTX = {
  cuentas: estadoInicial().cuentas,
  pagos: [{ id: 'p1', nombre: 'Gimnasio', monto: 40000, moneda: 'ARS' }],
  saldos: { caja: { ARS: 0, USD: 300, EUR: 0 }, efectivo: { ARS: 280500, USD: 0, EUR: 0 }, brubank: { ARS: 90000, USD: 0, EUR: 0 } },
  cot: { USD: { hoy: 1650 }, EUR: { hoy: 1736 } },
  preferida: 'brubank',
  movimientos: [
    { id: 'm0', tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 5000, nota: 'Súper', fecha: '2026-12-20' },
    { id: 'm1', tipo: 'gasto', cuenta: 'efectivo', moneda: 'ARS', monto: 9000, nota: 'Cine', fecha: '2026-12-21' },
    { id: 'm2', tipo: 'gasto', cuenta: 'brubank', moneda: 'ARS', monto: 7000, nota: 'Súper chino', fecha: '2026-12-22' },
  ],
  hoy: new Date(2026, 11, 22), // martes
};
const uno = (t, ctx = CTX) => {
  const r = entender(t, ctx);
  assert.equal(r.acciones?.length, 1, `${t} → ${JSON.stringify(r)}`);
  return r.acciones[0];
};
// [frase, lo que tiene que entender]
const casos = (nombre, lista) => test(nombre, () => {
  for (const [frase, espera] of lista) {
    const a = uno(frase);
    const visto = Object.fromEntries(Object.keys(espera).map((k) => [k, a[k]]));
    assert.deepEqual(visto, espera, `${frase} → ${JSON.stringify(a)}`);
  }
});

test('lee montos escritos de muchas formas', () => {
  const v = (t) => buscarMontos(normalizar(t)).map((m) => m.valor);
  for (const [t, n] of [['5000', 5000], ['5.000', 5000], ['$5.000', 5000], ['1.234,50', 1234.5], ['5 lucas', 5000], ['5k', 5000], ['50 mil', 50000],
    ['cinco mil', 5000], ['quince mil quinientos', 15500], ['treinta y cinco mil', 35000], ['ciento veinte mil', 120000], ['una luca', 1000], ['media luca', 500],
    ['1,5 palos', 1500000], ['un palo', 1000000], ['palo y medio', 1500000], ['medio palo', 500000], ['dos millones', 2000000], ['15 mil 500', 15500], ['mil', 1000],
    ['tres lucas y media', 3500], ['cien dolares', 100], ['20 dolares', 20], ['un millon doscientos mil', 1200000]]) assert.deepEqual(v(t), [n], t);
  assert.deepEqual(v('compre 2 pizzas por 15000'), [15000]);
  assert.deepEqual(v('un cafe 3500'), [3500]);
  assert.deepEqual(v('el 15 pague 8000'), [8000]);
  assert.deepEqual(v('en 3 cuotas de 9000'), [9000]);
});

casos('gastos', [
  ['gasté 5 lucas en el súper con efectivo', { tipo: 'gasto', monto: 5000, cuenta: 'efectivo', nota: 'Súper', moneda: 'ARS' }],
  ['Gasté 5000 en el súper', { tipo: 'gasto', monto: 5000, cuenta: 'brubank', nota: 'Súper' }],
  ['gaste cinco mil pesos en comida', { tipo: 'gasto', monto: 5000, nota: 'Comida' }],
  ['pagué 12.500 de luz con mercado pago', { tipo: 'gasto', monto: 12500, cuenta: 'mercadopago', nota: 'Luz' }],
  ['compré una coca por 2000 en efectivo', { tipo: 'gasto', monto: 2000, cuenta: 'efectivo', nota: 'Coca' }],
  ['me compré unas zapatillas a 90 lucas', { tipo: 'gasto', monto: 90000, nota: 'Zapatillas' }],
  ['compré 2 pizzas por 15000', { tipo: 'gasto', monto: 15000 }],
  ['súper 5000', { tipo: 'gasto', monto: 5000, nota: 'Súper' }],
  ['le transferí 20 lucas a mamá', { tipo: 'gasto', monto: 20000, cuenta: 'brubank', nota: 'Mamá' }],
  ['le di 5000 a Juan', { tipo: 'gasto', monto: 5000, nota: 'Juan' }],
  ['gasté 20 dólares en netflix', { tipo: 'gasto', monto: 20, moneda: 'USD', nota: 'Netflix' }],
  ['cargué 3000 en la sube', { tipo: 'gasto', monto: 3000, nota: 'Sube' }],
  ['cargué nafta por 30 lucas', { tipo: 'gasto', monto: 30000, nota: 'Nafta' }],
  ['ayer gasté 8000 en birra', { tipo: 'gasto', monto: 8000, nota: 'Birra', fecha: '2026-12-21' }],
  ['el viernes gasté 8000 en birra', { fecha: '2026-12-18', monto: 8000, nota: 'Birra' }],
  ['el 15 gasté 8000 en birra', { fecha: '2026-12-15', monto: 8000, nota: 'Birra' }],
  ['el 28 de noviembre pagué 8000 de birra', { fecha: '2026-11-28', monto: 8000, nota: 'Birra' }],
  ['gasté 5000 en brubank', { cuenta: 'brubank', monto: 5000 }],
  ['pagué 7000 con brubank en la farmacia', { cuenta: 'brubank', nota: 'Farmacia' }],
]);

casos('ingresos', [
  ['cobré 300 lucas', { tipo: 'ingreso', monto: 300000, cuenta: 'brubank' }],
  ['me pagaron 50 mil en efectivo por un video', { tipo: 'ingreso', monto: 50000, cuenta: 'efectivo', nota: 'Video' }],
  ['me transfirieron 15000 a mercado pago', { tipo: 'ingreso', monto: 15000, cuenta: 'mercadopago' }],
  ['mi vieja me dio 10 lucas en efectivo', { tipo: 'ingreso', monto: 10000, cuenta: 'efectivo', nota: 'Vieja' }],
  ['cobré el sueldo 450000', { tipo: 'ingreso', monto: 450000, nota: 'Sueldo' }],
  ['vendí la bici en 80 lucas', { tipo: 'ingreso', monto: 80000, nota: 'Bici' }],
]);

casos('cambios entre efectivo y transferencia', [
  ['cambié 20 lucas de efectivo por transferencia', { tipo: 'movimiento', cuenta: 'efectivo', destino: 'brubank', monto: 20000 }],
  ['cambié 20 mil de transferencia por efectivo', { cuenta: 'brubank', destino: 'efectivo' }],
  ['cambié 20 lucas en efectivo a transferencia', { cuenta: 'efectivo', destino: 'brubank' }],
  ['intercambié 15000 efectivo por mercado pago', { cuenta: 'efectivo', destino: 'mercadopago' }],
  ['le di 20 lucas en efectivo a Juan y me transfirió', { tipo: 'movimiento', cuenta: 'efectivo', destino: 'brubank', monto: 20000 }],
  ['le transferí 20 lucas a Juan y me dio efectivo', { tipo: 'movimiento', cuenta: 'brubank', destino: 'efectivo' }],
  ['me dio 20 lucas en efectivo y le transferí 20 lucas', { tipo: 'movimiento', cuenta: 'brubank', destino: 'efectivo' }],
  ['pasé 30 lucas de brubank a mercado pago', { tipo: 'movimiento', cuenta: 'brubank', destino: 'mercadopago', monto: 30000 }],
  ['pasé a mercado pago 30 lucas de brubank', { cuenta: 'brubank', destino: 'mercadopago' }],
  ['deposité 50 lucas en brubank', { cuenta: 'efectivo', destino: 'brubank' }],
  ['saqué 20 lucas del cajero', { tipo: 'movimiento', cuenta: 'brubank', destino: 'efectivo', monto: 20000 }],
  ['retiré 20 lucas de mercado pago', { cuenta: 'mercadopago', destino: 'efectivo' }],
]);

casos('caja fuerte y dólares', [
  ['ahorré 50 lucas', { tipo: 'movimiento', cuenta: 'brubank', destino: 'caja', monto: 50000, moneda: 'ARS' }],
  ['guardé 50 lucas de efectivo en la caja', { cuenta: 'efectivo', destino: 'caja', monto: 50000 }],
  ['metí 10 lucas en la caja fuerte', { cuenta: 'brubank', destino: 'caja' }],
  ['compré 100 dólares a 1600', { tipo: 'movimiento', moneda: 'ARS', monto: 160000, monedaDestino: 'USD', montoDestino: 100, destino: 'caja', estimado: false }],
  ['compré 100 dólares con efectivo a 1600 y los guardé en la caja', { cuenta: 'efectivo', monto: 160000, montoDestino: 100 }],
  ['compré 100 dólares por 162000 pesos', { monto: 162000, montoDestino: 100 }],
  ['compré 100 dólares', { monto: 165000, montoDestino: 100, estimado: true }],
  ['compré dólares con 165 lucas', { monto: 165000, montoDestino: 100, estimado: true }],
  ['vendí 100 dólares a 1640', { cuenta: 'caja', moneda: 'USD', monto: 100, montoDestino: 164000, monedaDestino: 'ARS', destino: 'efectivo' }],
  ['cambié 50 dólares', { cuenta: 'caja', moneda: 'USD', monto: 50, montoDestino: 82500 }],
  ['saqué 100 dólares de la caja y los gasté en el dentista', { tipo: 'gasto', cuenta: 'caja', moneda: 'USD', nota: 'Dentista' }],
  ['saqué 100 dólares de la caja a efectivo', { tipo: 'movimiento', cuenta: 'caja', destino: 'efectivo' }],
]);

casos('pagos y saldos', [
  ['pagué el gimnasio', { tipo: 'pago', pago: 'p1', monto: 40000, cuenta: 'brubank' }],
  ['pagué el gimnasio 42 lucas con efectivo', { tipo: 'pago', monto: 42000, cuenta: 'efectivo' }],
  ['tengo que pagar 30 lucas de inglés el 28', { tipo: 'porPagar', monto: 30000, nota: 'Inglés', fecha: '2026-12-28' }],
  ['tengo que pagar 30 lucas de inglés el 5', { fecha: '2027-01-05' }],
  ['tengo 85 lucas en mercado pago', { tipo: 'saldo', cuenta: 'mercadopago', monto: 85000 }],
]);

test('varias cosas en una sola frase', () => {
  const r = entender('gasté 5 lucas en el súper, 3000 en nafta con efectivo y cobré 20 lucas', CTX).acciones;
  assert.deepEqual(r.map((a) => [a.tipo, a.monto, a.cuenta, a.nota]), [
    ['gasto', 5000, 'efectivo', 'Súper'], ['gasto', 3000, 'efectivo', 'Nafta'], ['ingreso', 20000, 'brubank', '']]);
  const s = entender('ayer gasté 4000 en comida y 2500 en bondi', CTX).acciones;
  assert.deepEqual(s.map((a) => [a.monto, a.fecha, a.nota]), [[4000, '2026-12-21', 'Comida'], [2500, '2026-12-21', 'Bondi']]);
  const t = entender('pagué el gimnasio y gasté 3000 en pan', CTX).acciones;
  assert.deepEqual(t.map((a) => [a.tipo, a.monto]), [['pago', 40000], ['gasto', 3000]]);
  assert.deepEqual(entender('me fui al cine, gasté 9000', CTX).acciones.map((a) => [a.tipo, a.monto]), [['gasto', 9000]]);
});

test('si no está claro pregunta, y nunca inventa', () => {
  assert.equal(entender('saqué 100 dólares de la caja', CTX).opciones.length, 2);
  assert.equal(entender('ahorré 100 dólares', CTX).opciones.length, 2);
  assert.equal(entender('saqué 20 lucas', CTX).opciones.length, 2);
  assert.equal(entender('cambié 20 lucas', CTX).opciones.length, 2);
  assert.equal(entender('5000', CTX).opciones.length, 2);
  assert.equal(entender('gasté en el súper', CTX).falta, 'monto');
  assert.equal(entender('gasté en el súper 5000', CTX).acciones[0].nota, 'Súper');
  assert.equal(entender('contame un chiste', CTX).nada, true);
  assert.equal(entender('', CTX).nada, true);
});

test('consultas y deshacer', () => {
  assert.deepEqual(entender('¿cuánto tengo en brubank?', CTX), { consulta: 'saldo', cuenta: 'brubank' });
  assert.deepEqual(entender('cuánto tengo', CTX), { consulta: 'saldo', cuenta: null });
  assert.equal(entender('cuánto gasté este mes', CTX).consulta, 'gasto');
  assert.equal(entender('cuánto gasté hoy', CTX).texto, 'Hoy');
  assert.equal(entender('cuánto tengo ahorrado', CTX).consulta, 'caja');
  assert.equal(entender('borrá lo último', CTX).deshacer, true);
  assert.equal(entender('me equivoqué', CTX).deshacer, true);
});

casos('frases que antes entendía mal', [
  ['vendí 100 dólares y me dieron 168 lucas', { tipo: 'movimiento', monto: 100, montoDestino: 168000, estimado: false }],
  ['gasté 30 en el cine', { monto: 30000, nota: 'Cine' }],
  ['gasté 4500 con la tarjeta en mcdonalds', { cuenta: 'brubank', nota: 'Mcdonalds' }],
  ['fui al chino y gasté 7800', { nota: 'Chino', monto: 7800 }],
  ['compré ropa por 30000 en 3 cuotas', { nota: 'Ropa en 3 cuotas' }],
  ['transferí 10 lucas a mercado pago', { cuenta: 'brubank', destino: 'mercadopago' }],
  ['gasté 5 mil y pico en verdura', { nota: 'Verdura' }],
]);

test('no se pierde ningún pago ni monto de una lista', () => {
  const ctx = { ...CTX, pagos: [...CTX.pagos, { id: 'p2', nombre: 'Inglés', monto: 30000, moneda: 'ARS' }] };
  assert.deepEqual(entender('pagué inglés y el gimnasio', ctx).acciones.map((a) => a.pago), ['p2', 'p1']);
  assert.deepEqual(entender('pagué 2 lucas de peaje, 30 lucas de nafta, y 10 de comida', ctx).acciones.map((a) => a.monto), [2000, 30000, 10000]);
  assert.equal(entender('saqué 50 de la caja', CTX).opciones[0].acciones[0].moneda, 'USD');
});

test('si no decís la cuenta, no la elige por vos', () => {
  const s = (t) => entender(t, CTX).acciones.map((a) => Boolean(a.supuesta));
  assert.deepEqual(s('gasté 5000 en pan'), [true]);
  assert.deepEqual(s('pagué el gimnasio'), [true]);
  assert.deepEqual(s('cobré 5000'), [true]);
  assert.deepEqual(s('ahorré 5000'), [true]);
  assert.deepEqual(s('gasté 5000 en pan con efectivo'), [false]);
  assert.deepEqual(s('gasté 5000 en pan con brubank'), [false]);
  assert.deepEqual(s('gasté 5000 en pan y 3000 en leche con brubank'), [false, false]);
  assert.deepEqual(s('gasté 5000 en pan con brubank y 3000 en leche'), [false, false]);
  assert.deepEqual(s('cambié 5000 de efectivo por transferencia'), [false]);
});

test('agregar a la caja fuerte, dicho de cualquier forma', () => {
  for (const f of ['agregá 100 dólares más a la caja fuerte', 'agregame 100 dolares mas a la caja', 'quiero que agregues 100 dólares más a la caja fuerte',
    'sumale 100 dólares a la caja', 'poné 100 dólares en la caja fuerte', 'agrga 100 dolares a la caja', 'Coin, podés sumar cien dólares a la caja fuerte?']) {
    const r = entender(f, CTX);
    const suma = r.opciones?.find((o) => o.acciones[0].tipo === 'ingreso')?.acciones[0];
    assert.deepEqual([suma?.cuenta, suma?.moneda, suma?.monto], ['caja', 'USD', 100], `${f} → ${JSON.stringify(r)}`);
    assert.equal(r.opciones.length, 2, f);
  }
  assert.equal(uno('agregá cien dólares a la caja que ya los tenía').tipo, 'ingreso');
});
casos('agregar, sacar y saldos con otras palabras', [
  ['agregá 5000 a efectivo', { tipo: 'ingreso', cuenta: 'efectivo' }],
  ['sumale 20 lucas a mercado pago', { tipo: 'ingreso', cuenta: 'mercadopago', monto: 20000 }],
  ['restale 5000 a brubank', { tipo: 'gasto', cuenta: 'brubank' }],
  ['sacale 5000 a brubank', { tipo: 'gasto', cuenta: 'brubank' }],
  ['brubank tiene 50 lucas', { tipo: 'saldo', cuenta: 'brubank', monto: 50000 }],
  ['poné efectivo en cero', { tipo: 'saldo', cuenta: 'efectivo', monto: 0 }],
  ['corregí el saldo de efectivo a 30 lucas', { tipo: 'saldo', cuenta: 'efectivo', monto: 30000 }],
  ['tengo que pagar 120 lucas de zapatillas en 6 cuotas', { tipo: 'porPagar', monto: 20000, cuotas: 6 }],
  ['agregá un pago nuevo: internet 25 lucas el 10 de cada mes', { tipo: 'porPagar', nota: 'Internet', mensual: true, fecha: '2027-01-10' }],
  ['gsate 5 lucas en pan con efectvo', { tipo: 'gasto', cuenta: 'efectivo', nota: 'Pan' }],
  ['ahorre 20 lucs', { destino: 'caja', monto: 20000, nota: '' }],
  ['gato 5000 veterinaria', { tipo: 'gasto', monto: 5000 }],
  ['pasta 5000', { nota: 'Pasta' }],
  ['quiero ahorrar 20 lucas', { destino: 'caja', nota: '' }],
]);
test('órdenes para cambiar la app', () => {
  const o = (f) => { const r = entender(f, CTX); return r.orden ?? r; };
  for (const [f, espera] of [
    ['el gimnasio ahora sale 45 lucas', { tipo: 'editarPago', pago: 'p1', cambios: { monto: 45000 } }],
    ['aumentó el gimnasio 5 lucas', { tipo: 'editarPago', pago: 'p1', cambios: { monto: 45000 } }],
    ['el gimnasio vence el 10', { tipo: 'editarPago', pago: 'p1', cambios: { fecha: '2027-01-10' } }],
    ['borrá el gimnasio', { tipo: 'borrarPago', pago: 'p1' }],
    ['borrá el gasto del cine', { tipo: 'borrarMovs', movs: ['m1'] }],
    ['borrá los últimos 2 movimientos', { tipo: 'borrarMovs', movs: ['m2', 'm1'] }],
    ['cambiá el gasto del cine a 10000', { tipo: 'editarMov', mov: 'm1', cambios: { monto: 10000 } }],
    ['el último gasto fue con efectivo', { tipo: 'editarMov', mov: 'm2', cambios: { cuenta: 'efectivo' } }],
    ['cambiale el nombre a brubank por Ualá', { tipo: 'renombrarCuenta', cuenta: 'brubank', nombre: 'Ualá' }],
    ['agregá la cuenta Ualá', { tipo: 'crearCuenta', nombre: 'Ualá', fisico: false }],
    ['borrá la cuenta mercado pago', { tipo: 'borrarCuenta', cuenta: 'mercadopago' }],
    ['poné una meta de 1000 dólares', { tipo: 'meta', meta: { monto: 1000, moneda: 'USD' } }],
    ['sacá la meta', { tipo: 'meta', meta: null }],
    ['sacá los sonidos', { tipo: 'sonidos', v: false }],
    ['desactivá las animaciones', { tipo: 'animaciones', v: false }],
    ['usá el dólar blue', { tipo: 'dolar', casa: 'blue' }],
    ['ponete el sombrero de luffy', { tipo: 'modelo', id: 'sombrero' }],
    ['llamame Rodrigo', { tipo: 'nombre', valor: 'Rodrigo' }],
    ['llevame al historial', { tipo: 'ir', vista: 'historial' }],
    ['borrá todo', { tipo: 'borrarTodo' }],
  ]) assert.deepEqual(o(f), espera, f);
  assert.equal(entender('borrá el gasto del súper', CTX).opciones.length, 2);
  assert.deepEqual(entender('no, eran 6000', CTX), { corregir: { monto: 6000 } });
  assert.deepEqual(entender('eran 6000 no 5000', CTX), { corregir: { monto: 6000 } });
  assert.deepEqual(entender('me equivoqué, fue con efectivo', CTX), { corregir: { cuenta: 'efectivo' } });
});
test('preguntas', () => {
  const c = (f) => entender(f, CTX).consulta;
  for (const [f, e] of [['cuánto está el dólar', 'cotizacion'], ['cuánto es 100 dólares en pesos', 'convertir'], ['qué tengo que pagar', 'porPagar'],
    ['cuánto me falta para la meta', 'meta'], ['cuánto puedo gastar', 'libre'], ['en qué gasté más', 'top'], ['cuánto cobré este mes', 'ingreso'], ['qué podés hacer', 'ayuda']]) assert.equal(c(f), e, f);
  assert.equal(entender('cuánto gasté en comida en noviembre', CTX).que, 'comida');
  assert.ok(entender('Nico me debe 5000', CTX).aviso);
});
