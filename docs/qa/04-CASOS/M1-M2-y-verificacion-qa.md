# Verificación de API en QA — M1, M2 y módulos integrados (`CTZ-28`)

**Historia:** CTZ-28 · **Responsable:** Rangelis (QA) · **Fecha de ejecución:** 21/12/2026 (18:33–19:01 UTC)
**Ambiente principal:** QA (`https://terrun-api-qa.onrender.com`) · **Colección Bruno:** `docs/qa/coleccion-api/`
**Verificación solo lectura de producción (`CTZ-53`):** `https://terrun-api-prod.onrender.com` (sin crear cuentas ni datos, según `docs/06-PRODUCCION.md` §2.5).

---

## 1. Resumen ejecutivo

- **Comprobaciones ejecutadas contra QA (M1, M2, humo S6, M5–M13 y ronda integral Grupo 2):** **81/81 en verde** (dentro de la verificación total de **103 pruebas reales en QA**, que suma los 18 casos de `CTZ-38` y 4 casos `MT` en QA de `CTZ-48`).
- **Humo S6 (`scripts/qa/smoke-s6.sh`, 13 verificaciones):** **13/13 en verde**.
- **Producción (`CTZ-53`, solo lectura):** **3/3 en verde** (`/health` = `200 Healthy`, `/api/v1/legal/current` = `200` con `terms` y `privacy` v1.0, `/swagger/index.html` = `404` desactivado).
- **Sincronización de tipos (`CTZ-19`):** `mobile/src/api/schema.d.ts` incluye **66/66 rutas** del OpenAPI vivo de QA (`0` faltantes).
- **Defectos abiertos en `docs/qa/02-REGISTRO-DEFECTOS.md`:** **0** (ningún defecto funcional en los endpoints verificados).
- **Cuentas descartables usadas en QA:** cuentas `@example.test` (`qa-rangelis-*`, `qa-g2-*`, `qa-r2-*`, `qa-ch-*`), sin usar correos personales ni coordenadas reales; el club, la foto en R2 y todas las actividades sintéticas creadas durante la prueba fueron eliminados al finalizar.

---

## 2. Humo del S6 (`scripts/qa/smoke-s6.sh` — 13/13)

| ID | Caso | Esperado | Resultado en QA | Latencia |
|---|---|---|---|---:|
| S6-01 | `GET /health` | `200 Healthy` | `200 Healthy` ✅ | 544 ms |
| S6-02 | `GET /legal/current` | `200` `[terms 1.0, privacy 1.0]` | `200` `[terms 1.0, privacy 1.0]` ✅ | 223 ms |
| S6-03 | `POST /auth/register` cuenta descartable | `201` con `accessToken` y `refreshToken` | `201` con sesión ✅ | 1470 ms |
| S6-04 | `GET /neighborhoods?bbox=-70.05,18.40,-69.85,18.55` | `200` con los 6 barrios del Distrito Nacional | `200` (6 barrios: `bella-vista`, `evaristo-morales`, `naco`, `paraiso`, `piantini`, `serralles`) ✅ | 754 ms |
| S6-05 | Geometría y propiedades de los 6 barrios | Todos `MultiPolygon` con `id`, `name`, `slug`, `ruler` | 6/6 válidos ✅ | — |
| S6-06 | `GET /neighborhoods/{id}` | `200` con `top`, `minZonesForRuler=3`, `center`, `myRank=null`, `myZonesOwned=0` | `200`, `minZonesForRuler=3`, `myRank=null`, `myZonesOwned=0` ✅ | 1027 ms |
| S6-07 | `GET /neighborhoods/00000000-...` | `404 NOT_FOUND` | `404 NOT_FOUND` ✅ | — |
| S6-08 | `GET /neighborhoods?bbox=1,2,3` | `400` con `errors.bbox` | `400 VALIDATION_ERROR` (`errors.bbox`) ✅ | — |
| S6-09 | `GET /neighborhoods?bbox=...` sin sesión | `401` | `401` ✅ | — |
| S6-10 | `GET /me/neighborhoods` corredor nuevo | `200 []` | `200 []` ✅ | — |
| S6-11 | `POST /admin/account-deletions` como corredor | `403 FORBIDDEN` | `403 FORBIDDEN` ✅ | — |
| S6-12 | `POST /admin/account-deletions` sin sesión | `401` | `401` ✅ | — |
| S6-13 | `GET /admin/reviews?status=pending` como corredor | `403 FORBIDDEN` | `403 FORBIDDEN` ✅ | — |

---

## 3. Casos de M1 (Identidad) y M2 (Perfil, preferencias y foto)

| ID | Historia | Caso | Esperado | Resultado en QA |
|---|---|---|---|---|
| M13-OPENAPI | CTZ-106 / CTZ-19 | `GET /openapi/v1.json` con esquema `ApiProblem` (`code`, `traceId`, `errors`) | `200` con `ApiProblem` | `200` (OpenAPI 3.1.1, 66 rutas, `ApiProblem` presente) ✅ |
| M13-SETTINGS | CTZ-17 / D-39 | `GET /settings/public` tipado y sin exponer `anticheat.*` | `200`, `conquestThreshold=5`, `routeTrimM=200`, sin `anticheat` | `200` (262 ms), llaves `territory/activity/xp/privacy`, sin `anticheat` ✅ |
| M1-01 | CTZ-14 / CTZ-17 | `POST /auth/register` sin aceptar política de privacidad | `400 CONSENT_REQUIRED` | `400 CONSENT_REQUIRED` ✅ |
| M1-02 | CTZ-14 | `POST /auth/register` con contraseña común (`1234567890`, SecLists) | `400 VALIDATION_ERROR` en `password` | `400 VALIDATION_ERROR` (`"The password is too common."`) ✅ |
| M1-03 | CTZ-14 | `POST /auth/register` correo repetido | `409 EMAIL_ALREADY_REGISTERED` | `409 EMAIL_ALREADY_REGISTERED` ✅ |
| M1-04 | CTZ-14 | `POST /auth/register` `@handle` repetido | `409 HANDLE_TAKEN` | `409 HANDLE_TAKEN` ✅ |
| M1-05 | CTZ-14 | `POST /auth/register` segunda cuenta (Runner B) | `201` | `201` ✅ |
| M1-06 | CTZ-14 | `POST /auth/login` contraseña incorrecta | `401 INVALID_CREDENTIALS` | `401 INVALID_CREDENTIALS` ✅ |
| M1-07 | CTZ-14 | `POST /auth/login` credenciales válidas | `200` con sesión | `200` ✅ |
| M1-08 | CTZ-14 | `POST /auth/refresh` rota `R1 → R2` | `200` con `refreshToken` nuevo | `200` rotado ✅ |
| M1-09 | CTZ-14 | `POST /auth/refresh` reusando `R1` rotado | `401 INVALID_TOKEN` | `401 INVALID_TOKEN` ✅ |
| M1-10 | CTZ-14 | `POST /auth/refresh` usando `R2` tras reuso de `R1` (revocación de familia) | `401 INVALID_TOKEN` | `401 INVALID_TOKEN` ✅ |
| M1-11 | CTZ-14 | `POST /auth/logout` | `204` | `204` ✅ |
| M1-12 | CTZ-14 | `POST /auth/refresh` tras logout | `401 INVALID_TOKEN` | `401 INVALID_TOKEN` ✅ |
| M1-13 | CTZ-15 | `POST /auth/forgot-password` (correo existente e inexistente) | Siempre `202` | `(202, 202)` ✅ |
| M1-14 | CTZ-14 | `POST /auth/verify-email` con código inválido (`000000`) | `400 VERIFICATION_CODE_INVALID` | `400 VERIFICATION_CODE_INVALID` ✅ |
| M1-15 | CTZ-14 | `POST /auth/resend-verification` | `202` | `202` ✅ |
| M1-16 | CTZ-52 | `POST /auth/google` con `idToken` inválido | `401 INVALID_TOKEN` o `503` | `401 INVALID_TOKEN` ✅ |
| M1-CONS-1 | CTZ-17 | `POST /me/consents` con documentos ya aceptados en registro | `200`, conserva `method=registration` | `200`, `methods=['registration','registration']` ✅ |
| M1-CONS-2 | CTZ-17 | `POST /me/consents` con ID inexistente | `400 VALIDATION_ERROR` | `400 VALIDATION_ERROR` ✅ |
| M2-01 | CTZ-16 | `GET /me` sin token | `401` | `401` ✅ |
| M2-02 | CTZ-13 / CTZ-16 | `GET /me` con token: preferencias activas por defecto | `200`, `units=metric`, `isAutoPauseEnabled=true`, `isVoiceCuesEnabled=true`, `notifyZoneStolen=true` | `200` con valores por defecto activos ✅ |
| M2-03 | CTZ-16 | `PATCH /me/profile` actualiza datos y pasa `country` a mayúsculas (`do → DO`) | `200`, `country=DO` | `200`, `country=DO`, `weightKg=62.5` ✅ |
| M2-04 | CTZ-16 / D-32 | `PATCH /me/profile` con `bio: null` (merge patch RFC 7396) | `200`, borra `bio`, conserva `city` | `200`, `bio=null`, `city=Santo Domingo` ✅ |
| M2-05 | CTZ-16 / D-28 | `PATCH /me/profile` menor de 18 años (`2015-01-01`) | `400 VALIDATION_ERROR` | `400 VALIDATION_ERROR` ✅ |
| M2-06 | D-42 | `PATCH /me/profile` número como texto (`{"weightKg":"70"}`) | `400 VALIDATION_ERROR` | `400 VALIDATION_ERROR` ✅ |
| M2-07 | CTZ-16 | `PATCH /me/profile` con `@handle` de otro usuario | `409 HANDLE_TAKEN` | `409 HANDLE_TAKEN` ✅ |
| M2-08 | CTZ-78 | `PUT /me/preferences` cuerpo incompleto | `400 VALIDATION_ERROR` | `400 VALIDATION_ERROR` ✅ |
| M2-09 | CTZ-78 | `PUT /me/preferences` cuerpo completo | `200` con `MeResponse` y preferencias actualizadas | `200`, `preferences.defaultVisibility="public"`, `isVoiceCuesEnabled=false` ✅ |
| M2-10 | CTZ-105 | `POST /me/photo/upload-url` JPEG válido | `200` con `uploadUrl` `PUT` y `key` en R2 | `200` con URL firmada y clave `profiles/.../*.jpg` ✅ |
| M2-11 | CTZ-105 | `POST /me/photo/upload-url` MIME no permitido (`application/pdf`) | `400 VALIDATION_ERROR` | `400 VALIDATION_ERROR` ✅ |
| M2-12 | CTZ-105 | `PUT /me/photo` con clave no subida al bucket | `400 VALIDATION_ERROR` | `400 VALIDATION_ERROR` ✅ |
| M2-13 | CTZ-105 | `DELETE /me/photo` sin foto previa (idempotente) | `204` | `204` ✅ |

*Observación menor de datos de prueba:* `"password123"` (11 caracteres) no figura en la lista SecLists de 10.000 contraseñas comunes del backend (`common-passwords.txt`), mientras que `"1234567890"` sí está y es rechazada correctamente. No es un defecto respecto a D-26; se documenta para usar `"1234567890"` en la colección Bruno.

---

## 4. Verificación en QA de otros módulos de backend mergeados (M5–M13)

| ID | Historia | Caso | Resultado en QA |
|---|---|---|---|
| M5-NB-ALL | `#239` | `GET /neighborhoods` sin `bbox` | `200` (236 ms), devuelve los 6 barrios ordenados alfabéticamente ✅ |
| M5-ZONES | CTZ-41 / RNF-05 | `GET /zones?bbox=-60.02,9.98,-59.98,10.02` | `200` (393 ms `< 1 s`), GeoJSON con Zona Z ✅ |
| M5-422 | CTZ-41 | `GET /zones?bbox=-75.0,15.0,-65.0,22.0` (área excesiva) | `422 BBOX_TOO_LARGE` ✅ |
| M5-EVENTS | CTZ-50 | `GET /zones/{h3}/events` | `200` lista de eventos ✅ |
| M5-TERR | CTZ-41 / CTZ-50 | `GET /me/territory`, `GET /me/conquests`, `GET /me/owned-zones` | `200` (395 ms) con totales y conquista de Zona Z ✅ |
| M6-FEED | CTZ-61 | `GET /feed?limit=20` desde Runner B viendo carrera pública 3 km de Runner A | `200` (213 ms), ruta recortada exactamente a `2600,0 m` (`isTrimmed=true`) ✅ |
| M7-01..06 | CTZ-69 | `POST /clubs` (`201`), búsqueda `%_%` sin fuga de comodines (`200`), `POST /clubs/join` (`200 active`), `/clubs/{id}/territory` (`200 FeatureCollection`), expulsar miembro (`204`, rota `inviteCode`, código viejo `404`), `DELETE /clubs/{id}` (`204`) | 6/6 en verde ✅ |
| M8-01..03 | CTZ-70 | `GET /achievements` (20 logros), `GET /challenges?status=active` (3 retos activos), `POST`/`GET standings`/`DELETE` inscripción a reto `(200, 200, 204)` | 3/3 en verde ✅ |
| M9-LB | CTZ-42 | `GET /leaderboards` en alcances `global`, `neighborhood` y `club` (`200`, `200`, `200`); `GET /leaderboards/history` sobre semana abierta (`400`) | 4/4 en verde ✅ |
| M10-NOTIF | CTZ-62 | `POST /me/devices` (`204`), `GET /me/notifications` (`200`), `/unread-count` (`200`), `/read-all` (`204`), `DELETE /me/devices/{token}` (`204`) | 5/5 en verde ✅ |
| M13-ADM | D-76 / D-77 / `#217` | `GET /admin/settings`, `GET /admin/challenges`, `GET /admin/achievements`, `POST /admin/neighborhoods/import` como corredor | 4/4 `403 FORBIDDEN` ✅ |

---

## 4b. Ronda integral de flujos avanzados en QA (Grupo 2 — 12/12 en verde)

| ID | Historia | Escenario probado en vivo en QA | Resultado real |
|---|---|---|---|
| G2-R2 | `CTZ-105` | Subida real de JPEG 1×1 (160 B) al enlace prefirmado de Cloudflare R2 (`upload-url` → `PUT R2` → `PUT /me/photo` → `GET photoUrl` con User-Agent de app → `DELETE /me/photo`) | `(200, 200, 200, 200 [160 B image/jpeg], 204)` ✅ |
| G2-MT02 | `CTZ-31a` | `MT-02`: punto con precisión `45 m > 30 m` descartado | `status=processed`, `distanceM=50.0` ✅ |
| G2-MT03 | `CTZ-31a` | `MT-03`: tramo a `40 km/h` (100 m / 9 s) + tramo válido (30 m / 10 s) | `distanceM=30.0`, `movingTimeS=10`, `status=in_review` ✅ |
| G2-MT14 | `CTZ-31a` | `MT-14`: pausa de 10 min (600 s, 500 m) entre segmentos 0 y 1 | `status=processed`, `distanceM=540.0`, `movingTimeS=180` ✅ |
| G2-MT15 | `CTZ-31b` | `MT-15` exacto: carrera de `5,4 km` (181 pts cada 10 s a 3 m/s, 70 kg) | `distanceM=5400.0`, `avgPaceSPerKm=333`, `calories=372`, 6 *splits* `[1000, 1000, 1000, 1000, 1000, 400]` en `3,06 s` ✅ |
| G2-MT11 | `CTZ-50` | `MT-11` en zona `895f5e716a3ffff`: A corre 7 sub-celdas (7 pts), luego B corre 7 sub-celdas (empate 7 = 7) | Dueño sigue siendo **A** (`points=7`), sin robo ✅ |
| G2-MT10 | `CTZ-50`/`51`/`62` | `MT-10` en zona `895f5e716a3ffff`: B corre segunda vez las 7 sub-celdas (`14 > 7`) | Dueño pasa a **B** (`points=14`), evento `stolen` (`previousOwner=A`), `+40 XP` (`reason=steal`) para B y alerta `zone_stolen` con `data.h3` en bandeja de A ✅ |
| G2-PRIV | `CTZ-61` | Perfil `isPrivate: true` en Runner A | Actividad pública oculta a Runner B en `GET /activities/{id}` (`404`) y ausente en `GET /feed` ✅ |
| G2-ACH | `CTZ-70` | Desbloqueo automático de logros tras carrera de 5,4 km | 6 logros desbloqueados automáticamente (`first_footprint`, `home_turf`, `sector_bastion`, `five_k_milestone`, `dawn_patrol`, `rising_legend`) ✅ |
| G2-CHAL-PRE | `CTZ-70` / `D-47` | Actividad iniciada antes de inscribirse al reto (`startedAt < joinedAt`) | No suma progreso (`progress=0.0`, cumple D-47) ✅ |
| G2-CHAL-POST | `CTZ-70` / `D-47` | Actividad iniciada después de inscribirse al reto `activities` (`startedAt > joinedAt`) | Suma automáticamente (`progress=0.0 → 1.0`) ✅ |
| G2-JOBS | `CTZ-104` | `POST /api/v1/internal/jobs/run` sin `X-Jobs-Key` y con clave incorrecta | `(401, 401)` ✅ *(nota menor de doc: el LLD §3.2 dice «fuera de `/api/v1`», pero la ruta real desplegada y usada por `jobs.yml` es `/api/v1/internal/jobs/run`, oculta de Swagger)* |
| G2-TYPES | `CTZ-19` | Comparación de `mobile/src/api/schema.d.ts` contra `/openapi/v1.json` vivo de QA | `66/66` rutas presentes (`0` faltantes) ✅ |

---

## 5. Estado de verificación por historia mergeada y pendientes reales

- **Backend verificado al 100 % contra criterios de aceptación en QA / Prod (marcadas `✅` en `docs/ESTADO.md`):**
  - `CTZ-13`, `CTZ-16`, `CTZ-17`, `CTZ-19`, `CTZ-105`, `CTZ-106`, `CTZ-30`, `CTZ-31a`, `CTZ-31b`, `CTZ-32`, `CTZ-41`, `CTZ-42`, `CTZ-50`, `CTZ-51`, `CTZ-53`, `CTZ-61`, `CTZ-69`, `CTZ-70`, `CTZ-94` y `#239` (**20 ítems de backend verificados**).
  - Actividades (`CTZ-30` a `CTZ-32`) detalladas también en `CTZ-38` (`docs/qa/04-CASOS/M3-actividades.md`).
  - Motor territorial (`CTZ-40`) verificado en QA (`MT-06` a `MT-09`, `MT-13`) y auditado en `CTZ-48` (`docs/qa/04-CASOS/VERIFICACION-MT.md`); queda en `👀` solo hasta el repaso breve conjunto con Ashley.
- **Verificadas parcialmente en API (quedan en `👀` hasta completar su parte dependiente):**
  - `CTZ-14` y `CTZ-15`: todos los endpoints HTTP y la revocación de familia probados en QA; falta confirmar el código real de 6 dígitos por correo (junto con `CTZ-23` y `CTZ-23b` en el teléfono).
  - `CTZ-52` y `#211`: validado el rechazo `401` ante token inválido en QA; el login real con Google depende de `Google__ClientIds` y `CTZ-56`.
  - `CTZ-62`: API de bandeja, dispositivos y alerta `zone_stolen` (MT-10) verificadas en QA; entrega push física al teléfono queda en `CTZ-68` (Jaime).
  - `CTZ-77a`, `#219`, `#217`, D-76 (parámetros) y D-77 (catálogo admin): validado `401`/`403` para corredores; el camino feliz con rol `admin`/`moderator` requiere sesión coordinada con Ashley usando `scripts/admin/` y `scripts/moderation/`.
  - `CTZ-104`: comprobado el procesamiento en memoria en `2–3 s` y el rechazo `401` sin `X-Jobs-Key` en `/api/v1/internal/jobs/run`; la ejecución con clave secreta en `jobs.yml` queda en manos de Ashley.
- **Pantallas móviles mergeadas (`CTZ-10`, `CTZ-22`, `23`, `23b`, `24`, `34` P-09, `35`, `36`, `57`, `72`, `78` P-30, `95` P-34 y `#249`):** quedan en `👀` hasta instalar y probar el APK `qa` (build 2 de `CTZ-63`) en un teléfono Android real.
