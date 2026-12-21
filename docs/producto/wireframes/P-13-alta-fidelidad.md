# P-13 — Detalle de zona (alta fidelidad)

| | |
|---|---|
| **Historia** | CTZ-44 (issue #52) · `RF-21` |
| **Ruta** | `zone/[h3]` (LLD §5.2) |
| **Datos** | `GET /zones/{h3}` (LLD §3.3). El historial (`/zones/{h3}/events`) es CTZ-54 y no se muestra todavía. |
| **Responsable** | Jorge (Front/UX) |
| **Estado** | **Textos:** aprobados por Diana el 10/12 en #181 (tabla «Texto aprobado»). **Diseño:** v1 aprobada por Diana (revisión del 20/12 en #181), D-69. **v2** (jerarquía del progreso): **aprobada por Diana el 21/12 en #181** (https://github.com/AshFranco/Terrun/pull/181#issuecomment-7901285111); es la versión vigente; ver «v2». |
| **Reemplaza a** | El wireframe de baja fidelidad `P-13-detalle-de-zona.*` como referencia vigente; ese wireframe se conserva en el repo como histórico. La lógica, los estados de la API y las pruebas de #181 se conservan. |

## Archivos

| Archivo | Qué es |
|---|---|
| `P-13v2-alta-fidelidad-oscuro.svg/.png` | **v2 (propuesta):** los 7 estados con el progreso como pieza principal, modo oscuro |
| `P-13v2-alta-fidelidad-claro.svg/.png` | **v2 (propuesta):** los mismos 7 estados, modo claro |
| `P-13-alta-fidelidad-oscuro-v1.svg/.png` | v1 (aprobada el 20/12): los 7 estados (incluye «conquista en proceso»), modo oscuro |
| `P-13-alta-fidelidad-claro-v1.svg/.png` | v1 (aprobada el 20/12): los mismos 7 estados, modo claro |
| `P-13-componentes.svg/.png` | Componente de 7 celdas, patrones de estado, tarjeta colapsada y contrastes calculados |

Los textos, nombres de usuario y cifras del dibujo son **datos de ejemplo**. Las tipografías son Saira 400/500/700/800 (#190) y los íconos son de Tabler (MIT).

## Qué resuelve de las observaciones del 8/12

| Observación (PR #181) | Cómo queda |
|---|---|
| La zona no se ve sobre el mapa (manual p. 5 y 25) | La pantalla es una **tarjeta sobre el mapa**; la zona queda arriba con un aro de selección. Depende del mapa (CTZ-21/43); ver «Fases». |
| Varios cian por pantalla (p. 16) | El **único cian** (azul `#006B96` en claro) es el botón principal. La fila «(tú)» va en negrita sobre fondo elevado, no en cian. |
| Estados sin su patrón (p. 23) | Libre: contorno fino. En progreso: discontinuo. Mía (`conquered`): verde + puntos. Dominada (`owned_by_me`): doble borde + reloj. De otro: violeta + rayas. Lo fijó D-62 (aprobado por Diana el 14/12 en #182) y ya está aplicado en `zoneDrawingStyle.ts` desde 2f4128d. |
| Falta el componente de 7 celdas (p. 24) | Componente `ZoneProgress` con celdas regulares; ya no se dibuja la geometría H3 cruda. |
| «sub-celdas» → «celdas» (p. 6 y 29) | Todos los textos dicen «celdas», aprobado por Diana por escrito el 10/12 en #181. D-03, D-04, D-05 y D-62 no se reescriben: son registro histórico y en lo técnico «sub-celda» sigue siendo preciso (Diana, 20/12). Al glosario se añade «En la interfaz se dice "celda"»; lo hace Ashley en `04-ESTANDARES-DESARROLLO.md`. |
| Sin Saira ni Tabler (p. 20 y 22) | Saira ya viene en #190. Íconos Tabler usados: `hexagon`, `loader-2`, `circle-check`, `clock`, `user`. La instalación de Tabler en la app sigue aplazada. |

## Estructura

**Tarjeta colapsada** (manual p. 25): estado, progreso (`Llevas · 3 de 7 celdas` + componente) y botón **Correr aquí**, a todo el ancho y con 48 pt o más de alto. **Tarjeta expandida**: añade el mensaje del estado, «{count} personas la han conquistado.» y el top 5 «Quienes más corren aquí · últimos {días} días».

La tarjeta **no lleva nombre de barrio** (el manual lo muestra, pero los barrios son CTZ-94/95, P1). Cuando existan, el nombre sustituye al título de estado y el estado pasa al subtítulo.

La pantalla no calcula conquista ni dominio: muestra lo que decide el servidor (guía §8.5).

## Estados

El servidor elige uno solo: `owned_by_me` > `owned_by_other` > `conquered` > `in_progress` > `free` (LLD §3.3, D-43).

| `status` | Título (icono Tabler) | Subtítulo | Mensaje (textos de Diana, 10/12) | En el mapa |
|---|---|---|---|---|
| `free` | Zona libre (`hexagon`) | 0 de 7 celdas | Recorre {umbral} de sus 7 celdas para conquistarla. Nadie domina esta zona todavía. | Contorno fino, relleno casi vacío |
| `in_progress` | En progreso (`loader-2`) | Llevas · {x} de 7 celdas | Te faltan {n} celdas para conquistarla. (si falta una: «Te falta 1 celda para conquistarla.») Nadie domina esta zona todavía. | Contorno discontinuo |
| `in_progress` con `visitedCells >= conquestThreshold` y `conqueredAt = null` | En progreso (`loader-2`) | Llevas · {x} de 7 celdas | Ya tienes las celdas. Tu conquista aparece al terminar de procesar la carrera. | Contorno discontinuo |
| `conquered` | Conquistada (`circle-check`) | Llevas · {x} de 7 celdas | La conquistaste el {fecha}.* Nadie la domina. Recórrela otra vez para dominarla. | Verde + puntos |
| `owned_by_me` | La dominas (`clock`) + insignia «Conquistada» | Llevas · {x} de 7 celdas | La dominas con {puntos} puntos. Tus puntos más antiguos vencen el {fecha}. | Doble borde + reloj |
| `owned_by_other` | La domina @{handle} (`user`) | Llevas · {x} de 7 celdas | @{handle} la domina con {puntos} puntos. Suma más para dominarla tú. (+ «Te falta 1 celda para conquistarla.» si aplica) | Violeta + rayas |

\* «La conquistaste el {fecha}.» no está en la tabla de Diana: es la frase que ya trae #181. Diana la aprobó el 20/12, igual que los títulos de estado.

En todos los estados con conquistas se añade «{count} personas la han conquistado.» (singular «1 persona la ha conquistado.»; oculto si es 0). La insignia «Conquistada» (texto + icono, manual p. 24) aparece cuando las celdas visitadas alcanzan el umbral que da el API (`myProgress.conquestThreshold` o `conqueredAt`); **el 5 no va fijo en el código** (guía §8.4). En el estado `conquered` el propio título ya cumple esa función. Si otra persona domina la zona, el estado es siempre `owned_by_other` (no existe «en progreso» con dueño).

**Pantalla:** cargando → contorno punteado de la zona y «Cargando la zona…», sin spinner a pantalla completa. Sin conexión o error → «No pudimos cargar la zona», «Revisa tu conexión e inténtalo de nuevo.» y **Reintentar** (que toma el lugar de «Correr aquí»; sigue habiendo un solo botón principal). Diana aprobó estos textos el 20/12 y pidió alinear el código con ellos. Sin el componente de celdas, para no sugerir «0 de 7». Top vacío → «Nadie ha corrido aquí en {días} días. Corre una calle de esta zona.» (sin ventana: «Nadie ha corrido aquí todavía. Corre una calle de esta zona.») `400` → «Esta zona no existe.» con **Volver al mapa**.

## Componente `ZoneProgress` (manual p. 24)

- Siete celdas regulares, de punta arriba, en filas 2/3/2. Visitada: relleno `territory.own`. Vacía: relleno del fondo y borde `border.strong`.
- La API da `isVisited` por posición (0 = la central), **no el orden** en que se corrieron. Por eso el componente muestra el conjunto de celdas visitadas, no la secuencia que describe el manual. Para que «la máscara dibujada coincida con la de la API» (criterio de CTZ-44), cada celda hija se asigna al **hueco angular más cercano** de los seis del anillo, según el ángulo de su centro respecto al centro de la zona.
- Tamaños del diseño: mini en la tarjeta (radio de celda 11,5) y grande en la pantalla completa de la fase 1 (28 o más). Es una sola imagen para el lector de pantalla: «{n} de 7 celdas visitadas. Estado: {etiqueta}». No es interactivo.
- La animación de llenado (manual p. 26) queda fuera de esta fase.

## Patrón de cada estado en el mapa (valores del diseño, para un hexágono de radio 42)

Libre: trazo 1,2 al 60 %, relleno 8 %. En progreso: trazo 2,6 discontinuo 7/5, relleno elevado al 85 %. Mía: trazo 2,6, puntos de radio 1,5 cada 9 unidades, relleno 24 %. Dominada: trazo 3 al 100 %, relleno 30 %, segundo borde 8 unidades hacia dentro (1,6), reloj de 24. De otro: trazo 2,6, rayas a 45° de 2,4 cada 8, relleno 22 %. **Seleccionada: aro de selección de alto contraste, de 3,5 a 7 unidades por fuera del contorno; no sustituye al patrón del estado** (en modo claro es negro). Aprobado por Diana el 20/12.

El mapa es de CTZ-43; estos valores se afinan allí.

## Tokens

Usa los de `tokens.ts` (D-52), en oscuro y claro: fondo, superficie, elevado, texto principal y secundario, `brand.primary`/`onPrimary`, `border.subtle`/`border.strong`, `territory.own`/`other`/`free`. Nombres según el mapa manual → código; Claude Code debe confirmarlos contra el archivo.

- `territory.progress` (el trazo discontinuo): **ya existe en `tokens.ts`** y vale `#DDE3EE` oscuro y `#0B0D12` claro, igual que `text.primary`. No hay que crearlo.
- Ya existen: `opacity.fillTerritory` (0,24 = relleno de «conquistada») y `radius.md` (12).
- **Tokens nuevos, aprobados por Diana el 20/12 (D-69):** radios 14 y 26, alto del botón principal 52 (mínimo 48 del manual) y opacidades de relleno 8 %, 85 %, 30 % y 22 % y de trazo 60 %. El borde de «dominada» va al 100 %, como el manual (p. 23), no al 0,9 de `opacity.strokeTerritory`; su token se nombra en CTZ-43.
- Cada token se crea en la fase que lo usa: el radio 14 de la tarjeta en la fase 1; el radio 26, el botón de 52, las opacidades del mapa y el borde al 100 % en su fase (CTZ-43).

## Accesibilidad

- Ningún estado depende solo del color: todos llevan etiqueta de texto y, en el mapa, patrón o trazo (regla de oro, p. 23).
- Contraste calculado con la fórmula WCAG 2.1: todos los pares pasan AA. Texto: el más justo es 5,75:1 (secundario sobre el fondo de la lista, claro). Gráficos (3:1): el más justo es 3,63:1 (borde fuerte, oscuro) y 3,76:1 (borde fuerte, claro); el verde «propio» sobre blanco da 4,13:1. Tabla completa en `P-13-componentes`.
- Áreas táctiles: el botón principal mide 52 de alto. La barra de arrastre de la tarjeta debe tener un área táctil de al menos 44 × 44 aunque se dibuje de 36 × 4.
- Cifras con `typography.tabularNumbers`. El texto mínimo es de 11 pt.
- Un nombre de usuario largo se corta con puntos suspensivos en una línea; el título nunca ocupa más de una.

## Claves de `es.json`

Textos aprobados por Diana el 10/12 (comentario en #181), copiados sin cambios. Los parámetros son los de la app (`{{n}}`). Las claves que ya trae #181 se conservan; la tabla de correspondencia está en la revisión de Claude Code.

| Clave | Texto aprobado |
|---|---|
| `progress` | {{visited}} de {{total}} celdas |
| `freeHint` | Recorre {{threshold}} de sus {{total}} celdas para conquistarla. |
| `remaining` | Te faltan {{count}} celdas para conquistarla. |
| `remainingOne` | Te falta 1 celda para conquistarla. |
| `pendingConquest` (nuevo) | Ya tienes las celdas. Tu conquista aparece al terminar de procesar la carrera. |
| `state.noOwner` | Nadie domina esta zona todavía. |
| `state.conqueredNoOwner` | Nadie la domina. Recórrela otra vez para dominarla. |
| `state.mine` | La dominas con {{points}} puntos. Tus puntos más antiguos vencen el {{date}}. |
| `state.other` | @{{handle}} la domina con {{points}} puntos. Suma más para dominarla tú. |
| `conquerors` / `conquerorsOne` | {{count}} personas la han conquistado. / 1 persona la ha conquistado. |
| `top.title` / `top.titleNoWindow` | Quienes más corren aquí · últimos {{days}} días / Quienes más corren aquí |
| `top.empty` / `top.emptyNoWindow` | Nadie ha corrido aquí en {{days}} días. Corre una calle de esta zona. / Nadie ha corrido aquí todavía. Corre una calle de esta zona. |
| `drawing` | {{visited}} de {{total}} celdas visitadas. Estado: {{status}}. |

Textos del dibujo que **no** están en la tabla de Diana y vienen de #181 o del manual (confirmar que se conservan): «Llevas» (`zone.owner.you`; antes «De ti», cambiado por Diana el 21/12), «Correr aquí» (`zone.cta.run`), títulos de estado («Zona libre», «En progreso», «Conquistada», «La dominas», «La domina @{handle}»), la insignia «Conquistada», «La conquistaste el {fecha}.», «(tú)», «pts», los de error («No pudimos cargar la zona», «Revisa tu conexión e inténtalo de nuevo.», «Reintentar», «Esta zona no existe.», «Volver al mapa») y «Cargando la zona…».

## Fases de aplicación

1. **Fase 1: sin depender del mapa.** Componente `ZoneProgress` (grande en la cabecera), estados, textos con «celdas», lista del top y fuentes. La pantalla sigue como ruta `zone/[h3]` a pantalla completa. Sin «Correr aquí» (se oculta, sin «próximamente»). No se cumplen todavía la zona sobre el mapa ni el botón principal.
2. **Fase 2: depende de CTZ-21/CTZ-43.** La ruta pasa a ser la tarjeta sobre el mapa, con la zona seleccionada arriba. El contenido es el mismo.
3. **Fase 3: depende de CTZ-33.** El botón «Correr aquí» abre el tracker (P-08).

## v2 (aprobada por Diana el 21/12)

Misma estructura, mismos estados, mismos datos y **los mismos textos aprobados** (con la aprobación, Diana cambió dos textos: «Llevas» en lugar de «De ti» y `zone.state.minePointsOnly` = «La dominas con {{points}} puntos.»). Solo cambia la composición, para que el progreso sea lo primero que se lee:

| Pieza | v1 | v2 |
|---|---|---|
| Título del estado | `titleLg` con icono; la píldora «Conquistada» debajo | `titleLg` (Saira 700, 22/26) con icono; la píldora en la misma fila, a la derecha |
| Progreso | Componente de 7 celdas en la cabecera y «Llevas · 3 de 7 celdas» como subtítulo | **Tarjeta de progreso:** fondo `background.primary`, borde `border.subtle`, radio `card`. A la izquierda el componente de 7 celdas (radio de casilla 17; v1 en la tarjeta: 11,5). A la derecha «Llevas» en `caption`, el número de celdas visitadas en Saira 800 a 40 pt y «de 7 celdas» en `body` gris |
| Debajo | Mensaje, conquistadores y top | Igual: mensaje en `body`, «N personas la han conquistado.» en `caption` y «Quienes más corren aquí» (todas las filas que mande la API) en una tarjeta como la del progreso |
| Mapa (fase 2) | La hoja empieza a 252 pt | La hoja sube 56 pt (empieza a 196 pt): el mapa visible queda 56 pt más bajo para dar sitio a la tarjeta. No aplica en la fase 1, que no tiene mapa |

- El número y «de 7 celdas» salen de la misma clave `zone.progress` («{{visited}} de {{total}} celdas»): el código la parte en el marcador `{{visited}}` (`zoneProgressParts`), así que el texto aprobado no cambia. Para lectores de pantalla el bloque se lee entero con `zone.subtitle` («Llevas · 3 de 7 celdas»).
- «Llevas» se oculta con 0 celdas, como en la v1 («0 de 7 celdas»). El dibujo v2 lo muestra también con 0; se mantiene la regla de la v1 hasta que Diana diga otra cosa.
- **Tokens nuevos** (`mobile/src/theme/tokens.ts`): `typography.scale.heroNumber` (Saira 800, 40/44) y `progressHero.cellRadius` (17). Los dos quedan como **excepción a la escala del manual** (D-69), solo para el hero del progreso. Sin colores nuevos; los pares de texto sobre `background.primary` ya cumplen AA.
- Un solo cian por pantalla: el botón «Correr aquí» cuando exista (sigue oculto hasta CTZ-33). «Volver» va en neutro (`text.primary`), como pidió Diana el 21/12.
- La insignia «Conquistada» en una zona que domina otra persona se mantiene como está: solo aparece si la conquisté yo (Diana, 21/12).
- En la fase 1 (pantalla completa, sin mapa) el fondo de la pantalla es `background.surface`, como la hoja del dibujo, y las dos tarjetas van en `background.primary`.

## Decisión

*P-13 en alta fidelidad: tarjeta sobre el mapa, componente de 7 celdas (manual p. 24), un solo cian por pantalla, aro de selección de alto contraste que no sustituye el patrón del estado, «Correr aquí» condicionado a CTZ-33, aplicación en tres fases.* Registrada como D-69 en `docs/DECISIONES.md`, aprobada por Diana en su revisión del 20/12 en #181.

## Dibujo de los estados (lo pidió Diana)

D-62 (aprobado por Diana el 14/12 en #182) ya fijó `conquered` = verde + puntos y `owned_by_me` = verde + doble borde + reloj; está aplicado en `zoneDrawingStyle.ts` desde 2f4128d.
