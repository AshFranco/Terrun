# P-23 · Rankings (CTZ-45, RF-27) · alta fidelidad v2

Estado: **v2 propuesta por Jorge (20/12), pendiente de aprobación de Diana.** La v1 la aprobó Diana con 5 cambios (20/12, aplicados); la v2 conserva esos 5 cambios y solo cambia la composición. Decisión: D-81. Tokens de `tokens.ts` (D-52); no hay colores nuevos.
Archivos v2: `P-23-rankings-oscuro.png/.svg`, `P-23-rankings-claro.png/.svg` (6 estados en cada modo).
Archivos v1 (referencia): `P-23-rankings-oscuro-v1.png/.svg`, `P-23-rankings-claro-v1.png/.svg`.

## Alcance
- Criterio de aceptación (backlog): cambio de categoría y de barrio **sin recargar la pantalla**.
- Fuera de alcance: club (CTZ-69), ciudad y amigos (P2).
- Dependencia: CTZ-42 (Ashley, D-78), ya fusionada; tipos en `schema.d.ts`.
- La v2 no cambia el contrato ni los estados de la v1: solo la composición.

## Contrato que usa la pantalla (LLD §3.3)
`GET /leaderboards?metric=&period=&scope=&ref=&limit=` → `{ metric, period, scope, ref, periodStart, periodEnd, items:[{rank, runner:{id, handle}, value}], me:{rank, value}|null }`
- metric: `zones_owned` (omisión), `zones_conquered`, `distance_m`, `xp`. period: `week` (omisión), `month`, `all` (con `all`, periodStart/End = null).
- scope: `global` o `neighborhood` con `ref` = id del barrio. **Con barrio solo valen las dos métricas de zonas**: las pestañas de distancia y XP **se ocultan** (no se desactivan). La v2 quita la nota «En un barrio solo se miden zonas.»: con solo dos pestañas visibles ya se entiende.
- Empates comparten puesto (1, 1, 3). Solo se muestra @handle.
- `me` llega aunque quede fuera del top, o `null`.
- `GET /settings/public` (sin token): de ahí salen el umbral de conquista (`territory.conquestThreshold`) y la ventana de dominio (`territory.ownershipWindowDays`) de los textos de ayuda. No se fijan en el código (regla 4 de la guía).
- `/leaderboards/history` (periodos cerrados) no tiene selector en esta versión.
- Barrios: `GET /neighborhoods` sin bbox, los 6 barrios ordenados por nombre.

## Composición v2 (de arriba abajo)
1. **Cabecera:** título «Rankings» y, a la derecha, el selector compacto Global | Barrio.
2. **Barrio** (solo con Barrio): campo desplegable con el barrio elegido.
3. **Pestañas de métrica** en texto con subrayado: Dominadas · Conquistadas · Distancia · XP (en Barrio, solo las dos primeras). Siempre visibles, sin desplazamiento. El lector de pantalla lee el nombre completo («Zonas dominadas»).
4. **Periodo:** Semana | Mes | Total.
5. **Tarjeta «Tu puesto»** (sustituye la barra fija de la v1): «Tu puesto · {métrica completa}» y el rango de fechas arriba; «#14» grande a la izquierda y el valor a la derecha; una línea de ayuda debajo; textura de hexágonos muy tenue a la derecha. Borde cian **solo si `me` existe**; con `me = null`, borde neutro y «Aún no apareces. Corre para entrar al ranking.».
6. **Podio** (top 3): hexágonos de tres tamaños; el 1.º relleno en `text.primary` y más grande, el 2.º y el 3.º con contorno. Los empates comparten tamaño. Orden 2-1-3 cuando los puestos son distintos; con empate se respeta el orden del servidor (1-1-3). Si el corredor está en el podio, su hexágono lleva un anillo en `text.primary`.
7. **Lista desde el 4.º puesto.** La fila propia (si está fuera del podio) va sobre `elevated` y dice «(tú)». No hay barra fija.

## Estados (6, en claro y oscuro)
1. Global, tu puesto fuera del top (#14 en la tarjeta, borde cian).
2. Barrio: solo dos pestañas, empate 1-1-3, tú en el podio (anillo).
3. Total y sin puesto (`me = null`): tarjeta con borde neutro, rango «Desde el inicio».
4. Barrio sin actividad (`items = []`): hexágono punteado y texto.
5. Error de red: sin tarjeta; botón «Reintentar» (es el único cian de ese estado).
6. Cargando: esqueleto de tarjeta, podio y filas; los selectores siguen activos.

## Comportamiento
- Los selectores cambian el ranking sin recargar la pantalla; cada cambio dispara una petición y el esqueleto aparece debajo de los selectores.
- Al pasar a Barrio con distancia o XP, la métrica vuelve a `zones_owned`.
- **Un solo cian por pantalla (manual p. 16):** el borde de la tarjeta (si `me` existe) o el botón «Reintentar»; nunca coinciden.
- **Selección neutra:** el segmento elegido va con fondo `surface`, borde 1,2 en `text.primary` y texto 700. Sin relleno blanco o negro y sin cian. La pestaña elegida lleva texto 700 y subrayado en `text.primary`.
- El puesto no depende del color: forma (tamaño y relleno del hexágono) + número.
- Rango de fechas con raya y sin año: «14–20 dic», «28 dic–3 ene».
- Formato es-DO: punto decimal y coma de miles («412.80 km», «12,500 XP»).

## Textos de ayuda (PENDIENTES de aprobación de Diana)
| Métrica | Pestaña | Ayuda |
|---|---|---|
| zones_owned | Dominadas | Zonas que dominas: más celdas en {{days}} días. (`days` = `ownershipWindowDays`, hoy 30) |
| zones_conquered | Conquistadas | Zonas que conquistaste: {{threshold}} de 7 celdas, permanente. (`threshold` = `conquestThreshold`, hoy 5; el 7 es la geometría H3) |
| distance_m | Distancia | Kilómetros que sumaste en este periodo. |
| xp | XP | Puntos de experiencia ganados en este periodo. |
Mientras `/settings/public` no responde, las dos ayudas de zonas no se muestran (nunca con un número inventado).

## Tokens
Existentes: background / surface / elevated, text.primary / text.secondary, brand.primary (solo borde de la tarjeta y botón principal), border.subtle / border.strong, territory.free (hexágono vacío).
Nuevos (valores del diseño, nombrados por uso):
| Token | Valor | Uso |
|---|---|---|
| `typography.scale.heroNumber` | Saira 800, 40/44 | «#14» de la tarjeta (mismo token que P-13, CTZ-44) |
| `radius.card` | 14 | radio de la tarjeta (mismo token que P-13) |
| `leaderboard.selectionBorderWidth` | 1,2 | borde del segmento elegido y borde neutro de la tarjeta |
| `leaderboard.meCardBorderWidth` | 1,8 | borde cian de la tarjeta |
| `leaderboard.scopeSegmentWidth` | 80 | ancho de cada segmento de Global \| Barrio |
| `leaderboard.tabIndicatorHeight` | 3 | subrayado de la pestaña |
| `leaderboard.podiumHexRadius` | 27 / 23 / 20 | hexágono del 1.º / 2.º / 3.º |
| `leaderboard.podiumRingOffset` | 6 | separación del anillo del corredor |
| `leaderboard.podiumNumberFirst` / `podiumNumber` | Saira 800, 22/26 y 18/22 | número dentro del hexágono |
| `leaderboard.texture` | celda 15, escala 0,9, 8 columnas, opacidad 0,3 | textura de la tarjeta |
Tipografía: título 22/700 (`titleLg`), valor de la tarjeta 22/700, pestañas y segmentos 13/500 (`label`), filas 14 (`body`), cabecera de la tarjeta, rango y ayuda 11 (`caption`).

## Áreas táctiles y accesibilidad
- Segmentos de 36 pt con `hitSlop` 4 → 44 pt. Pestañas: mínimo 44 × 44.
- La tarjeta se lee entera: «Tu puesto en Zonas dominadas, 14–20 dic: puesto 14, 7 zonas.» + ayuda. El podio es una lista («Podio») y cada puesto se lee «Puesto 1: @ana_corre, 24 zonas» o «Puesto 3: tú, 7 zonas».
- Contraste AA (los mismos pares de la v1): text.primary sobre background y surface; text.secondary sobre surface y elevated (≥ 4,5); borde cian y `text.primary` como contornos (≥ 3).

## Diferencias aceptadas entre el SVG y el código
- Radio del segmento elegido: `radius.sm` (8) en lugar de 9.
- Borde del campo de barrio: 1 en lugar de 1,4.
- Hexágono del estado vacío: tamaño y trazo de la v1 (no r30 con guion 3 5).
- Relleno de las pestañas: `spacing.sm` (8) por lado en lugar de ~10.

## Revisión de Diana
v1 (20/12): aprobada con 5 cambios (un solo cian y selección neutra; distancia y XP ocultas en Barrio; degradado en chips cortados; texto del estado vacío; rango «14–20 dic»). En la v2 el degradado ya no hace falta: las pestañas no se desplazan.
v2: **pendiente**. Hay que aprobar la composición y los 4 textos de ayuda.
