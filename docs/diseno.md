# Mi Plata — diseño (aprobado por Rodri el 20/12/2026)

## Para qué
App personal (solo Rodri, en su iPhone) para saber en todo momento cuánta plata tiene y dónde:
efectivo, Brubank (la principal), Mercado Pago, en pesos, dólares o euros. Y una **caja fuerte**:
plata que no se toca (sobre todo dólares), con una meta (ej. US$5.000).

## Objetivos
- Total **disponible** (sin caja fuerte), separado por moneda y por físico (efectivo) / virtual (bancos).
- Cargar movimientos rápido: **Gasté** (descuenta), **Recibí** (suma), **Muevo** (entre cuentas,
  incluye comprar dólares pagando pesos y mandar a la caja fuerte).
- **Caja fuerte** separada del disponible: saldos por moneda + total en pesos, meta con barra de progreso.
  Sacar plata pide doble confirmación y motivo, y queda marcado en rojo en el historial.
- **Cotización del Banco Central** (api.bcra.gob.ar, Cotizaciones USD/EUR): convertir todo a pesos,
  mostrar "▲/▼ vs ayer" en pesos, y "ganaste/perdiste desde que los guardaste" usando el precio
  al que se compró cada dólar (Rodri hoy pagó $1.650; el BCRA daba $1.624).
- Total general = disponible + caja fuerte, en pesos y separado por moneda.
- Historial por día. PIN para abrir. Copia de seguridad (archivo y portapapeles).
- Linda, animada (números que cuentan, barra que se llena), fácil de usar con una mano.

## No es / anti-objetivos
- No se conecta a Brubank ni Mercado Pago (los saldos se cargan a mano).
- Nada de servidores, cuentas ni costos. Los datos nunca salen del celular
  (la única conexión es para *leer* la cotización del BCRA; no se envía nada).
- No es una app de presupuesto complicada: si cargar un gasto tarda más de 5 segundos, falló.

## Cómo se hace (mismo método que Mi Centro de Control)
**Enfoques considerados:** (1) app web instalable (PWA) en GitHub Pages — elegida, gratis y ya la conoce;
(2) app nativa de App Store — descartada: necesita Mac y US$99/año; (3) planilla — descartada: no es interactiva.

- HTML/CSS/JS sin dependencias, `server.js` con Node para probar, datos en localStorage.
- Service worker para que abra sin internet; si no hay conexión usa la última cotización guardada y avisa la fecha.
- Repo público `Rodriwz3/mi-plata` publicando solo `public/` con el mismo workflow.
- Seguridad: Content-Security-Policy con `connect-src` solo a api.bcra.gob.ar; nada de innerHTML con texto del usuario.

## Decisiones mías (Claude)
- Nombre "Mi Plata", tema oscuro con verde dinero; caja fuerte con estética "blindada".
- El PIN es una traba para que nadie mire si agarra el celu, no cifrado fuerte (se dice en Ajustes).
- Cuentas iniciales: Efectivo, Brubank, Mercado Pago (se pueden agregar/editar). Monedas: ARS, USD, EUR.
- Cada cuenta guarda saldo por moneda; los saldos salen de sumar los movimientos (un ajuste inicial por cuenta).
- Dólares que entran sin precio de compra: se toma la cotización BCRA de ese día.

## Agregado el 20/12 (pedido de Rodri)
- **Nada predefinido:** saldos vacíos y caja fuerte **sin meta** hasta que Rodri la elija (se puede borrar).
- **Por pagar:** pagos que se vienen (gimnasio, inglés) con monto, fecha opcional y "todos los meses".
  Esa plata queda apartada: el número grande pasa a ser **Libre para gastar** = disponible − apartado.
  "Pagar" lo registra como gasto desde la cuenta elegida. Un mensual pagado queda "Pagado ✓" y se
  vuelve a apartar 15 días antes del próximo vencimiento (decisión de Claude, para que pagar no baje lo libre).
- **Por pagar con cuotas:** "faltan N cuotas"; cada pago descuenta una y la última lo quita. Botones rápidos (Tarjeta, Gimnasio, Netflix…).
- **Movimiento:** entrada escalonada al abrir, pestañas que entran, cuentas que se iluminan al gastar/cobrar,
  moneda que cae en la caja fuerte (o sale al retirar), números que cuentan, tilde al pagar.
  Ajustes → Animaciones: como diga el celular / siempre / nunca (si el iPhone tiene "Reducir movimiento", por defecto no se mueve).
- **Revisar saldos:** recorre cada cuenta ("¿Brubank sigue en $80.000?"), ✓ o el saldo real y anota la diferencia. El botón se marca si pasaron 7+ días. No se conecta a Brubank/MP: Brubank no tiene API pública y la de MP es para negocios y necesita un token secreto + servidor.
