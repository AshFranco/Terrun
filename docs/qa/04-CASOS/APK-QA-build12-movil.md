# Verificación en Android — APK `qa` build 12

- **Historia:** `CTZ-28` (ronda móvil APK `qa` build 12; verificación de mapa, hexágonos, Google Sign-In, Muro, Notificaciones, Rankings v1 y defectos `DEF-002` a `DEF-005`)
- **Responsable:** Rangelis (QA)
- **Fecha de ejecución:** 29/12/2026
- **Dispositivo:** Samsung Galaxy A14 5G (`SM-A146U`, teléfono físico)
- **Sistema operativo:** Android 14 (API 34), navegación del sistema en modo barra/gestos
- **Instalador:** APK interno EAS perfil `qa`, **build 12** (compilado desde `development`; incluye `#276`, `#278`, `#279`, `#280`, `#282` y `#288`; no incluye `P-08` de `#247`)
- **Ambiente:** QA (`https://terrun-api-qa.onrender.com/api/v1`)

*(Nota: el enlace de descarga del APK de EAS no se incluye en el repositorio conforme a `docs/06-PRODUCCION.md` §5.)*

---

## Resumen ejecutivo

- **Casos ejecutados:** 8 bloques funcionales en teléfono físico (`8/8` aprobados en el alcance probado; `0` defectos bloqueantes nuevos).
- **Defectos verificados en teléfono:** `DEF-002` ✅, `DEF-003` ✅, `DEF-004` ✅, `DEF-005` ✅ y ajuste visual sin conexión `#280` ✅.
- **Verificación parcial / notas:**
  - `DEF-001`: la barra de 4 pestañas no queda obstruida en el Samsung Galaxy A14 5G, pero este equipo usa navegación por gestos (barra inferior) y no los 3 botones clásicos de Android; la comprobación final en modo 3 botones queda pendiente en un teléfono con esa configuración (p. ej. el Galaxy A21s de Jorge).
  - `CTZ-56` (Google Sign-In): verificado con una cuenta autorizada ya existente en QA (cancelar, entrada, `P-06` tras reinstalar y selector al cerrar sesión); el consentimiento de cuenta nueva por Google no se repitió aquí por ya existir el perfil.
  - Observación menor de UX en `P-14` (Muro): tocar el cuerpo de una tarjeta de actividad no navega; la entrada a `P-11` funciona desde el botón explícito «Ver detalle de actividad».

---

## Casos ejecutados

| ID | Historias / PR / Defectos | Qué se probó en el build 12 | Resultado observado | Estado |
|---|---|---|---|---|
| `B12-01` | `CTZ-56`, `CTZ-52`, `#211` | **Google Sign-In nativo (`P-02`/`P-03`):** (1) tocar «Continuar con Google» y cancelar el diálogo; (2) entrar con cuenta de Google autorizada tras desinstalar e instalar el APK (sin permiso de ubicación); (3) cerrar sesión y volver a tocar «Continuar con Google». | (1) Cancelar devuelve a la pantalla de acceso sin bloqueo ni error. (2) Autentica correctamente y, al no tener el permiso de ubicación tras la reinstalación, muestra `P-06` para concederlo antes de entrar al mapa. (3) Al cerrar sesión y reintentar, el selector nativo de cuentas de Google reaparece correctamente. | ✅ |
| `B12-02` | `#279`, `DEF-001` | **Pestañas finales y barra inferior:** comprobar las pestañas visibles, textos y que los controles del sistema no las tapen. | Salen exactamente las 4 pestañas aprobadas (**Mapa**, **Muro**, **Grabar**, **Perfil**); *Clubes* está oculta y no aparece «Trackear». No hay solapamiento en el A14 (modo barra/gestos; 3 botones pendiente en A21s). | ✅ *(parcial `DEF-001`)* |
| `B12-03` | `CTZ-21`, `CTZ-43` | **Mapa base y capa de hexágonos H3:** mover y hacer zoom con los dedos, tiempo de carga de hexágonos y comportamiento al alejar el mapa. | El mapa responde con fluidez, los hexágonos cargan en `< 1 s` y al alejar aparece el aviso para acercar el mapa y ver las zonas. | ✅ |
| `B12-04` | `DEF-002`, `DEF-004` | **Centrado con «Precisión de la ubicación» de Google apagada:** desactivar la opción en Android, abrir el mapa, moverlo y tocar el botón de centrar. | No aparece el diálogo de Google (`DEF-002` resuelto) y el mapa logra centrarse y recentrarse correctamente en la ubicación actual (`DEF-004` resuelto). | ✅ |
| `B12-05` | `DEF-003`, `#280` | **Mapa sin conexión (modo avión) y recuperación:** abrir el mapa sin internet en tema oscuro, revisar el aviso y el fondo, luego reconectar y tocar «Reintentar». | Aparece un único aviso sin conexión con «Reintentar» sobre un fondo neutro oscuro (sin lienzo beige ni botón duplicado). Al activar internet y pulsar «Reintentar», el mapa carga correctamente. | ✅ |
| `B12-06` | `CTZ-44`, `D-69` | **Detalle de zona (`P-13`):** tocar un hexágono del mapa y comprobar contenido y botón «Volver» (v2). | Abre `P-13` correctamente y el botón «Volver» se muestra en estilo neutro (no cian), conforme a la v2 aprobada. | ✅ |
| `B12-07` | `CTZ-65`, `DEF-005` (`#288`) | **Muro (`P-14`), Notificaciones (`P-27`) y retorno desde actividad ajena:** deslizar para recargar el Muro, abrir una actividad de otro corredor desde «Ver detalle de actividad» y tocar «Volver», y entrar a «Notificaciones» y volver atrás. | *Pull-to-refresh* recarga el Muro; abrir detalle desde «Ver detalle de actividad» y pulsar «Volver» regresa al Muro (`DEF-005` verificado); la opción «Notificaciones» abre `P-27` y «Volver» regresa sin error. *(Nota UX: tocar el cuerpo de la tarjeta no navega; solo el botón explícito.)* | ✅ |
| `B12-08` | `CTZ-45`, `D-81` | **Rankings v1 (`P-23`):** alternar periodos, métricas y alcance *Barrio*. | El cambio de filtros actualiza sin recargar toda la pantalla; en *Barrio* aparecen los 6 barrios configurados y se ocultan *Distancia* y *XP*. | ✅ |

---

## Evidencia complementaria para producto (`CTZ-80`)

- Se generaron capturas limpias de **Detalle de actividad (`P-11`)** y **Editar actividad (`P-12`)** usando una cuenta descartable de QA sin datos personales y se entregaron a Diana para el manual de usuario (`CTZ-80`).

---

## Pendientes fuera del build 12

1. **Tracker y subida (`CTZ-33` / `P-08`, `CTZ-34` / `P-09` y `P-34`):** aún no incluidos en el build 12 (`#247` en revisión).
2. **`DEF-001` en modo 3 botones:** confirmar en un dispositivo con barra de 3 botones de Android (Galaxy A21s). **Hecho el 31/12** con el build 14: las 4 pestañas se ven completas y responden.
3. **Cierre conjunto de `CTZ-48`:** los 28 casos de administración y moderación (`#284`) ya se ejecutaron en verde y se fusionaron en `#295`; solo queda el repaso de cierre de `CTZ-48` (`VERIFICACION-MT.md`) con Ashley.
4. **Plan de pruebas de campo (`CTZ-12`, `docs/qa/03-PRUEBAS-CAMPO.md`):** inventario de teléfonos del equipo y rutas medidas de 1 km y 5 km.
