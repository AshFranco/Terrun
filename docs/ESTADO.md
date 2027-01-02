# Estado actual del proyecto

> **Sprint en curso: S8 — Cierre y congelamiento** · del jueves 31 de diciembre de 2026 al miércoles 6 de enero de 2027 (compromiso propuesto en `docs/sprints/S8.md`)
> **Siguiente etapa:** QA 1 y QA 2, del 7 al 19 de enero · **Aceptación del P0:** 5/1, con reserva el 6/1 por la mañana (`docs/qa/07-ACEPTACION-P0.md`)
> **Próximo hito de control:** Hito P0 completo (producción + instalador + aceptación de la Product Owner), **vencido el viernes 11 de diciembre**: producción liberada el 14/12 (D-60); faltan el tracker y la cola de subida (CTZ-33, CTZ-34 2/2), el mapa de zonas (CTZ-21, CTZ-43, CTZ-54), el instalador con esas piezas (CTZ-63) y la aceptación de Diana (CTZ-58) · **Congelamiento de código:** miércoles 6 de enero de 2027
> **Última actualización:** 30/12/2026 — Rangelis (cierre de `DEF-002` a `DEF-005` y actualización tras `#293`, `#294` y `#295`)

Tablero: [Terrun — Backlog y Sprints](https://github.com/users/AshFranco/projects/4) · columnas Pendiente / En curso / En revisión / Hecha.

Leyenda: ⬜ pendiente · 🔄 en curso · 👀 en revisión o mergeado esperando la verificación de QA · ✅ hecha (mergeada y verificada por alguien distinto del autor) · ⛔ bloqueada (motivo) · ➡️ viene de un sprint anterior

Detalle y criterios de cada historia: `docs/03-BACKLOG.md` y `docs/producto/criterios-S2-S3.md`. Compromiso y cierre de cada sprint: `docs/sprints/`. QA: https://terrun-api-qa.onrender.com (`/health`, `/swagger`; la primera llamada tarda ~1 min en despertar). Producción: https://terrun-api-prod.onrender.com (sin Swagger).

## Situación en una línea

**El backend del MVP está terminado y en producción desde el 14/12** (D-60), y se le sumaron en S5 la moderación mínima (CTZ-77a), Google en el backend (CTZ-52) y las preferencias (CTZ-78). **La app ya tiene cuenta, perfil, historial, logros, retos, preferencias, muro, notificaciones, Google Sign-In, rankings v1, el resumen P-09 y el mapa con hexágonos, pero todavía no registra carreras**: la ruta crítica del P0 es el tracker con SQLite (CTZ-33, borrador #247) y conectarle la cola de subida, que ya está mergeada (CTZ-34, #281). **QA ya verificó el backend integrado (21/12), el APK `qa` build 4 (26/12, 12 ítems), los 28 casos de administración (29/12, #295), el APK `qa` build 12 en teléfono físico (29/12, #294, cerrando `DEF-002` a `DEF-005`) y los 8 casos de API de `CTZ-74` (29–30/12, #293: 22 ✅ y 1 parcial)**; quedan `DEF-001` y `DEF-006` abiertos, el repaso de cierre de `CTZ-48`, las rutas de `CTZ-12`, las pantallas sin entrada en UI (`P-09`/`P-34`) y las piezas que esperan al tracker.

## Tareas por persona

Cada lista está en el orden en que conviene hacerla: primero lo que bloquea a otros.

### Ashley — Scrum Master + Backend
- 🔄 **CTZ-63** (S4, P0, con Jorge) Perfiles EAS `qa` y `prod` (APK interno contra la API de cada ambiente, D-71) e instalador para los teléfonos de prueba; procedimiento en `docs/06-PRODUCCION.md` §5. *La parte de Jorge (ícono, splash, marca D-58) está mergeada (PR #182). Primer APK `qa` compilado el 18/12 (build 2, desde la rama de PR #216). Rowlis instaló el build 5 en su teléfono el 23/12 y Rangelis (QA) instaló y verificó el build 4 en Samsung Galaxy A14 5G (Android 14) el 26/12; el más reciente es el build 6 (23/12). Faltan la ronda en build 6, la instalación de Diana y el perfil `prod` tras el Hito P0. **Bloquea la aceptación del P0 (CTZ-58) y las pruebas de campo de Jaime.***
- ✅ **CTZ-94** (S6, P1) Barrios en el backend (D-72, LLD v1.37): los 6 barrios por migración, zona asignada a su barrio, rey o reina (MT-19 y MT-20), `/neighborhoods?bbox=`, `/neighborhoods/{id}`, `/me/neighborhoods`, corona en el muro y avisos. *Verificada en QA por Rangelis el 21/12 (`docs/qa/04-CASOS/M1-M2-y-verificacion-qa.md`, humo S6 13/13).*
- ✅ **Alcance `club` en `/leaderboards`** (CTZ-42 con CTZ-69, LLD v1.46): `scope=club` en vivo y en el historial, solo miembros activos y todas las métricas. Lo usa P-21 (CTZ-71, Jorge). *Mergeada (PR #253) y verificada en QA por Rangelis el 21/12.*
- ⬜ **Google Play Console** (D-80 en la weekly del 23): cuenta personal con la identidad y el teléfono verificados, y el equipo invitado (21/12). La app no se crea hasta D-80. Lo que pide la tienda (prueba cerrada de 12 personas durante 14 días, URL para borrar la cuenta, aviso de ubicación y declaración del servicio en primer plano con video, AAB) está en la bitácora del 21/12.
- 🔄 **Activar Google Sign-In:** el 21/12 quedaron el proyecto **Terrun** en Google Cloud (cuenta `terrun@`, consentimiento externo **en modo de prueba**), los clientes web y Android (`com.terrun.app` con la SHA-1 del keystore de EAS) y `Google__ClientIds` en Render QA. El 23/12 Rowlis inició sesión con Google en su teléfono con el build 5 `qa` (Client ID web ya en el perfil `qa` de EAS). Falta: confirmar que todo el equipo está como usuario de prueba, probar Google en producción después de liberar (`Google__ClientIds` en Render y el Client ID web en el perfil `prod` de EAS ya están, 1/1), publicar la app de Google antes de CTZ-47 o D-80 (sin logotipo, para no pedir verificación) y un cliente Android con la SHA-1 de Play si se publica en la tienda.
- ⬜ Probar con Diana si se puede responder como `soporte@` y `privacidad@` (`06-PRODUCCION.md` §6).
- ✅ **`/neighborhoods` sin `bbox`** (LLD v1.44, PR #239): devuelve todos los barrios para el selector de P-23 (CTZ-45). *Verificada en QA por Rangelis el 21/12 (6 barrios ordenados en 236 ms).*
- ✅ **CTZ-42** (S6, P1) Rankings individuales y por barrio (D-78, LLD v1.43) + alcance `club` (PR #253): `/leaderboards`, `/leaderboards/history` y `LeaderboardSnapshotJob`. *Verificada en QA por Rangelis el 21/12 (alcances `global`, `neighborhood`, `club` y validación `400` de semana abierta).*
- ✅ **Retos y logros desde la administración** (P1 del LLD, D-77): `/admin/challenges`, `/admin/achievements` y `scripts/admin/challenges.sh`; destraba CTZ-73 (Diana). *Mergeada (PR #231) y verificada en QA por Rangelis el 29/12 (`ADM-17` a `ADM-23`, PR #295).*
- ✅ **Parámetros desde la administración** (P0 del LLD, D-76): `GET /admin/settings`, `PUT /admin/settings/{key}` y `scripts/admin/settings.sh`. *Mergeada (PR #230) y verificada en QA por Rangelis el 29/12 (`ADM-09` a `ADM-14`, PR #295).*
- ✅ **#217** (P1) Importar o corregir límites de barrios (D-75, LLD v1.40): `POST /admin/neighborhoods/import` y `scripts/admin/import-neighborhoods.sh`, con reasignación de zonas y coronas. *Mergeada (PR #229) y verificada en QA por Rangelis el 29/12 (`ADM-15` y `ADM-16`, PR #295: 6 `unchanged` y rechazo `400` en solapado).*
- ✅ **#219** (P1) Borrar una cuenta a pedido en producción (la Política de Privacidad promete atender en 10 días hábiles y borrar los datos en 24 h; D-73, LLD v1.39): `POST /admin/account-deletions`, `AccountDeletionJob` y `scripts/admin/delete-account.sh` (`06-PRODUCCION.md` §6). *Mergeada (PR #223) y verificada en QA por Rangelis el 29/12 (`ADM-24` a `ADM-28`, PR #295: `404`, `202` +24 h, `401` en token/refresh/login, idempotencia y re-registro `201` tras `Jobs`). Cuenta `admin` de producción creada (`@terrunadmin`); llega a producción con la próxima liberación a `main`.* **#220** Distancia oficial contra rutas medidas (RNF-01), con Rangelis/Jaime.
- 👀 **Dependabot de la app** (D-74): `minimatch` corregido (PR #227, mergeado); las otras 30 alertas (todas transitivas del SDK 54 de Expo) se aceptan hasta subir de SDK después de la entrega.
- ✅ **CTZ-77a** (S6, P1, D-70) Moderación mínima de actividades en revisión (issue #142): endpoints, auditoría, script `scripts/moderation/reviews.sh` y LLD v1.34. *Mergeada (PR #207) y verificada en QA por Rangelis el 29/12 (`ADM-01` a `ADM-08`, PR #295).*
- ✅ **CTZ-53** (S4, P0) Producción (D-51): `terrun-api-prod` sobre Neon `terrun-prod`, R2 `terrun-photos` y Resend. **Primera liberación a `main` hecha el 14/12** (PR #189, D-60, respaldo de Neon `pre-release-20261214`). *Verificada en solo lectura por Rangelis el 21/12 (`/health` 200, `/legal/current` 200, `/swagger` 404).*
- 👀 **CTZ-40** (S3) Motor de territorio (PR #149): verificado en QA por Rangelis (`MT-06`..`MT-09`, `MT-13`); falta solo repaso breve de cierre de CTZ-48 con Ashley. ✅ **CTZ-41** endpoints de zonas (PR #150), verificada en QA el 21/12 (`/zones?bbox=` en 393 ms, `422 BBOX_TOO_LARGE`, `/zones/{h3}`, `/me/territory`, `/me/conquests`).
- ✅ Verificadas en QA por Rangelis el 21/12 (`M1-M2-y-verificacion-qa.md`): **CTZ-50** dominio de 30 días y robos (MT-10 y MT-11 en vivo), **CTZ-51** XP y niveles (`+50` conquista, `+40` robo, reversión MT-13), **CTZ-61** muro con recorte de 200 m y perfil privado oculto, **CTZ-70** 20 logros con desbloqueo automático y 3 retos activos con progreso D-47. 👀 **CTZ-62** notificaciones (bandeja, dispositivos y alerta `zone_stolen` verificadas en QA; push físico queda para `CTZ-68`).
- ✅ Verificadas en QA por Rangelis: **CTZ-13**, **CTZ-14** (API y revocación de familia el 21/12 + código real de `no-reply@terrun-info.com` en `P-04` el 26/12), **CTZ-16**, **CTZ-106**, **CTZ-19** (con Rowlis; 66/66 rutas en `schema.d.ts`), **CTZ-30**, **CTZ-31a** (MT-02/03/04/14 en vivo), **CTZ-31b** (MT-05/15/21 en vivo), **CTZ-32** y **CTZ-105** (flujo completo R2 en API el 21/12 y desde móvil el 26/12). 👀 Espera verificación parcial: **CTZ-104** (cola inmediata y `401` sin `X-Jobs-Key` verificados; corrida con clave en CI con Ashley).
- ✅ Resend en QA y producción (`no-reply@terrun-info.com`) y check `mobile` obligatorio en `development` y `main` (D-49).

### Diana — Product Owner
- ⬜ **CTZ-58** (S4, P0) Aceptación del Hito P0 con acta en `docs/sprints/S4.md`. *Necesita la app instalable (CTZ-63) con tracker y mapa.* La parte de la cuenta de Apple ya está decidida: no hay cuenta en la etapa académica (D-63) y **CTZ-20b se cerró como «No aplica»** (#79).
- ⬜ **CTZ-47** (S3) Demo interna con corredores y calibración de parámetros del motor. *Necesita la app; incluye la limpieza del ruido del GPS caminando (la prueba del 13/12 dio 6,26 km para unos 4,3 km reales).*
- ⬜ Agregar la historia de backend social que pide **#221** (P2). *#219 ya se decidió: D-79, PR #238.*
- ✅ **D-83** (formato `es-DO`) aprobada el 26/12 en el PR #263 ([reseña](https://github.com/AshFranco/Terrun/pull/263#pullrequestreview-6516894812)).
- 🔄 Textos de #206 (P-06), #241 y #243 revisados el 21/12. #241, #206 y #243 mergeadas. Diana aceptó el 23/12 «Continuar con Google» también en «Crear cuenta» (P-02, LLD v1.48). *Consulta abierta a Jorge, no bloquea: subir el botón de Google arriba del formulario; si lo recomienda, va en un PR aparte.* El aviso de ubicación depende de la política de Google: con D-53 también hace falta el aviso destacado antes del permiso.
- ✅ Diseño y textos de P-08 (alta fidelidad v3.1), notificación de texto fijo (D-88) y textos de #276, aprobados el 26/12. *El avance en la notificación pasa a P1, después del 6/1.*
- ✅ Decidido el 27/12 (D-95): push en la app (CTZ-55 y CTZ-64) y la voz de CTZ-78 pasan a P2, después del 6/1. *Falta cambiar la prioridad en `03-BACKLOG.md`. El 26/12 decidió que «Clubes» (CTZ-71) queda oculta hasta después del 6/1 y que la pestaña «Feed» pasa a «Muro»; falta registrarlo en `DECISIONES.md`.*
- ✅ Textos de la política de privacidad v1.1 (D-91): publicada con el PR #282, vigente desde el 28/12 a las 00:00 UTC.
- 👀 Textos de los **Términos v1.1** entregados el 27/12: OpenFreeMap (§9.1) y el aviso al grabar (§5.2). *Mergeados el 29/12 (PR #290, D-94), vigentes desde el 4/1; falta llevarlos a producción.*
- ✅ Criterio de CTZ-33 en `criterios-S2-S3.md` con el texto fijo de D-88 (PR #289).
- 🔄 **CTZ-80** (S7, P1) Manual de usuario y guía rápida, para el 30/12. *Primera versión en `docs/producto/` (`manual-usuario.md` y `guia-rapida.md`), escrita con el APK `qa` build 12. Faltan los pasos para grabar una carrera, que esperan P-08 (CTZ-33, #247).*
- 👀 **CTZ-73** (S7, P1) Primer reto de prueba, con `scripts/admin/challenges.sh`. *«Arranca el año: 10 km a tu ritmo» (30/12 al 20/1, 200 XP) está activo en QA; Diana lo vio en la app el 30/12. El club oficial sale del alcance del sprint (decisión de Diana del 26/12).*
- ✅ **CTZ-93** Límites de los 6 barrios (PR #171, issue #55 cerrado el 15/12). ✅ Decisiones D-63 a D-66 (PR #195): sin cuenta de Apple, preferencias en P1, el restablecimiento verifica el correo y el nombre «Terrun» se mantiene.
- ✅ CTZ-25, CTZ-26, CTZ-27, CTZ-37 y las decisiones D-46, D-47, D-52 y D-53.

### Jorge — Front, experiencia de usuario y núcleo técnico
- 🔄 **CTZ-33** (S2, P0) Tracker P-08 con pausa, auto-pausa, SQLite y segundo plano. *`expo-sqlite` y D-68 mergeados (PR #191, 21/12). Estados, pausa, auto-pausa, métricas en vivo, recuperación, boceto de P-08 y el almacenamiento de los puntos en SQLite (con versión y `stale`) en el PR #247 (borrador, 21/12); el store SQLite pasó la comprobación manual en Expo Go el 21/12. La app ya resuelve los umbrales de auto-pausa desde `/settings/public`, con el fallback por valor (`resolveAutoPauseSettings` y `useAutoPauseSettings`, 22/12). Cada carrera guarda una copia de esos umbrales, y la lógica de la tarea de GPS (lote de puntos con un reintento ante `stale`, opciones de ubicación y notificación de texto fijo) está escrita y probada en Jest (22/12). La tarea de GPS está registrada en #247 y el 26/12 grabó 11 min con la pantalla bloqueada (Galaxy A21s, Android 12). Faltan la pantalla P-08 (v3.1 y textos aprobados por Diana el 26/12, D-88), declarar `POST_NOTIFICATIONS` y pedirlo con aviso previo en P-06, y probar la recuperación tras «Forzar detención». **Es la ruta crítica del P0**: bloquea CTZ-34 2/2 (Rowlis), la voz de CTZ-78, la demo de Diana y todas las pruebas de campo.*
- ✅ **CTZ-44** (S3) P-13 detalle de zona. *Wireframe y `react-native-svg` mergeados (PR #174 y #175); v2 aprobada por Diana (D-69), mergeada el 21/12 (PR #181) y verificada desde el mapa en Samsung Galaxy A14 5G (APK `qa` build 12) por Rangelis el 29/12 (PR #294).*
- ⏸️ **CTZ-45 v2** (#246): en borrador hasta después de la entrega (D-84). La entrega va con la v1.
- 👀 **CTZ-54** (S4, P0) Estados mío/de otro en el mapa, leyenda y robos en P-13 (dibujo según D-62). *Rowlis desde el 1/1; revisa Jorge. Leyenda, historial y estados distinguibles de lejos en revisión (PR #324), sobre `development` y sin #298; suma lo de #323. Falta que Diana apruebe las capturas y verlo en un teléfono.*
- ✅ **CTZ-45** (S6, P1) P-23 rankings (`RF-27`), v1 mergeada el 21/12 (PR #240, D-81) y verificada en teléfono físico (APK `qa` build 12, PR #294) y API (`CTZ-74`, PR #293) por Rangelis el 29/12. *La fila «Rankings» de P-15 entró el 22/12 (PR #264, Rowlis).*
- ⬜ Pendientes del front: **CTZ-71** pantallas de clubes (espera CTZ-69). *A P2, después del 6/1 (D-95): la voz por kilómetro de **CTZ-78** (`RF-15`, issue #75), **CTZ-55** token push en P-06 y **CTZ-64** push en la app.*
- ✅ **CTZ-10** Sistema de diseño (D-52): tokens y componentes (PR #160) y fuente Saira (PR #190, D-67) verificados en Samsung Galaxy A14 5G en claro y oscuro por Rangelis el 26/12 (`APK-QA-build4-movil.md`).
- ✅ **CTZ-20** GPS en segundo plano en Android: cumple RNF-02 (D-61), 65 min sin errores en un Samsung Galaxy A14 5G. Informe en `docs/qa/06-GPS-SEGUNDO-PLANO.md`.

### Rowlis — Front y apoyo puntual en Backend
- 👀 **CTZ-09** (P0, D-84) MapLibre en la app: mergeada el 26/12 (PR #268, D-87 aprobada), espera la prueba en un APK. *Falta confirmar los permisos en el manifiesto del primer APK con MapLibre.*
- ✅ **CTZ-21** (P0, D-84) Mapa base en P-07: mergeada el 26/12 (PR #269) y verificada en Samsung Galaxy A14 5G (APK `qa` build 12, PR #294) con centrado, `DEF-002`, `DEF-003` y `DEF-004` cerrados. *(Mejora posterior `#297` —tarjeta de ubicación del teléfono apagada— queda para el próximo APK.)*
- 👀 **CTZ-43** (S3, P0) Capa de hexágonos en P-07: mergeada el 26/12 (PR #276, D-89); fluidez (`< 1 s`) y aviso al alejar verificados en A14 build 12 (PR #294). *Falta que Jorge confirme los patrones de en progreso, conquistada y dominada por mí.*
- 👀 **DEF-001** (CTZ-08, media) Barra de pestañas tapada por los 3 botones de Android: corregido (PR #275), **sigue abierto** hasta verificar en modo 3 botones (Galaxy A21s de Jorge; el A14 usa barra de gestos).
- ✅ **DEF-002** (CTZ-21, alta) Diálogo de precisión de Google que se repetía: corregido (PR #274) y **cerrado** tras verificación en Galaxy A14 5G con APK `qa` build 12 (29/12, PR #294).
- ✅ **DEF-003** (CTZ-21, media) Aviso con «Reintentar» sin internet: corregido (PR #278 y #280) y **cerrado** tras verificación en Galaxy A14 5G con APK `qa` build 12 (29/12, PR #294).
- ✅ **DEF-004** (CTZ-21, media) Centrado con la precisión de Google apagada: corregido (PR #278) y **cerrado** tras verificación en Galaxy A14 5G con APK `qa` build 12 (29/12, PR #294).
- ✅ **DEF-005** (CTZ-65 / CTZ-35, baja) Botón «Volver» desde actividad ajena en el Muro: corregido (PR #288) y **cerrado** tras verificación en Galaxy A14 5G con APK `qa` build 12 (29/12, PR #294).
- 👀 **DEF-006** (CTZ-74, baja) Texto «1 carreras» / «1 participantes» en Retos: corregido en PR #292, **sigue abierto** hasta verificar en el próximo APK `qa`.
- ✅ Pestañas finales (Mapa, Muro, Grabar y Perfil, con «Clubes» oculta) y textos de P-06: mergeadas el 26/12 (PR #279) y verificadas en APK `qa` build 12 (PR #294).
- ⬜ **CTZ-29** Campo de CTZ-20 en más teléfonos Android. *2 o 3 equipos más, con resultados en `docs/qa/03-PRUEBAS-CAMPO.md`. Antes la tenía Jaime (D-92). Para el 30/12.*
- ✅ **CTZ-46** (S3, P0) P-06 permisos y onboarding: mergeada el 21/12 (PR #206), aprobada por Ashley y Diana, y verificada en Samsung Galaxy A14 5G (APK `qa` build 4) por Rangelis el 26/12 (`APK-QA-build4-movil.md`). *Solo pide el permiso de primer plano después del aviso (D-53).*
- 🔄 **CTZ-34** (S2, P0) P-09 (PR #210, 17/12) y cola de subida con reintentos (`RF-16`, PR #281, 26/12) mergeados. *Falta el PR de conexión con P-08 cuando entre #247: encolar al terminar sin perder la carrera si la app se cierra, y los cuatro cambios de texto de Diana en #281. Las 2 sugerencias de la revisión de #210 entraron con el PR #237 (21/12).*
- ✅ **CTZ-69** (S5, P1, backend) Clubes: modelo (#203) y endpoints M7 (#204), con la rotación de `club.invite_code` al expulsar, el rol `admin` bloqueado en solicitudes `pending`, el escape de `%`/`_` en la búsqueda y el LLD v1.45. *Verificada en QA por Rangelis el 21/12 (6/6 casos en verde).*
- 👀 **#211** Refrescar las llaves de Google cuando cambian (PR #234, mergeado el 21/12).
- 👀 **CTZ-56** Google Sign-In en P-03 y P-02 (PR #243, D-85): flujo con cuenta existente verificado en Galaxy A14 5G con APK `qa` build 12 (29/12, PR #294: cancelar, entrada, `P-06` al reinstalar y selector al cerrar sesión). *Falta verificar cuenta nueva con usuario aleatorio neutro (`#299`, D-96, pedido en `#302`).*
- ✅ Formato `es-DO` con un decimal en km (PR #249, mergeado el 21/12) y **#241** («Recorre tu ciudad, conquista zonas y defiende tu dominio.» en `P-01`, sin «sub-celdas»), verificados en teléfono Android (APK `qa` build 4) por Rangelis el 26/12 (`APK-QA-build4-movil.md`). *D-83 aprobada por Diana el 26/12 en #263.*
- ✅ En el buzón `soporte@terrun-info.com` como miembro (21/12).
- ✅ **CTZ-65** (S5, P1) P-14 muro y P-27 bandeja de notificaciones: mergeada el 21/12 (PR #185) y verificada en teléfono físico con APK `qa` build 9 y build 12 (`#291`, `#293` y `#294`, incluyendo `DEF-005` cerrado).
- 👀 **CTZ-95** (S6, P1) Capa de API de barrios (`1/2`, PR #235) y pantalla `P-34` (`2/2`, PR #236) mergeadas el 21/12; falta la capa del mapa en `P-07` (Jorge), que es la entrada a P-34. *CTZ-42 pasó a Ashley (D-78).*
- ✅ Verificadas en teléfono Android (APK `qa` build 4, Samsung Galaxy A14 5G) por Rangelis el 26/12 (`APK-QA-build4-movil.md`): **CTZ-22** navegación y sesión (PR #167), **CTZ-23** P-01 a P-04 (PR #168), **CTZ-24** P-17 perfil y foto R2 (PR #170), **CTZ-36** P-15 (PR #172), **CTZ-15** recuperar contraseña con correo real (PR #179 y #209, D-65), **CTZ-23b** P-05 (PR #180), **CTZ-72** P-24/P-25/P-26 (PR #196, #197 y #198) y **CTZ-78** (parte de preferencias: `PUT /me/preferences` y `P-30`, PR #199 y #200; la voz en carrera `RF-15` pasa a P2, D-95). 👀 Espera verificación con APK build 6: **CTZ-52** `POST /auth/google` (PR #205, junto con `CTZ-56`).
- 👀 **Rediseño y modo claro** (D-109; incluye **CTZ-107** y **CTZ-108**): todas sus pantallas y el mapa, en oscuro y en claro, en la rama `feat/redesign-app`. *Trae #298, #309, #318, #296 y #324. Diana lo confirmó el 2/1: el 3/1 por la noche para entrar en el APK del 4/1, el 5/1 por la noche como límite final y siempre después de la liberación del 2/1. Falta que Jorge revise las capturas y el código, probarlo en un teléfono y conservar la tarjeta de CTZ-34 en el historial (Ashley hace esa unión).*
- 👀 **CTZ-35** P-10, P-11 y P-12 (PR #178): P-10, P-12 y los parciales de P-11 verificados en el build 4. *El mapa del recorrido en P-11 y P-09 está en revisión (Ashley, 31/12); falta verlo con una carrera real en un teléfono. Diana la mantiene abierta (26/12).*
- 👀 **CTZ-57** Nivel y XP en P-15 y P-09 (PR #184): P-15 verificada en el build 4. *Falta verificar P-09 (`docs/03-BACKLOG.md` línea 105); Diana la mantiene abierta (28/12).*
- ✅ **CTZ-17** y **CTZ-19** verificadas en QA por Rangelis el 21/12 (PR #147 y #146). ✅ CTZ-08 esqueleto de la app.

### Rangelis — QA
- 🔄 **CTZ-28** Casos de M1/M2, colección de API y verificación móvil en QA (`docs/qa/coleccion-api/`, `M1-M2-y-verificacion-qa.md`, `APK-QA-build4-movil.md`, `APK-QA-build12-movil.md` y `M12-M13-administracion.md`): verificados **81/81** API QA (21/12, PR #257) + **3/3** solo lectura Prod (`CTZ-53`); **10/10 bloques** en APK `qa` build 4 (26/12, PR #271, 12 ítems a ✅); **28/28 casos** de moderación y administración (29/12, PR #295); y **8/8 bloques** en APK `qa` build 12 (29/12, PR #294, cerrando `DEF-002` a `DEF-005` y verificando `CTZ-21`, `CTZ-44`, `CTZ-45`, `CTZ-65` y `#279`). *Pendiente para cerrar: usuario aleatorio con Google (`#299`/`#302`), `DEF-006` (`#292`), mejoras `#297`/`#300` en próximo APK y pantallas sin botón (`P-09`/`P-34`).*
- 👀 **CTZ-38** (S2) Pruebas de API de actividades y privacidad ejecutadas en QA (18/18 en verde, 0 defectos: `docs/qa/04-CASOS/M3-actividades.md` y `docs/qa/coleccion-api/M3-actividades/`, PR #258 mergeado). 🔄 **CTZ-48** (S3) casos MT del motor a mano (`docs/qa/04-CASOS/VERIFICACION-MT.md`: los 20 casos del MVP auditados; falta solo el repaso de 15 min con Ashley y corregir el decimal de `MT-01.md`).
- 🔄 **CTZ-12** Plan de pruebas de campo e inventario de teléfonos, con 2 rutas medidas (1 km y 5 km) para **#220** (RNF-01). *Antes la tenía Jaime (D-92). Borrador local con 4 Android reales y checklist listo; faltan las 2 rutas medidas.*
- ⬜ **CTZ-59** (S4, P0) Regresión completa del P0 cuando haya instalador con tracker. ✅ **CTZ-11** Plan de pruebas v1.1 (`docs/qa/01-PLAN-PRUEBAS.md`, PR #256 y #272), aprobado por Ashley y Diana el 26/12.
- ✅ Prueba de 1 hora de CTZ-20 (13/12), que cerró la historia.
- ✅ **CTZ-74** (S7, P1, con Jaime) Pruebas integrales de Muro, Clubes, Barrios, Logros, Retos y Rankings (`docs/qa/04-CASOS/CTZ-74-pruebas-integrales-P1.md`): consolidado de **23/23 casos ejecutados — 22 ✅ y 1 parcial móvil (`C74-RNK-02`), 0 fallidos**, con `C74-RET-04` completado en QA el 30/12 (reto terminado `422` y reto `CTZ-73` activo) y limpieza confirmada por Jaime (`#301`) y Rangelis (`#293`). *`DEF-005` ya cerrado; `DEF-006` corregido en `#292`, por verificar en el próximo APK.*

### Jaime — QA
- ⬜ **CTZ-39**, **CTZ-49**, **CTZ-82** y **CTZ-60** Pruebas de campo de precisión, conquista, antitrampas y robo entre 2 usuarios. *Dependen del tracker (CTZ-33) y del instalador (CTZ-63). **CTZ-68** (voz y push en campo) pasa a P2 con lo que prueba (D-95).*
- ✅ **CTZ-74** (S7, P1, con Rangelis) Parte móvil ejecutada en el build 9 (Redmi Note 11 Pro, PR #291) y datos de prueba limpiados en QA (PR #301); completada con la parte de API de Rangelis (PR #293).

## Bloqueos abiertos

| Desde | Bloqueo | Afecta a | Responsable de resolverlo |
|---|---|---|---|
| 20/11 | Sin tracker (CTZ-33 #247); la cola de subida ya está mergeada (#281) y falta conectarla. El 26/12 la tarea de GPS grabó 11 min con la pantalla bloqueada (Galaxy A21s, Android 12); P-08 completa, el miércoles 30 | Demo de Diana (CTZ-47), aceptación del P0 (CTZ-58), pruebas de campo de Jaime | Jorge, luego Rowlis |
| 03/12 | Capa de hexágonos (CTZ-43) verificada en fluidez (`< 1 s`) en build 12 (#294); falta confirmar patrones de estados propios en teléfono | CTZ-54, CTZ-95, CTZ-49 | Jorge |
| 30/11 | El APK `qa` build 12 trae el mapa con hexágonos y `DEF-002` a `DEF-005` cerrados, pero no el tracker (CTZ-63) ni `DEF-006`/`#297`/`#300` | CTZ-58, CTZ-59, CTZ-60 | Ashley: compilar otro al mergear P-08 |

Resueltos: llaves de Google (#211, 21/12), GPS en segundo plano (CTZ-20, 14/12), navegación y sesión (CTZ-22, 02/12), límites de barrios (CTZ-93, 02/12) y verificación móvil del build 12 + administración QA (#294 y #295, 29/12).

## Avance del sprint S7

Compromiso completo, decisiones pendientes y riesgos en `docs/sprints/S7.md`. El S6 cerró por fecha (`docs/sprints/S6.md`); lo no terminado pasó al S7.

| Persona | P0 que arrastra | Del S7 |
|---|---|---|
| Ashley | CTZ-63, CTZ-48 (repaso con Rangelis) | — |
| Jorge | CTZ-33, CTZ-54, CTZ-44 (espera QA) | CTZ-95 (mapa), CTZ-45 (espera QA) |
| Rowlis | CTZ-34 (conexión con P-08), CTZ-29, CTZ-21 y CTZ-43 (esperan QA) | — |
| Diana | CTZ-58 | CTZ-73, CTZ-80 |
| Rangelis | CTZ-28, CTZ-12 (#220), CTZ-48, CTZ-59 | CTZ-74 |
| Jaime | Las pruebas de campo que esperan el tracker | CTZ-74 |

## Sprint S8 (31 de diciembre al 6 de enero)

Compromiso, fechas y riesgos en `docs/sprints/S8.md`. Primero va lo que queda del P0: integrar el tracker (#313 y #247), conectar la subida, CTZ-54, las pruebas de campo, la regresión y la aceptación. Ashley toma CTZ-34 y CTZ-29 por relevo de Rowlis (30/12).
