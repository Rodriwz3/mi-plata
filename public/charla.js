// Qué dice Coin, la monedita de la app. Funciones puras: reciben los datos ya calculados.

export function saludo(hora, nombre) {
  const parte = hora >= 5 && hora < 12 ? '¡Buen día' : hora >= 12 && hora < 20 ? '¡Buenas tardes' : '¡Buenas noches';
  const n = String(nombre ?? '').trim();
  return n ? `${parte}, ${n}!` : `${parte}!`;
}

// d: { hora, nombre, hayMovimientos, pagos:[{nombre, monto, dias}], vsAyer, subio,
//      progreso (0..1 o null), meta, gastadoHoy, diasRevision, diasCopia (null = nunca), libreNegativo }
// Devuelve [{ texto, animo }] en orden: saludo, lo urgente, lo lindo, consejos.
export function frases(d) {
  const lista = [{ texto: saludo(d.hora, d.nombre), animo: 'feliz' }];
  const urgente = [];
  const lindo = [];
  const consejos = [];

  if (!d.hayMovimientos) {
    lista.push({ texto: 'Soy Coin y te cuido la plata. Contame acá abajo qué gastaste o cobraste y yo lo anoto.', animo: 'feliz' });
  }

  const pagos = [...(d.pagos ?? [])].filter((p) => p.dias != null && p.dias <= 3).sort((a, b) => a.dias - b.dias);
  for (const p of pagos) {
    if (p.dias < 0) {
      const n = -p.dias;
      urgente.push({ texto: `Ojo: ${p.nombre} venció hace ${n} ${n === 1 ? 'día' : 'días'}. Son ${p.monto}.`, animo: 'preocupado' });
    } else if (p.dias === 0) urgente.push({ texto: `Hoy toca pagar ${p.nombre}: ${p.monto}.`, animo: 'preocupado' });
    else if (p.dias === 1) urgente.push({ texto: `Mañana pagás ${p.nombre}: ${p.monto}. Ya está apartado.`, animo: 'atento' });
    else urgente.push({ texto: `En ${p.dias} días pagás ${p.nombre}: ${p.monto}.`, animo: 'atento' });
  }
  if (d.libreNegativo) urgente.push({ texto: 'Lo que apartaste para pagos es más de lo que tenés. Cuidado con gastar.', animo: 'preocupado' });

  if (d.vsAyer) {
    lindo.push(d.subio
      ? { texto: `El dólar subió hoy: tu caja ganó ${d.vsAyer}.`, animo: 'feliz' }
      : { texto: `El dólar bajó hoy: tu caja perdió ${d.vsAyer}. Tranqui, es a largo plazo.`, animo: 'atento' });
  }
  if (d.progreso != null) {
    if (d.progreso >= 1) lindo.push({ texto: `¡Llegaste a la meta de ${d.meta}! Sos un genio.`, animo: 'festejo' });
    else lindo.push({ texto: `Tu caja va al ${Math.floor(d.progreso * 100)}% de la meta de ${d.meta}. ¡Vamos que se puede!`, animo: 'bien' });
  } else {
    consejos.push({ texto: 'Si querés, ponele una meta a la caja fuerte en Ajustes y te aviso cómo vas.', animo: 'atento' });
  }
  if (d.gastadoHoy) consejos.push({ texto: `Hoy llevás gastado ${d.gastadoHoy}.`, animo: 'atento' });
  if (d.hayMovimientos && (d.diasRevision == null || d.diasRevision >= 7)) {
    consejos.push({
      texto: d.diasRevision == null
        ? '¿Revisamos los saldos con tus apps? Tocá "Revisar saldos", es un minuto.'
        : `Hace ${d.diasRevision} días que no revisás los saldos. ¿Le damos una mirada?`,
      animo: 'atento',
    });
  }
  if (d.hayMovimientos && (d.diasCopia === null || d.diasCopia >= 14)) {
    consejos.unshift({
      texto: d.diasCopia === null
        ? 'Nunca guardaste una copia de tu plata. Si el celu se rompe, se pierde todo. Andá a Ajustes → Copia de seguridad, es un toque.'
        : `Hace ${d.diasCopia} días que no guardás una copia. ¿Guardamos una? Está en Ajustes → Copia de seguridad.`,
      animo: 'preocupado',
    });
  }
  consejos.push({ texto: 'Tocame cuando quieras y te cuento otra cosa.', animo: 'feliz' });

  return [...lista, ...urgente, ...lindo, ...consejos];
}

// Para leer en voz alta: "$ 40.000" → "40.000 pesos".
export function paraVoz(texto) {
  const cifra = '[−+-]?';
  return texto
    .replace(new RegExp(`${cifra}US\\$\\s?(\\d[\\d.,]*\\d|\\d)`, 'g'), '$1 dólares')
    .replace(new RegExp(`${cifra}€\\s?(\\d[\\d.,]*\\d|\\d)`, 'g'), '$1 euros')
    .replace(new RegExp(`${cifra}\\$\\s?(\\d[\\d.,]*\\d|\\d)`, 'g'), '$1 pesos');
}
