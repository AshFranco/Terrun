# P-23 · Rankings (CTZ-45, RF-27) · alta fidelidad

Estado: **propuesta de Front (Jorge), sin aprobación de Diana**. Los textos son propuestos. Los tokens son los existentes de `tokens.ts` (D-52); no hay colores nuevos.
Archivos: `P-23-rankings-oscuro.png/.svg`, `P-23-rankings-claro.png/.svg` (6 estados en cada modo).

## Alcance
- Criterio de aceptación (backlog): cambio de categoría y de barrio **sin recargar la pantalla**.
- Fuera de alcance: club (CTZ-69), ciudad y amigos (P2).
- Dependencia: CTZ-42 (Ashley, D-78), ya fusionada; tipos en `schema.d.ts`.

## Contrato que usa la pantalla (LLD §3.3)
`GET /leaderboards?metric=&period=&scope=&ref=&limit=` → `{ metric, period, scope, ref, periodStart, periodEnd, items:[{rank, runner:{id, handle}, value}], me:{rank, value}|null }`
- metric: `zones_owned` (omisión), `zones_conquered`, `distance_m`, `xp`. period: `week` (omisión), `month`, `all` (con `all`, periodStart/End = null).
- scope: `global` o `neighborhood` con `ref` = id del barrio. **Con barrio solo valen las dos métricas de zonas**: distancia y XP se muestran desactivadas (borde discontinuo + texto atenuado + la nota «En un barrio solo se miden zonas.»).
- Empates comparten puesto (1, 1, 3). Solo se muestra @handle.
- `me` llega aunque quede fuera del top, o `null`.
- `/leaderboards/history` (periodos cerrados) no tiene selector en esta versión: el diseño solo cubre el periodo en curso.
- **Hueco con Ashley:** cómo listar los 6 barrios para el selector (`/neighborhoods` pide bbox en el LLD y es opcional en OpenAPI; `/me/neighborhoods` solo trae los míos).

## Estados (6, en claro y oscuro)
1. Global, tu puesto fuera del top (barra fija «Tu puesto #14»).
2. Barrio: solo zonas, empate 1-1-3, tú dentro de la lista (resaltado, sin barra fija).
3. Total y sin puesto (`me = null`): rango de periodo «Desde el inicio».
4. Barrio sin actividad (`items = []`).
5. Error de red (botón «Reintentar»).
6. Cargando (esqueleto; los selectores siguen activos).
Regla: la barra fija solo aparece si `me` no está entre los `items`.

## Comportamiento
- Los tres selectores (ámbito, métrica, periodo) cambian la lista sin recargar la pantalla; cada cambio dispara una petición y muestra el esqueleto sobre la lista, no sobre los selectores.
- Al pasar a Barrio con distancia o XP seleccionados, la métrica vuelve a `zones_owned`.
- La fila de chips de métrica es desplazable; el chip seleccionado debe quedar visible.
- El rango no depende del color: forma (hexágono para 1.º–3.º) + número. El 1.º va relleno, 2.º y 3.º con contorno.
- Formato: el de es-DO, que es el que ya usa la app: punto decimal y coma para miles (`new Intl.NumberFormat('es-DO')` da «412.8» y «12,500»). Reutilizar el formateador de distancia existente. `distance_m` llega en metros. (Corrección del 20/12: una versión anterior de este documento decía coma decimal, que es es-ES, no es-DO.)

## Tokens (todos existentes)
| Uso | Token |
|---|---|
| Fondo / contenedor segmentado y fila propia / campo de barrio | background / elevated / surface |
| Selección (segmento, chip, hexágono 1.º) | brand.primary + onPrimary |
| Contorno de chip y de campo | border.strong · Chip desactivado: border.subtle + text.secondary (60 %) |
| Texto | text.primary / text.secondary |
Tipografía (manual p. 21): título 22/700 (`text.title.lg`), puesto «#14» 16/700 (`text.title.md`), filas 14 (`text.body`), chips y segmentos 13/500 (`text.label`), rango de fechas y nota 11 (`text.caption`).
Nuevo a decidir: altura de fila 52 y de segmento 44 (áreas táctiles ≥ 44 pt; los chips miden 36 y necesitan `hitSlop` de 4 para llegar a 44).

## Contraste (AA)
Oscuro: text.secondary/elevated 5,64; onPrimary/primary 9,78; primary/elevated 7,20; border.strong/background 4,05. Claro: 5,16; 5,93; 4,83; 3,41. Los chips desactivados quedan exentos por ser inactivos y llevan además borde discontinuo y la nota de texto.
Aviso: border.strong sobre elevated en oscuro da 2,98 (< 3), por eso el contorno del hexágono en la fila propia usa text.primary.

## Textos propuestos (es.json, sin género; Diana los aprueba)
| Clave | Texto |
|---|---|
| ranking.title | Rankings |
| ranking.scope.global / .neighborhood | Global / Barrio |
| ranking.neighborhood.label | Barrio |
| ranking.metric.zonesOwned / zonesConquered / distance / xp | Zonas dominadas / Zonas conquistadas / Distancia / XP |
| ranking.metric.neighborhoodOnlyZones | En un barrio solo se miden zonas. |
| ranking.period.week / month / all | Semana / Mes / Total |
| ranking.periodRange | {{start}} – {{end}} |
| ranking.periodAll | Desde el inicio |
| ranking.value.zones | {{count}} zonas |
| ranking.me.title | Tu puesto |
| ranking.me.none | Aún no apareces. Corre para entrar al ranking. |
| ranking.me.tag | tú |
| ranking.empty | Nadie ha sumado todavía en este periodo. Corre una calle para abrir el ranking. |
| ranking.error.title / .body / .retry | No pudimos cargar los rankings / Revisa tu conexión e inténtalo de nuevo. / Reintentar |
Antes de crear claves, revisar si ya existen equivalentes comunes (p. ej. «Reintentar») para no duplicar.
Pluralización: «1 zona» frente a «{{count}} zonas».

## Para Diana (decisiones)
1. ¿Aprueba el diseño y los textos de P-23?
2. ¿Rango con hexágono (forma + número) para los 3 primeros?
3. ¿Historial (periodos cerrados) queda fuera de esta pantalla hasta otra historia?

## DECISIONES.md
Registrar tras aprobación (número lo da Ashley, no usar D-63…D-68 ni D-78): «P-23 rankings: selectores de ámbito/métrica/periodo en una sola pantalla, métricas de distancia y XP desactivadas con barrio, barra fija de “tu puesto”». Aprueba: Diana.
