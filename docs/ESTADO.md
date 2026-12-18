# Estado actual del proyecto

> **Sprint en curso: S5 — Muro con privacidad, notificaciones, voz y clubes** · del sábado 12 al viernes 18 de diciembre de 2026
> **Weekly:** viernes 18 de diciembre · **Objetivo:** completar los complementos de comunidad (muro con privacidad, notificaciones de robo, avisos de voz por km y clubes) y validar iOS si hay cuenta
> **Próximo hito de control:** Hito P0 completo (producción + instalador + aceptación de la Product Owner), **vencido el viernes 11 de diciembre**: producción liberada el 14/12 (D-60); faltan el tracker y la cola de subida (CTZ-33, CTZ-34 2/2), el instalador (CTZ-63) y la aceptación de Diana (CTZ-58) · **Congelamiento de código:** miércoles 6 de enero de 2027
> **Última actualización:** 17/12/2026 — Ashley

Tablero: [Terrun — Backlog y Sprints](https://github.com/users/AshFranco/projects/4) · columnas Pendiente / En curso / En revisión / Hecha.

Leyenda: ⬜ pendiente · 🔄 en curso · 👀 en revisión o mergeado esperando la verificación de QA · ✅ hecha (mergeada y verificada por alguien distinto del autor) · ⛔ bloqueada (motivo) · ➡️ viene de un sprint anterior

Detalle y criterios de cada historia: `docs/03-BACKLOG.md` y `docs/producto/criterios-S2-S3.md`. Compromiso y cierre de cada sprint: `docs/sprints/`. QA: https://terrun-api-qa.onrender.com (`/health`, `/swagger`; la primera llamada tarda ~1 min en despertar).

## Situación en una línea

**El backend del MVP está terminado y en producción desde el 14/12** (D-60). **La app ya tiene la mayoría de las pantallas** (cuenta, perfil, historial, logros, retos, preferencias y el resumen P-09; el muro y las notificaciones entran con #185), **pero todavía no registra carreras**: faltan el tracker con SQLite (CTZ-33, #191) y la cola de subida (CTZ-34 2/2), que son la ruta crítica del P0, y el mapa de zonas (CTZ-21, CTZ-43, CTZ-44).

## Tareas por persona

Cada lista está en el orden en que conviene hacerla: primero lo que bloquea a otros.

### Ashley — Scrum Master + Backend
- 👀 **CTZ-40** (S3) Motor de territorio y conquista 5/7 (D-40). *Mergeado (PR #149) y verificado en QA por Ashley; falta CTZ-48 (Rangelis).*
- 👀 **CTZ-41** (S3) `/zones?bbox=`, `/zones/{h3}` (con las 7 sub-celdas), `/me/territory`, `/me/conquests` (D-41). *Mergeado (PR #150) y verificado en QA por Ashley.*
- 👀 Adelantadas de S4 a S6, mergeadas y verificadas en QA por Ashley: **CTZ-50** dominio de 30 días y robos (PR #152), **CTZ-51** XP y niveles (PR #153), **CTZ-62** notificaciones (PR #154), **CTZ-61** muro (PR #155), **CTZ-70** logros, rachas y retos (PR #156).
- 👀 Mergeadas en S1 y S2, esperando la verificación de QA: **CTZ-13**, **CTZ-14**, **CTZ-16**, **CTZ-106**, **CTZ-19** (con Rowlis), **CTZ-30**, **CTZ-104**, **CTZ-31a**, **CTZ-31b**, **CTZ-32**.
- ⛔ **CTZ-94** (S6) Barrios. *Bloqueada por CTZ-93 (Diana): faltan los límites de los 6 barrios.*
- 👀 **CTZ-105** Foto de perfil (PR #159, D-50): **funcionando en QA con R2** (bucket `terrun-photos-qa`, acceso público por r2.dev); subida real verificada el 30/11. Falta la verificación de QA. La necesita CTZ-24.
- 👀 **CTZ-53** (S4) Producción (D-51): `terrun-api-prod` en línea (https://terrun-api-prod.onrender.com, `Healthy`) sobre el proyecto de Neon `terrun-prod`; bucket R2 `terrun-photos`; procedimiento en `docs/06-PRODUCCION.md`. R2 y correo (Resend) cargados. *Falta solo la primera liberación de `development` a `main` (D-27).*
- 🔄 **CTZ-63** (S4, con Jorge) Perfiles EAS e instalador. *Depende de que la app exista.* Parte de Jorge: ícono, ícono adaptativo, favicon y splash en `mobile/assets/` y `app.json`, con la marca en `docs/producto/marca/` (D-58, aprobada por Diana el 14/12). PR #182 en revisión. Faltan los perfiles `qa` y `prod` (Ashley).
- ✅ **Resend** configurado en QA y producción: dominio `terrun-info.com` verificado (DKIM, SPF en `send`, DMARC `p=none`), envío por `smtp.resend.com:2587` desde `no-reply@terrun-info.com`.
- 👀 **CTZ-77a** (S6, P1, D-70) Moderación mínima de actividades en revisión (issue #142): endpoints, auditoría, script `scripts/moderation/reviews.sh` y LLD v1.34 480 pruebas de backend en verde. *Mergeada (PR #207, cierra #142), esperando la verificación de QA.*
- ⬜ Revisar los PR de backend de Rowlis: **CTZ-69** (cambios pedidos en #204 el 17/12) y **CTZ-42**. CTZ-15 (#209) y CTZ-52 (#205) revisadas y mergeadas el 17/12.
- ✅ Check `mobile` obligatorio en `development` y `main` (D-49). ⬜ Pedir al front que atienda las 10 alertas de Dependabot (todas de `mobile/package-lock.json`).

### Diana — Product Owner
- 👀 **CTZ-93** (S3) Límites de los 6 barrios en GeoJSON en `docs/producto/barrios/barrios-santo-domingo.geojson` (validado visualmente en `geojson.io`). *En revisión; desbloquea CTZ-94.*
- ⬜ **CTZ-47** (S3) Demo interna con corredores y calibración de parámetros del motor. *Necesita la app.*
- ✅ Decisiones de producto aprobadas (30/11/2026): muro de la comunidad (D-46), retos recurrentes (D-47), sistema de diseño D-52 (marca aprobada el 26/11/2026; puntos 8–11 aprobados el 30/11/2026) y ajuste de CTZ-20 a build `preview` y 1 hora (D-53).
- ✅ CTZ-25, CTZ-26, CTZ-27 y CTZ-37 (catálogo de logros y retos, ya cargado en el backend).

### Jorge — Front, experiencia de usuario y núcleo técnico
- ✅ **CTZ-20** Prueba de concepto del GPS en segundo plano (Android, 1 hora con la pantalla bloqueada, D-53). **Cumple RNF-02** (D-61): prueba de Rangelis del 13/12 en un Samsung Galaxy A14 5G, 65 min sin errores, batería del 95 % al 90 %. Informe en `docs/qa/06-GPS-SEGUNDO-PLANO.md`. *Desbloquea CTZ-33 y CTZ-34; CTZ-29 sigue con más teléfonos.*
- ➡️ ⬜ **CTZ-09** Configuración de `expo-location` + `TaskManager` y MapLibre, con Rowlis.
- ➡️ ⬜ **CTZ-33** (S2) Tracker P-08 con pausa, auto-pausa, SQLite y segundo plano.
- ➡️ ⬜ **CTZ-21** Mapa base MapLibre.
- ⬜ **CTZ-43** (S3) Capa de hexágonos en P-07 (`/zones?bbox=` listo).
- 🔄 **CTZ-44** (S3) P-13 detalle de zona (`/zones/{h3}` trae las 7 sub-celdas dibujables). *Wireframe de P-13 en `docs/producto/wireframes/` para revisión de Diana y Ashley (2 puntos abiertos); después, el PR de `react-native-svg` y la pantalla. La parte de P-09 espera al tracker (CTZ-33).*
- ➡️ 👀 **CTZ-10** Sistema de diseño y wireframes P-01 a P-09 (D-52). *En revisión (PR #160): tokens, botón, tarjeta y campo de texto; los wireframes van por pantalla.*
- ➡️ ⬜ **CTZ-35** (S2, con Rowlis) P-10, P-11 y P-12.

### Rowlis — Front y apoyo puntual en Backend
- 👀 **CTZ-22** Navegación `(auth)`/`(tabs)`, cliente API tipado y sesión en `SecureStore` con refresh *single-flight*. *En revisión (PR #167, D-54, issue #29).* **Bloquea todas sus pantallas.**
- 👀 **CTZ-23** Pantallas P-01 a P-04 (bienvenida, registro con términos/privacidad vigentes, login y verificar correo contra QA). *En revisión (PR #168, issue #30).*
- 👀 **CTZ-24** Pantalla P-17 perfil propio y foto en R2 redimensionada en el teléfono a `512 × 512 px` JPEG (~100–200 KB). *En revisión (PR #170, D-55, issue #32).*
- 👀 **CTZ-36** (S2) Pantalla P-15 mi perfil con estadísticas acumuladas, territorio y comparativa por semana, mes y año. *En revisión (issue #45).*
- 👀 **CTZ-35** (S2, con Jorge) P-10 historial con filtros y paginación, P-11 detalle con métricas y *splits* y P-12 editar o eliminar actividad. *En revisión (D-57, issue #44). Falta que Jorge enchufe el mapa de la ruta en P-11 (hueco `activity-route-map-slot`).*
- 👀 **CTZ-15** (P1, backend) Recuperar y restablecer contraseña por correo (`POST /auth/forgot-password` y `POST /auth/reset-password`, tipos OpenAPI regenerados; al restablecer con éxito el correo queda verificado, D-65). *Mergeada (PR #179 y PR #209, D-26, D-65, issue #22), esperando la verificación de QA.*
- 👀 **CTZ-23b** (P1) Pantalla P-05 recuperar y restablecer contraseña por correo (`(auth)/forgot-password`) enlazada desde P-03. *En revisión (issue #31).*
- 👀 **CTZ-57** (S4, P1) Nivel y barra de progreso de XP en P-15 (`GET /me/xp`) y componente `XpProgressBar` reutilizable para P-09. *En revisión (issue #67; enchufado en `P-09`).*
- 🔄 **CTZ-34** (S2, P0; pasó de Jorge a Rowlis en el reparto del 16/12) Primera entrega mergeada (`P-09` resumen post-carrera en `mobile/app/activity/[id]/summary.tsx`, `RF-18`, con sondeo de `GET /activities/{id}`, `XpProgressBar` y hueco `activity-summary-new-zones-slot` para `CTZ-44` de Jorge). *PR #210 mergeado el 17/12 (issue #43). Falta el PR 2/2: la cola de subida con reintentos `RF-16`, cuando cierre `CTZ-33` / #191; incluir las 2 sugerencias de la revisión de #210 (límite al sondeo y ocultar la tarjeta de territorio si la actividad no está `processed`).*
- 👀 **CTZ-72** (S6, P1) Pantallas P-24 logros y racha (`RF-25`) y P-25/P-26 retos deportivos (`RF-26`) divididas en 3 PRs pequeños (#196 API/caché, #197 P-24 y PR P-25/P-26). *En revisión (issue #85).*
- 👀 **CTZ-52** (S4, P1, backend) `POST /api/v1/auth/google` (`RF-04`): validación criptográfica RS256 contra JWKS OIDC de Google (`aud`, `iss`, `exp`, `email_verified`), vinculación segura solo con cuentas verificadas (`403 EMAIL_NOT_VERIFIED` si no está verificada), registro con consentimientos vigentes (Ley 172-13) y tipos OpenAPI regenerados. *Mergeada (PR #205, cierra #61), esperando la verificación de QA. Antes de configurar `Google__ClientIds` en producción hay que resolver #211 (refrescar las llaves de Google cuando cambian).*
- 👀 **CTZ-78** (S5, P1, con Jorge) Parte de Rowlis mergeada el 17/12 en 2 PRs pequeños: `PUT /me/preferences` con todos los campos obligatorios + tipos OpenAPI (#199) y pantalla `P-30` Preferencias (`settings/preferences`, #200, mostrando solo Métrico y los avisos del MVP de robo de zona y retos). *Falta la síntesis de voz en segundo plano (`RF-15`) a cargo de Jorge sobre CTZ-33 (issue #75).*
- 🔄 **CTZ-46** (S3, P0; pasó a Rowlis en el reparto del 16/12) P-06 permisos y onboarding. *Cambios pedidos en PR #206 (permiso de segundo plano sin declarar en D-53, tarjeta de notificaciones y textos de Diana).*
- 🔄 **CTZ-69** (S5, P1, backend) Clubes: modelo y migración (PR #203) y endpoints M7 con territorio GeoJSON (PR #204, apilado). *Cambios pedidos el 17/12: un miembro expulsado vuelve a entrar con el código de invitación, y faltan `club.invite_code` y `POST /clubs/join` en el LLD. #203 entra junto con #204 (issue #73).*
- ✅ CTZ-08 (esqueleto de la app); 👀 CTZ-17 y CTZ-19 mergeadas (PR #147 y #146), esperando la verificación de QA.

### Rangelis — QA
- ➡️ ⬜ **CTZ-28** Casos de M1/M2 y colección de API contra QA. **Hay 18 historias de backend mergeadas esperando verificación**: sin ella no pasan a ✅.
- ⬜ **CTZ-38** (S2) Pruebas de API de actividades.
- ⬜ **CTZ-48** (S3) Verificar a mano los casos MT del motor (`docs/qa/04-CASOS/`: MT-01 a MT-08, MT-10 a MT-15, MT-17, MT-18 y MT-21).
- ➡️ ⬜ **CTZ-11** Plan de pruebas v1.

### Jaime — QA
- ➡️ ⬜ **CTZ-12** Plan de pruebas de campo e inventario de teléfonos.
- ➡️ ⬜ **CTZ-29** Prueba de campo de CTZ-20 en Android. *Depende de CTZ-20 (Jorge).*
- ⬜ **CTZ-39** (S2), **CTZ-49** y **CTZ-82** (S3) Pruebas de campo de precisión, conquista real y antitrampas. *Dependen de la app.*

## Bloqueos abiertos

| Desde | Bloqueo | Afecta a | Responsable de resolverlo |
|---|---|---|---|
| 20/11 | Sin GPS en segundo plano probado (CTZ-20) | Jorge (CTZ-33), Jaime (CTZ-29, CTZ-39, CTZ-49, CTZ-82), demo de Diana (CTZ-47) | Jorge |
| 20/11 | Sin navegación ni sesión en la app (CTZ-22) | Todas las pantallas de Rowlis y Jorge | Rowlis |
| 30/11 | Sin límites de barrios (CTZ-93) | CTZ-94 (Ashley), CTZ-95 (Jorge y Rowlis) | Diana |

## Avance del sprint S3

Historias comprometidas en S3 (las adelantadas de sprints futuros se cuentan aparte).

| Persona | Hechas o mergeadas | Total S3 |
|---|---|---|
| Ashley | 2 (CTZ-40, CTZ-41) + 5 adelantadas | 2 |
| Diana | 0 | 2 (CTZ-47, CTZ-93) |
| Jorge | 0 | 3 (CTZ-43, CTZ-44, CTZ-46) |
| Rowlis | 0 | 1 (CTZ-46) |
| Rangelis | 0 | 1 (CTZ-48) |
| Jaime | 0 | 2 (CTZ-49, CTZ-82) |
| **Equipo** | **2** | **10** |

## Próximo sprint (S4 — 5 al 11 de diciembre)

Hito P0 completo: producción, instalador EAS y aceptación de la Product Owner (ver `docs/03-BACKLOG.md`, sección S4). Del backend de S4 ya están hechas CTZ-50 y CTZ-51; quedan CTZ-53 (producción) y CTZ-63 (EAS).
