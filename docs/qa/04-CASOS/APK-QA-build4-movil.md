# Verificación móvil en teléfono real — APK `qa` build 4 (`CTZ-28`)

**Historia:** CTZ-28 (verificación de historias móviles y de correo mergeadas) · **Responsable:** Rangelis (QA) · **Fecha de ejecución:** 26/12/2026
**Dispositivo:** Samsung Galaxy A14 5G (`SM-A146U`, teléfono físico) · **Sistema operativo:** Android 14 (API 34)
**Instalador:** APK interno EAS perfil **`qa`**, **build 4** (compilado el 21/12/2026 desde `development` `ebadf81`, instalado sobre la compilación anterior) · **API:** `https://terrun-api-qa.onrender.com`

---

## 1. Resumen ejecutivo

- **Bloques ejecutados:** **10/10 en verde** (Bloques 1 a 10).
- **Defectos encontrados en el build 4:** **0** (sin nuevas entradas en `docs/qa/02-REGISTRO-DEFECTOS.md` por esta ronda).
- **Historias e ítems que completan verificación de QA (`✅` en `docs/ESTADO.md`):** **12** — `CTZ-10`, `CTZ-14` (cierra su parte de correo real), `CTZ-15`, `CTZ-22`, `CTZ-23`, `CTZ-23b`, `CTZ-24`, `CTZ-36`, `CTZ-46`, `CTZ-72`, `#241` y `#249`. **`CTZ-35` permanece en `👀`**: quedaron verificados `P-10`, `P-12` y las métricas/parciales de `P-11`, pero falta el mapa del recorrido en `P-11` (`docs/producto/criterios-S2-S3.md`, línea 146). **`CTZ-57` permanece en `👀`**: quedaron verificados nivel, XP y barra de progreso en `P-15`, pero falta verificar `P-09` (`docs/03-BACKLOG.md`, línea 105). Adicionalmente queda verificada la parte de preferencias de **`CTZ-78`** (`PUT /me/preferences` + pantalla `P-30`, quedando solo `RF-15` voz en carrera fuera del P0/P1) y confirmada la instalación del APK `qa` por QA (`CTZ-63` sigue en `🔄` por el perfil `prod` y la instalación de Diana).
- **Datos de prueba:**
  - **Bloques 1–5, 7 y 8:** cuenta de prueba controlada por QA para verificar correos reales de `no-reply@terrun-info.com` (sin exponer correos personales ni contraseñas en el repositorio).
  - **Bloques 6, 9 y 10:** cuenta sintética descartable en QA (`@qarangelis2612`, sin credenciales en el repositorio) precargada mediante la API de QA con 4 actividades sintéticas procesadas (caminata de 1.2 km, carrera de 5.4 km con 6 parciales, conquista 7/7 de una zona H3 y trote corto de 0.6 km tras inscribirse a un reto), Nivel 6 (`1410 XP`), 6/20 logros desbloqueados y reto activo con progreso `1/4`.

---

## 2. Resultados por bloque

| Bloque | Historias / ítems | Qué se verificó en el Samsung Galaxy A14 5G | Resultado |
|---|---|---|---|
| **1 — Instalación, marca y diseño** | `CTZ-63` (APK `qa`), `CTZ-10` (D-52, D-67) | Instalación sobre el APK anterior sin fallos, apertura limpia, ícono y *splash* de Terrun, tipografía Saira y contraste legible en **modo claro y modo oscuro** | ✅ OK |
| **2 — Bienvenida, registro y correo real** | `CTZ-23` (`P-01`, `P-02`, `P-04`), `#241`, **`CTZ-14`** | Texto aprobado en `P-01` («Recorre tu ciudad, conquista zonas y defiende tu dominio.», sin «sub-celdas», `#241`), validaciones y consentimiento obligatorio en `P-02`, recepción real del código de 6 dígitos desde `no-reply@terrun-info.com`, rechazo de código inválido y confirmación en `P-04` (desaparece el banner de correo sin verificar) | ✅ OK |
| **3 — Login, sesión y recuperar contraseña** | `CTZ-23` (`P-03`), `CTZ-22`, **`CTZ-15`**, **`CTZ-23b`** (`P-05`) | Error en credenciales inválidas, inicio de sesión válido, persistencia de sesión al cerrar y reabrir la app, cierre de sesión sin retorno por botón Atrás, y flujo completo de `P-05` con correo real de `no-reply@terrun-info.com` (contraseña anterior rechazada, nueva aceptada y código de un solo uso) | ✅ OK |
| **4 — Permisos y onboarding (`P-06`)** | **`CTZ-46`** (`#206`) | Pantalla `P-06` con los textos aprobados por Diana («grabar el recorrido», «200 m», *eyebrow* en minúsculas, «Reintentar»), flujo de denegar permiso de ubicación sin cierres inesperados y concesión correcta | ✅ OK |
| **5 — Navegación de 5 pestañas** | **`CTZ-22`** | Navegación estable entre *Mapa*, *Feed*, *Trackear*, *Clubes* y *Perfil*. En *Trackear* se muestra el marcador esperado («Trackear actividad — Registra tu recorrido con GPS y conquista nuevas zonas») porque `EXPO_PUBLIC_ENABLE_GPS_PROBE` solo se habilita en builds `preview` y `CTZ-33` aún no está en el build 4 (no es defecto) | ✅ OK |
| **6 — Mi Perfil (`P-15`), XP y `es-DO`** | **`CTZ-36`**, **`CTZ-57`** (sigue en `👀`), **`#249`** | Carga de avatar, datos del perfil, Nivel 6, `1410 XP`, barra de progreso, últimos movimientos de XP *(verificados en `P-15`; falta `P-09` según `docs/03-BACKLOG.md` línea 105, por lo que `CTZ-57` permanece en `👀`)*, totales (`4` actividades, **`8.5 km`** en formato `es-DO` con punto y 1 decimal), contadores de territorio y cambio entre **Semana / Mes / Año** sin errores | ✅ OK (parcial de `CTZ-57`) |
| **7 — Editar perfil y foto real (`P-17`)** | **`CTZ-24`** (y `CTZ-105` móvil) | Edición de datos y perfil privado, carga de foto real desde galería hacia Cloudflare R2 visible en `P-17` y `P-15` tras reiniciar la app, y eliminación correcta de la foto volviendo a iniciales | ✅ OK |
| **8 — Preferencias (`P-30`)** | **`CTZ-78`** (`#199`, `#200`) | Cambio de visibilidad por defecto, unidades y avisos en `P-30`, guardado contra `PUT /me/preferences` y persistencia verificada tras cerrar y reabrir la app *(la voz en carrera `RF-15` espera al tracker `CTZ-33`)* | ✅ OK |
| **9 — Logros y Retos (`P-24`, `P-25`, `P-26`)** | **`CTZ-72`** | Visualización de los 20 logros en `P-24` (6 desbloqueados y 14 bloqueados, claro/oscuro), los 3 retos activos en `P-25` con progreso real (`1/4` en *Desafío de Arranque*) y botón **«Unirse»** en detalle `P-26` con actualización de estado | ✅ OK |
| **10 — Historial, detalle y edición (`P-10`, `P-11`, `P-12`)** | **`CTZ-35`** (sigue en `👀`), **`#249`** | Listado de 4 actividades y filtro por tipo (`Correr`/`Caminar`) en `P-10`; detalle `P-11` de la carrera de **`5.4 km`** con `345 kcal` y **6 parciales por km** *(el hueco `activity-route-map-slot` sigue pendiente del mapa según `docs/producto/criterios-S2-S3.md` línea 146, por lo que `CTZ-35` se mantiene en `👀`)*; edición en `P-12` cambiando la caminata de `1.2 km` de `Caminar` a `Correr` con recálculo inmediato de calorías y eliminación confirmada en historial y perfil | ✅ OK (parcial de `CTZ-35`) |

---

## 3. Pendientes explícitos para la siguiente ronda (no incluidos en el build 4 o sin botón de entrada)

1. **Ronda con APK `qa` build 6 (compilado el 23/12):**
   - `CTZ-65` (`P-14` muro de comunidad y `P-27` bandeja de notificaciones, `#185`).
   - `CTZ-56`, `CTZ-52` y `#211` (Google Sign-In nativo en `P-03` y `P-02`, D-85, `#243`).
   - `CTZ-45` (`P-23` Rankings v1 con botón «Rankings» en `P-15`, `#240` + `#264`), acordado para el **lunes 28/12** (`CTZ-74`).
2. **Pantallas mergeadas sin botón de entrada todavía en la app (Bloque 11 no ejecutado en esta ronda):**
   - `CTZ-34` (`P-09` resumen de actividad, además falta PR 2/2 cola offline sobre `CTZ-33`).
   - `CTZ-44` (`P-13` detalle de zona, espera mapa `CTZ-43` o entrada desde `P-14`/`P-27` en build 6).
   - `CTZ-95` (`P-34` detalle de barrio, espera capa de barrios en el mapa `P-07`).
3. **Sesión coordinada con Ashley (`admin` / `moderator` y cierre de `CTZ-48`):**
   - `CTZ-77a`, `#217`, `#219`, parámetros (`D-76`), catálogo (`D-77`), corrida con clave de `CTZ-104` y repaso breve de cierre de `CTZ-48` (`CTZ-40`).
