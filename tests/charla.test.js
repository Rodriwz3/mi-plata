import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saludo, frases, paraVoz } from '../public/charla.js';

test('saluda según la hora y usa el nombre solo si lo cargaste', () => {
  assert.equal(saludo(9, 'Rodri'), '¡Buen día, Rodri!');
  assert.equal(saludo(15, ''), '¡Buenas tardes!');
  assert.equal(saludo(22, null), '¡Buenas noches!');
  assert.equal(saludo(3, 'Rodri'), '¡Buenas noches, Rodri!');
});

test('lo primero que dice es el saludo, y lo urgente va antes que lo lindo', () => {
  const f = frases({
    hora: 10, nombre: 'Rodri', hayMovimientos: true,
    pagos: [{ nombre: 'Inglés', monto: '$ 30.000', dias: 5 }, { nombre: 'Gimnasio', monto: '$ 40.000', dias: 1 }, { nombre: 'Tarjeta', monto: '$ 25.000', dias: -2 }],
    vsAyer: '+$ 1.000', subio: true, progreso: 0.04, meta: 'US$ 5.000',
  });
  assert.equal(f[0].texto, '¡Buen día, Rodri!');
  assert.match(f[1].texto, /Tarjeta venció hace 2 días/);
  assert.equal(f[1].animo, 'preocupado');
  assert.match(f[2].texto, /Mañana pagás Gimnasio: \$ 40\.000/);
  assert.ok(!f.some((x) => /Inglés/.test(x.texto)), 'lo que falta más de 3 días no lo dice');
  assert.ok(f.some((x) => /el dólar subió/i.test(x.texto) && x.animo === 'feliz'));
  assert.ok(f.some((x) => /4% de la meta/.test(x.texto)));
});

test('si recién arranca se presenta, y sin meta te invita a poner una', () => {
  const f = frases({ hora: 12, nombre: '', hayMovimientos: false, pagos: [], progreso: null });
  assert.match(f[1].texto, /Soy Coin/);
  assert.ok(f.some((x) => /meta/.test(x.texto)));
});

test('llegar a la meta se festeja, y avisa si hace mucho no revisás saldos', () => {
  const f = frases({ hora: 18, hayMovimientos: true, pagos: [], progreso: 1, meta: 'US$ 500', diasRevision: 9 });
  assert.ok(f.some((x) => /Llegaste a la meta/.test(x.texto) && x.animo === 'festejo'));
  assert.ok(f.some((x) => /9 días/.test(x.texto)));
});

test('la voz lee los montos como se dicen', () => {
  assert.equal(paraVoz('Mañana pagás Gimnasio: $ 40.000.'), 'Mañana pagás Gimnasio: 40.000 pesos.');
  assert.equal(paraVoz('Tenés US$ 200 y € 50'), 'Tenés 200 dólares y 50 euros');
  assert.equal(paraVoz('Tu caja ganó +$ 1.000'), 'Tu caja ganó 1.000 pesos');
  assert.equal(paraVoz('Perdiste −$ 2.600'), 'Perdiste 2.600 pesos');
});

test('Coin recuerda guardar una copia si nunca se guardó o pasaron 14 días', () => {
  const textos = (d) => frases({ hora: 10, hayMovimientos: true, ...d }).map((f) => f.texto).join(' | ');
  assert.match(textos({ diasCopia: null }), /Nunca guardaste una copia/);
  assert.match(textos({ diasCopia: 20 }), /Hace 20 días que no guardás una copia/);
  assert.doesNotMatch(textos({ diasCopia: 3 }), /copia/);
  assert.doesNotMatch(frases({ hora: 10, hayMovimientos: false, diasCopia: null }).map((f) => f.texto).join(' '), /copia/);
});
