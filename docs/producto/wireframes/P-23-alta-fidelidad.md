# P-23 · Rankings (CTZ-45, RF-27) · alta fidelidad

Estado: **Diana lo aprueba con 5 cambios (mensaje del 20/12, ya aplicados en esta versión); falta su comentario escrito en el repo.** Decisión: D-81 (asignada por Ashley). Los tokens son los existentes de `tokens.ts` (D-52); no hay colores nuevos.
Archivos: `P-23-rankings-oscuro.png/.svg`, `P-23-rankings-claro.png/.svg` (6 estados en cada modo).

## Alcance
- Criterio de aceptación (backlog): cambio de categoría y de barrio **sin recargar la pantalla**.
- Fuera de alcance: club (CTZ-69), ciudad y amigos (P2).
- Dependencia: CTZ-42 (Ashley, D-78), ya fusionada; tipos en `schema.d.ts`.

## Contrato que usa la pantalla (LLD §3.3)
`GET /leaderboards?metric=&period=&scope=&ref=&limit=` → `{ metric, period, scope, ref, periodStart, periodEnd, items:[{rank, runner:{id, handle}, value}], me:{rank, value}|null }`
- metric: `zones_owned` (omisión), `zones_conquered`, `distance_m`, `xp`. period: `week` (omisión), `month`, `all` (con `all`, periodStart/End = null).
- scope: `global` o `neighborhood` con `ref` = id del barrio. **Con barrio solo valen las dos métricas de zonas**: distancia y XP **se ocultan** (no se muestran desactivadas) y queda la nota «En un barrio solo se miden zonas.».
- Empates comparten puesto (1, 1, 3). Solo se muestra @handle.
- `me` llega aunque quede fuera del top, o `null`.
- `/leaderboards/history` (periodos cerrados) no tiene selector en esta versión: el diseño solo cubre el periodo en curso. La tabla de pantallas del LLD (línea 896) lista `/leaderboards/history` como endpoint de P-23: si Diana confirma que queda fuera, Ashley ajusta esa fila.
- **Barrios (resuelto, Ashley 20/12):** el selector usa `GET /neighborhoods` **sin bbox**, que devuelve los 6 barrios ordenados por nombre (id, name, slug, ruler). Hasta que su PR entre en QA, la pestaña Barrio falla contra el backend actual.

## Estados (6, en claro y oscuro)
1. Global, tu puesto fuera del top (barra fija «Tu puesto #14»).
2. Barrio: solo dos métricas (distancia y XP ocultas), empate 1-1-3, tú dentro de la lista (resaltado, sin barra fija).
3. Total y sin puesto (`me = null`): rango de periodo «Desde el inicio».
4. Barrio sin actividad (`items = []`).
5. Error de red (botón «Reintentar»).
6. Cargando (esqueleto; los selectores siguen activos).
Regla: la barra fija solo aparece si `me` no está entre los `items`.

## Comportamiento
- Los tres selectores (ámbito, métrica, periodo) cambian la lista sin recargar la pantalla; cada cambio dispara una petición y muestra el esqueleto sobre la lista, no sobre los selectores.
- Al pasar a Barrio con distancia o XP seleccionados, la métrica vuelve a `zones_owned`.
- La fila de chips de métrica es desplazable; el chip seleccionado debe quedar visible. Los chips cortados al borde llevan un degradado al color de fondo (32–40 pt) para que no parezcan texto roto.
- **Un solo cian por pantalla (manual p. 16).** La selección (segmento y chip) va en neutro: relleno `text.primary` con texto `background`. El cian queda solo para tu fila, la barra «Tu puesto» o el botón principal («Reintentar»); nunca coinciden dos.
- El rango no depende del color: forma (hexágono para 1.º–3.º) + número. El 1.º va relleno en neutro (`text.primary`), 2.º y 3.º con contorno.
- Rango de fechas con raya y sin año: «14–20 dic», «1–31 dic» (si cruza de mes: «28 dic–3 ene»).
- Formato: el de es-DO, que es el que ya usa la app: punto decimal y coma para miles (`new Intl.NumberFormat('es-DO')` da «412.8» y «12,500»). La distancia lleva un decimal en toda la app («412.8 km», decisión de Diana del 21/12) y sale del formateador común (`formatDistanceKm`), que pasa a un decimal en un PR aparte contra `development`; XP y zonas llevan coma de miles («12,500 XP»). `distance_m` llega en metros. (Corrección del 20/12: una versión anterior de este documento decía coma decimal, que es es-ES, no es-DO.)

## Tokens (todos existentes)
| Uso | Token |
|---|---|
| Fondo / contenedor segmentado y fila propia / campo de barrio | background / elevated / surface |
| Selección (segmento, chip, hexágono 1.º) | text.primary + background (invertido, neutro) |
| Tu fila y «Tu puesto» (único cian) | brand.primary (borde) sobre elevated |
| Contorno de chip y de campo | border.strong |
| Texto | text.primary / text.secondary |
Tipografía (manual p. 21): título 22/700 (`text.title.lg`), puesto «#14» 16/700 (`text.title.md`), filas 14 (`text.body`), chips y segmentos 13/500 (`text.label`), rango de fechas y nota 11 (`text.caption`).
Sin chips desactivados: ya no se usa el 60 % de opacidad. Nuevo a decidir: altura de fila 52 y de segmento 44 (áreas táctiles ≥ 44 pt; los chips miden 36 y necesitan `hitSlop` de 4 para llegar a 44).

## Contraste (AA)
Selección neutra: background sobre text.primary 13,52:1 (oscuro) y 19,43:1 (claro). Oscuro: text.secondary/elevated 5,64; onPrimary/primary 9,78; primary/elevated 7,20; border.strong/background 4,05. Claro: 5,16; 5,93; 4,83; 3,41. Aviso: border.strong sobre elevated en oscuro da 2,98 (< 3), por eso el contorno del hexágono en la fila propia usa text.primary.

## Textos propuestos (es.json, sin género; Diana los aprueba)
| Clave | Texto |
|---|---|
| ranking.title | Rankings |
| ranking.scope.global / .neighborhood | Global / Barrio |
| ranking.neighborhood.label | Barrio |
| ranking.metric.zonesOwned / zonesConquered / distance / xp | Zonas dominadas / Zonas conquistadas / Distancia / XP |
| ranking.metric.neighborhoodOnlyZones | En un barrio solo se miden zonas. |
| ranking.period.week / month / all | Semana / Mes / Total |
| ranking.periodRange | {{start}}–{{end}} (sin espacios, raya) |
| ranking.periodAll | Desde el inicio |
| ranking.value.zones | {{count}} zonas |
| ranking.me.title | Tu puesto |
| ranking.me.none | Aún no apareces. Corre para entrar al ranking. |
| ranking.me.tag | tú |
| ranking.empty (barrio) | Nadie ha sumado todavía en este periodo. Corre una calle de este barrio para estrenarlo. (texto de Diana) |
| ranking.empty (global) | Nadie ha sumado todavía en este periodo. Corre una calle para estrenarlo. (variante mía; confirmar) |
| ranking.error.title / .body / .retry | No pudimos cargar los rankings / Revisa tu conexión e inténtalo de nuevo. / Reintentar |
Antes de crear claves, revisar si ya existen equivalentes comunes (p. ej. «Reintentar») para no duplicar.
Pluralización: «1 zona» frente a «{{count}} zonas».

## Revisión de Diana (20/12) y lo que queda
Cambios pedidos y aplicados: (1) un solo cian por pantalla, selección neutra; (2) distancia y XP ocultas en «Barrio»; (3) degradado en los chips cortados; (4) texto del estado vacío; (5) rango «14–20 dic». Dijo que con eso lo aprueba.
Pendiente: su comentario escrito en el repo (PR de P-23 o #181) y la variante global del texto vacío.

## DECISIONES.md
Entrada D-81 (número asignado por Ashley), como «Propuesta, pendiente de comentario escrito de Diana»: «P-23 rankings: selectores de ámbito/métrica/periodo en una sola pantalla, métricas de distancia y XP desactivadas con barrio, barra fija de “tu puesto”». Aprueba: Diana.
