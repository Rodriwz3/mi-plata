# Mi Plata — plan de implementación

> Ejecución: nativa (Rodri dijo "vamos para adelante"), con un repaso final del código.

**Objetivo:** PWA personal para contar plata por cuenta y moneda, con caja fuerte y cotización del BCRA.
**Arquitectura:** HTML/CSS/JS sin dependencias. La lógica de plata va pura en `dinero.js` (testeable con `node --test`);
la cotización en `cotizacion.js`; la interfaz en `app.js`. Datos en localStorage.
**Tecnología:** Node ≥22 solo para servir y testear. **Diseño:** `docs/diseno.md`.

## Restricciones globales
- Cero dependencias, cero costos, datos solo en el teléfono. Única red: GET a `https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/{USD|EUR}`.
- Monedas `ARS`, `USD`, `EUR`. Cuentas iniciales: Efectivo (físico), Brubank (virtual), Mercado Pago (virtual) + Caja fuerte (especial, no editable/borrable).
- Montos guardados como números en la unidad de la moneda (centavos redondeados a 2 decimales).
- Nada de `innerHTML` con texto del usuario. CSP: `default-src 'self'; connect-src https://api.bcra.gob.ar`.
- Firma "by Rodricarabajal" en Ajustes.

## Foco de revisión
1. Sin internet / BCRA caído / fin de semana: usar última cotización guardada y mostrar su fecha; nunca NaN en pantalla.
2. Gastar más de lo que hay en una cuenta: avisar ("te quedaría en negativo") pero permitir.
3. Montos escritos a la argentina ("20.000", "1.650,50"): se interpretan bien.
4. Restaurar una copia rota o de otra app: se rechaza sin borrar los datos actuales.
5. Sacar de la caja fuerte: siempre doble confirmación + motivo, y queda marcado.

## Archivos
- `public/dinero.js` — estado y cálculos puros (exporta funciones, sin DOM).
- `public/cotizacion.js` — pedir/cachear cotizaciones.
- `public/app.js`, `public/index.html`, `public/styles.css` — interfaz.
- `public/sw.js`, `public/manifest.webmanifest`, `public/icons/*` — instalable y offline.
- `server.js`, `herramientas/generar-iconos.js`, `package.json`, `.gitignore`, `.github/workflows/publicar.yml` — igual que Mi Centro de Control.
- `tests/dinero.test.js`, `tests/cotizacion.test.js`.

### Tarea 1: Lógica de plata (`dinero.js`)
**Produce:**
- `estadoInicial(): Estado` — `{version:1, cuentas:[{id,nombre,tipo:'fisico'|'virtual'|'caja'}], movimientos:[], meta:{monto:5000, moneda:'USD'}, pin:null, ultimaCopia:null}`
- Movimiento: `{id, fecha:'YYYY-MM-DD', hora, tipo:'gasto'|'ingreso'|'movimiento'|'ajuste', cuenta, moneda, monto, destino?, monedaDestino?, montoDestino?, nota, retiroCaja?:bool, precioCompra?:number}`
- `leerMonto(texto): number|null` — "20.000"→20000, "1.650,50"→1650.5, "abc"→null, "0"→null.
- `saldos(estado): {[cuentaId]:{ARS,USD,EUR}}`
- `totales(estado, cot:{USD,EUR}): {disponible:{ARS,USD,EUR,enPesos}, caja:{ARS,USD,EUR,enPesos}, todo:{ARS,USD,EUR,enPesos}, fisico, virtual}`
- `gananciaDolares(estado, cotHoy, cotAyer): {vsAyer:number, desdeCompra:number}` — vsAyer = USD de la caja·(hoy−ayer); desdeCompra = Σ USD entrados a caja·(hoy−precioCompra) (precio = el pagado, o BCRA de ese día).
- `validarCopia(obj): Estado|null`
**Tests:** cada función con los ejemplos de arriba; ejemplo de Rodri: Brubank 50.000, gasto 20.000 → 30.000; ingreso 100.000 → 130.000; caja 200.000 ARS + 100 USD con cot 1624 → enPesos 362.400; compra a 1650 y hoy 1624 → desdeCompra −2.600.

### Tarea 2: Cotización (`cotizacion.js`)
**Produce:** `async obtenerCotizaciones(fetchFn=fetch, guardado): {USD:{hoy,ayer,fecha}, EUR:{...}, offline:bool}` — pide los últimos ~10 días (`?fechadesde&fechahasta`), toma los dos últimos días hábiles; si falla devuelve lo guardado con `offline:true`.
**Tests:** con un `fetchFn` falso: respuesta normal, respuesta vacía, error de red.

### Tarea 3: Interfaz
Pestañas: **Inicio** (disponible grande con conteo animado, físico/virtual, tarjetas por cuenta, mini caja fuerte, total de todo), **Caja fuerte** (saldos por moneda, total en pesos, ▲/▼ vs ayer y desde compra, meta con barra), **Historial** (por día, retiros de caja en rojo), **Ajustes** (cuentas, meta, PIN, copia, cotización y fecha). Botón "+" → hoja con Gasté/Recibí/Muevo, teclado numérico propio, cuenta, moneda, nota; en Muevo entre monedas pide cuánto recibiste (precio de compra = pesos/dólares). Pantalla de PIN. Configuración inicial: cargar saldo actual de cada cuenta.
**Verificación:** navegador en tamaño celular: flujo completo del ejemplo de Rodri, sin errores en consola.

### Tarea 4: Instalable y publicación
Manifest, íconos (caja fuerte verde), service worker (cache-first de la app, red directa al BCRA), workflow de Pages, repo `Rodriwz3/mi-plata`. **Verificación:** `npm run check`, `npm test`, la URL pública abre.
