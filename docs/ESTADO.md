# Estado actual del proyecto

> **Sprint en curso: S6 — Barrios, logros, retos y rankings, y cierre del P0** · del sábado 19 al miércoles 23 de diciembre de 2026 (compromiso en `docs/sprints/S6.md`)
> **Weekly:** miércoles 23 de diciembre (revisión de S5 y S6 y retrospectiva) · **Siguiente sprint:** S7 — Validación integral de P1 y preparación de pilotos, del 26 al 30 de diciembre
> **Próximo hito de control:** Hito P0 completo (producción + instalador + aceptación de la Product Owner), **vencido el viernes 11 de diciembre**: producción liberada el 14/12 (D-60); faltan el tracker y la cola de subida (CTZ-33, CTZ-34 2/2), los permisos (CTZ-46), el mapa de zonas (CTZ-21, CTZ-43, CTZ-54), el instalador (CTZ-63) y la aceptación de Diana (CTZ-58) · **Congelamiento de código:** miércoles 6 de enero de 2027
> **Última actualización:** 19/12/2026 — Ashley

Tablero: [Terrun — Backlog y Sprints](https://github.com/users/AshFranco/projects/4) · columnas Pendiente / En curso / En revisión / Hecha.

Leyenda: ⬜ pendiente · 🔄 en curso · 👀 en revisión o mergeado esperando la verificación de QA · ✅ hecha (mergeada y verificada por alguien distinto del autor) · ⛔ bloqueada (motivo) · ➡️ viene de un sprint anterior

Detalle y criterios de cada historia: `docs/03-BACKLOG.md` y `docs/producto/criterios-S2-S3.md`. Compromiso y cierre de cada sprint: `docs/sprints/`. QA: https://terrun-api-qa.onrender.com (`/health`, `/swagger`; la primera llamada tarda ~1 min en despertar). Producción: https://terrun-api-prod.onrender.com (sin Swagger).

## Situación en una línea

**El backend del MVP está terminado y en producción desde el 14/12** (D-60), y se le sumaron en S5 la moderación mínima (CTZ-77a), Google en el backend (CTZ-52) y las preferencias (CTZ-78). **La app ya tiene cuenta, perfil, historial, logros, retos, preferencias y el resumen P-09, pero todavía no registra carreras ni muestra el mapa**: la ruta crítica del P0 sigue siendo el tracker con SQLite (CTZ-33, #191), la cola de subida (CTZ-34 2/2), los permisos (CTZ-46, #206) y el mapa de zonas (CTZ-21, CTZ-43, CTZ-44). **QA no ha verificado ninguna historia mergeada** salvo la prueba de GPS de CTZ-20. El S5 cerró el 18/12 por fecha, sin weekly (3 de 9); **el S6 pone primero el P0 vencido** y la revisión de S5 y S6 se hace el miércoles 23.

## Tareas por persona

Cada lista está en el orden en que conviene hacerla: primero lo que bloquea a otros.

### Ashley — Scrum Master + Backend
- 🔄 **CTZ-63** (S4, P0, con Jorge) Perfiles EAS `qa` y `prod` (APK interno contra la API de cada ambiente, D-71) e instalador para los teléfonos de prueba; procedimiento en `docs/06-PRODUCCION.md` §5. *La parte de Jorge (ícono, splash, marca D-58) está mergeada (PR #182). Primer APK `qa` compilado el 18/12 (build 2, desde la rama de PR #216); falta que alguien del equipo lo instale. **Bloquea la aceptación del P0 (CTZ-58) y las pruebas de campo de Jaime.***
- 👀 **CTZ-94** (S6, P1) Barrios en el backend (D-72, LLD v1.37): los 6 barrios por migración, zona asignada a su barrio, rey o reina (MT-19 y MT-20), `/neighborhoods?bbox=`, `/neighborhoods/{id}`, `/me/neighborhoods`, corona en el muro y avisos. *Mergeada (PR #218, cierra #80) y probada en QA por Ashley el 18/12 (los 6 barrios en `/neighborhoods`); falta la verificación de QA. Desbloquea CTZ-42 (Rowlis) y CTZ-95 (Jorge y Rowlis).*
- ⬜ **Alcance `club` en `/leaderboards`** (CTZ-42, LLD v1.43): llega ahora que CTZ-69 está mergeada (21/12).
- 👀 Revisar el PR de backend de Rowlis **#234** (#211, llaves de Google): cambios pedidos el 20/12 (las llaves descargadas directamente no deben aceptarse para siempre). CTZ-69 aprobada y mergeada el 21/12.
- 👀 **`/neighborhoods` sin `bbox`** (LLD v1.44, PR #239): devuelve todos los barrios para el selector de P-23 (CTZ-45); probado en QA el 21/12 junto con `/leaderboards?scope=neighborhood`. *Mergeada, espera QA.*
- 👀 **CTZ-42** (S6, P1) Rankings individuales y por barrio (D-78, LLD v1.43): `/leaderboards`, `/leaderboards/history` y `LeaderboardSnapshotJob`. Desbloquea CTZ-45 (Jorge). *Mergeada (PR #232), espera QA.*
- 👀 **Retos y logros desde la administración** (P1 del LLD, D-77): `/admin/challenges`, `/admin/achievements` y `scripts/admin/challenges.sh`; destraba CTZ-73 (Diana). *Mergeada (PR #231), espera QA.*
- 👀 **Parámetros desde la administración** (P0 del LLD, D-76): `GET /admin/settings`, `PUT /admin/settings/{key}` y `scripts/admin/settings.sh`. *Mergeada (PR #230), espera QA.*
- 👀 **#217** (P1) Importar o corregir límites de barrios (D-75, LLD v1.40): `POST /admin/neighborhoods/import` y `scripts/admin/import-neighborhoods.sh`, con reasignación de zonas y coronas. *Mergeada (PR #229), espera QA: importar en QA el GeoJSON de CTZ-94 (debe dar 6 `unchanged`).*
- 👀 **#219** (P1) Borrar una cuenta a pedido en producción (la Política de Privacidad promete atender en 10 días hábiles y borrar los datos en 24 h; D-73, LLD v1.39): `POST /admin/account-deletions`, `AccountDeletionJob` y `scripts/admin/delete-account.sh` (`06-PRODUCCION.md` §6). *Mergeada (PR #223) y probada en QA por Ashley el 18/12 con el script: bloqueo inmediato (token, renovación e inicio de sesión en 401) y purga por el trabajo horario (cuenta anonimizada, consentimientos y auditoría conservados). Cuenta `admin` de producción creada (`@terrunadmin`); el endpoint llega a producción con la próxima liberación a `main`. Los buzones `privacidad@` y `soporte@` ya existen como Grupos de Google (18/12). Falta que Diana diga quién responde los pedidos de privacidad y si `DELETE /me` sube a P1.* **#220** Distancia oficial contra rutas medidas (RNF-01), con Jaime.
- 👀 **Dependabot de la app** (D-74): `minimatch` corregido (PR #227, mergeado); las otras 30 alertas (todas transitivas del SDK 54 de Expo) se aceptan hasta subir de SDK después de la entrega.
- 👀 **CTZ-77a** (S6, P1, D-70) Moderación mínima de actividades en revisión (issue #142): endpoints, auditoría, script `scripts/moderation/reviews.sh` y LLD v1.34. *Mergeada (PR #207), esperando la verificación de QA.*
- 👀 **CTZ-53** (S4, P0) Producción (D-51): `terrun-api-prod` sobre Neon `terrun-prod`, R2 `terrun-photos` y Resend. **Primera liberación a `main` hecha el 14/12** (PR #189, D-60, respaldo de Neon `pre-release-20261214`). *Falta la verificación de QA.*
- 👀 **CTZ-40** y **CTZ-41** (S3) Motor de territorio y endpoints de zonas (PR #149 y #150). *Verificadas en QA por Ashley; falta CTZ-48 (Rangelis).*
- 👀 Adelantadas de S4 a S6, mergeadas y verificadas en QA por Ashley: **CTZ-50** dominio de 30 días y robos (PR #152), **CTZ-51** XP y niveles (PR #153), **CTZ-62** notificaciones (PR #154), **CTZ-61** muro (PR #155), **CTZ-70** logros, rachas y retos (PR #156).
- 👀 Mergeadas en S1 y S2, esperando la verificación de QA: **CTZ-13**, **CTZ-14**, **CTZ-16**, **CTZ-106**, **CTZ-19** (con Rowlis), **CTZ-30**, **CTZ-104**, **CTZ-31a**, **CTZ-31b**, **CTZ-32** y **CTZ-105** (foto de perfil en R2).
- ✅ Resend en QA y producción (`no-reply@terrun-info.com`) y check `mobile` obligatorio en `development` y `main` (D-49).

### Diana — Product Owner
- ⬜ **CTZ-58** (S4, P0) Aceptación del Hito P0 con acta en `docs/sprints/S4.md`. *Necesita la app instalable (CTZ-63) con tracker y mapa.* La parte de la cuenta de Apple ya está decidida: no hay cuenta en la etapa académica (D-63) y **CTZ-20b se cerró como «No aplica»** (#79).
- ⬜ **CTZ-47** (S3) Demo interna con corredores y calibración de parámetros del motor. *Necesita la app; incluye la limpieza del ruido del GPS caminando (la prueba del 13/12 dio 6,26 km para unos 4,3 km reales).*
- ⬜ Decidir **#219** (borrado de cuenta antes de los pilotos y quién atiende privacidad@terrun-info.com) y agregar la historia de backend social que pide **#221** (P2).
- ⬜ Revisar los textos de #206 (P-06) y confirmar si se quita la tarjeta de notificaciones.
- ✅ **CTZ-93** Límites de los 6 barrios (PR #171, issue #55 cerrado el 15/12). ✅ Decisiones D-63 a D-66 (PR #195): sin cuenta de Apple, preferencias en P1, el restablecimiento verifica el correo y el nombre «Terrun» se mantiene.
- ✅ CTZ-25, CTZ-26, CTZ-27, CTZ-37 y las decisiones D-46, D-47, D-52 y D-53.

### Jorge — Front, experiencia de usuario y núcleo técnico
- 🔄 **CTZ-33** (S2, P0) Tracker P-08 con pausa, auto-pausa, SQLite y segundo plano. *`expo-sqlite` y D-68 mergeados (PR #191, 21/12). Estados, pausa, auto-pausa, métricas en vivo, recuperación y boceto de P-08 en el PR #247 (borrador, 21/12). Faltan guardar los puntos en SQLite, la tarea de GPS en segundo plano con notificación, que la app lea la auto-pausa de `/settings/public` (el backend ya la publica desde el PR #193) y la pantalla P-08 completa. **Es la ruta crítica del P0**: bloquea CTZ-34 2/2 (Rowlis), la voz de CTZ-78, la demo de Diana y todas las pruebas de campo.*
- ⬜ **CTZ-21** Mapa base MapLibre y **CTZ-43** (S3) capa de hexágonos en P-07 (`/zones?bbox=` listo).
- 🔄 **CTZ-44** (S3) P-13 detalle de zona. *Wireframe y `react-native-svg` mergeados (PR #174 y #175). Pantalla en el borrador #181, alineado con `development` el 21/12. Diseño en alta fidelidad aprobado por Diana el 20/12 en #181 (D-69). Fase 1 (v1) subida en el borrador #181 con los 4 checks en verde: textos de la tabla del 10/12, `ZoneProgress`, icono por estado, insignia «Conquistada», «conquista en proceso», error en dos líneas y `radius.card`; sin «Correr aquí» hasta CTZ-33. Composición v2 aplicada encima (tarjeta de progreso con el número grande) y **aprobada por Diana el 21/12** (D-69), con sus respuestas aplicadas: «Llevas» en lugar de «De ti», `zone.state.minePointsOnly` = «La dominas con {{points}} puntos.» y «Volver» en neutro. Falta: salir de borrador cuando Jorge lo pida, la verificación de QA y lo que quedó sin responder (`zone.subtitle` para el lector de pantalla); la fase 2 (tarjeta sobre el mapa) va con CTZ-43. #185 (CTZ-65 de Rowlis) espera a #181.*
- ⬜ **CTZ-54** (S4, P0) Estados mío/de otro en el mapa y robos en P-13 (dibujo según D-62).
- ⬜ **CTZ-09** MapLibre en la app (con Rowlis); `expo-location` y `TaskManager` ya entraron con CTZ-20.
- ⬜ Pendientes del front: enchufar el mapa de la ruta en P-11 (hueco `activity-route-map-slot` de CTZ-35), la voz por kilómetro de **CTZ-78** (`RF-15`, issue #75), **CTZ-55** token push en P-06, **CTZ-64** push en la app y **CTZ-71** pantallas de clubes (espera CTZ-69).
- 👀 **CTZ-10** Sistema de diseño (D-52): tokens y componentes (PR #160) y fuente Saira (PR #190, D-67) mergeados.
- ✅ **CTZ-20** GPS en segundo plano en Android: cumple RNF-02 (D-61), 65 min sin errores en un Samsung Galaxy A14 5G. Informe en `docs/qa/06-GPS-SEGUNDO-PLANO.md`.

### Rowlis — Front y apoyo puntual en Backend
- 🔄 **CTZ-46** (S3, P0) P-06 permisos y onboarding. *Cambios pedidos en PR #206 (permiso de segundo plano que D-53 no declara, tarjeta de notificaciones y textos de Diana); además tiene conflictos.*
- 🔄 **CTZ-34** (S2, P0) P-09 mergeado (PR #210, 17/12). *Falta el PR 2/2: cola de subida con reintentos (`RF-16`) sobre CTZ-33, *Las 2 sugerencias de la revisión de #210 (límite de 2 min al sondeo y tarjeta de territorio solo si está `processed`) están en el PR #237, en verde.*
- 👀 **CTZ-69** (S5, P1, backend) Clubes: modelo (#203) y endpoints M7 (#204), con la rotación de `club.invite_code` al expulsar, el rol `admin` bloqueado en solicitudes `pending`, el escape de `%`/`_` en la búsqueda y el LLD v1.45. *Aprobada y mergeada el 21/12, espera QA.*
- 🔄 **#211** Refrescar las llaves de Google cuando cambian (PR #234). *Cambios del 20/12 aplicados y aprobados el 21/12; hay que fusionarlo antes de configurar `Google__ClientIds` en producción.* Después, **CTZ-56** Google Sign-In en P-03 (PR #242 y #243, esperan a #234).
- ✅ En el buzón `soporte@terrun-info.com` como miembro (21/12).
- 👀 **CTZ-65** (S5, P1) P-14 muro y P-27 bandeja de notificaciones (PR #185, aprobado). *Espera a #181 (Jorge), que trae la ruta `/zone/[h3]`.*
- 🔄 **CTZ-95** (S6, P1) Capa de API de barrios (`1/2`, PR #235) mergeada el 21/12; pantalla `P-34` (`2/2`) en el PR #236, en revisión; falta la capa del mapa en `P-07` (Jorge); CTZ-94 ya está mergeada. *CTZ-42 pasó a Ashley (D-78).*
- 👀 Mergeadas, esperando la verificación de QA: **CTZ-22** navegación y sesión (PR #167), **CTZ-23** P-01 a P-04 (PR #168), **CTZ-24** P-17 perfil y foto (PR #170), **CTZ-36** P-15 (PR #172), **CTZ-15** recuperar contraseña (PR #179 y #209, D-65), **CTZ-23b** P-05 (PR #180), **CTZ-35** P-10/P-11/P-12 (PR #178), **CTZ-57** XP en P-15 (PR #184), **CTZ-72** P-24/P-25/P-26 (PR #196, #197 y #198), **CTZ-52** `POST /auth/google` (PR #205) y **CTZ-78** `PUT /me/preferences` y P-30 (PR #199 y #200).
- 👀 CTZ-17 y CTZ-19 mergeadas (PR #147 y #146). ✅ CTZ-08 esqueleto de la app.

### Rangelis — QA
- ⬜ **CTZ-28** Casos de M1/M2 y colección de API contra QA. **Hay más de 30 historias mergeadas esperando verificación** (backend y pantallas): sin ella no pasan a ✅. Para empezar por el backend del S6: `scripts/qa/smoke-s6.sh` comprueba en QA CTZ-94, #219 y CTZ-77a con una cuenta descartable (13 verificaciones, sin cuenta admin).
- ⬜ **CTZ-38** (S2) Pruebas de API de actividades y **CTZ-48** (S3) casos MT del motor a mano (`docs/qa/04-CASOS/`).
- ⬜ **CTZ-59** (S4, P0) Regresión completa del P0 cuando haya instalador. ⬜ **CTZ-11** Plan de pruebas v1.
- ✅ Prueba de 1 hora de CTZ-20 (13/12), que cerró la historia.

### Jaime — QA
- ⬜ **CTZ-12** Plan de pruebas de campo e inventario de teléfonos, con 2 o 3 rutas medidas para **#220** (RNF-01: la distancia oficial caminando salió inflada en la prueba del 13/12).
- ⬜ **CTZ-29** Campo de CTZ-20 en más teléfonos Android.
- ⬜ **CTZ-39**, **CTZ-49**, **CTZ-82**, **CTZ-60** y **CTZ-68** Pruebas de campo de precisión, conquista, antitrampas, robo entre 2 usuarios y voz/push. *Dependen del tracker (CTZ-33) y del instalador (CTZ-63).*

## Bloqueos abiertos

| Desde | Bloqueo | Afecta a | Responsable de resolverlo |
|---|---|---|---|
| 20/11 | Sin tracker ni cola de subida (CTZ-33 #191, CTZ-34 2/2) | CTZ-78 voz, demo de Diana (CTZ-47), aceptación del P0 (CTZ-58), todas las pruebas de campo de Jaime | Jorge, luego Rowlis |
| 03/12 | Sin mapa de zonas (CTZ-21, CTZ-43, #181) | CTZ-44, CTZ-54, CTZ-65 (#185), CTZ-95, CTZ-49 | Jorge |
| 30/11 | Sin instalador EAS (perfiles `qa` y `prod` de CTZ-63) | CTZ-58, CTZ-59, CTZ-60, CTZ-68 | Ashley |
| 20/11 | Sin verificación de QA de lo mergeado | Que cualquier historia pase a ✅ | Rangelis |
| 17/12 | Llaves de Google fijas (#211) | Activar Google en producción (CTZ-52, CTZ-56) | Rowlis |

Resueltos: GPS en segundo plano (CTZ-20, 14/12), navegación y sesión (CTZ-22, 02/12) y límites de barrios (CTZ-93, 02/12).

## Avance del sprint S6

Compromiso completo en `docs/sprints/S6.md`. El S5 cerró por fecha con 3 de 9 historias (`docs/sprints/S5.md`); lo no terminado pasó al S6.

| Persona | P0 que arrastra | Del S6 | Hechas o mergeadas al 19/12 |
|---|---|---|---|
| Ashley | CTZ-63 (falta instalar el APK) | CTZ-94, CTZ-70, CTZ-77a, CTZ-42 (D-78) | 7 mergeadas (CTZ-94, CTZ-70, CTZ-77a, CTZ-42, #217, parámetros, retos y logros), esperan QA |
| Jorge | CTZ-33, CTZ-21, CTZ-43, CTZ-44, CTZ-54 | CTZ-95 (mapa), CTZ-45 | 0 |
| Rowlis | CTZ-34 2/2, CTZ-46 | CTZ-72, CTZ-95 (pantalla) | CTZ-72, CTZ-69 y CTZ-95 1/2 mergeadas, esperan QA |
| Diana | CTZ-58 | — | 0 |
| Rangelis | CTZ-28, CTZ-59 | — | 0 |
| Jaime | CTZ-12 (#220) | — | 0 |

## Próximo sprint (S7 — 26 al 30 de diciembre)

Validación integral de P1 sin alcance nuevo antes del congelamiento del 6 de enero (`docs/03-BACKLOG.md`). Si el P0 no cierra en el S6, el S7 empieza por él.
