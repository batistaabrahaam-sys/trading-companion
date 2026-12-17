# NQ Volatility Monitor

`/app/volatility` (menú **Mi trading → Volatilidad NQ**) y el widget **NQ Volatility Monitor** del
inicio. Muestra el entorno de volatilidad de NQ: cuánto se mueve el mercado, nunca hacia dónde.

## Qué muestra

| Dato | Cálculo |
|---|---|
| VXN y variación | Último cierre diario oficial de Cboe y cambio frente al cierre anterior |
| ATR(14) de NQ | ATR de Wilder de 14 sesiones sobre el rango verdadero diario |
| Rango diario | Máximo − mínimo de la última sesión **cerrada** (la sesión en curso se muestra aparte y no se usa en los percentiles) |
| ATR vs. promedio | ATR actual frente a la media del ATR de las últimas 252 sesiones |
| Estado | Media de los percentiles del VXN y del ATR(14) en las últimas 252 sesiones, dividida en tercios: baja (< P33), media (P33–P67), alta (> P67) |

No hay umbrales fijos: cada valor se compara con la distribución de su propio último año. Las
zonas del gráfico son esos mismos tercios. Con sólo el VXN disponible, el estado usa sólo el VXN y
lo indica.

La interpretación es automática y determinista (no usa IA): nivel del VXN y su movimiento
esperado diario (VXN ÷ √252, una desviación típica), si las expectativas suben o bajan (cambio
de 5 sesiones y posición frente a la media de 20 deben coincidir; si no, «sin tendencia clara»),
y si el rango de NQ está por encima o por debajo de su historia.

## Fuentes de datos

| Fuente | Datos | Coste | Clave |
|---|---|---|---|
| **Cboe** `cdn.cboe.com/api/global/us_indices/daily_prices/VXN_History.csv` | VXN diario OHLC oficial desde 2009 | Gratis | No |
| **Databento** (recomendada para NQ) | Futuros NQ de CME Globex, `GLBX.MDP3`, `NQ.v.0` (contrato front por volumen), barras de 1 hora (`ohlcv-1h`, ~440 días) agrupadas en sesiones CME | Pago por uso; la descarga pesa unos cientos de KB y se repite como mucho cada 30 min. Revisa en databento.com si hay crédito inicial | `DATABENTO_API_KEY` |
| **Financial Modeling Prep** (alternativa) | `NQUSD`, barras de fin de día | Plan gratuito con límite diario; comprueba que tu plan incluye `NQUSD` | `FMP_API_KEY` |

- No hay una API gratuita y oficial con el histórico completo de futuros NQ; por eso NQ necesita
  una clave. Sin ella el monitor funciona con el VXN y muestra qué variable falta.
- El VXN es de **cierre diario** (Cboe publica la cotización retrasada sólo en su web, protegida
  contra accesos automáticos; no se usa). La pantalla siempre indica la fecha del último dato.
- Databento, sesiones CME (por defecto): las barras de 1 hora se agrupan en sesiones de Globex,
  de 18:00 a 17:00 hora de Nueva York, con el nombre del día en que cierran. La apertura del
  domingo forma parte del lunes. El horario de verano de EE. UU. se calcula sin datos de zona
  horaria (segundo domingo de marzo, primer domingo de noviembre). Una sesión que aún no ha
  cerrado, o cuya última hora todavía no se ha publicado, se muestra como «en curso» y nunca entra
  en percentiles, medias ni en el treemap. Los festivos sin sesión no aparecen; las sesiones
  abreviadas (menos de 20 h) se marcan como tales.
- Cambio de contrato dentro de una sesión: sólo se cuentan las horas del contrato nuevo (la sesión
  se marca «Cambio de contrato»), y el rango verdadero usa máximo − mínimo para no contar el salto
  entre contratos como movimiento.
- `NQ_SESSION_BARS=daily` vuelve a las barras diarias de Databento (`ohlcv-1d`, cortadas a las
  00:00 UTC; la barra corta del domingo se suma al lunes). FMP sólo ofrece barras diarias.
- Prioridad: `NQ_DATA_PROVIDER=databento|fmp` si se define; si no, Databento cuando hay
  `DATABENTO_API_KEY`, luego FMP.

Variables opcionales sólo para pruebas: `VXN_HISTORY_URL`, `DATABENTO_API_BASE_URL`,
`FMP_API_BASE_URL`, `FMP_NQ_SYMBOL`.

## Volatility History (treemap)

- Cada bloque es una sesión completa de NQ de las últimas 90. El área es proporcional al rango
  (High − Low), con un algoritmo *squarified* propio (`src/lib/volatility/treemap.ts`, sin
  dependencias); los títulos de grupo no deforman la proporción entre grupos.
- Percentil histórico de cada día: su rango frente a las 252 sesiones que terminan ese día (sin
  mirar datos posteriores). Clases: Baja < P33, Normal P33–P67, Alta P67–P90, Extrema ≥ P90.
  Escala morada de un solo tono (`#2f2350`, `#503b91`, `#7c54de`, `#bc63ff`); cada bloque muestra
  además su percentil, así que la clase no depende sólo del color.
- Filtros 5/10/20/30/90 sesiones y agrupación por días, semanas o meses, sin recargar.
- Ratón: tooltip (fecha, High, Low, rango, ATR del día, percentil, clase, variación frente a la
  media de 20 sesiones anteriores); clic: panel lateral con el detalle y navegación entre sesiones.
  Táctil: un toque muestra la ficha con «Ver detalle»; un segundo toque abre el panel. Teclado:
  el foco muestra el tooltip e Intro abre el detalle. «Ver tabla de datos» da la vista accesible.
- Arriba: rango actual, medias de 5/10/20 sesiones, VXN y clasificación.

## Mapa de mercado (acciones)

- S&P 500 o Nasdaq-100 agrupados por sector e industria; área = capitalización, color =
  variación del día frente al cierre anterior (siete tramos, cortes en ±1/±2/±3 %, cada bloque
  muestra el ticker y el porcentaje). Filtro por sector, tooltip y ficha fija con enlace al gráfico
  de TradingView.
- Datos: Financial Modeling Prep, `FMP_API_KEY` (sólo servidor). Constituyentes
  (`/stable/sp500-constituent`, `/stable/nasdaq-constituent`) en caché 24 h; cotizaciones
  (`/stable/batch-quote`, lotes de 120 símbolos) en caché 60 s compartida por todos. Ruta
  `GET /api/market-map?universe=sp500|ndx`, 30 consultas por minuto y cliente.
- Requiere un plan de FMP que incluya cotizaciones en lote y constituyentes de índices; si no,
  el panel muestra el motivo. Sin clave no se dibuja nada inventado. Las acciones sin cotización
  válida se listan en el pie, no se rellenan.

## Caché y frecuencia

- `GET /api/volatility` (servidor). Las claves nunca llegan al navegador.
- Caché del servidor: VXN 15 min, NQ 30 min, en memoria y en la Cache API de Cloudflare, con una
  sola petición en vuelo por fuente. Si una fuente falla se sirve la última copia buena (hasta 3
  días, marcada como «Retrasado») y no se reintenta durante 2 min.
- Límite de 30 consultas por minuto y cliente (429).
- El navegador comparte una sola copia entre el widget y la página, actualiza cada 15 min sólo con
  la pestaña visible, y el botón «Actualizar» admite una pulsación por minuto.
- Estados de cada fuente: «Al día», «Retrasado» (último dato con más de dos sesiones o copia
  antigua por fallo), «No disponible» (con el motivo), «Sin configurar».

## Código

| Ruta | Qué hace |
|---|---|
| `src/lib/volatility/compute.ts` | ATR de Wilder, percentiles, tercios, estado, interpretación y registros por sesión (puro, probado) |
| `src/lib/volatility/sessions.ts` | Calendario de sesiones CME, horario de verano, agregación de barras de 1 hora |
| `src/lib/volatility/treemap.ts` | Treemap *squarified* de uno, dos y tres niveles |
| `src/lib/market/*`, `src/app/api/market-map/route.ts` | Mapa de mercado: FMP, caché y ruta API |
| `src/lib/volatility/sources.ts` | Cboe, Databento, FMP y caché (sólo servidor) |
| `src/app/api/volatility/route.ts` | Ruta API |
| `src/lib/volatility/client.ts` | Copia compartida en el cliente y sondeo |
| `src/components/modules/volatility/*` | Página, mapa de mercado, treemap, panel de detalle, gráfico y piezas |
| `src/components/dashboard/widgets/volatility.tsx` | Widget del inicio |
