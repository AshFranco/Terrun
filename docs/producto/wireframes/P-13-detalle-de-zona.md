# P-13 — Detalle de zona (wireframe)

| | |
|---|---|
| **Historia** | CTZ-44 (issue #52) · `RF-21` |
| **Ruta** | `zone/[h3]` (LLD §5.2) |
| **Datos** | `GET /zones/{h3}` (LLD §3.3). La sección de historial usa `GET /zones/{h3}/events` y pertenece a CTZ-54. |
| **Responsable** | Jorge |
| **Estado** | Borrador para revisión: Diana (textos y estados), Ashley (contrato) |

Wireframe de baja fidelidad: fija **qué se muestra, de dónde sale cada dato y cómo se comporta la pantalla en cada estado**. Los colores, la tipografía y los componentes son los de CTZ-10 (`mobile/src/theme`, `Button`, `Card`). Los textos son propuestos y van a `es.json` cuando se construya la pantalla.

## Dibujo

![Wireframe de P-13: los 5 estados de la zona y la pantalla sin conexión](P-13-detalle-de-zona.svg)

**Cómo editarlo:** abre `P-13-detalle-de-zona.excalidraw` en VS Code con la extensión **Excalidraw** (pomdtr.excalidraw-editor). Después de editar, exporta la imagen como SVG con el mismo nombre (`P-13-detalle-de-zona.svg`) para que GitHub muestre la versión nueva. El dibujo es de baja fidelidad: los colores y la tipografía finales son los de CTZ-10.

## Para qué sirve

Responder, de un vistazo, tres preguntas sobre una zona: **¿cuánto me falta para conquistarla?**, **¿quién la domina?** y **¿qué tengo que hacer para quedármela?**

## Cómo se llega

- Tocando un hexágono en el mapa P-07 (CTZ-43). Cualquier hexágono, también uno que nadie tocó: la API lo responde como `free` con su geometría.
- Desde el resumen de una carrera P-09, en "zonas nuevas" (parte de CTZ-44 que va con el tracker).
- Más adelante, desde el aviso de robo (CTZ-64).

Se sale con **Volver** (arriba a la izquierda o el gesto del sistema).

## Estructura (estado `in_progress`, el más común)

```text
┌────────────────────────────────────────┐
│ ←  Zona                                │  Encabezado. "←" = Volver
├────────────────────────────────────────┤
│                                        │
│                 ____                   │  [A] Dibujo de la zona:
│            ____/ ●● \____              │      las 7 sub-celdas con su
│           / ●● \____/    \             │      forma real (geometría de
│           \____/ ●● \____/             │      la API). ●● = visitada.
│           /    \____/    \             │      Contorno de la zona:
│           \____/    \____/             │      discontinuo (en progreso)
│                \____/                  │
│                                        │
│            3 de 7 sub-celdas           │  [B] Progreso (cifras tabulares)
│      Te faltan 2 para conquistarla     │      conquestThreshold − visitedCells
│                                        │
│  ┌──────────────────────────────────┐  │
│  │ EN PROGRESO                      │  │  [C] Estado de la zona
│  │ Nadie domina esta zona todavía.  │  │      (texto según la tabla
│  │ 12 corredores la han conquistado │  │       de estados)
│  └──────────────────────────────────┘  │
│                                        │
│  ┌──────────────────────────────────┐  │
│  │ Más activos este mes             │  │  [D] Top 5 (máx. 5 filas)
│  │ 1   @ana_corre          42 pts   │  │      handle y puntos
│  │ 2   @luis.km            37 pts   │  │      (cifras tabulares)
│  │ 3   @tu_usuario         20 pts   │  │      Fila propia resaltada
│  │ 4   @marta               9 pts   │  │      con "(tú)", no solo color
│  │ 5   @pedro_r             4 pts   │  │
│  └──────────────────────────────────┘  │
│                                        │
└────────────────────────────────────────┘
```

Una sola columna con desplazamiento vertical. En un teléfono de 360 dp de ancho, [A] ocupa el ancho disponible con un margen de `spacing.lg` y una altura máxima de 240 dp.

## De dónde sale cada dato

| Bloque | Campo de `GET /zones/{h3}` | Cómo se muestra |
|---|---|---|
| [A] Sub-celdas | `subCells[].geometry`, `subCells[].isVisited` (posición 0 = la central) | Se proyectan los `[lon, lat]` alrededor de `center` y se escalan para caber en el recuadro. No hace falta una librería H3. |
| [A] Contorno | `geometry` | Hexágono de la zona, con el estilo de su estado (tabla de abajo). |
| [B] Progreso | `myProgress.visitedCells`, `myProgress.conquestThreshold` | "X de 7 sub-celdas". El 7 es estructural (H3 tiene 7 hijas), no un parámetro del juego. El umbral **sí** sale de la API. |
| [C] Estado | `status`, `owner`, `conqueredAt`, `totalConquerors`, `pointsExpireOn` | Texto según la tabla de estados. |
| [D] Top 5 | `top[]` (`handle`, `points`) | En el orden de la API (ya trae el desempate). La fila del corredor actual se marca con "(tú)". |

La pantalla **no calcula** conquista ni dominio: muestra lo que decide el servidor (guía §8.5).

## Estados de la zona

El servidor elige un solo estado en este orden: `owned_by_me` > `owned_by_other` > `conquered` > `in_progress` > `free` (LLD §3.3, D-43).

| `status` | Etiqueta [C] | Mensaje principal [B] | Mensaje del estado [C] | Contorno de la zona [A] |
|---|---|---|---|---|
| `free` | ZONA LIBRE | "0 de 7 sub-celdas" / "Recorre {umbral} de sus 7 sub-celdas para conquistarla." | "Nadie domina esta zona todavía." | Gris (`territory.free`), línea fina |
| `in_progress` | EN PROGRESO | "{x} de 7 sub-celdas" / "Te faltan {umbral − x} para conquistarla." (si falta una: "Te falta 1 para conquistarla.") | "Nadie domina esta zona todavía." o "La domina @{owner}." | Discontinuo (`territory.progress`), como en el mapa (D-52) |
| `conquered` | CONQUISTADA | "{x} de 7 sub-celdas" / "La conquistaste el {conqueredAt}." | "Nadie la domina. Suma puntos este mes para dominarla." | **Por decidir** (ver punto abierto 2) |
| `owned_by_me` | LA DOMINAS | "{x} de 7 sub-celdas" / "La conquistaste el {conqueredAt}." | "Tienes {owner.points} puntos. Tus puntos más antiguos vencen el {pointsExpireOn}." | Propio (`territory.own`) con **puntos** (D-52) |
| `owned_by_other` | LA DOMINA @{owner.handle} | "{x} de 7 sub-celdas" / según tenga o no conquista | "@{owner.handle} tiene {owner.points} puntos. Supéralo para quitársela." | De otro (`territory.other`) con **rayas** (D-52) |

En todos los estados con conquistas se añade "{totalConquerors} corredores la han conquistado" (singular si es 1, se oculta si es 0).

**Sub-celdas visitadas** (las del corredor actual, en cualquier estado): relleno `territory.own` con `opacity.fillTerritory` y un **punto** en el centro de cada una, para que no dependa solo del color. Las no visitadas: solo el borde (`border.strong`).

## Estados de la pantalla

| Situación | Qué se ve |
|---|---|
| Cargando | El contorno de la zona en gris y "Cargando la zona…". Sin spinner a pantalla completa. |
| Sin conexión o error de red | [A] vacío y "No pudimos cargar la zona. Revisa tu conexión." con el botón **Reintentar**. |
| `400` (índice H3 no válido) | "Esta zona no existe." con **Volver al mapa**. Solo pasaría con un enlace roto. |
| `top` vacío | [D] muestra "Nadie ha corrido aquí este mes. Sé el primero." |
| Sesión vencida (`401`) | La maneja el cliente de la API (CTZ-22): renueva el token o lleva al inicio de sesión. |

## Accesibilidad

- El dibujo [A] es una sola imagen para el lector de pantalla, con la etiqueta "{x} de 7 sub-celdas visitadas. Estado: {etiqueta}". No es interactivo.
- Ningún estado depende solo del color: lleva siempre su etiqueta en texto, y en el dibujo, puntos, rayas o línea discontinua (D-52).
- Volver y Reintentar miden al menos 44 pt.
- Las cifras usan `typography.tabularNumbers`.

## Fuera de esta pantalla (por ahora)

- **Historial de la zona** (`/zones/{h3}/events`: robos, defensas, pérdidas): es CTZ-54. Cuando llegue, va como bloque [E] debajo del top. Hasta entonces **no se muestra** (sin "próximamente").
- **Barrio de la zona** y su rey o reina: CTZ-95 / P-34.
- **Tocar un corredor del top** para ver su perfil (P-16, de Rowlis): cuando exista esa pantalla.
- **Centrar el mapa en la zona**: depende de CTZ-21 y CTZ-43.

## Puntos abiertos

1. **La ventana de "este mes" no llega a la app.** El top y los puntos de dominio cuentan los últimos `territory.ownership_window_days` días (30), pero `/settings/public` solo expone `zoneResolution` y `conquestThreshold`. Escribir "últimos 30 días" dejaría un parámetro del juego fijo en la app (guía §8.4). Propuestas, para Ashley:
   - **a)** agregar `ownershipWindowDays` a `territory` en `/settings/public` (cambio de contrato, LLD §3.3), y el texto sería "Más activos (últimos {n} días)", o
   - **b)** usar un texto sin número, "Más activos este mes", como en el wireframe.
2. **Cómo se ve `conquered` en el dibujo** (conquistada por mí, pero nadie la domina). D-52 define cómo se ven en el mapa "mío" (puntos), "de otro" (rayas) y "en progreso" (discontinuo), pero no este caso. Propuesta, para Diana: contorno `territory.own` **continuo, sin puntos**; los puntos quedan solo para "la dominas".
3. **Textos** de la tabla de estados: los aprueba Diana antes de pasarlos a `es.json` (de Rowlis).
