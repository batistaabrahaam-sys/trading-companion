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
| **Databento** (recomendada para NQ) | Futuros NQ de CME Globex, `GLBX.MDP3`, `NQ.v.0` (contrato front por volumen), esquema `ohlcv-1d` | Pago por uso; la descarga diaria de ~2 años de barras diarias pesa unos KB. Revisa en databento.com si hay crédito inicial | `DATABENTO_API_KEY` |
| **Financial Modeling Prep** (alternativa) | `NQUSD`, barras de fin de día | Plan gratuito con límite diario; comprueba que tu plan incluye `NQUSD` | `FMP_API_KEY` |

- No hay una API gratuita y oficial con el histórico completo de futuros NQ; por eso NQ necesita
  una clave. Sin ella el monitor funciona con el VXN y muestra qué variable falta.
- El VXN es de **cierre diario** (Cboe publica la cotización retrasada sólo en su web, protegida
  contra accesos automáticos; no se usa). La pantalla siempre indica la fecha del último dato.
- Databento: las barras diarias van por día UTC. La barra corta del domingo (apertura semanal) se
  suma al lunes. En el día del cambio de contrato el rango verdadero usa sólo máximo − mínimo, para
  no contar el salto entre contratos como movimiento.
- Prioridad: `NQ_DATA_PROVIDER=databento|fmp` si se define; si no, Databento cuando hay
  `DATABENTO_API_KEY`, luego FMP.

Variables opcionales sólo para pruebas: `VXN_HISTORY_URL`, `DATABENTO_API_BASE_URL`,
`FMP_API_BASE_URL`, `FMP_NQ_SYMBOL`.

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
| `src/lib/volatility/compute.ts` | ATR de Wilder, percentiles, tercios, estado e interpretación (puro, probado) |
| `src/lib/volatility/sources.ts` | Cboe, Databento, FMP y caché (sólo servidor) |
| `src/app/api/volatility/route.ts` | Ruta API |
| `src/lib/volatility/client.ts` | Copia compartida en el cliente y sondeo |
| `src/components/modules/volatility/*` | Página, gráfico y piezas |
| `src/components/dashboard/widgets/volatility.tsx` | Widget del inicio |
