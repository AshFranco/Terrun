# P-08 · Trackear carrera (boceto de baja fidelidad)

Propuesta de Jorge, 14/12/2026. Imagen: `P-08-tracker.png` (fuente vectorial: `P-08-tracker.svg`). Pantalla de la pestaña Grabar (`tabs/record`). Historia: CTZ-33.

## Estados (idle → recording ↔ paused → finished)
| Estado | Chip | Botones | Notas |
|---|---|---|---|
| Listo (idle) | «GPS listo» | `Iniciar carrera` (primario, ancho completo) | Iniciar en 2 toques como máximo. Sin ruta: solo el punto «tú». |
| Grabando (recording) | «Grabando» | `Pausar` y `Terminar` (secundarios) | Tiempo en movimiento. Ruta cian con borde oscuro. |
| En pausa (paused) | «En pausa» | `Reanudar` (primario) y `Terminar` (secundario) | Auto-pausa: umbral del servidor (`activity.autoPauseSpeedMps`). Cada pausa abre un segmento nuevo. |
| Terminada (finished) | — | — | Lleva a P-09 (resumen). No está dibujada aquí. |

## Contenido del panel
Tiempo (el dato más grande, cifras tabulares), distancia (`3,42 km`) y ritmo (`7:06 /km`; `--:-- /km` mientras no hay dato).

## Fuera de CTZ-33
- **Chip «Zona actual · n/7»:** necesita el hexágono en vivo (depende de CTZ-43). Aparece punteado en el boceto solo para reservar el espacio.
- Pantalla de resumen (P-09): CTZ-34 / CTZ-44.

## Claves de i18n propuestas (`mobile/src/i18n/es.json`)
`run.start`, `run.pause`, `run.resume`, `run.finish`, `run.gps.ready`, `run.recording`, `run.paused`, `run.time`, `run.distance`, `run.pace`.
(`zone.current` queda para CTZ-43.)

## Tokens y accesibilidad
- Colores: `tokens.ts` en modo oscuro; el estado nunca depende solo del color (el chip lleva texto).
- Áreas táctiles: botones de 56 px de alto; mínimo 44×44 pt.
- Estados de zona en el mapa: puntos = conquistada, rayas = de otro, contorno discontinuo = en progreso, tenue = libre.
- Notificación Android: «Trackeando carrera · 3,4 km · 24:18».
- Tipografía: Saira en el boceto. En la app se carga en un PR aparte (después del tracker y el mapa).
