# Marca de Terrun — referencia

Fuente de la identidad visual aprobada (decisión D-52 en `docs/DECISIONES.md`). El nombre «Terrun» y el lema actuales se mantienen para la demo académica; CTZ-92 queda en P2 (Diana, 14/12/2026).

## Contenido
- `TERRUN_Manual_de_Identidad_Seis-de-siete.pdf`: manual completo (referencia para personas).
- `TERRUN_Modos_de_Uso_Seis-de-siete.pdf`: modo oscuro y modo claro.
- `FE-DE-ERRATAS.md`: correcciones al manual, que mandan sobre el PDF hasta que se regenere (aprobada por Diana el 14/12/2026).
- `svg/`: logotipo, isotipo, versión simplificada, lockups, wordmark, íconos de app. Cada uno en `oscuro`, `claro`, `mono-blanco` y `mono-negro`.
- `png/`: los mismos archivos ya rasterizados en varios tamaños.

## Reglas
- No se redibuja ni se recolorea el logo: se usan estos archivos.
- Los colores y tipografías de la app salen de `mobile/src/theme/tokens.ts`, no de estos archivos.
- Los archivos que usa la app viven en `mobile/assets/` (copias renombradas).
- onPrimary, border.strong, ajustes del modo claro y escalas: validados por Diana el 30/11/2026 (D-52, puntos 8 a 11).

## Archivos de la app (`mobile/assets/`, D-58)

| Archivo de la app | Sale de | Uso en `app.json` |
|---|---|---|
| `icon.png` | `png/terrun_icono-app_ios-1024_1024px.png` (copia exacta) | `icon` (1024, sin transparencia) |
| `adaptive-icon-foreground.png` | `png/terrun_icono-android_primer-plano_1024px.png` (copia exacta) | `android.adaptiveIcon.foregroundImage`; el fondo es solo el color `#0B0D12`, sin imagen |
| `favicon.png` | `png/terrun_favicon_48px.png` (copia exacta) | `web.favicon` |
| `splash-icon.png` | `svg/terrun_isotipo_oscuro.svg`, renderizado como vector en un lienzo de 1024 × 1024 transparente, centrado y al 58 % del ancho | plugin `expo-splash-screen` (`imageWidth` 200, fondo `#0B0D12`) |

El ícono de notificación (96 × 96, blanco sobre transparente, desde `isotipo-simplificado_mono-blanco`) se agrega con CTZ-64, cuando se instale `expo-notifications`.

## Versión vigente (D-58, aprobada por Diana el 14/12/2026)

- Esta carpeta es la versión vigente. El wordmark y los lockups son los de **esquinas achaflanadas**, los que muestra la página 10 del manual. Las variantes claras usan **`#006B96`**, como las páginas 13, 18, 19 y 27 del manual y D-52 (punto 10).
- No se usan los kits sueltos anteriores (`TERRUN_kit*.zip`): llevan el acento claro viejo `#00709E` y un wordmark con esquinas redondeadas que no coincide con el manual. El isotipo, los íconos de app y el favicon de esos kits son idénticos a los de aquí.
- La portada del manual todavía dice «pendiente de aprobación de Diana». La aprobación de la marca quedó registrada en D-52 (26/11/2026). Esta y las demás correcciones del PDF están en `FE-DE-ERRATAS.md`.
