# Fe de erratas · Manual de Identidad Terrun (variante «Seis de siete»)

- **Manual al que corrige:** `TERRUN_Manual_de_Identidad_Seis-de-siete.pdf` (35 páginas, 30/11/2026), el de la PR #182.
- **Estado:** propuesta de Jorge, 14/12/2026. **Aprobada completa por Diana** (Product Owner), correcciones 1 a 12 con sus dos tablas, el 14/12/2026 en la PR #182 ([comentario](https://github.com/AshFranco/Terrun/pull/182#issuecomment-7718535831)). La corrección 13 (D-83) es una propuesta del 22/12/2026, aprobada por Diana el 26/12/2026 en la PR #263 ([reseña](https://github.com/AshFranco/Terrun/pull/263#pullrequestreview-6516894812)).
- **Regla:** hasta que se regenere el PDF, esta fe de erratas manda sobre el manual en todo lo que lo contradiga.
- **Fuentes de las correcciones:**
  - las observaciones de Diana en la PR #183 (1 a 11);
  - HLD v2.0 (RF-19, RF-20, RF-21 y RF-22);
  - LLD §3.3;
  - `mobile/src/theme/tokens.ts`;
  - `mobile/src/api/schema.d.ts`;
  - el [comentario de Diana en #240](https://github.com/AshFranco/Terrun/pull/240#issuecomment-7901424693) y D-83 (corrección 13).

## Correcciones

| # | Páginas | El manual dice | Debe decir |
|---|---|---|---|
| 1 | 17, 23, 24 | «Mío: zonas que he ganado», «Mía: ganada por mí» y «Dominada: doble borde + reloj», sin definir qué es cada una | Ver la tabla de estados más abajo. El dibujo del manual ya es correcto; lo que cambia es la definición de cada estado. |
| 2 | 23 | «Dominada: 30 días seguidos» | La domina quien suma más sub-celdas en los últimos 30 días (ventana móvil, RF-22). Si otro la supera, se la quita. |
| 3 | 17, 23 | «En progreso: corriendo ahora» | Entre 1 y 4 sub-celdas acumuladas, aunque sean de carreras anteriores. |
| 4 | 17, 27 | Colores del modo claro | Ya está corregido en esta versión; no hay nada que hacer. |
| 5 | 27, 28, 35 | `color.bg.base`, `color.bg.surface`…, y las frases «no existe aún en el repositorio» y «revisar qué tokens ya hay» | Los nombres reales de `mobile/src/theme/tokens.ts`, que ya existen (tabla de equivalencias más abajo). Se quitan las frases de que los tokens aún no existen. |
| 6 | 24, 29 | «A 5 de 7 la zona es tuya para siempre» | Conquistar = 5 de 7 sub-celdas; es permanente y queda en tu historial. Dominar = sumar más sub-celdas en los últimos 30 días, y se puede perder. El texto de la insignia «Conquistada» se mantiene. |
| 7 | 4 | «…convierte tu barrio en territorio que se gana a pie» | «…territorio que se gana corriendo». Es la única aparición de «a pie»: en las pp. 6, 11 y 33, la búsqueda encuentra «pieza» («en ninguna pieza de Terrun», «en una pieza», «de cada pieza pública»). |
| 8 | 1 | «Propuesta del equipo · pendiente de aprobación de Diana» | «Decidido (D-52)». D-52 registra la aprobación de Diana de la marca (26/11/2026) y de los puntos 8 a 11 (30/11/2026). |
| 9 | 25, 35 | Notas de trabajo dirigidas a una herramienta de programación («la implementación se hace en…», «cuando digas "pásalo a…"») | Se quitan. La p. 35 («Próximos pasos») es una hoja de ruta de trabajo: sale del manual y pasa a `ESTADO.md` o al backlog. |
| 10 | 4, 34 | «CTZ-92 decide antes del 11/12» | «CTZ-92 queda en P2: para la demo académica se mantienen el nombre y el lema actuales». Lo decidió Diana el 14/12/2026 en la PR #182; la decisión se registra en un PR aparte de Diana. |
| 11 | 25 | «Botón a todo el ancho, alto mín. 48 pt» | «Alto del botón principal: 48 pt. El mínimo para cualquier área táctil es 44 × 44 pt» (`layout.minTouchTargetSize`). |
| 12 | 29 | `zone.lost`: «Perdiste la zona. Recupérala corriendo.» | **No estaba en la lista de Diana; salió al revisar.** La conquista es permanente, así que lo que se pierde es el dominio: «Perdiste el dominio de la zona. Recupéralo corriendo.» Aprobada por Diana el 14/12/2026. |
| 13 | 21, 29 | «6,82 km» (p. 21) y la regla «Números con coma decimal» (p. 29) | «6.8 km» y «Números en es-DO: coma para los miles, punto para los decimales; kilómetros con un decimal» (D-83). Decisión de Diana del 21/12/2026 en #240. Aprobada por Diana el 26/12/2026 en la PR #263 ([reseña](https://github.com/AshFranco/Terrun/pull/263#pullrequestreview-6516894812)). |

## Equivalencia de tokens (corrección 5)

Nombres de las pp. 27–28 del manual y su nombre real en `mobile/src/theme/tokens.ts`. Los valores coinciden en los dos temas.

| Manual | Código | Oscuro / claro |
|---|---|---|
| `color.bg.base` | `background.primary` | #0B0D12 / #F2F4F8 |
| `color.bg.surface` | `background.surface` | #151A24 / #FFFFFF |
| `color.bg.raised` | `background.elevated` | #252A38 / #E4E8F0 |
| `color.text.primary` | `text.primary` | #DDE3EE / #0B0D12 |
| `color.text.secondary` | `text.secondary` | #9AA3B5 / #566073 |
| `color.brand.accent` | `brand.primary` | #19C6FF / #006B96 |
| `color.brand.onAccent` | `brand.onPrimary` | #0B0D12 / #FFFFFF |
| `color.territory.own` | `territory.own` | #3FBF6F / #1E8F4A |
| `color.territory.other` | `territory.other` | #A08CF5 / #5B4BD6 |
| `color.territory.free` | `territory.free` | #6B7794 / #6F7A92 |
| `color.border.default` | `border.subtle` | #2C3345 / #D5DBE6 |
| `color.border.strong` | `border.strong` | #667290 / #7A8499 |
| `color.route` | `route` | #19C6FF / #0A86B8 |
| `color.route.casing` | `routeCasing` | #0B0D12 / #F2F4F8 |
| `text.display` | `typography.scale.display` | 800 · 34/36 |
| `text.title.lg` | `typography.scale.titleLg` | 700 · 22/26 |
| `text.title.md` | `typography.scale.titleMd` | 700 · 16/20 |
| `text.body` | `typography.scale.body` | 400 · 14/21 |
| `text.label` | `typography.scale.label` | 500 · 13/16 |
| `text.caption` | `typography.scale.caption` | 400 · 11/15 |
| `space.1` … `space.6` | `spacing.xs`, `sm`, `md`, `lg`, `xl`, `xxl` | 4, 8, 12, 16, 24, 32 |
| `radius.sm`, `md`, `lg`, `full` | `radius.sm`, `md`, `lg`, `full` | 8, 12, 20, 999 |
| `motion.fast`, `base`, `slow` | `motion.fast`, `base`, `slow` | 160, 280, 600 ms |
| `opacity.fill.territory` | `opacity.fillTerritory` | 0,24 |
| `opacity.stroke.territory` | `opacity.strokeTerritory` | 0,90 |
| `opacity.disabled` | `opacity.disabled` | 0,40 |
| `size.touch.min` | `layout.minTouchTargetSize` | 44 |

El código tiene tokens que el manual no nombra:

- `text.muted`: color de pestaña inactiva, igual a `text.secondary`.
- `territory.progress`: #DDE3EE / #0B0D12.
- `typography.tabularNumbers`.
- `layout.tabBarHeight`: 64.
- `icon.size` (24) e `icon.stroke` (2), para Tabler.

## Estados del mapa (corrección 1)

| Estado | Valor del API (`ZoneStatus`) | Qué significa | Cómo se dibuja | Fuente |
|---|---|---|---|---|
| Libre | `free` | Nadie la domina y no tengo sub-celdas | Contorno fino y relleno casi vacío | p. 23 |
| En progreso | `in_progress` | Tengo de 1 a 4 sub-celdas acumuladas y nadie la domina | Contorno discontinuo | RF-19 |
| Mía | `conquered` | La conquisté (5 o más de 7 sub-celdas, logro permanente) y nadie la domina | Verde con puntos | RF-20 |
| Dominada | `owned_by_me` | La domino ahora: sumo más sub-celdas en los últimos 30 días | Verde con doble borde y reloj (relleno al 30 %, borde al 100 %, p. 23) | RF-22 |
| De otro | `owned_by_other` | Otro corredor la domina | Violeta con rayas | RF-19 |

Cada estado se diferencia por color **y** por patrón o trazo, como pide la regla de oro de la p. 23.

**El API devuelve un solo estado por zona, en este orden de prioridad:** `owned_by_me` > `owned_by_other` > `conquered` > `in_progress` > `free` (LLD §3.3, D-43). Consecuencias:

- **Si conquisté una zona y ahora otro la domina, se ve «De otro».** El estado actual manda, como proponía Jorge. La conquista sigue visible en la ficha de la zona (P-13, `conqueredAt`, RF-21) y en el perfil.
- **Si la conquisté y también la domino, se ve «Dominada»,** no «Mía».
- **«Mía» solo aparece cuando nadie domina la zona;** por ejemplo, cuando mis visitas ya salieron de la ventana de 30 días.

**Pendiente para la capa del mapa (CTZ-43):** el relleno al 30 % y el borde al 100 % del estado «Dominada» no tienen token. Hoy solo existen `opacity.fillTerritory` (0,24) y `opacity.strokeTerritory` (0,90). Se agregan cuando se implemente esa capa.

## Decisión que se deriva

Va en `docs/DECISIONES.md` como **D-62**: la propuso Jorge y la aprobó Diana el 14/12/2026. Precisa D-52, que solo decía «mío = puntos».

## Pendiente

- Regenerar el PDF desde una fuente editable (v0.8) y retirar esta fe de erratas.
