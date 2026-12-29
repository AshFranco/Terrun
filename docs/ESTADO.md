# Estado actual del proyecto

> **Sprint en curso: S6 — Barrios, logros, retos y rankings, y cierre del P0** · del sábado 19 al miércoles 23 de diciembre de 2026 (compromiso en `docs/sprints/S6.md`)
> **Weekly:** miércoles 23 de diciembre (revisión de S5 y S6 y retrospectiva) · **Siguiente sprint:** S7 — Validación integral de P1 y preparación de pilotos, del 26 al 30 de diciembre
> **Próximo hito de control:** Hito P0 completo (producción + instalador + aceptación de la Product Owner), **vencido el viernes 11 de diciembre**: producción liberada el 14/12 (D-60); faltan el tracker y la cola de subida (CTZ-33, CTZ-34 2/2), el mapa de zonas (CTZ-21, CTZ-43, CTZ-54), el instalador (CTZ-63) y la aceptación de Diana (CTZ-58) · **Congelamiento de código:** miércoles 6 de enero de 2027
> **Última actualización:** 26/12/2026 — Rangelis (verificación móvil APK `qa` build 4)

Tablero: [Terrun — Backlog y Sprints](https://github.com/users/AshFranco/projects/4) · columnas Pendiente / En curso / En revisión / Hecha.

Leyenda: ⬜ pendiente · 🔄 en curso · 👀 en revisión o mergeado esperando la verificación de QA · ✅ hecha (mergeada y verificada por alguien distinto del autor) · ⛔ bloqueada (motivo) · ➡️ viene de un sprint anterior

Detalle y criterios de cada historia: `docs/03-BACKLOG.md` y `docs/producto/criterios-S2-S3.md`. Compromiso y cierre de cada sprint: `docs/sprints/`. QA: https://terrun-api-qa.onrender.com (`/health`, `/swagger`; la primera llamada tarda ~1 min en despertar). Producción: https://terrun-api-prod.onrender.com (sin Swagger).

## Situación en una línea

**El backend del MVP está terminado y en producción desde el 14/12** (D-60), y se le sumaron en S5 la moderación mínima (CTZ-77a), Google en el backend (CTZ-52) y las preferencias (CTZ-78). **La app ya tiene cuenta, perfil, historial, logros, retos, preferencias, muro, notificaciones, Google Sign-In, rankings v1 y el resumen P-09, pero todavía no registra carreras ni muestra el mapa**: la ruta crítica del P0 sigue siendo el tracker con SQLite (CTZ-33, borrador #247), la cola de subida (CTZ-34 2/2) y el mapa de zonas (CTZ-21 con Rowlis por D-84, CTZ-43, CTZ-54). **QA ya verificó el backend integrado (21/12) y 12 historias/ítems móviles y de correo en el APK `qa` build 4 en teléfono Android real (26/12), con 0 defectos encontrados en el build 4**; quedan el build 6 (`CTZ-65`, `CTZ-56` y `CTZ-45` el 28/12), las pantallas sin entrada en UI (`P-09`/`P-13`/`P-34`), los caminos `admin` con Ashley y las piezas que esperan al tracker y al mapa.

## Tareas por persona

Cada lista está en el orden en que conviene hacerla: primero lo que bloquea a otros.

### Ashley — Scrum Master + Backend
- 🔄 **CTZ-63** (S4, P0, con Jorge) Perfiles EAS `qa` y `prod` (APK interno contra la API de cada ambiente, D-71) e instalador para los teléfonos de prueba; procedimiento en `docs/06-PRODUCCION.md` §5. *La parte de Jorge (ícono, splash, marca D-58) está mergeada (PR #182). Primer APK `qa` compilado el 18/12 (build 2, desde la rama de PR #216). Rowlis instaló el build 5 en su teléfono el 23/12 y Rangelis (QA) instaló y verificó el build 4 en Samsung Galaxy A14 5G (Android 14) el 26/12; el más reciente es el build 6 (23/12). Faltan la ronda en build 6, la instalación de Diana y el perfil `prod` tras el Hito P0. **Bloquea la aceptación del P0 (CTZ-58) y las pruebas de campo de Jaime.***
- ✅ **CTZ-94** (S6, P1) Barrios en el backend (D-72, LLD v1.37): los 6 barrios por migración, zona asignada a su barrio, rey o reina (MT-19 y MT-20), `/neighborhoods?bbox=`, `/neighborhoods/{id}`, `/me/neighborhoods`, corona en el muro y avisos. *Verificada en QA por Rangelis el 21/12 (`docs/qa/04-CASOS/M1-M2-y-verificacion-qa.md`, humo S6 13/13).*
- ✅ **Alcance `club` en `/leaderboards`** (CTZ-42 con CTZ-69, LLD v1.46): `scope=club` en vivo y en el historial, solo miembros activos y todas las métricas. Lo usa P-21 (CTZ-71, Jorge). *Mergeada (PR #253) y verificada en QA por Rangelis el 21/12.*
- ⬜ **Google Play Console** (D-80 en la weekly del 23): cuenta personal con la identidad y el teléfono verificados, y el equipo invitado (21/12). La app no se crea hasta D-80. Lo que pide la tienda (prueba cerrada de 12 personas durante 14 días, URL para borrar la cuenta, aviso de ubicación y declaración del servicio en primer plano con video, AAB) está en la bitácora del 21/12.
- 🔄 **Activar Google Sign-In:** el 21/12 quedaron el proyecto **Terrun** en Google Cloud (cuenta `terrun@`, consentimiento externo **en modo de prueba**), los clientes web y Android (`com.terrun.app` con la SHA-1 del keystore de EAS) y `Google__ClientIds` en Render QA. El 23/12 Rowlis inició sesión con Google en su teléfono con el build 5 `qa` (Client ID web ya en el perfil `qa` de EAS). Falta: confirmar que todo el equipo está como usuario de prueba, configurar producción (`Google__ClientIds` en Render y `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` en el perfil `prod` de EAS), publicar la app de Google antes de CTZ-47 o D-80 (sin logotipo, para no pedir verificación) y un cliente Android con la SHA-1 de Play si se publica en la tienda.
- ⬜ Probar con Diana si se puede responder como `soporte@` y `privacidad@` (`06-PRODUCCION.md` §6).
- ✅ **`/neighborhoods` sin `bbox`** (LLD v1.44, PR #239): devuelve todos los barrios para el selector de P-23 (CTZ-45). *Verificada en QA por Rangelis el 21/12 (6 barrios ordenados en 236 ms).*
- ✅ **CTZ-42** (S6, P1) Rankings individuales y por barrio (D-78, LLD v1.43) + alcance `club` (PR #253): `/leaderboards`, `/leaderboards/history` y `LeaderboardSnapshotJob`. *Verificada en QA por Rangelis el 21/12 (alcances `global`, `neighborhood`, `club` y validación `400` de semana abierta).*
- 👀 **Retos y logros desde la administración** (P1 del LLD, D-77): `/admin/challenges`, `/admin/achievements` y `scripts/admin/challenges.sh`; destraba CTZ-73 (Diana). *Mergeada (PR #231), espera QA.*
- 👀 **Parámetros desde la administración** (P0 del LLD, D-76): `GET /admin/settings`, `PUT /admin/settings/{key}` y `scripts/admin/settings.sh`. *Mergeada (PR #230), espera QA.*
- 👀 **#217** (P1) Importar o corregir límites de barrios (D-75, LLD v1.40): `POST /admin/neighborhoods/import` y `scripts/admin/import-neighborhoods.sh`, con reasignación de zonas y coronas. *Mergeada (PR #229), espera QA: importar en QA el GeoJSON de CTZ-94 (debe dar 6 `unchanged`).*
- 👀 **#219** (P1) Borrar una cuenta a pedido en producción (la Política de Privacidad promete atender en 10 días hábiles y borrar los datos en 24 h; D-73, LLD v1.39): `POST /admin/account-deletions`, `AccountDeletionJob` y `scripts/admin/delete-account.sh` (`06-PRODUCCION.md` §6). *Mergeada (PR #223) y probada en QA por Ashley el 18/12 con el script: bloqueo inmediato (token, renovación e inicio de sesión en 401) y purga por el trabajo horario (cuenta anonimizada, consentimientos y auditoría conservados). Cuenta `admin` de producción creada (`@terrunadmin`); el endpoint llega a producción con la próxima liberación a `main`. Los buzones `privacidad@` y `soporte@` ya existen como Grupos de Google (18/12). Falta que Diana diga quién responde los pedidos de privacidad y si `DELETE /me` sube a P1.* **#220** Distancia oficial contra rutas medidas (RNF-01), con Jaime.
- 👀 **Dependabot de la app** (D-74): `minimatch` corregido (PR #227, mergeado); las otras 30 alertas (todas transitivas del SDK 54 de Expo) se aceptan hasta subir de SDK después de la entrega.
- 👀 **CTZ-77a** (S6, P1, D-70) Moderación mínima de actividades en revisión (issue #142): endpoints, auditoría, script `scripts/moderation/reviews.sh` y LLD v1.34. *Mergeada (PR #207), esperando la verificación de QA.*
- ✅ **CTZ-53** (S4, P0) Producción (D-51): `terrun-api-prod` sobre Neon `terrun-prod`, R2 `terrun-photos` y Resend. **Primera liberación a `main` hecha el 14/12** (PR #189, D-60, respaldo de Neon `pre-release-20261214`). *Verificada en solo lectura por Rangelis el 21/12 (`/health` 200, `/legal/current` 200, `/swagger` 404).*
- 👀 **CTZ-40** (S3) Motor de territorio (PR #149): verificado en QA por Rangelis (`MT-06`..`MT-09`, `MT-13`); falta solo repaso breve de cierre de CTZ-48 con Ashley. ✅ **CTZ-41** endpoints de zonas (PR #150), verificada en QA el 21/12 (`/zones?bbox=` en 393 ms, `422 BBOX_TOO_LARGE`, `/zones/{h3}`, `/me/territory`, `/me/conquests`).
- ✅ Verificadas en QA por Rangelis el 21/12 (`M1-M2-y-verificacion-qa.md`): **CTZ-50** dominio de 30 días y robos (MT-10 y MT-11 en vivo), **CTZ-51** XP y niveles (`+50` conquista, `+40` robo, reversión MT-13), **CTZ-61** muro con recorte de 200 m y perfil privado oculto, **CTZ-70** 20 logros con desbloqueo automático y 3 retos activos con progreso D-47. 👀 **CTZ-62** notificaciones (bandeja, dispositivos y alerta `zone_stolen` verificadas en QA; push físico queda para `CTZ-68`).
- ✅ Verificadas en QA por Rangelis: **CTZ-13**, **CTZ-14** (API y revocación de familia el 21/12 + código real de `no-reply@terrun-info.com` en `P-04` el 26/12), **CTZ-16**, **CTZ-106**, **CTZ-19** (con Rowlis; 66/66 rutas en `schema.d.ts`), **CTZ-30**, **CTZ-31a** (MT-02/03/04/14 en vivo), **CTZ-31b** (MT-05/15/21 en vivo), **CTZ-32** y **CTZ-105** (flujo completo R2 en API el 21/12 y desde móvil el 26/12). 👀 Espera verificación parcial: **CTZ-104** (cola inmediata y `401` sin `X-Jobs-Key` verificados; corrida con clave en CI con Ashley).
- ✅ Resend en QA y producción (`no-reply@terrun-info.com`) y check `mobile` obligatorio en `development` y `main` (D-49).

### Diana — Product Owner
- ⬜ **CTZ-58** (S4, P0) Aceptación del Hito P0 con acta en `docs/sprints/S4.md`. *Necesita la app instalable (CTZ-63) con tracker y mapa.* La parte de la cuenta de Apple ya está decidida: no hay cuenta en la etapa académica (D-63) y **CTZ-20b se cerró como «No aplica»** (#79).
- ⬜ **CTZ-47** (S3) Demo interna con corredores y calibración de parámetros del motor. *Necesita la app; incluye la limpieza del ruido del GPS caminando (la prueba del 13/12 dio 6,26 km para unos 4,3 km reales).*
- ⬜ Agregar la historia de backend social que pide **#221** (P2). *#219 ya se decidió: D-79, PR #238.*
- 👀 D-83 registrada en el PR #263 y aprobada por Diana el 26/12 ([reseña](https://github.com/AshFranco/Terrun/pull/263#pullrequestreview-6516894812)). Orden del front confirmado el 21/12: P-23 v1 → CTZ-33 → mapa.
- 🔄 Textos de #206 (P-06), #241 y #243 revisados el 21/12. #241, #206 y #243 mergeadas. Diana aceptó el 23/12 «Continuar con Google» también en «Crear cuenta» (P-02, LLD v1.48). *Consulta abierta a Jorge, no bloquea: subir el botón de Google arriba del formulario; si lo recomienda, va en un PR aparte.* El aviso de ubicación depende de la política de Google: con D-53 también hace falta el aviso destacado antes del permiso.
- ✅ **CTZ-93** Límites de los 6 barrios (PR #171, issue #55 cerrado el 15/12). ✅ Decisiones D-63 a D-66 (PR #195): sin cuenta de Apple, preferencias en P1, el restablecimiento verifica el correo y el nombre «Terrun» se mantiene.
- ✅ CTZ-25, CTZ-26, CTZ-27, CTZ-37 y las decisiones D-46, D-47, D-52 y D-53.

### Jorge — Front, experiencia de usuario y núcleo técnico
- 🔄 **CTZ-33** (S2, P0) Tracker P-08 con pausa, auto-pausa, SQLite y segundo plano. *`expo-sqlite` y D-68 mergeados (PR #191, 21/12). Estados, pausa, auto-pausa, métricas en vivo, recuperación, boceto de P-08 y el almacenamiento de los puntos en SQLite (con versión y `stale`) en el PR #247 (borrador, 21/12); el store SQLite pasó la comprobación manual en Expo Go el 21/12. La app ya resuelve los umbrales de auto-pausa desde `/settings/public`, con el fallback por valor (`resolveAutoPauseSettings` y `useAutoPauseSettings`, 22/12). Cada carrera guarda una copia de esos umbrales, y la lógica de la tarea de GPS (lote de puntos con un reintento ante `stale`, opciones de ubicación y notificación de texto fijo) está escrita y probada en Jest (22/12). Faltan registrar la tarea en `mobile/index.ts` (PR propio, archivo compartido), probarla en un APK y la pantalla P-08 completa (alta fidelidad y textos de la notificación aprobados por Diana el 26/12, D-88). **Es la ruta crítica del P0**: bloquea CTZ-34 2/2 (Rowlis), la voz de CTZ-78, la demo de Diana y todas las pruebas de campo.*
- ⬜ **CTZ-43** (S3) Capa de hexágonos en P-07 (`/zones?bbox=` listo), después del tracker. *Espera el mapa base de Rowlis (CTZ-21, D-84).*
- 👀 **CTZ-44** (S3) P-13 detalle de zona. *Wireframe y `react-native-svg` mergeados (PR #174 y #175); la pantalla se mergeó el 21/12 (PR #181), esperando QA; Diana aprobó la v2 el 21/12 (decisión de diseño D-69).*
- 👀 D-83 registrada en el PR #263 y aprobada por Diana el 26/12 ([reseña](https://github.com/AshFranco/Terrun/pull/263#pullrequestreview-6516894812)).
- ⏸️ **CTZ-45 v2** (#246): en borrador hasta después de la entrega (D-84). La entrega va con la v1.
- ⬜ **CTZ-54** (S4, P0) Estados mío/de otro en el mapa y robos en P-13 (dibujo según D-62).
- 👀 **CTZ-45** (S6, P1) P-23 rankings (`RF-27`), v1 mergeada el 21/12 (PR #240), esperando QA el 28/12. D-81 aprobada por Diana el 21/12. *Pantalla, API de rankings y lista de barrios (`/neighborhoods` sin bbox), con los 5 cambios de la revisión de Diana. La fila «Rankings» de P-15 (la entrada a la pantalla) entró el 22/12 (PR #264, Rowlis).*
- ⬜ Pendientes del front: enchufar el mapa de la ruta en P-11 (hueco `activity-route-map-slot` de CTZ-35), la voz por kilómetro de **CTZ-78** (`RF-15`, issue #75), **CTZ-55** token push en P-06, **CTZ-64** push en la app y **CTZ-71** pantallas de clubes (espera CTZ-69).
- ✅ **CTZ-10** Sistema de diseño (D-52): tokens y componentes (PR #160) y fuente Saira (PR #190, D-67) verificados en Samsung Galaxy A14 5G en claro y oscuro por Rangelis el 26/12 (`APK-QA-build4-movil.md`).
- ✅ **CTZ-20** GPS en segundo plano en Android: cumple RNF-02 (D-61), 65 min sin errores en un Samsung Galaxy A14 5G. Informe en `docs/qa/06-GPS-SEGUNDO-PLANO.md`.

### Rowlis — Front y apoyo puntual en Backend
- 👀 **CTZ-09** y **CTZ-21** (P0, D-84) MapLibre y mapa base en P-07: mergeadas el 26/12 (PR #268, D-87 aprobada, y PR #269). *Falta probarlas en un APK `qa` con MapLibre. Destraban CTZ-43 y CTZ-95.*
- ✅ **CTZ-46** (S3, P0) P-06 permisos y onboarding: mergeada el 21/12 (PR #206), aprobada por Ashley y Diana, y verificada en Samsung Galaxy A14 5G (APK `qa` build 4) por Rangelis el 26/12 (`APK-QA-build4-movil.md`). *Solo pide el permiso de primer plano después del aviso (D-53).*
- 🔄 **CTZ-34** (S2, P0) P-09 mergeado (PR #210, 17/12). *Falta el PR 2/2: cola de subida con reintentos (`RF-16`) sobre CTZ-33. Las 2 sugerencias de la revisión de #210 entraron con el PR #237 (21/12).*
- ✅ **CTZ-69** (S5, P1, backend) Clubes: modelo (#203) y endpoints M7 (#204), con la rotación de `club.invite_code` al expulsar, el rol `admin` bloqueado en solicitudes `pending`, el escape de `%`/`_` en la búsqueda y el LLD v1.45. *Verificada en QA por Rangelis el 21/12 (6/6 casos en verde).*
- 👀 **#211** Refrescar las llaves de Google cuando cambian (PR #234, mergeado el 21/12).
- 👀 **CTZ-56** Google Sign-In en P-03: mergeada el 23/12 (PR #243) con `@react-native-google-signin/google-signin` (D-85, reemplaza D-82), en el APK `qa` build 6. *Selector de cuentas en cada inicio, sin repetir P-06 si la ubicación ya está concedida, y botón también en P-02 (aceptado por Diana el 23/12). Falta que Rowlis deje en #243 el detalle de lo probado en el teléfono con el build 6 y la verificación de QA.*
- ✅ Formato `es-DO` con un decimal en km (PR #249, mergeado el 21/12) y **#241** («Recorre tu ciudad, conquista zonas y defiende tu dominio.» en `P-01`, sin «sub-celdas»), verificados en teléfono Android (APK `qa` build 4) por Rangelis el 26/12 (`APK-QA-build4-movil.md`). *D-83 aprobada por Diana el 26/12 en #263.*
- ✅ En el buzón `soporte@terrun-info.com` como miembro (21/12).
- 👀 **CTZ-65** (S5, P1) P-14 muro y P-27 bandeja de notificaciones: mergeada el 21/12 (PR #185), esperando QA. *En el APK `qa` desde el build 5; el build 4 no la trae.*
- 👀 **CTZ-95** (S6, P1) Capa de API de barrios (`1/2`, PR #235) y pantalla `P-34` (`2/2`, PR #236) mergeadas el 21/12; falta la capa del mapa en `P-07` (Jorge), que es la entrada a P-34. *CTZ-42 pasó a Ashley (D-78).*
- ✅ Verificadas en teléfono Android (APK `qa` build 4, Samsung Galaxy A14 5G) por Rangelis el 26/12 (`APK-QA-build4-movil.md`): **CTZ-22** navegación y sesión (PR #167), **CTZ-23** P-01 a P-04 (PR #168), **CTZ-24** P-17 perfil y foto R2 (PR #170), **CTZ-36** P-15 (PR #172), **CTZ-15** recuperar contraseña con correo real (PR #179 y #209, D-65), **CTZ-23b** P-05 (PR #180), **CTZ-72** P-24/P-25/P-26 (PR #196, #197 y #198) y **CTZ-78** (parte de preferencias: `PUT /me/preferences` y `P-30`, PR #199 y #200; la voz en carrera `RF-15` sigue pendiente de `CTZ-33` con Jorge). 👀 Espera verificación con APK build 6: **CTZ-52** `POST /auth/google` (PR #205, junto con `CTZ-56`).
- 👀 **CTZ-35** P-10, P-11 y P-12 (PR #178): P-10, P-12 y los parciales de P-11 verificados en el build 4. *Falta el mapa del recorrido en P-11 (Jorge, `docs/producto/criterios-S2-S3.md` línea 146); Diana la mantiene abierta (26/12).*
- 👀 **CTZ-57** Nivel y XP en P-15 y P-09 (PR #184): P-15 verificada en el build 4. *Falta verificar P-09 (`docs/03-BACKLOG.md` línea 105); Diana la mantiene abierta (28/12).*
- ✅ **CTZ-17** y **CTZ-19** verificadas en QA por Rangelis el 21/12 (PR #147 y #146). ✅ CTZ-08 esqueleto de la app.

### Rangelis — QA
- 🔄 **CTZ-28** Casos de M1/M2, colección de API y verificación móvil en QA (`docs/qa/coleccion-api/`, `M1-M2-y-verificacion-qa.md` y `APK-QA-build4-movil.md`): el 21/12 se verificaron **81/81** pruebas de API en QA (**20 ítems de backend ✅**, PR #257) + **3/3** solo lectura en Prod (`CTZ-53`); el 26/12 se verificaron **10/10 bloques** en el APK `qa` build 4 (Samsung Galaxy A14 5G, Android 14), **0 defectos en el build 4**, pasando **12 historias/ítems móviles y de correo a ✅** (`CTZ-10`, `14`, `15`, `22`, `23`, `23b`, `24`, `36`, `46`, `72`, `#241`, `#249` + `P-30` de `CTZ-78`; `CTZ-35` y `CTZ-57` siguen en `👀` por el mapa de `P-11` y por `P-09`). *Pendiente para cerrar: ronda en APK `qa` build 6 (`CTZ-65`, `CTZ-56`/`52`, `CTZ-45` el 28/12), pantallas sin botón (`P-09`/`P-13`/`P-34`) y caminos felices `admin` con Ashley.*
- 👀 **CTZ-38** (S2) Pruebas de API de actividades y privacidad ejecutadas en QA (18/18 en verde, 0 defectos: `docs/qa/04-CASOS/M3-actividades.md` y `docs/qa/coleccion-api/M3-actividades/`, PR #258 mergeado). 🔄 **CTZ-48** (S3) casos MT del motor a mano (`docs/qa/04-CASOS/VERIFICACION-MT.md`, rama `docs/CTZ-48-engine-mt-verification`: los 20 casos del MVP auditados por recálculo, cruce con `xUnit` y ejecución en QA de `MT-04` a `MT-09`, `MT-13`, `MT-15` y `MT-21`; falta repaso breve de cierre con Ashley).
- ⬜ **CTZ-59** (S4, P0) Regresión completa del P0 cuando haya instalador. 👀 **CTZ-11** Plan de pruebas v1.1 (`docs/qa/01-PLAN-PRUEBAS.md`, ajustes de revisión de Ashley y Diana en #256 + eliminación de contraseñas fijas en Bruno listos en rama `docs/CTZ-11-plan-review-fixes` para visto bueno final y paso a ✅).
- ✅ Prueba de 1 hora de CTZ-20 (13/12), que cerró la historia.

### Jaime — QA
- ⬜ **CTZ-12** Plan de pruebas de campo e inventario de teléfonos, con 2 o 3 rutas medidas para **#220** (RNF-01: la distancia oficial caminando salió inflada en la prueba del 13/12).
- ⬜ **CTZ-29** Campo de CTZ-20 en más teléfonos Android.
- ⬜ **CTZ-39**, **CTZ-49**, **CTZ-82**, **CTZ-60** y **CTZ-68** Pruebas de campo de precisión, conquista, antitrampas, robo entre 2 usuarios y voz/push. *Dependen del tracker (CTZ-33) y del instalador (CTZ-63).*

## Bloqueos abiertos

| Desde | Bloqueo | Afecta a | Responsable de resolverlo |
|---|---|---|---|
| 20/11 | Sin tracker ni cola de subida (CTZ-33 #247, CTZ-34 2/2). Fechas de Jorge (24/12): APK el viernes 25, primera carrera real el sábado 26 (margen, el 27) y P-08 completa el miércoles 30 | CTZ-78 voz, demo de Diana (CTZ-47), aceptación del P0 (CTZ-58), todas las pruebas de campo de Jaime | Jorge, luego Rowlis |
| 03/12 | Sin mapa de zonas (CTZ-21, CTZ-43) | CTZ-54, CTZ-95, CTZ-49 | Rowlis (mapa base), luego Jorge |
| 30/11 | Sin instalador EAS (perfiles `qa` y `prod` de CTZ-63) | CTZ-58, CTZ-59, CTZ-60, CTZ-68 | Ashley |
| 20/11 | Verificación pendiente de QA en el build 6 y caminos `admin` (backend + build 4 ya verificados el 21/12 y 26/12) | Cierre de `CTZ-65`, `CTZ-56`, `CTZ-45` (28/12), `P-13`/`P-34` y administración | Rangelis (con Ashley en `admin`) |

Resueltos: llaves de Google (#211, 21/12), GPS en segundo plano (CTZ-20, 14/12), navegación y sesión (CTZ-22, 02/12) y límites de barrios (CTZ-93, 02/12).

## Avance del sprint S6

Compromiso completo en `docs/sprints/S6.md`. El S5 cerró por fecha con 3 de 9 historias (`docs/sprints/S5.md`); lo no terminado pasó al S6.

| Persona | P0 que arrastra | Del S6 | Hechas o mergeadas al 21/12 |
|---|---|---|---|
| Ashley | CTZ-63 (falta instalar el APK) | CTZ-94, CTZ-70, CTZ-77a, CTZ-42 (D-78) | 7 mergeadas (CTZ-94, CTZ-70, CTZ-77a, CTZ-42, #217, parámetros, retos y logros), esperan QA |
| Jorge | CTZ-33, CTZ-21, CTZ-43, CTZ-44, CTZ-54 | CTZ-95 (mapa), CTZ-45 | 0 |
| Rowlis | CTZ-34 2/2, CTZ-46 | CTZ-72, CTZ-95 (pantalla) | CTZ-72, CTZ-69, CTZ-95 (1/2 y 2/2) y #211 mergeadas, esperan QA |
| Diana | CTZ-58 | — | 0 |
| Rangelis | CTZ-28, CTZ-59 | — | 0 |
| Jaime | CTZ-12 (#220) | — | 0 |

## Próximo sprint (S7 — 26 al 30 de diciembre)

Validación integral de P1 sin alcance nuevo antes del congelamiento del 6 de enero (`docs/03-BACKLOG.md`). Si el P0 no cierra en el S6, el S7 empieza por él.
