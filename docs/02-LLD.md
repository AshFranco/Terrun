---
titulo: Terrun
subtitulo: Documento de Diseño de Bajo Nivel (LLD)
asignatura: Construcción de Software
version: 1.52
fecha: 30 de diciembre de 2026
---

# Control del documento

| Versión | Fecha | Descripción | Responsable |
|---|---|---|---|
| 1.0 | 11/11/2026 | Versión inicial: modelo de datos, contrato de API, algoritmos y estructura de código | Ashley (Scrum Master) |
| 1.1 | 11/11/2026 | Barrios (D-13): tablas `neighborhood` y `neighborhood_ruler`, columna `zone.neighborhood_id`, 4 endpoints, algoritmo del rey o reina, pantalla P-34 | Ashley |
| 1.2 | 13/11/2026 | Rowlis participa en `backend/` en funciones puntuales (D-16) | Ashley |
| 1.3 | 14/11/2026 | Alineado con el HLD v2.0 (D-17): "trackear" en lugar de "grabar" en los textos en español | Ashley |
| 1.4 | 14/11/2026 | Esqueleto del backend (CTZ-03, D-19): solución `Terrun.slnx` y módulo `System` renombrado a `Platform` | Ashley |
| 1.5 | 15/11/2026 | Reglas de `main` (D-20): sin aprobación obligatoria y con los checks `autoria`, `integridad` y `backend` | Ashley |
| 1.6 | 15/11/2026 | Ambiente de QA (CTZ-04, D-21): variables `ASPNETCORE_ENVIRONMENT` y `ASPNETCORE_FORWARDEDHEADERS_ENABLED` y URL de QA | Ashley |
| 1.7 | 15/11/2026 | Migración inicial (CTZ-13, D-22): variable `Database__MigrateOnStartup`, `app_user.security_version`, índice `refresh_token.family_id`, `audit_log` desde CTZ-13 y `TimeProvider` como reloj | Ashley |
| 1.8 | 15/11/2026 | Convenciones transversales de la API (D-24): carpeta `Web/`, logs JSON con el logger nativo en lugar de Serilog y variables de límites | Ashley |
| 1.9 | 15/11/2026 | Trabajos en segundo plano para los planes gratis (D-25): programador externo con GitHub Actions, procesamiento al subir, tabla `job_run` y `POST /internal/jobs/run` | Ashley |
| 1.11 | 17/11/2026 | Recorte de privacidad de la ruta (D-29): se ocultan a terceros los primeros y últimos `privacy.route_trim_m` metros (200, público); caso MT-21 | Ashley |
| 1.46 | 21/12/2026 | Rankings de club (CTZ-42 con CTZ-69, D-78): `scope=club` con `ref` = id del club en `/leaderboards` y `/leaderboards/history`; ordena a los miembros activos con todas las métricas; `leaderboard_scope` suma `club`; `LeaderboardSnapshotJob` guarda también cada club; al borrar un club se borran sus rankings guardados | Ashley |
| 1.47 | 21/12/2026 | Corrección en §3.2: `/internal/jobs/run` va bajo `/api/v1` (ruta completa `/api/v1/internal/jobs/run`), como ya decía §6; solo queda fuera de Swagger y de los tipos de la app. Lo detectó Rangelis en CTZ-28 | Ashley |
| 1.48 | 23/12/2026 | §5.2: P-02 suma `/auth/google` («Continuar con Google» también en «Crear cuenta», CTZ-56, aceptado por Diana el 23/12). En la matriz de tablas, P-02 en `external_login` y `/auth/google` en `consent` | Ashley |
| 1.49 | 23/12/2026 | §7.1: la app desactiva la copia de seguridad de Android (`allowBackup: false`), porque las carreras sin subir guardan la ruta completa en el teléfono (CTZ-33) | Ashley |
| 1.50 | 26/12/2026 | §5.1: la notificación de Android lleva texto fijo («Grabando carrera»), sin avance, y necesita `POST_NOTIFICATIONS` desde Android 13 (CTZ-33, D-88). §5.2: P-08 se llama «Grabar», P-14 «Muro» y la pestaña de P-20 queda oculta hasta después del 6/1 (decisión de Diana del 26/12, PR #279) | Ashley |
| 1.53 | 30/12/2026 | Precisión máxima del GPS para la app (#220, D-98): `anticheat.max_accuracy_m` pasa a público y `/settings/public` la expone como `activity.maxAccuracyM`, en metros; regla de la distancia en vivo en §5.1 | Ashley |
| 1.54 | 30/12/2026 | Distancia oficial sobre el recorrido suavizado (#220, `RNF-01`, D-100): parámetro privado `activity.distance_smoothing_m2s3`, apagado de inicio; §2.4, §4.1 y caso MT-22 | Ashley |
| 1.56 | 02/01/2027 | Rediseño (D-109): los parciales se ven en P-11 y ya no en P-09 (§10); §5.2 suma «Completa tu perfil» (`onboarding/profile`) y «Ajustes» (`settings/index`), y P-30 se abre desde «Ajustes». El contrato no cambia | Rowlis |
| 1.52 | 30/12/2026 | §3.3: significado de `points`, `user` y `previousOwner` por tipo de evento en `GET /zones/{h3}/events` (CTZ-54). El contrato no cambia | Ashley |
| 1.45 | 20/12/2026 | Clubes básicos (CTZ-69): columna única `club.invite_code` (§2.3, visible solo para miembros activos y rotada al expulsar a un miembro), endpoint `POST /clubs/join` (§3.2; total de 121 operaciones), rol `admin` restringido a miembros `active` y nota en `zone_ownership.owner_club_id` (§2.2, diferido a CTZ-100 en P2 porque un corredor puede pertenecer a varios clubes y el territorio del club se calcula sobre `zone_ownership` de sus miembros activos) | Rowlis |
| 1.44 | 20/12/2026 | `bbox` opcional en `GET /neighborhoods`: sin él vuelven todos los barrios, para el selector de barrio de P-23 (CTZ-45, pedido de Jorge en #232) | Ashley |
| 1.43 | 19/12/2026 | Rankings (CTZ-42, D-78): contrato de `/leaderboards` y `/leaderboards/history` (métricas `zones_owned`, `zones_conquered`, `distance_m` y `xp`; periodos `week`, `month` y `all`; alcances `global` y `neighborhood`, este último solo con las métricas de territorio; empates con el mismo puesto; solo corredores activos), `leaderboard_snapshot` con `scope_ref uuid` y clave única que trata los nulos como iguales, `LeaderboardSnapshotJob` diario a las 00:05; el alcance de club llega con CTZ-69, y ciudad y amigos pasan a P2; P-23 con backend de Ashley | Ashley |
| 1.42 | 19/12/2026 | Catálogo desde la administración (D-77): contrato de `/admin/challenges[/{id}]` y `/admin/achievements[/{id}]` (un reto empezado conserva métrica, meta e inicio; con participantes o ganado se desactiva en lugar de borrarse; el código de un logro no cambia; auditoría) y `scripts/admin/challenges.sh` | Ashley |
| 1.41 | 19/12/2026 | Parámetros desde la administración (D-76): contrato de `GET /admin/settings` y `PUT /admin/settings/{key}` (solo claves existentes, misma forma y valores positivos, `territory.zone_resolution` no cambia, auditoría `setting_changed`) y script `scripts/admin/settings.sh`; `GET /users/{id}` pasa a P2 como su pantalla P-16 y su historia CTZ-79 | Ashley |
| 1.40 | 19/12/2026 | Importación de barrios (#217, D-75): contrato de `POST /admin/neighborhoods/import` (GeoJSON `MultiPolygon`, barrio identificado por país y slug con el UUID v5 de D-72, rechazo de límites superpuestos, reasignación de zonas y recálculo de coronas en la misma transacción, auditoría `neighborhoods_imported`), script `scripts/admin/import-neighborhoods.sh` y trazabilidad | Ashley |
| 1.39 | 18/12/2026 | Borrado de cuenta a pedido (#219, D-73): `POST /admin/account-deletions` (solo `admin`, `202`), `AccountDeletionJob` implementado y notas de §4.5 (qué se borra, qué se conserva, territorio y corona); total de 120 operaciones | Ashley |
| 1.38 | 18/12/2026 | Prioridades y responsables alineados con el HLD v2.0 y el backlog: `/leaderboards` y P-23 pasan a P1 (RF-27); `/auth/forgot-password`, `/auth/reset-password` y P-05 a P1 (RF-03); a P2 lo que el backlog tiene en P2 (CTZ-75 récords, zapatillas, zonas de privacidad y GPX; CTZ-76 Apple, exportación y borrado de cuenta; CTZ-77 bloqueos, reportes y administración; CTZ-79 y D-46 perfil ajeno, búsqueda, seguidores, kudos y comentarios) y sus pantallas P-16, P-18, P-19, P-28, P-29, P-31, P-32 y P-33; responsables de P-06 y P-09 (Rowlis, reparto del 16/12), P-20 a P-22 (Jorge, CTZ-71) y P-23 (Jorge, CTZ-45); total de tablas corregido a 43 | Ashley |
| 1.37 | 18/12/2026 | Barrios (CTZ-94, D-72): carga de los 6 barrios por migración, `zone.neighborhood_id` al crear la zona, rey o reina con el mismo juez del dominio, `zone_event.neighborhood_id` y `zone_h3` opcional para `ruler_gained`/`ruler_lost`, contrato de `/neighborhoods?bbox=`, `/neighborhoods/{id}` y `/me/neighborhoods`, `neighborhood` en `/zones/{h3}`, `ruler_gained` en el muro y notificaciones de corona | Ashley |
| 1.36 | 16/12/2026 | Restablecimiento de contraseña (CTZ-15, D-65): `POST /auth/reset-password` (§3.2) marca el correo como verificado si no lo estaba y vence los códigos de verificación de correo pendientes | Rowlis |
| 1.35 | 16/12/2026 | Preferencias en P1 (D-64, #137): `PUT /me/preferences` (§3.2) y `P-30` (§5.2) pasan de P0 a P1, como RF-11 en el HLD; se construyen en CTZ-78 y, mientras tanto, rigen las preferencias por defecto | Ashley |
| 1.34 | 16/12/2026 | Moderación mínima de actividades en revisión (CTZ-77a, D-70, issue #142): contrato de `GET /admin/reviews` y `POST /admin/reviews/{id}/resolve`, error `409 REVIEW_ALREADY_RESOLVED`, auditoría de la decisión, reproceso de la actividad aprobada (§4.1) y script de moderación para producción | Ashley |
| 1.33 | 14/12/2026 | Auto-pausa (CTZ-33): `activity.auto_pause_delay_s` (10) y `activity.auto_resume_speed_mps` (1.0), públicos en `/settings/public` como `autoPauseDelayS` y `autoResumeSpeedMps`, para que la app no escriba los valores de §5.1 | Ashley |
| 1.32 | 02/12/2026 | Parámetros públicos (CTZ-44): `/settings/public` expone `territory.ownershipWindowDays` para que la app muestre la ventana del dominio sin escribir el número | Ashley |
| 1.31 | 30/11/2026 | Producción (CTZ-53, D-51): `terrun-api-prod` + proyecto Neon `terrun-prod`, trabajos programados en los dos ambientes | Ashley |
| 1.30 | 30/11/2026 | Foto (CTZ-105): `503` también cuando R2 rechaza las llaves o no responde | Ashley |
| 1.29 | 30/11/2026 | Foto de perfil (CTZ-105, D-50): `POST /me/photo/upload-url`, `PUT` y `DELETE /me/photo`, error `503 SERVICE_UNAVAILABLE`, variables `R2__PublicBaseUrl`, `R2__Region` y `Photos__*` | Ashley |
| 1.28 | 30/11/2026 | Check `mobile` obligatorio en `main` y `development` (D-49) | Ashley |
| 1.27 | 30/11/2026 | Logros, rachas y retos (CTZ-70, D-47): semilla de CTZ-37, `GamificationStep`, rachas por semana ISO (AST), retos recurrentes (`challenge.recurrence_days`, `created_by` nulo = sistema), endpoints de `/achievements` y `/challenges`, logros en el muro y avisos | Ashley |
| 1.26 | 30/11/2026 | Muro (CTZ-61, D-46): `GET /feed` de la comunidad mientras no exista «seguir» (actividades, conquistas, dominios y robos), recorte de 200 m compartido con `/route`, perfiles privados fuera de la vista de terceros en toda la API e índices del muro | Ashley |
| 1.25 | 29/11/2026 | Notificaciones (CTZ-62, D-45): tablas `push_device`, `notification` y `push_ticket`; aviso `zone_stolen`; contrato de `/me/devices` y `/me/notifications`; `PushDispatchJob` con recibos de Expo; preferencias que silencian el push | Ashley |
| 1.24 | 29/11/2026 | XP y niveles (CTZ-51, D-44): tabla `xp_transaction`, curva de niveles (se empieza en 1), referencias únicas, etapa `ProgressionStep`, reversión al borrar, `XpReconciliationJob` y `GET /me/xp` | Ashley |
| 1.23 | 29/11/2026 | Dominio de 30 días (CTZ-50, D-43): tablas `zone_ownership` y `zone_event`, recálculo al procesar y al borrar, `NightlyOwnershipJob`, zonas en riesgo (`territory.at_risk_days`, `territory.at_risk_margin`), `GET /zones/{h3}/events` y `GET /me/owned-zones`; `subCells` en `/zones/{h3}` y `territory` en `/activities/{id}` (P-09 y P-13) | Ashley |
| 1.22 | 29/11/2026 | Números estrictos en el JSON (D-42): un número escrito como texto responde `400` y el OpenAPI tipa los números solo como `number` | Ashley |
| 1.21 | 29/11/2026 | Mapa y territorio (CTZ-41, D-41): contrato de `/zones?bbox=`, `/zones/{h3}`, `/me/territory` y `/me/conquests`; límite del bbox por área; zona como índice H3 en hexadecimal | Ashley |
| 1.20 | 29/11/2026 | Motor de territorio (CTZ-40, D-40): tablas `zone`, `cell_visit`, `zone_progress` y `conquest`; librería H3 del motor; `visit_date` en hora AST; `conquest.activity_id` nulo si se borra la actividad; reversión al borrar (§4.5); `activity.new_zones` | Ashley |
| 1.19 | 29/11/2026 | Documentos legales, consentimientos y parámetros públicos (CTZ-17, D-39): contrato de `/legal/current`, `POST /me/consents` (solo versiones vigentes, idempotente y sin pisar la evidencia) y `/settings/public` tipado por dominio | Ashley, Rowlis |
| 1.18 | 25/11/2026 | Lectura y edición de actividades (CTZ-32, D-38): contrato de `/activities/{id}`, `/route`, `/splits`, `/me/activities`, `/me/summary`, `PATCH` y `DELETE`; visibilidad provisional de `followers`; recálculo de calorías al cambiar el tipo | Ashley |
| 1.17 | 24/11/2026 | Métricas oficiales (CTZ-31b, D-37): duración de los splits, tabla MET fuera de rango y caminata, ruta de una sola línea, `status_reason = too_short` (MT-05), recorte de terceros en el motor (`RouteTrimmer`) y etapas activas en producción | Ashley |
| 1.16 | 24/11/2026 | Limpieza y antitrampas (CTZ-31a, D-36): parámetros `anticheat.jump_window_s` y `anticheat.max_invalid_distance_pct`, umbral de movimiento = `activity.auto_pause_speed_mps`, motor puro `Terrun.Engine/Tracks`, casos MT en `docs/qa/04-CASOS/` y nota sobre MT-04 | Ashley |
| 1.15 | 24/11/2026 | Programador de trabajos (CTZ-104, D-35): `job_run.last_finished_at` y reserva de 30 min, zona horaria AST, respuesta de `/internal/jobs/run`, tubería de procesamiento por etapas, `TokenCleanupJob`, variable `Jobs__Key`; subidas de un corredor serializadas con *advisory lock* (D-34) | Ashley |
| 1.14 | 24/11/2026 | Subida de actividades (CTZ-30, D-34): tablas M3/M4, restricción `EXCLUDE` contra la superposición (extensión `btree_gist`), `activity.max_duration_h`, contrato y validaciones de `POST /activities`, `record_type` con `km1`/`km5`/`km10` | Ashley |
| 1.13 | 24/11/2026 | Errores en el OpenAPI (CTZ-106, D-33): esquema `ApiProblem` y respuestas de error declaradas en cada operación (§3.1) | Ashley |
| 1.12 | 24/11/2026 | Perfil propio (CTZ-16, D-32): contrato de `GET /me` y `PATCH /me/profile` con semántica de *JSON merge patch*, validaciones del perfil, auditoría del cambio de `@handle` y módulo `Profiles/` | Ashley |
| 1.10 | 15/11/2026 | Autenticación (CTZ-14, D-26): contrato de registro, login, refresh, logout y verificación por código; errores `VERIFICATION_CODE_INVALID` y `CONSENT_REQUIRED`; evidencia del consentimiento; variables SMTP | Ashley |

Este documento detalla la implementación del diseño descrito en el **HLD v2.0** (alcance del MVP); lo posterior al MVP se describe en el HLD v1.2 post-MVP (`docs/01-HLD-v1.2-post-MVP.md`). Las decisiones de arquitectura, alcance y prioridades se justifican allí; aquí se especifica *cómo* se construye.

**Convención de idioma:** todos los identificadores técnicos (código, tablas, columnas, rutas, JSON, códigos de error) están en **inglés**; las explicaciones, en español. El glosario que relaciona cada concepto del dominio con su nombre en el código está en `docs/04-ESTANDARES-DESARROLLO.md` §1.3.

# 1. Estructura del código

## 1.1 Repositorio

```text
terrun/
├── backend/          .NET 10 API (Ashley; Rowlis en funciones puntuales)
├── mobile/           React Native + Expo app (Jorge, Rowlis)
├── docs/             HLD, LLD, backlog, estado, bitácora, QA
├── scripts/          utilidades (diagramas, documentos, configuración)
└── .github/          CI, plantillas de issue y de PR
```

Ramas: `main` y `development` protegidas (solo por PR con los checks `autoria`, `integridad`, `backend` y `mobile` en verde, D-49; sin push directo, forzado ni borrado; cambios en `.github/` solo de Ashley, D-20). Ramas de trabajo `feat/CTZ-<n>-short-description`, `fix/...`, `docs/...`, `chore/...`. Commits en inglés con formato Conventional Commits y ámbitos `api`, `db`, `engine`, `territory`, `auth`, `social`, `app`, `gps`, `map`, `ui`, `qa`, `docs`, `ci`.

## 1.2 Backend (.NET 10)

```text
backend/
├── Terrun.slnx
├── src/
│   ├── Terrun.Api/              host: Program.cs, middleware, Swagger, DI
│   │   ├── Modules/
│   │   │   ├── Identity/                 Controllers, Services, Contracts, Validators
│   │   │   ├── Profiles/                 /me and /me/profile (CTZ-16)
│   │   │   ├── Activities/
│   │   │   ├── Territory/
│   │   │   ├── Social/
│   │   │   ├── Clubs/
│   │   │   ├── Gamification/
│   │   │   ├── Leaderboards/
│   │   │   ├── Notifications/
│   │   │   ├── Moderation/
│   │   │   └── Platform/                 settings, health, legal documents (D-19)
│   │   ├── Web/                          cross-cutting: /api/v1 prefix, errors (§3.4), validation,
│   │   │                                 rate limit, security headers, request logs (D-24)
│   │   └── Jobs/                         background services (§6)
│   ├── Terrun.Domain/           entities, enums, domain exceptions
│   ├── Terrun.Infrastructure/   DbContext, EF configurations, migrations,
│   │                                     email, push, R2 storage, Google/Apple auth
│   └── Terrun.Engine/           PURE library (no EF, no HTTP):
│       ├── Geo/                          haversine, densify, simplify
│       ├── Metrics/                      distance, pace, elevation, calories, splits, records
│       ├── AntiCheat/                    rules and verdict
│       ├── Territory/                    H3, cell mask, conquest, ownership
│       └── Progression/                  XP, level, streaks, achievement rules
└── tests/
    ├── Terrun.Engine.Tests/     unit tests (hand-calculated cases)
    └── Terrun.Api.Tests/        integration tests with Testcontainers (real PostGIS)
```

**Reglas de dependencia:** `Api → Infrastructure → Domain`; `Api → Engine`; `Engine` no depende de ningún otro proyecto. Un módulo no accede directamente a las tablas de otro: usa su servicio (`ITerritoryService`, `IGamificationService`, etc.).

**Patrones:** controladores delgados → servicio de aplicación → EF Core (el `DbContext` actúa como unidad de trabajo); validación con FluentValidation; errores con `ProblemDetails`; opciones tipadas para la configuración; `TimeProvider` inyectable (el reloj de la app) para probar fechas.

## 1.3 App móvil (React Native + Expo)

```text
mobile/
├── app/                                  routes (Expo Router)
│   ├── (auth)/                           welcome, register, login, verify-email, forgot-password
│   ├── (tabs)/                           map, feed, record, clubs, profile
│   ├── activity/[id].tsx                 detail; activity/[id]/edit.tsx
│   ├── zone/[h3].tsx
│   ├── user/[id].tsx
│   ├── club/[id].tsx
│   └── settings/                         preferences, privacy, account, shoes
└── src/
    ├── api/            HTTP client, query hooks, types generated from OpenAPI (openapi-typescript)
    ├── recording/      location task, state machine, auto-pause, voice cues
    ├── storage/        expo-sqlite: local activities and upload queue
    ├── map/            MapLibre, hexagon layer, h3-js for provisional rendering
    ├── components/     design system (buttons, cards, inputs)
    ├── theme/          colors, typography, spacing tokens
    ├── i18n/           es.json (user-facing texts)
    ├── state/          Zustand: session and preferences
    └── utils/          pace, distance and date formatting
```

Los tipos TypeScript de la API se **generan desde el OpenAPI** del backend (`npm run api:types`). Ningún tipo de la API se escribe a mano: así se mantienen sincronizados los dos lados del contrato.

# 2. Modelo de datos

## 2.1 Convenciones

- PostgreSQL 16 con las extensiones `postgis`, `citext`, `pgcrypto` y `btree_gist` (esta última para la restricción `EXCLUDE` de `activity`, D-34).
- Tablas en singular y `snake_case`; las convenciones completas están en `docs/04-ESTANDARES-DESARROLLO.md` §2.3.
- Claves primarias `uuid` (`gen_random_uuid()`), salvo las tablas de alto volumen (`bigint` identity) y las zonas (índice H3 `bigint`).
- Fechas `timestamptz` en UTC con sufijo `_at`. Distancias en metros, tiempos en segundos, ritmos en segundos por km.
- Geometrías en `geography` (SRID 4326).
- Enumeraciones como tipos `enum` de PostgreSQL, mapeados a enums de C#.
- Toda tabla mutable tiene `created_at`; las editables, además, `updated_at`. Los mantiene un interceptor de EF con el reloj inyectable (`TimeProvider`); el default `now()` de la BD solo cubre inserciones hechas fuera de EF.

## 2.2 Diagrama entidad-relación (núcleo)

![Modelo entidad-relación](diagramas/06-er-nucleo.png)

## 2.3 Diccionario de datos

### M1 — Identidad y cuenta

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `app_user` | `id uuid`, `email citext`, `is_email_verified bool`, `password_hash text null`, `role user_role` (runner, moderator, admin), `status user_status` (active, suspended, deleted), `security_version int` (claim `sv`, §7.1; empieza en 1), `last_login_at`, `deleted_at`, `created_at`, `updated_at` | PK `id`; UK `email`; `password_hash` nulo solo si existe un `external_login` |
| `external_login` | `id uuid`, `user_id uuid`, `provider login_provider` (google, apple), `subject text` (claim `sub`), `email citext`, `created_at` | FK → app_user (cascade); UK (`provider`, `subject`) |
| `refresh_token` | `id uuid`, `user_id uuid`, `token_hash bytea` (SHA-256), `family_id uuid`, `expires_at`, `revoked_at`, `replaced_by uuid`, `ip inet`, `device text`, `created_at` | UK `token_hash`; índice (`user_id`, `revoked_at`); índice `family_id` (revocar la familia, §7.1) |
| `verification_token` | `id uuid`, `user_id uuid`, `type token_type` (email_verification, password_reset), `token_hash bytea` (SHA-256 del usuario y el código de 6 dígitos), `expires_at`, `used_at`, `attempt_count smallint`, `created_at` | UK `token_hash`; índice (`user_id`, `type`); vigencia de 24 h (verificación) y 1 h (restablecimiento); el código deja de servir tras 5 intentos fallidos (D-26) |
| `legal_document` | `id uuid`, `type legal_document_type` (terms, privacy), `version text`, `url text`, `effective_from timestamptz` | UK (`type`, `version`) |
| `consent` | `id uuid`, `user_id uuid`, `legal_document_id uuid`, `accepted_at`, `method consent_method` (registration, settings), `app_version varchar(20)`, `ip inet` | UK (`user_id`, `legal_document_id`); evidencia de cuándo, cómo y desde dónde se aceptó cada versión (Ley 172-13) |

### M2 — Perfil y preferencias

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `profile` | `user_id uuid`, `display_name varchar(60)`, `handle citext` (@user), `photo_url text`, `bio varchar(300)`, `city varchar(80)`, `country char(2)`, `birth_date date`, `sex sex` (female, male, other, undisclosed), `weight_kg numeric(5,2)`, `height_cm smallint`, `is_private bool`, `updated_at` | PK/FK `user_id`; UK `handle`; CHECK `weight_kg` entre 25 y 300 |
| `user_preference` | `user_id uuid`, `units unit_system` (metric, imperial), `default_visibility visibility` (public, followers, private), `is_auto_pause_enabled bool`, `is_voice_cues_enabled bool`, `voice_cue_interval_km numeric(4,2)`, `notify_zone_stolen bool`, `notify_kudos bool`, `notify_comments bool`, `notify_followers bool`, `notify_challenges bool`, `updated_at` | PK/FK `user_id`; por defecto: metric, followers, auto-pausa activada, avisos cada 1 km |
| `privacy_zone` | `id uuid`, `user_id uuid`, `name varchar(40)`, `center geography(Point)`, `radius_m smallint`, `created_at` | CHECK `radius_m` entre 100 y 1000; máximo 5 por usuario |
| `user_stats` | `user_id uuid`, `total_distance_m bigint`, `total_time_s bigint`, `total_activities int`, `zones_conquered int`, `zones_owned int`, `total_steals int`, `total_xp int`, `level smallint`, `current_streak_weeks smallint`, `longest_streak_weeks smallint`, `last_activity_at` | PK/FK `user_id`; tabla desnormalizada que actualiza el procesador; acelera perfiles y rankings |

### M3 — Actividades

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `activity` | `id uuid`, `user_id uuid`, `client_id uuid`, `type activity_type` (run, jog, walk), `title varchar(80)`, `description varchar(500)`, `visibility visibility`, `status activity_status` (pending, processing, processed, in_review, rejected, failed), `status_reason text`, `started_at`, `ended_at`, `elapsed_time_s int`, `moving_time_s int`, `distance_m numeric(10,2)`, `avg_pace_s_per_km int`, `max_speed_mps numeric(5,2)`, `elevation_gain_m numeric(7,1)`, `elevation_loss_m numeric(7,1)`, `calories int`, `route geography(LineString)` (simplificada), `shoe_id uuid null`, `new_zones smallint`, `xp_earned int`, `attempts smallint`, `device text`, `app_version text`, `created_at`, `processed_at`, `updated_at` | UK (`user_id`, `client_id`) → idempotencia; índices (`user_id`, `started_at` desc), parcial (`created_at`) WHERE `status = 'pending'`, GIST (`route`); CHECK `ended_at > started_at`; `EXCLUDE USING gist (user_id WITH =, tstzrange(started_at, ended_at) WITH &&) WHERE status NOT IN ('rejected', 'failed')` → sin superposición (D-34). Las métricas, la ruta y los resultados quedan nulos hasta que los calcula el procesador |
| `gps_point` | `activity_id uuid`, `seq int`, `segment smallint`, `recorded_at timestamptz`, `lat double precision`, `lon double precision`, `altitude_m real`, `accuracy_m real`, `speed_mps real`, `is_discarded bool`, `discard_reason discard_reason` | PK (`activity_id`, `seq`); FK cascade; `segment` cambia en cada pausa |
| `split` | `activity_id uuid`, `number smallint`, `distance_m numeric(7,2)`, `duration_s int`, `pace_s_per_km int`, `elevation_m numeric(6,1)` | PK (`activity_id`, `number`); el último split puede ser parcial |
| `personal_record` | `id uuid`, `user_id uuid`, `type record_type` (km1, km5, km10, half_marathon, marathon, longest), `value numeric(10,2)` (segundos o metros), `activity_id uuid`, `achieved_at` | UK (`user_id`, `type`); conserva el récord vigente |

### M4 — Equipamiento

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `shoe` | `id uuid`, `user_id uuid`, `brand varchar(40)`, `model varchar(60)`, `nickname varchar(40)`, `initial_distance_m int`, `total_distance_m bigint`, `retirement_km smallint` (700 por defecto), `is_default bool`, `retired_at`, `created_at` | Índice único parcial (`user_id`) WHERE `is_default` |

### M5 — Territorio

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `zone` | `h3 bigint` (res 9), `polygon geography(Polygon)`, `center geography(Point)`, `neighborhood_id uuid null`, `city varchar(80)`, `country char(2)`, `total_conquerors int`, `created_at` | PK `h3`; FK `neighborhood_id`; GIST (`polygon`); se crea bajo demanda y se asigna al barrio que contiene su `center` |
| `neighborhood` | `id uuid`, `name varchar(80)`, `slug citext`, `city varchar(80)`, `country char(2)`, `boundary geography(MultiPolygon)`, `source neighborhood_source` (one, osm, manual), `created_at`, `updated_at` | UK (`country`, `city`, `slug`); GIST (`boundary`) |
| `neighborhood_ruler` | `neighborhood_id uuid`, `ruler_id uuid null`, `zones_owned int`, `ruler_since timestamptz`, `recalculated_at`, `version int` | PK/FK `neighborhood_id`; índice (`ruler_id`) |
| `cell_visit` | `id bigint identity`, `user_id uuid`, `activity_id uuid`, `zone_h3 bigint`, `cell_h3 bigint` (res 10), `position smallint` (0–6), `visit_date date` | UK (`activity_id`, `cell_h3`); índices (`zone_h3`, `visit_date`), (`user_id`, `zone_h3`); base del cálculo de dominio |
| `zone_progress` | `user_id uuid`, `zone_h3 bigint`, `cell_mask smallint` (bits 0–6), `visited_cells smallint` (columna generada: bits en 1), `first_visit_at`, `last_visit_at` | PK (`user_id`, `zone_h3`); CHECK `cell_mask` entre 0 y 127 |
| `conquest` | `id uuid`, `user_id uuid`, `zone_h3 bigint`, `activity_id uuid null` (la actividad que completó el umbral; nulo si se borró y la zona sigue conquistada), `conquered_at` | UK (`user_id`, `zone_h3`): una conquista por usuario y zona |
| `zone_ownership` | `zone_h3 bigint`, `owner_id uuid null`, `owner_club_id uuid null` (diferido a CTZ-100 en P2: en CTZ-69 un corredor puede pertenecer a varios clubes y el territorio de un club se calcula sobre las zonas dominadas por sus miembros activos), `owner_points int`, `owned_since timestamptz`, `recalculated_at`, `version int` | PK/FK `zone_h3`; índice (`owner_id`); el recálculo bloquea la fila (`FOR UPDATE`, D-43) y `version` sube en cada cambio de dueño |
| `zone_event` | `id bigint identity`, `zone_h3 bigint null`, `neighborhood_id uuid null`, `type zone_event_type` (ownership_gained, stolen, defended, lost_inactivity, ruler_gained, ruler_lost), `user_id uuid null`, `previous_owner_id uuid null`, `activity_id uuid null`, `points int`, `occurred_at` | Índices (`zone_h3`, `occurred_at` desc), (`neighborhood_id`, `occurred_at` desc), (`previous_owner_id`); CHECK: `ruler_gained`/`ruler_lost` llevan `neighborhood_id` (y la zona cuyo cambio movió la corona, o ninguna si fue el trabajo nocturno), los demás tipos llevan `zone_h3` y no `neighborhood_id` (D-72) |

### M6 — Social

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `follow` | `follower_id uuid`, `followee_id uuid`, `status follow_status` (pending, accepted), `created_at`, `accepted_at` | PK (`follower_id`, `followee_id`); CHECK follower ≠ followee; índice (`followee_id`, `status`) |
| `kudos` | `activity_id uuid`, `user_id uuid`, `created_at` | PK (`activity_id`, `user_id`) |
| `comment` | `id uuid`, `activity_id uuid`, `user_id uuid`, `body varchar(500)`, `created_at`, `edited_at`, `deleted_at` | Índice (`activity_id`, `created_at`) |
| `user_block` | `blocker_id uuid`, `blocked_id uuid`, `created_at` | PK (`blocker_id`, `blocked_id`); bloquear elimina el seguimiento en ambos sentidos |
| `report` | `id uuid`, `reporter_id uuid`, `target_type report_target` (user, activity, comment, club), `target_id uuid`, `reason report_reason` (spam, harassment, cheating, inappropriate, other), `details varchar(500)`, `status report_status` (open, in_review, resolved, dismissed), `resolved_by uuid`, `resolution text`, `created_at`, `resolved_at` | Índice (`status`, `created_at`); UK (`reporter_id`, `target_type`, `target_id`) |

### M7 — Clubes

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `club` | `id uuid`, `name varchar(60)`, `slug citext`, `invite_code citext`, `description varchar(500)`, `city varchar(80)`, `photo_url text`, `privacy club_privacy` (open, approval_required), `creator_id uuid`, `member_count int`, `created_at`, `updated_at` | UK `slug`; UK `invite_code` (solo se expone a miembros activos y rota al expulsar a un miembro); CHECK `member_count >= 0`; índice (`city`) |
| `club_member` | `club_id uuid`, `user_id uuid`, `role club_role` (admin, member), `status member_status` (pending, active), `joined_at` | PK (`club_id`, `user_id`); índice (`user_id`, `status`); al menos un admin activo por club; un miembro `pending` solo puede tener rol `member` |

### M8 — Gamificación

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `xp_transaction` | `id bigint identity`, `user_id uuid`, `reason xp_reason` (distance, conquest, ownership, steal, achievement, challenge, adjustment), `amount int` (negativo en un `adjustment`), `activity_id uuid null`, `reference varchar(80)` (`activity:<id>`, `conquest:<id>`, `ownership:<evento>`, `steal:<evento>`, `revert:<transacción>`), `created_at` | UK (`user_id`, `reason`, `reference`) → no se otorga dos veces lo mismo |
| `achievement` | `id uuid`, `code varchar(40)`, `name varchar(60)`, `description varchar(200)`, `icon text`, `category achievement_category` (distance, territory, consistency, social, special), `rule jsonb`, `xp int`, `is_active bool`, `sort_order smallint` | UK `code`; ejemplo de `rule`: `{"metric":"zones_conquered","threshold":10}` |
| `user_achievement` | `user_id uuid`, `achievement_id uuid`, `earned_at`, `activity_id uuid null` | PK (`user_id`, `achievement_id`) |
| `challenge` | `id uuid`, `title varchar(80)`, `description varchar(500)`, `metric challenge_metric` (distance_m, activities, zones_conquered, zones_owned), `goal numeric(12,2)`, `starts_at`, `ends_at`, `xp int`, `club_id uuid null`, `created_by uuid null` (nulo = la semilla del sistema), `is_active bool`, `recurrence_days smallint null` (D-47: al terminar se abre la siguiente edición) | CHECK `ends_at > starts_at`, `goal > 0`; `club_id` nulo = reto global |
| `challenge_participant` | `challenge_id uuid`, `user_id uuid`, `progress numeric(12,2)`, `joined_at`, `completed_at` | PK (`challenge_id`, `user_id`) |

### M9 — Rankings

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `leaderboard_snapshot` | `id bigint identity`, `period leaderboard_period` (week, month), `period_start date` (lunes o día 1, calendario del juego), `metric leaderboard_metric` (zones_owned, zones_conquered, distance_m, xp), `scope leaderboard_scope` (global, neighborhood, club), `scope_ref uuid null` (el barrio o el club; sin FK: al borrar un club se borran sus filas), `user_id uuid`, `rank int`, `value numeric(14,2)`, `created_at` | UK (`period`, `period_start`, `metric`, `scope`, `scope_ref`, `user_id`) con `NULLS NOT DISTINCT`; índice por (`period`, `period_start`, `metric`, `scope`, `scope_ref`, `rank`). El ranking del periodo en curso se calcula en vivo; el snapshot guarda los periodos cerrados (D-78) |

### M10 — Notificaciones

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `push_device` | `id uuid`, `user_id uuid`, `expo_token varchar(200)`, `platform device_platform` (android, ios), `is_active bool`, `last_used_at`, `created_at` | UK `expo_token` (un teléfono = un corredor a la vez); índice parcial (`user_id`) WHERE `is_active` |
| `push_ticket` | `id varchar(100)` (id del ticket de Expo), `device_id uuid`, `created_at` | PK `id`; índice (`created_at`). Se guarda hasta consultar su recibo, donde Expo informa la mayoría de los tokens muertos (D-45) |
| `notification` | `id uuid`, `user_id uuid`, `type notification_type` (zone_stolen, zone_owned, neighborhood_ruler_gained, neighborhood_ruler_lost, kudos, comment, new_follower, follow_request, achievement, challenge_completed, challenge_new, club, system), `title varchar(80)`, `body varchar(200)`, `data jsonb` (enlace interno), `read_at`, `push_sent_at`, `push_attempts smallint`, `created_at` | Índices (`user_id`, `created_at` desc), parcial (`created_at`) WHERE `push_sent_at IS NULL`. Funciona como *outbox* del envío push |

### M12 — Moderación y auditoría

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `activity_review` | `id uuid`, `activity_id uuid`, `violated_rules jsonb`, `status review_status` (pending, approved, rejected), `reviewer_id uuid`, `note text`, `created_at`, `resolved_at` | UK `activity_id` |
| `audit_log` | `id bigint identity`, `user_id uuid null`, `action varchar(60)`, `entity varchar(40)`, `entity_id text`, `data jsonb`, `ip inet`, `occurred_at` | Solo inserción: un trigger rechaza UPDATE, DELETE y TRUNCATE; FK → app_user (restrict: el usuario se anonimiza, nunca se borra, §4.5); índice (`user_id`, `occurred_at`). Se crea en CTZ-13 para que el login (CTZ-14) registre desde el inicio |

### M13 — Configuración

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `system_setting` | `key varchar(80)`, `value jsonb`, `description text`, `is_public bool`, `updated_by uuid`, `updated_at` | PK `key`; los parámetros con `is_public = true` se exponen a la app |
| `job_run` | `name varchar(60)`, `last_started_at`, `last_finished_at`, `last_succeeded_at`, `last_error text` | PK `name`; lo actualiza el programador de trabajos (§6, D-25, D-35). Un trabajo está en curso si `last_started_at` es posterior a `last_finished_at` y tiene menos de 30 minutos |

**Total: 43 tablas.**

## 2.4 Parámetros iniciales del sistema

| Clave | Valor | Uso |
|---|---|---|
| `territory.zone_resolution` | 9 | Resolución H3 de una zona |
| `territory.conquest_threshold` | 5 | Sub-celdas (de 7) necesarias para conquistar |
| `territory.ownership_window_days` | 30 | Ventana de los puntos de dominio |
| `territory.min_ownership_points` | 3 | Puntos mínimos para ser dueño |
| `territory.densify_step_m` | 10 | Paso de interpolación de la ruta |
| `territory.min_zones_for_ruler` | 3 | Zonas dominadas mínimas para ser rey o reina de un barrio |
| `territory.at_risk_days` | 7 | Una zona dominada está en riesgo si sus puntos empiezan a vencer en estos días (D-43) |
| `territory.at_risk_margin` | 2 | Una zona dominada está en riesgo si el segundo corredor está a estos puntos o menos (D-43) |
| `anticheat.max_accuracy_m` | 30 | Precisión GPS máxima aceptada, en metros (la usa la app en la distancia en vivo); público (D-98) |
| `anticheat.max_speed_kmh` | 25 | Velocidad máxima de un tramo |
| `anticheat.min_pace_s_per_km` | 150 | Ritmo sostenido sospechoso (2:30 min/km) |
| `anticheat.min_duration_s` | 180 | Duración mínima para sumar territorio |
| `anticheat.max_jump_m` | 200 | Salto máximo dentro de `anticheat.jump_window_s` |
| `anticheat.jump_window_s` | 5 | Ventana de un salto de GPS, en segundos (D-36) |
| `anticheat.max_invalid_distance_pct` | 20 | Porcentaje de la distancia en tramos inválidos que manda una actividad a revisión (D-36) |
| `activity.max_points` | 30000 | Máximo de puntos por actividad |
| `activity.max_duration_h` | 24 | Duración máxima de una actividad, en horas (D-34); público |
| `activity.auto_pause_speed_mps` | 0.5 | Umbral de auto-pausa (lo usa la app) |
| `activity.auto_pause_delay_s` | 10 | Segundos por debajo de `activity.auto_pause_speed_mps` antes de pausar (lo usa la app); público |
| `activity.auto_resume_speed_mps` | 1.0 | Velocidad por encima de la cual se reanuda una auto-pausa, en m/s (lo usa la app); público |
| `activity.distance_smoothing_m2s3` | 0.0 | Suavizado de la distancia oficial, en m²/s³ (D-100): cuánto se admite que cambie la velocidad entre puntos. Más bajo suaviza más; `0` lo apaga. Acepta 0 y decimales |
| `xp.per_km` | 10 | XP por kilómetro |
| `xp.conquest` | 50 | XP por zona conquistada |
| `xp.ownership` | 30 | XP por obtener el dominio |
| `xp.steal` | 40 | XP por robar una zona |
| `xp.level_curve` | {"base":100,"exponent":1.5} | Curva de niveles: el nivel n + 1 empieza en base × n^exponent XP, redondeado hacia arriba; se empieza en nivel 1 (D-44); público |
| `calories.default_weight_kg` | 70 | Peso cuando el perfil no lo tiene |
| `map.max_zones_per_bbox` | 2000 | Máximo de zonas por consulta del mapa |
| `privacy.route_trim_m` | 200 | Metros que se ocultan al inicio y al final de una ruta vista por terceros (§7.2); público para que la app lo muestre en sus textos |

# 3. Contrato de la API REST

## 3.1 Convenciones

- Base: `https://<host>/api/v1`. JSON en `camelCase`; valores de enums en `snake_case`; unidades en el nombre del campo (`distanceM`, `durationS`). Los números van siempre como números JSON: un número escrito como texto responde `400` (D-42). Fechas ISO 8601 en UTC. Convenciones completas en `docs/04-ESTANDARES-DESARROLLO.md` §2.4.
- Autenticación: `Authorization: Bearer <jwt>`, salvo los endpoints marcados como públicos.
- Paginación por cursor: `?cursor=<opaque>&limit=20` (máximo 50). Respuesta: `{ "items": [...], "nextCursor": "..." | null }`.
- Errores en formato RFC 7807 (`application/problem+json`) con la extensión `code`, que es estable (§3.4).
- El OpenAPI declara los errores de cada operación con el esquema `ApiProblem` (`status`, `code` como enum del catálogo §3.4, `traceId` y `errors` por campo en los 400), para que los tipos de la app los incluyan (D-33). Toda operación declara `400`, `429` y `500`; las que reciben cuerpo, `413` y `415`; las protegidas, `401` (`INVALID_TOKEN`). Los errores propios de cada acción se declaran con `[ApiError(estado, códigos…)]` en el controlador, y la descripción de cada respuesta lista sus códigos.
- Límite de tasa: 100 solicitudes/min por usuario; `/auth/*`: 10/min por IP. Al excederlo se responde 429 con `Retry-After`.
- Documentación viva en `/swagger` (OpenAPI 3.1). El OpenAPI es la fuente de los tipos de la app.

## 3.2 Endpoints

Columna **P**: prioridad. **Rol**: `pub` = público, `aut` = cualquier usuario autenticado, `mod` = moderador, `adm` = administrador.

### Identidad y cuenta (M1)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| POST | `/auth/register` | pub | Crea la cuenta (correo, contraseña, nombre visible, `@handle` y aceptación de los términos y la privacidad vigentes), inicia la sesión y envía el código de verificación (§3.3) | P0 |
| POST | `/auth/verify-email` | pub | Confirma el correo con el código de 6 dígitos recibido (D-26) | P0 |
| POST | `/auth/resend-verification` | pub | Reenvía el correo de verificación | P0 |
| POST | `/auth/login` | pub | Inicia sesión; devuelve el token de acceso y el refresh token | P0 |
| POST | `/auth/google` | pub | Inicia sesión o registra con un ID token de Google | P1 |
| POST | `/auth/apple` | pub | Inicia sesión o registra con un ID token de Apple | P2 |
| POST | `/auth/refresh` | pub | Rota el refresh token; si se reutiliza uno ya rotado, revoca toda la familia | P0 |
| POST | `/auth/logout` | aut | Revoca el refresh token actual | P0 |
| POST | `/auth/forgot-password` | pub | Envía un correo de restablecimiento (siempre responde 202) | P1 |
| POST | `/auth/reset-password` | pub | Cambia la contraseña con el código recibido, revoca todas las sesiones y, si el correo no estaba verificado, lo marca como verificado (D-65) | P1 |
| PUT | `/me/password` | aut | Cambia la contraseña (requiere la actual) | P2 |
| GET | `/legal/current` | pub | Términos y política de privacidad vigentes | P0 |
| POST | `/me/consents` | aut | Acepta una nueva versión de un documento legal | P0 |
| GET | `/me/export` | aut | Descarga un ZIP con todos los datos del usuario (JSON + GPX) | P2 |
| DELETE | `/me` | aut | Elimina la cuenta (requiere confirmación) | P2 |

### Perfil y preferencias (M2)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| GET | `/me` | aut | Usuario, perfil, preferencias y estadísticas propias | P0 |
| PATCH | `/me/profile` | aut | Actualiza el perfil | P0 |
| POST | `/me/photo/upload-url` | aut | URL firmada de R2 para subir la foto (tipo y tamaño fijos) | P1 |
| PUT | `/me/photo` | aut | Confirma la foto subida (la API la revisa en el bucket) | P1 |
| DELETE | `/me/photo` | aut | Quita la foto del perfil y del bucket | P1 |
| PUT | `/me/preferences` | aut | Actualiza las preferencias (CTZ-78; hasta entonces rigen las de por defecto de CTZ-16, D-64) | P1 |
| GET | `/me/privacy-zones` | aut | Lista las zonas de privacidad | P2 |
| POST | `/me/privacy-zones` | aut | Crea una zona de privacidad | P2 |
| DELETE | `/me/privacy-zones/{id}` | aut | Elimina una zona de privacidad | P2 |
| GET | `/users?search=` | aut | Busca usuarios por nombre o @handle | P2 |
| GET | `/users/{id}` | aut | Perfil público con estadísticas (respeta privacidad y bloqueos). P2 como su pantalla P-16 (CTZ-79) | P2 |

### Actividades (M3, M4, M11)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| POST | `/activities` | aut | Sube una actividad completa; idempotente por `clientId` (202) | P0 |
| GET | `/activities/{id}` | aut | Detalle, estado del procesamiento y resultados | P0 |
| PATCH | `/activities/{id}` | aut | Edita título, descripción, tipo, visibilidad y zapatilla (dueño) | P0 |
| DELETE | `/activities/{id}` | aut | Elimina la actividad y recalcula su territorio (dueño) | P0 |
| GET | `/activities/{id}/route` | aut | Ruta en GeoJSON; para terceros sin los primeros ni los últimos `privacy.route_trim_m` metros ni los puntos en sus zonas de privacidad (§7.2; las zonas de privacidad se aplican cuando exista su CRUD, CTZ-75, D-46) | P0 |
| GET | `/activities/{id}/splits` | aut | Splits por km | P0 |
| GET | `/activities/{id}/gpx` | aut | Exporta la actividad en GPX (dueño) | P2 |
| GET | `/me/activities` | aut | Historial propio (paginado, filtros por tipo y fecha) | P0 |
| GET | `/users/{id}/activities` | aut | Actividades visibles de otro usuario | P2 |
| GET | `/me/summary?period=week\|month\|year` | aut | Totales del periodo y comparación con el anterior | P0 |
| GET | `/me/personal-records` | aut | Récords personales | P2 |
| GET | `/me/shoes` | aut | Lista las zapatillas | P2 |
| POST | `/me/shoes` | aut | Registra una zapatilla | P2 |
| PATCH | `/me/shoes/{id}` | aut | Edita, marca como predeterminada o retira | P2 |
| DELETE | `/me/shoes/{id}` | aut | Elimina una zapatilla sin actividades | P2 |

### Territorio (M5)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| GET | `/zones?bbox=minLon,minLat,maxLon,maxLat` | aut | Zonas del área visible en GeoJSON, con el estado para el usuario | P0 |
| GET | `/zones/{h3}` | aut | Detalle: dueño, puntos, mi progreso (máscara), top 5 de los últimos 30 días | P0 |
| GET | `/zones/{h3}/events` | aut | Historial de robos y dominios de la zona | P1 |
| GET | `/me/territory` | aut | Totales: conquistadas, dominadas, en riesgo de perderse | P0 |
| GET | `/me/conquests` | aut | Zonas conquistadas (paginado, con la actividad que las conquistó) | P0 |
| GET | `/me/owned-zones` | aut | Zonas que domino, con margen de puntos y fecha de vencimiento | P1 |
| GET | `/users/{id}/territory` | aut | Territorio de otro usuario (zonas dominadas) | P2 |
| GET | `/neighborhoods[?bbox=]` | aut | Barrios del área visible, o todos sin `bbox` (selector de P-23) (GeoJSON `MultiPolygon`) con su rey o reina | P1 |
| GET | `/neighborhoods/{id}` | aut | Detalle: rey o reina, top 10 por zonas dominadas, mis zonas en el barrio | P1 |
| GET | `/me/neighborhoods` | aut | Barrios donde tengo zonas, mi posición y los títulos que tengo | P1 |

### Social (M6)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| POST | `/users/{id}/follow` | aut | Sigue o solicita seguir (si el perfil es privado) | P2 |
| DELETE | `/users/{id}/follow` | aut | Deja de seguir o cancela la solicitud | P2 |
| GET | `/users/{id}/followers` | aut | Seguidores | P2 |
| GET | `/users/{id}/following` | aut | Seguidos | P2 |
| GET | `/me/follow-requests` | aut | Solicitudes pendientes | P2 |
| POST | `/me/follow-requests/{userId}/accept` | aut | Acepta una solicitud | P2 |
| POST | `/me/follow-requests/{userId}/reject` | aut | Rechaza una solicitud | P2 |
| GET | `/feed` | aut | Muro: propias y de la comunidad (actividades públicas, conquistas, dominios y robos) mientras no exista `follow`; después, de las personas que sigo (cursor, D-46) | P1 |
| POST | `/activities/{id}/kudos` | aut | Da kudos | P2 |
| DELETE | `/activities/{id}/kudos` | aut | Quita el kudos | P2 |
| GET | `/activities/{id}/kudos` | aut | Lista quién dio kudos | P2 |
| GET | `/activities/{id}/comments` | aut | Lista los comentarios | P2 |
| POST | `/activities/{id}/comments` | aut | Comenta | P2 |
| DELETE | `/comments/{id}` | aut | Elimina un comentario (autor o dueño de la actividad) | P2 |
| POST | `/users/{id}/block` | aut | Bloquea | P2 |
| DELETE | `/users/{id}/block` | aut | Desbloquea | P2 |
| GET | `/me/blocked-users` | aut | Lista de bloqueados | P2 |
| POST | `/reports` | aut | Reporta un usuario, actividad, comentario o club | P2 |

### Clubes (M7)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| GET | `/clubs?search=&city=` | aut | Busca clubes | P1 |
| POST | `/clubs` | aut | Crea un club (el creador queda como admin) | P1 |
| GET | `/clubs/{id}` | aut | Detalle con totales | P1 |
| PATCH | `/clubs/{id}` | aut | Edita (admin del club) | P1 |
| DELETE | `/clubs/{id}` | aut | Elimina (admin del club) | P1 |
| POST | `/clubs/join` | aut | Se une con el código de invitación (queda activo de inmediato, incluso en clubes `approval_required`) | P1 |
| POST | `/clubs/{id}/members` | aut | Se une o solicita unirse | P1 |
| DELETE | `/clubs/{id}/members/me` | aut | Abandona el club | P1 |
| GET | `/clubs/{id}/members` | aut | Lista los miembros | P1 |
| PATCH | `/clubs/{id}/members/{userId}` | aut | Aprueba una solicitud o cambia el rol (admin del club) | P1 |
| DELETE | `/clubs/{id}/members/{userId}` | aut | Expulsa a un miembro y rota `invite_code` (admin del club) | P1 |
| GET | `/clubs/{id}/territory` | aut | Zonas dominadas por el club (GeoJSON) | P1 |
| GET | `/me/clubs` | aut | Mis clubes | P1 |

### Gamificación y rankings (M8, M9)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| GET | `/achievements` | aut | Catálogo con el estado propio (obtenido o no, progreso) | P1 |
| GET | `/users/{id}/achievements` | aut | Logros obtenidos por otro usuario | P1 |
| GET | `/me/xp` | aut | Nivel, XP para el siguiente nivel y movimientos de XP | P1 |
| GET | `/challenges?status=active\|upcoming\|finished` | aut | Lista retos (globales y de mis clubes) | P1 |
| GET | `/challenges/{id}` | aut | Detalle con mi progreso | P1 |
| POST | `/challenges/{id}/enrollment` | aut | Se inscribe | P1 |
| DELETE | `/challenges/{id}/enrollment` | aut | Abandona | P1 |
| GET | `/challenges/{id}/standings` | aut | Clasificación del reto | P1 |
| GET | `/leaderboards?metric=&period=&scope=&ref=&limit=` | aut | Ranking en vivo con mi posición (§3.3, D-78). Alcances `global`, `neighborhood` y `club`; `city` y `friends` son P2 | P1 |
| GET | `/leaderboards/history?metric=&period=&start=&scope=&ref=&limit=` | aut | Ranking de una semana o un mes cerrados (§3.3) | P1 |

### Notificaciones (M10)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| POST | `/me/devices` | aut | Registra el token push de Expo | P1 |
| DELETE | `/me/devices/{token}` | aut | Elimina el token (al cerrar sesión) | P1 |
| GET | `/me/notifications` | aut | Bandeja (cursor) | P1 |
| GET | `/me/notifications/unread-count` | aut | Contador para el ícono | P1 |
| POST | `/me/notifications/{id}/read` | aut | Marca una como leída | P1 |
| POST | `/me/notifications/read-all` | aut | Marca todas como leídas | P1 |

### Moderación, administración y sistema (M12, M13)

| Método | Ruta | Rol | Descripción | P |
|---|---|---|---|---|
| GET | `/admin/reviews` | mod | Actividades en revisión, las más antiguas primero (CTZ-77a, D-70) | P1 |
| POST | `/admin/reviews/{id}/resolve` | mod | Aprueba (la actividad se reprocesa y suma territorio) o rechaza (CTZ-77a, D-70) | P1 |
| GET | `/admin/reports` | mod | Reportes abiertos | P2 |
| POST | `/admin/reports/{id}/resolve` | mod | Resuelve o descarta; puede ocultar contenido o suspender | P2 |
| POST | `/admin/users/{id}/suspend` | mod | Suspende o reactiva a un usuario | P2 |
| PUT | `/admin/users/{id}/role` | adm | Cambia el rol | P2 |
| GET | `/admin/settings` | adm | Lista los parámetros del sistema (§3.3, D-76) | P0 |
| PUT | `/admin/settings/{key}` | adm | Cambia un parámetro (auditado). En producción, con `scripts/admin/settings.sh` | P0 |
| GET / POST / PUT / DELETE | `/admin/achievements[/{id}]` | adm | Administra el catálogo de logros (§3.3, D-77) | P1 |
| GET / POST / PUT / DELETE | `/admin/challenges[/{id}]` | adm | Administra los retos globales (§3.3, D-77); en producción, `scripts/admin/challenges.sh` (CTZ-73) | P1 |
| GET | `/admin/audit-log` | adm | Consulta la auditoría (filtros por usuario, acción y fecha) | P2 |
| POST | `/admin/account-deletions` | adm | Elimina la cuenta que lo pidió por correo (`{ email }`): la bloquea al momento y `AccountDeletionJob` la purga y anonimiza (§4.5, #219, D-73). En producción, `scripts/admin/delete-account.sh` | P1 |
| POST | `/admin/legal` | adm | Publica una nueva versión de un documento legal | P2 |
| POST | `/admin/neighborhoods/import` | adm | Carga o corrige límites de barrios (GeoJSON) y reasigna las zonas existentes (§3.3, #217, D-75). En producción, con `scripts/admin/import-neighborhoods.sh` | P1 |
| GET | `/settings/public` | pub | Parámetros que usa la app (auto-pausa, umbral de conquista) | P0 |
| GET | `/health` | pub | Salud de la API y de la base de datos | P0 |
| POST | `/internal/jobs/run` | clave | Ejecuta los trabajos programados vencidos; lo llama GitHub Actions cada hora con `X-Jobs-Key` (§6, D-25). Va bajo `/api/v1` como las demás (ruta completa `/api/v1/internal/jobs/run`), pero fuera de Swagger y de los tipos de la app | P0 |

**Total: 121 operaciones** (113 filas, más los cuatro métodos de cada uno de los dos CRUD de administración).

## 3.3 Ejemplos de contrato

**POST `/activities`**

```json
{
  "clientId": "9b2f6a7e-3c1d-4e8b-a1f2-5d6c7b8a9e01",
  "type": "run",
  "startedAt": "2026-11-21T10:02:11Z",
  "endedAt": "2026-11-21T10:41:37Z",
  "shoeId": null,
  "device": "iPhone 13 Pro / iOS 26.1",
  "appVersion": "0.3.0",
  "points": [
    { "seq": 0, "segment": 0, "recordedAt": "2026-11-21T10:02:11Z",
      "lat": 18.47186, "lon": -69.89123, "altitudeM": 21.4, "accuracyM": 6.0, "speedMps": 0.0 },
    { "seq": 1, "segment": 0, "recordedAt": "2026-11-21T10:02:13Z",
      "lat": 18.47191, "lon": -69.89117, "altitudeM": 21.6, "accuracyM": 5.0, "speedMps": 2.9 }
  ]
}
```

Respuestas: `202 Accepted` con `{ "id": "...", "status": "pending" }`; si el `clientId` ya existe, `200 OK` con el mismo cuerpo y el estado actual de la actividad (idempotencia, MT-09; se comprueba antes que cualquier otra regla); `409 ACTIVITY_OVERLAP`; `413 PAYLOAD_TOO_LARGE`; `400 VALIDATION_ERROR`.

Reglas (CTZ-30, D-34):

- `clientId` (UUID del teléfono, no vacío) y `type` (`run`, `jog`, `walk`) obligatorios. `endedAt` posterior a `startedAt`, no más de 5 minutos en el futuro y con una duración de hasta `activity.max_duration_h` horas.
- `points`: de 2 a `activity.max_points` (por encima, `413`). Cada punto lleva `lat` (−90 a 90) y `lon` (−180 a 180); `seq` crece estrictamente; `segment` empieza en 0 y nunca baja (cambia en cada pausa, §5.1); `recordedAt` dentro de [`startedAt`, `endedAt`]; `altitudeM`, `accuracyM` y `speedMps` son opcionales y no negativos. Si un punto falla, `errors.points` dice el primero que falla.
- `shoeId` opcional; si no es una zapatilla del corredor, `400` con `errors.shoeId`. `device` hasta 100 caracteres y `appVersion` hasta 20.
- Superposición: una actividad no puede solaparse en el tiempo con otra del mismo corredor, salvo las `rejected` o `failed`; puede empezar justo cuando termina otra. La garantiza la restricción `EXCLUDE`, así que dos subidas simultáneas no pasan las dos.
- La visibilidad de la actividad se toma de `user_preference.default_visibility` al subirla. Las métricas oficiales las calcula el procesador (§4.1).
- Cuerpo de hasta 8 MB (§7.3); 30.000 puntos ocupan unos 4 MB. Un `400` por un valor que no se puede convertir (por ejemplo, una fecha mal escrita) se reporta en `errors` con la ruta del campo (`startedAt`, `points[3].lat`) y un mensaje neutro, sin detalles internos.

**POST `/auth/register`** (CTZ-14, D-26)

```json
{
  "email": "ashley@example.com",
  "password": "Corre-Piantini-2026!",
  "displayName": "Ashley",
  "handle": "ashley",
  "acceptedLegalDocumentIds": ["<id de los términos vigentes>", "<id de la privacidad vigente>"],
  "appVersion": "0.3.0",
  "device": "Pixel 8 / Android 15"
}
```

- Contraseña: de 10 a 128 caracteres y fuera de las 10.000 más comunes. `@handle`: de 3 a 30 letras minúsculas, dígitos, `_` o `.` (se guarda sin la `@`, sin distinguir mayúsculas). Nombre visible: hasta 60 caracteres.
- Respuestas: `201 Created` con la sesión (igual que el login) y el correo sin verificar; `400 VALIDATION_ERROR` (con `errors` por campo); `400 CONSENT_REQUIRED`; `409 EMAIL_ALREADY_REGISTERED`; `409 HANDLE_TAKEN`. El código llega por correo y se confirma en P-04.

**POST `/auth/login`** (`{ "email", "password", "device"? }`), **POST `/auth/refresh`** (`{ "refreshToken", "device"? }`): `200 OK` con

```json
{
  "accessToken": "eyJ...",
  "accessTokenExpiresAt": "2026-11-21T10:17:11Z",
  "refreshToken": "Q2xh...",
  "refreshTokenExpiresAt": "2026-12-21T10:02:11Z",
  "user": { "id": "...", "email": "ashley@example.com", "displayName": "Ashley", "handle": "ashley", "isEmailVerified": false, "role": "runner" }
}
```

Errores: `401 INVALID_CREDENTIALS` (login), `401 INVALID_TOKEN` (refresh vencido, revocado o reutilizado), `403 USER_SUSPENDED`. **POST `/auth/logout`** (`{ "refreshToken" }`, con token de acceso): `204`. **POST `/auth/verify-email`** (`{ "email", "code" }`): `204` o `400 VERIFICATION_CODE_INVALID`. **POST `/auth/resend-verification`** (`{ "email" }`): siempre `202`, exista o no la cuenta; envía un código nuevo como máximo una vez por minuto e invalida el anterior.

**GET `/me`** (CTZ-16): `200 OK` con todo lo que necesitan P-15 y P-17 en una sola llamada. El usuario sale siempre del token; no hay `id` en la ruta.

```json
{
  "user": { "id": "...", "email": "ashley@example.com", "isEmailVerified": true, "role": "runner", "createdAt": "2026-11-15T21:40:00Z" },
  "profile": { "displayName": "Ashley", "handle": "ashley", "photoUrl": null, "bio": null, "city": "Santo Domingo", "country": "DO",
               "birthDate": "1999-05-10", "sex": "female", "weightKg": 61.5, "heightCm": 165, "isPrivate": false, "updatedAt": "2026-11-24T14:02:11Z" },
  "preferences": { "units": "metric", "defaultVisibility": "followers", "isAutoPauseEnabled": true, "isVoiceCuesEnabled": true, "voiceCueIntervalKm": 1.0,
                   "notifyZoneStolen": true, "notifyKudos": true, "notifyComments": true, "notifyFollowers": true, "notifyChallenges": true },
  "stats": { "totalDistanceM": 0, "totalTimeS": 0, "totalActivities": 0, "zonesConquered": 0, "zonesOwned": 0, "totalSteals": 0,
             "totalXp": 0, "level": 1, "currentStreakWeeks": 0, "longestStreakWeeks": 0, "lastActivityAt": null }
}
```

**PATCH `/me/profile`** (CTZ-16, D-32): *JSON merge patch* (RFC 7396). Un campo que no viene queda igual; un `null` explícito (o un texto en blanco) borra un campo opcional. Campos: `displayName`, `handle`, `bio`, `city`, `country`, `birthDate`, `sex`, `weightKg`, `heightCm`, `isPrivate`. Responde `200 OK` con el mismo cuerpo de `GET /me`.

- `displayName`: hasta 60 caracteres, no se puede borrar. `handle`: mismas reglas del registro, no se puede borrar; puede cambiarse cuando esté libre y cada cambio queda en `audit_log` (`handle_changed`). `bio` hasta 300 y `city` hasta 80 caracteres. `country`: ISO 3166-1 alfa-2 (se guarda en mayúsculas). `birthDate`: desde 1900 y con 18 años cumplidos (D-28). `sex`: `female`, `male`, `other` o `undisclosed`, no se puede borrar. `weightKg`: de 25 a 300 con hasta 2 decimales. `heightCm`: de 100 a 250. `isPrivate`: no se puede borrar.
- La foto **no** se cambia aquí: llega con `/me/photo/upload-url` y `PUT /me/photo` (CTZ-105), para no aceptar URL externas. Un `photoUrl` en el cuerpo se ignora.
- Errores: `400 VALIDATION_ERROR` (con `errors` por campo), `409 HANDLE_TAKEN`, `401` sin token.

**Foto de perfil** (CTZ-105, D-50): la app sube la imagen directo al bucket de R2; la API nunca recibe los bytes.

1. **POST `/me/photo/upload-url`** `{ "contentType": "image/jpeg", "sizeBytes": 183402 }` → `200 OK` `{ uploadUrl, method: "PUT", headers: { "Content-Type", "Content-Length" }, key, expiresAt }`. `contentType`: `image/jpeg`, `image/png` o `image/webp`; `sizeBytes` de 1 a `Photos__MaxBytes` (5 MB). La URL vale `Photos__UploadUrlMinutes` (5 min), sirve solo para la clave `profiles/{userId}/{uuid}.{jpg|png|webp}` (una nueva en cada subida) y lleva firmados el tipo y el tamaño exacto: el bucket rechaza (`403`) otro tipo, otro tamaño, otra clave o una URL vencida.
2. La app hace `PUT uploadUrl` con esas cabeceras y la imagen como cuerpo.
3. **PUT `/me/photo`** `{ "key": "profiles/.../....jpg" }` → `200 OK` con el cuerpo de `GET /me`. La API exige que la clave sea del propio usuario y del formato de arriba, y revisa el archivo en el bucket (que exista, tipo permitido, tamaño ≤ máximo; si no cumple, lo borra). Solo entonces `profile.photo_url` guarda la **clave** y se borra la foto anterior del bucket. Repetir la misma clave no cambia nada.
- **DELETE `/me/photo`** → `204` (también si no había foto): quita la foto del perfil y borra el archivo.
- `photoUrl` en las respuestas = `R2__PublicBaseUrl` + `/` + clave (bucket público con caché de Cloudflare, §7.2: la foto la ve todo el mundo, también en perfiles privados).
- Errores: `400 VALIDATION_ERROR` (tipo o tamaño no permitido; clave ajena, inventada, sin archivo o con un archivo que no es imagen), `401` sin token, `503 SERVICE_UNAVAILABLE` si R2 no está configurado, rechaza las llaves o no responde. `DELETE /me/photo` quita la foto del perfil aunque el bucket falle (el archivo queda).

**Lectura y edición de actividades** (CTZ-32, D-38)

- **Visibilidad (§7.2):** el dueño ve todas sus actividades, en cualquier estado. Los demás solo ven las `processed` con visibilidad `public` de corredores sin perfil privado (D-46); `followers` es solo del dueño hasta que exista `follow` (parte social, P2). Lo que no existe y lo que no se puede ver responden igual: `404 NOT_FOUND`.
- **GET `/activities/{id}`:** `200` con `id`, `owner { id, displayName, handle }`, `isOwner`, `type`, `title`, `description`, `visibility`, `status`, `statusReason` (`anticheat`, `too_short`, `processing_failed` o `null`), `startedAt`, `endedAt`, las métricas (`elapsedTimeS`, `movingTimeS`, `distanceM`, `avgPaceSPerKm`, `maxSpeedMps`, `elevationGainM`, `elevationLossM`, `calories`; nulas mientras la actividad está `pending`), `newZones`, `xpEarned`, `createdAt` y `processedAt`. `shoeId`, `device` y `appVersion` solo se le devuelven al dueño.
- **GET `/activities/{id}/route`:** GeoJSON `{ "type": "Feature", "geometry": { "type": "LineString", "coordinates": [[lon, lat], …] } | null, "properties": { "isTrimmed", "trimM" } }`. El dueño recibe la ruta completa; los demás, sin los primeros ni los últimos `privacy.route_trim_m` metros, y `geometry: null` si la ruta mide `2 × privacy.route_trim_m` o menos (MT-21). También es `null` mientras la actividad no está procesada.
- **GET `/activities/{id}/splits`:** `[{ number, distanceM, durationS, paceSPerKm, elevationM }]` en orden.
- **GET `/me/activities?type=&from=&to=&limit=&cursor=`:** historial propio (todos los estados), del más reciente al más antiguo; `from` incluido y `to` excluido sobre `startedAt`; `limit` de 1 a 50 (20 por defecto); `{ items, nextCursor }`. Un `cursor` inválido responde `400` en `errors.cursor`.
- **GET `/me/summary?period=week|month|year`** (obligatorio): `{ period, current, previous }`, cada uno con `from`, `to`, `activities`, `distanceM`, `movingTimeS`, `elevationGainM`, `calories` y `avgPaceSPerKm`. Solo cuentan las `processed`. Los periodos siguen el calendario del juego (`America/Santo_Domingo`): la semana empieza el lunes a las 00:00 AST; `previous` es el periodo anterior del mismo tipo.
- **PATCH `/activities/{id}`:** *JSON merge patch* con `title` (hasta 80), `description` (hasta 500), `type`, `visibility` y `shoeId` (una zapatilla del dueño); `null` borra `title`, `description` o `shoeId`, pero no `type` ni `visibility`. Si cambia el tipo de una actividad ya procesada, se recalculan sus calorías (la caminata usa otra tabla MET). Responde `200` con el cuerpo de `GET /activities/{id}`.
- **DELETE `/activities/{id}`:** `204`. Se borran sus puntos, *splits* y revisión; si estaba `processed`, se resta de `user_stats` y se recalcula `last_activity_at` (§4.5). Bloquea la fila antes, así que una actividad que se está procesando se borra después de sumarse, nunca antes.
- **Errores:** a quien ve la actividad pero no es su dueño, `PATCH` y `DELETE` le responden `403 FORBIDDEN`; si ni siquiera la ve, `404`.

**Documentos legales, consentimientos y parámetros públicos** (CTZ-17, D-39)

- **GET `/legal/current`** (público): `200` con la versión vigente de cada tipo, ordenada `terms`, `privacy`: `[{ "id", "type", "version", "url", "effectiveFrom" }]`. Vigente = la de `effective_from` más reciente que ya llegó según el reloj del servidor; una versión publicada para el futuro no aparece hasta su fecha. Es el mismo criterio que exige `POST /auth/register`.
- **POST `/me/consents`** (P-32, con token): `{ "legalDocumentIds": ["..."], "appVersion"? }`, de 1 a 10 ids, `appVersion` hasta 20 caracteres. Solo se aceptan las versiones **vigentes**: un id inexistente, futuro o ya superado por otra versión responde `400 VALIDATION_ERROR` en `errors.legalDocumentIds`. Guarda una fila de `consent` por documento con `method = settings`, la hora del servidor, `appVersion` y la IP. Es idempotente: un documento ya aceptado conserva su evidencia original (método, hora, versión de la app e IP) y no se duplica, también cuando llegan varias peticiones a la vez. `200` con `[{ "legalDocumentId", "type", "version", "acceptedAt", "method", "appVersion" }]` de los documentos pedidos.
- **GET `/settings/public`** (público, P-08 y la app en general): `200` con los parámetros `is_public` agrupados por dominio: `{ "territory": { "zoneResolution", "conquestThreshold", "ownershipWindowDays" }, "activity": { "maxPoints", "maxDurationH", "autoPauseSpeedMps", "autoPauseDelayS", "autoResumeSpeedMps", "maxAccuracyM" }, "xp": { "levelCurve": { "base", "exponent" } }, "privacy": { "routeTrimM" } }`. `maxAccuracyM` es `anticheat.max_accuracy_m`, en metros (D-98). Nunca expone los demás `anticheat.*` ni otro parámetro privado. Hacer público un parámetro nuevo exige agregarlo a este contrato (una prueba compara la lista con las filas `is_public` de la semilla).

**GET `/zones?bbox=-69.95,18.44,-69.88,18.50`**

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "Polygon", "coordinates": [[[-69.8912, 18.4718], "..."]] },
      "properties": {
        "h3": "89668d5b2a3ffff",
        "status": "owned_by_me",
        "myProgress": 6,
        "isConquered": true,
        "owner": { "id": "...", "handle": "@ashley", "points": 14 },
        "pointsExpireOn": "2026-12-19"
      }
    }
  ]
}
```

Estados de una zona para el usuario: `free`, `in_progress` (1 a 4 de 7), `conquered` (5 o más, sin dominio), `owned_by_me`, `owned_by_other`. Si el área supera `map.max_zones_per_bbox` zonas, se responde `422 BBOX_TOO_LARGE` y la app pide al usuario acercar el mapa.

Detalle del contrato del territorio (CTZ-41, D-41):

- **Zona en la API:** su índice H3 de resolución `territory.zone_resolution` en hexadecimal en minúsculas (`"895f5e716bbffff"`). Un índice que no sea una celda válida de esa resolución responde `400` en `errors.h3`.
- **GET `/zones?bbox=minLon,minLat,maxLon,maxLat`** (grados WGS84, `min < max`, sin cruzar el antimeridiano; si no, `400` en `errors.bbox`): solo devuelve las zonas que alguien ya tocó y que intersecan el área; la app pinta como `free` el resto. `free` también es una zona tocada por otros donde el corredor no tiene sub-celdas. `myProgress` = sub-celdas visitadas (0 a 7). El límite se mide sobre el **área** del bbox (área esférica ÷ área de la zona del centro) y no sobre los datos, así que la misma vista da siempre la misma respuesta. Polígonos cerrados (7 vértices, el primero repetido), en `[lon, lat]`.
- **GET `/zones/{h3}`** (P-13): `{ h3, geometry, subCells: [{ position, geometry, isVisited }], center: [lon, lat], status, myProgress: { cellMask, visitedCells, conquestThreshold }, conqueredAt, totalConquerors, owner, pointsExpireOn, top }`. `subCells` trae el hexágono de cada una de las 7 sub-celdas (posición 0 = la central), para que la app las dibuje sin una librería H3 (CTZ-44). Una zona válida que nadie tocó responde `200` como `free`, con su geometría, para que se pueda tocar cualquier hexágono del mapa. `top`: hasta 5 corredores con más puntos en la zona en los últimos `territory.ownership_window_days` días (`visit_date >= hoy − ventana`, calendario AST; puntos = visitas a sub-celdas, §4.3), con desempate por quién llegó primero; de cada uno solo `id`, `handle` y `points` (§7.2).
- **GET `/me/territory`** (P-15): `{ zonesConquered, zonesInProgress, zonesOwned, zonesAtRisk }`. En progreso = zonas con sub-celdas visitadas y sin conquista.
- **GET `/me/conquests?limit=&cursor=`**: de la más reciente a la más antigua; `limit` de 1 a 50 (20 por defecto); `{ items: [{ h3, center, conqueredAt, activityId }], nextCursor }`.
- **Territorio de una actividad (P-09, CTZ-44):** `GET /activities/{id}` incluye `territory: { zones: [{ h3, cellMask, cellsVisited, isNewConquest }] }`, con las zonas que tocó esa actividad, las sub-celdas que visitó en cada una y si la conquistó; primero las conquistadas. **Solo para el dueño** (`null` para los demás): las zonas del inicio y del final revelarían lo que oculta el recorte de 200 m (§7.2).
- **Dominio (CTZ-50, D-43):** el estado sigue este orden: `owned_by_me`, `owned_by_other`, `conquered`, `in_progress`, `free`. `owner` = `{ id, handle, points }` del dueño (público, §7.2). `pointsExpireOn` solo se le muestra al dueño: es el día en que su punto más antiguo sale de la ventana (el primer día en que puede perder la zona por inactividad).
- **Zona en riesgo** (`/me/territory.zonesAtRisk`, `isAtRisk`): sus puntos empiezan a vencer en `territory.at_risk_days` días o menos, o el segundo corredor está a `territory.at_risk_margin` puntos o menos.
- **GET `/zones/{h3}/events?limit=`** (P-13, CTZ-54): `[{ type, user: { id, handle } | null, previousOwner: { id, handle } | null, points, occurredAt }]`, del más reciente al más antiguo; `limit` de 1 a 50 (20 por defecto). No trae las coronas (`ruler_gained`, `ruler_lost`): son del barrio, no de la zona (CTZ-94).
  - **`points`:** los puntos en la ventana de dominio (`territory.ownership_window_days`) de quien domina la zona **después** del evento. Es un total, no lo que sumó esa actividad: al agrupar eventos no se suma.
  - **`ownership_gained`:** `user` = quien ganó el dominio; `previousOwner` = `null`.
  - **`stolen`:** `user` = quien domina ahora; `previousOwner` = quien perdió la zona. También ocurre sin una actividad nueva de `user`, si a quien dominaba se le vencen puntos o borra una actividad.
  - **`defended`:** `user` = quien ya dominaba y volvió a correr en la zona; `previousOwner` = `null`.
  - **`lost_inactivity`:** la zona queda sin dueño: `user` = `null`, `previousOwner` = quien la perdió y `points` = 0. Se guarda cuando sus puntos vencen y también cuando borra una actividad, así que la app no lo atribuye a la inactividad.
  - `user` y `previousOwner` también llegan en `null` si ese perfil ya no existe.
- **`neighborhood` en `/zones/{h3}`** (CTZ-94): `{ id, name, slug }` del barrio que contiene el centro de la zona, o `null` fuera de los barrios del juego.
- **GET `/neighborhoods?bbox=minLon,minLat,maxLon,maxLat`** (P-07, CTZ-94, D-72): `FeatureCollection` de los barrios que intersecan el área, con `geometry` `MultiPolygon` (`[lon, lat]`, anillos cerrados) y `properties: { id, name, slug, ruler: { id, handle, zonesOwned, since } | null }`. El bbox se valida como en `/zones` (`400` en `errors.bbox`); no hay límite de área porque los barrios son pocos. **`bbox` es opcional:** sin él vuelven todos los barrios, ordenados por nombre (selector de barrio de P-23, CTZ-45).
- **GET `/neighborhoods/{id}`** (P-34): `{ id, name, slug, city, country, geometry, center: [lon, lat], ruler, minZonesForRuler, top: [{ rank, id, handle, zonesOwned }], myZonesOwned, myRank }`. `top`: hasta 10 corredores por zonas dominadas **ahora** en el barrio; en un empate va primero el rey o reina y después quien llegó primero a ese número (el mismo orden que decide la corona). `myRank` es `null` si el corredor no domina zonas allí. Un id que no existe: `404 NOT_FOUND`.
- **Rankings (CTZ-42, RF-27, D-78; P-23 y la tabla de P-34):** **GET `/leaderboards?metric=&period=&scope=&ref=&limit=`** → `{ metric, period, scope, ref, periodStart, periodEnd, items: [{ rank, runner: { id, handle }, value }], me: { rank, value } | null }`. `metric`: `zones_owned` (zonas dominadas ahora), `zones_conquered` (conquistas del periodo), `distance_m` (metros de las actividades `processed` que empezaron en el periodo) o `xp` (XP otorgado en el periodo); por omisión `zones_owned`. `period`: `week` (de lunes 00:00), `month` (del día 1) o `all`, en el calendario del juego (AST); por omisión `week`; con `all`, `periodStart` y `periodEnd` son `null`. `scope`: `global` (por omisión), `neighborhood` con `ref` = id del barrio, que solo admite `zones_owned` y `zones_conquered` (una carrera no se reparte por barrio), o `club` con `ref` = id del club, que ordena a sus miembros `active` (no a las solicitudes `pending`) con sus propios totales y todas las métricas; como los miembros y el territorio del club, lo ve cualquier usuario con sesión (P-21). `limit` de 1 a 100 (50). Entran solo los corredores activos con valor mayor que 0; un empate comparte el puesto (1, 1, 3). `me` da mi puesto aunque quede fuera del top, o `null`. Del corredor solo se publica el `@handle` (§7.2). **GET `/leaderboards/history?metric=&period=&start=&scope=&ref=&limit=`**: el mismo cuerpo para una semana o un mes ya cerrados (`period` `week` o `month`; `start` = su lunes o su día 1, `YYYY-MM-DD`), leído de `leaderboard_snapshot`; `zones_owned` guarda el valor que había al cerrarse y un club guarda los miembros que tenía al guardarse el periodo. Errores: `400 VALIDATION_ERROR` por campo (también si el periodo sigue abierto, en `errors.start`); barrio o club inexistente: `404 NOT_FOUND`.
- **Retos y logros desde la administración (D-77):** solo `admin`. **Retos globales** (`/admin/challenges`): `GET` → todos, del que termina más tarde al que terminó antes, con `participants`, `isActive` y `createdBy`; `GET /{id}`; `POST` `{ title, description, metric, goal, startsAt, endsAt, xp, recurrenceDays? }` → `201` (`metric`: `distance_m`, `activities`, `zones_conquered` o `zones_owned`; `title` hasta 80 y `description` hasta 500 caracteres; `goal` > 0 con 2 decimales; `endsAt` después de `startsAt` y en el futuro; `xp` de 0 a 10 000; `recurrenceDays` de 1 a 366); `PUT /{id}` con el mismo cuerpo: un reto ya empezado conserva `metric`, `goal` y `startsAt`, y uno terminado o cancelado no se edita (`422 BUSINESS_RULE_VIOLATION`); `DELETE /{id}` → `204`: sin participantes se borra; con participantes se cancela (`isActive = false`: deja de sumar progreso, sale de las listas y no se renueva). **Logros** (`/admin/achievements`): `GET` → el catálogo completo con `earned` (cuántos lo ganaron), por `sortOrder`; `GET /{id}`; `POST` `{ code, name, description, icon, category, rule: { metric, threshold }, xp, sortOrder }` → `201` (`code` único en minúsculas con guiones bajos; `icon`, un nombre de Ionicons; `rule.metric`, una métrica de §4.4, y `threshold` > 0, hasta 24 para `started_before_hour`); `PUT /{id}`: el `code` no cambia, la regla nueva vale desde la siguiente revisión y quien ya ganó el logro lo conserva; un `PUT` reactiva un logro desactivado; `DELETE /{id}` → `204`: si nadie lo ganó se borra, si no se desactiva (no se desbloquea más ni aparece en el catálogo, y quien lo tiene lo conserva). Errores de forma: `400 VALIDATION_ERROR`; inexistente: `404 NOT_FOUND`. Todo cambio queda en `audit_log` (`challenge_created`, `challenge_updated`, `challenge_deleted`, `achievement_created`, `achievement_updated`, `achievement_deleted`).
- **Parámetros del juego (D-76):** solo `admin`. **GET `/admin/settings`** → `[{ key, value, description, isPublic, updatedBy, updatedAt }]` ordenados por `key`, con `value` en el JSON guardado. **PUT `/admin/settings/{key}`** `{ value }` → `200` con el parámetro actualizado; `404 NOT_FOUND` si la clave no existe (no se crean claves nuevas: las crea la semilla). El valor nuevo conserva la forma del actual: un número entero sigue entero, un decimal acepta decimales, un objeto conserva exactamente sus campos, y todo número es mayor que 0; `territory.zone_resolution` no se puede cambiar (las zonas guardadas son celdas de esa resolución) y `territory.conquest_threshold` no pasa de 7. Si no, `400 VALIDATION_ERROR` en `errors.value`. El cambio vale desde la siguiente lectura (sin caché) y queda en `audit_log` (`setting_changed`, con el valor anterior y el nuevo).
- **POST `/admin/neighborhoods/import`** (#217, D-75): solo `admin` (un corredor o un `moderator` recibe `403 FORBIDDEN`). El cuerpo es un GeoJSON `FeatureCollection` como `docs/producto/barrios/barrios-santo-domingo.geojson`, con 1 a 50 `Feature` de `geometry` `MultiPolygon` (`[lon, lat]`, anillos cerrados, geometría válida) y `properties: { name, slug, city, country, source }` (`name` y `city` hasta 80 caracteres; `slug` en minúsculas con guiones; `country` ISO 3166-1 alfa-2 en mayúsculas; `source` `one`, `osm` o `manual`); las demás propiedades se ignoran. Hasta 8 MB. Un barrio se identifica por país y slug (su id es el UUID v5 de D-72): si no existe se crea con su fila de corona; si existe y cambió el nombre, la ciudad, la fuente o el límite, se actualiza; los barrios que no están en el archivo no se tocan. → `200 { created: [slug], updated: [slug], unchanged: [slug], zonesReassigned }`. Un archivo mal formado responde `400 VALIDATION_ERROR` con `errors.features` (el primer `Feature` con problemas, por su posición); también si un límite se superpone con otro barrio (compartir el borde está permitido). Todo ocurre en una transacción: si algo falla no se guarda nada.
- **GET `/me/neighborhoods`:** `[{ id, name, slug, myZonesOwned, myRank, isRuler, ruler }]`, los barrios donde el corredor domina al menos una zona, primero los de mejor posición.
- **GET `/me/xp?limit=&cursor=`** (P-24, CTZ-57; D-44): `{ totalXp, level, currentLevelXp, nextLevelXp, items: [{ reason, amount, activityId, createdAt }], nextCursor }`, del movimiento más reciente al más antiguo; `limit` de 1 a 50 (20 por defecto); `cursor` = el `nextCursor` anterior. La barra de progreso va de `currentLevelXp` a `nextLevelXp`.
- **Notificaciones (CTZ-62, D-45; P-06, P-27, CTZ-64, CTZ-65):** `POST /me/devices` (`{ expoToken: "ExponentPushToken[…]", platform: "android" | "ios" }`) → `204`; si el token era de otra cuenta, pasa al corredor actual y se reactiva. `DELETE /me/devices/{token}` (token codificado en la URL) → `204`, idempotente, solo borra el del corredor. `GET /me/notifications?limit=&cursor=` → `{ items: [{ id, type, title, body, data, readAt, createdAt }], nextCursor }`, de la más reciente a la más antigua; `data` es el enlace interno (`{ type: "zone_stolen", h3, zoneEventId }` abre P-13). `GET /me/notifications/unread-count` → `{ count }`. `POST /me/notifications/{id}/read` → `204` (idempotente; `404` si no es del corredor) y `POST /me/notifications/read-all` → `204`. El push lleva el mismo `data` más `notificationId`.
- **GET `/feed?limit=&cursor=`** (P-14, CTZ-65; CTZ-61, D-46): el muro de la comunidad mientras no exista `follow`. Trae las actividades `processed` propias (de cualquier visibilidad), las `processed` y `public` de corredores sin perfil privado, y todas las conquistas, dominios ganados y robos (el territorio es público, §7.2). `{ items: [{ id, kind, occurredAt, runner: { id, handle }, activity, zone, previousOwner }], nextCursor }`, del más reciente al más antiguo; `kind` = `achievement` (con `achievement: { code, name, icon, xp }`; de un perfil privado solo lo ve su dueño, CTZ-70), `activity` (con `activity: { id, type, title, distanceM, movingTimeS, avgPaceSPerKm, newZones, xpEarned, route }`), `conquest`, `ownership_gained` o `zone_stolen` (con `zone: { h3, center }` y, en un robo, `previousOwner`). La `route` es la misma de `/activities/{id}/route`: completa para el dueño y sin los primeros ni los últimos `privacy.route_trim_m` metros para los demás. `limit` de 1 a 50 (20 por defecto). Las coronas de barrio (CTZ-94) son `kind` = `ruler_gained`, con `runner` = el nuevo rey o reina, `previousOwner` = el anterior (o `null`), `zone` = `null` y `neighborhood: { id, name, slug }`.
- **Logros y retos (CTZ-70, D-47; P-16, P-24, P-25, P-26, CTZ-72):** `GET /achievements` → el catálogo activo con mi estado: `[{ code, name, description, icon, category, xp, isEarned, earnedAt, progress, target }]` (`progress` nulo para los logros de una sola actividad como «antes de las 7:00»; para «una salida de N km», mi actividad más larga). `GET /users/{id}/achievements` → `[{ code, name, icon, category, earnedAt }]`; vacío si el perfil es privado y no soy yo; `404` si no existe. `GET /challenges?status=active|upcoming|finished` (por defecto `active`) → `[{ id, title, description, metric, goal, startsAt, endsAt, xp, status, participants, mine: { progress, joinedAt, completedAt } | null }]`. `GET /challenges/{id}` → uno de esos. `POST /challenges/{id}/enrollment` → `200` con el reto (repetir no duplica; `422 BUSINESS_RULE_VIOLATION` si ya terminó). `DELETE /challenges/{id}/enrollment` → `204` (`422` si ya lo completé). `GET /challenges/{id}/standings` → hasta 50 `[{ rank, runnerId, handle, progress, completedAt }]`, primero los que completaron; los perfiles privados solo se ven a sí mismos.
- **GET `/me/owned-zones`:** `[{ h3, center, points, margin, ownedSince, pointsExpireOn, isAtRisk }]`, primero las que vencen antes; `margin` = puntos sobre el segundo.
- **Moderación de actividades en revisión (CTZ-77a, D-70; issue #142):** solo `moderator` y `admin` (claim `role`; un corredor recibe `403 FORBIDDEN`). **GET `/admin/reviews?status=&limit=`**: `status` = `pending` (por defecto), `approved` o `rejected`; `limit` de 1 a 100 (50 por defecto); las pendientes salen de la más antigua a la más reciente y las resueltas, de la última decisión hacia atrás. Cada elemento: `{ id, status, violatedRules: [{ rule, value, limit }], activity: { id, userId, handle, type, status, startedAt, endedAt, distanceM, movingTimeS, avgPaceSPerKm, maxSpeedMps }, reviewerId, note, createdAt, resolvedAt }`. **POST `/admin/reviews/{id}/resolve`** con `{ decision: "approve" | "reject", note? }` (`decision` obligatorio; `note` hasta 500 caracteres) → `200` con la revisión resuelta; `404 NOT_FOUND` si no existe; `409 REVIEW_ALREADY_RESOLVED` si ya estaba resuelta. Cada decisión deja una fila en `audit_log` (`activity_review_approved` o `activity_review_rejected`, entidad `activity_review`, con el `activityId` en `data`). Como Swagger está apagado en producción (§7.3), allí se modera con `scripts/moderation/reviews.sh` (`list`, `approve`, `reject`).
- **Borrado de cuenta a pedido (#219, D-73):** solo `admin` (un corredor o un `moderator` recibe `403 FORBIDDEN`). **POST `/admin/account-deletions`** `{ email }` → `202 { userId, requestedAt, purgeBy }` (`purgeBy` = `requestedAt` + 24 h); el correo se busca sin distinguir mayúsculas; `404 NOT_FOUND` si ninguna cuenta lo usa; pedirlo otra vez para la misma cuenta devuelve `202` con el `requestedAt` original y no cambia nada. Se audita como `account_deletion_requested` (`entity_id` = la cuenta borrada, `user_id` = quien lo pidió) y la purga como `account_purged`.

## 3.4 Catálogo de errores

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Datos inválidos; incluye `errors` por campo |
| 401 | `INVALID_CREDENTIALS` | Correo o contraseña incorrectos (mensaje genérico) |
| 401 | `INVALID_TOKEN` | JWT expirado o mal firmado, o refresh token revocado |
| 400 | `VERIFICATION_CODE_INVALID` | Código de verificación incorrecto, vencido o bloqueado tras 5 intentos |
| 400 | `CONSENT_REQUIRED` | Registro sin aceptar las versiones vigentes de los términos y de la privacidad |
| 403 | `EMAIL_NOT_VERIFIED` | Acción que requiere el correo verificado |
| 403 | `FORBIDDEN` | Sin permiso sobre el recurso |
| 403 | `USER_SUSPENDED` | Cuenta suspendida |
| 404 | `NOT_FOUND` | El recurso no existe o no es visible para el usuario (no se distingue, para no filtrar información) |
| 409 | `EMAIL_ALREADY_REGISTERED` | Registro con un correo existente |
| 409 | `HANDLE_TAKEN` | @handle ocupado |
| 409 | `ACTIVITY_OVERLAP` | Se solapa en el tiempo con otra actividad propia |
| 409 | `REVIEW_ALREADY_RESOLVED` | La revisión de la actividad ya fue aprobada o rechazada (CTZ-77a) |
| 409 | `CONCURRENCY_CONFLICT` | Modificación simultánea del mismo recurso |
| 413 | `PAYLOAD_TOO_LARGE` | Más de `activity.max_points` puntos |
| 422 | `BBOX_TOO_LARGE` | El área del mapa excede el límite |
| 422 | `BUSINESS_RULE_VIOLATION` | Regla violada (por ejemplo, quitar al último admin de un club) |
| 429 | `RATE_LIMITED` | Demasiadas solicitudes |
| 500 | `INTERNAL_ERROR` | Error no controlado (con `traceId` para soporte) |
| 503 | `SERVICE_UNAVAILABLE` | Falta o falla un servicio externo que la operación necesita (por ejemplo, R2 sin configurar, con llaves inválidas o sin responder, CTZ-105) |

# 4. Algoritmos

## 4.1 Procesamiento de una actividad

```text
process(activity):
  points = sortBy(activity.points, seq)

  # 1. Cleaning
  for each point p:
    if p.accuracyM > anticheat.max_accuracy_m          -> discard(p, "accuracy")
  for each consecutive pair (a, b) in the same segment:
    d = haversine(a, b);  dt = b.recordedAt - a.recordedAt
    if dt <= 0                                          -> discard(b, "timestamp")
    if d > anticheat.max_jump_m and dt < anticheat.jump_window_s -> discard(b, "jump")
    if d / dt > anticheat.max_speed_kmh                 -> mark leg invalid

  # 2. Metrics (valid points only)
  distanceM      = sum haversine of valid legs within each segment
                   # if activity.distance_smoothing_m2s3 > 0, legs are measured over the smoothed track (D-100, MT-22)
  movingTimeS    = sum dt of valid legs with speed >= activity.auto_pause_speed_mps
  avgPaceSPerKm  = movingTimeS / (distanceM / 1000)
  elevation      = 5-point moving average of altitude + 3 m hysteresis
  splits         = cut every 1000 m of cumulative distance (interpolating the exact instant)
  calories       = sum MET(leg speed) * weightKg * leg hours
  route          = Douglas-Peucker (5 m tolerance) over valid points
                   # stored complete; the privacy trim for other users is applied on read (§7.2, MT-21)

  # 3. Anti-cheat verdict
  if elapsedTimeS < anticheat.min_duration_s           -> processed, no territory
  if avgPaceSPerKm < anticheat.min_pace_s_per_km        -> in_review (creates activity_review)
  if invalid distance % > anticheat.max_invalid_distance_pct -> in_review

  # 4. Territory (only if processed and valid)  -> §4.2
  # 5. Progression: XP, stats, streaks, records, achievements, challenges -> §4.4
  # 6. Notifications -> outbox (notification table)
  everything in ONE transaction; on failure: attempts += 1, status = failed after 3 attempts
```

Notas de la limpieza y el veredicto (CTZ-31a, D-36):

- Los pares se forman entre el último punto **conservado** y el siguiente del mismo segmento: un punto descartado no corta el recorrido, y el cambio de segmento sí (MT-14). Un punto sin `accuracyM` se conserva.
- El ritmo promedio se mide sobre la distancia válida. Con los parámetros actuales, la regla de ritmo mínimo solo salta sola entre 2:24 min/km (25 km/h) y 2:30 min/km; más rápido, todos los tramos son inválidos y lo que manda a revisión es la distancia inválida (así ocurre en MT-04, ver `docs/qa/04-CASOS/MT-04.md`).
- `activity_review.violated_rules` guarda `[{ "rule", "value", "limit" }]` con nombres estables: `min_pace` e `invalid_distance`. La actividad queda `in_review` con `status_reason = anticheat`.
- **Resolución por un moderador (CTZ-77a, D-70):** aprobar deja la revisión `approved` y devuelve la actividad a `pending` (sin `status_reason` y con `attempts = 0`) en la misma transacción, bloqueando primero la actividad y después la revisión (el mismo orden que el procesador y el borrado). La cola la vuelve a procesar con todas las etapas; `CleaningStep` no la manda otra vez a revisión si ya tiene una revisión aprobada, así que suma territorio, XP, logros y `user_stats` como cualquier actividad `processed`. Rechazar la deja `rejected` para siempre, con `status_reason = anticheat`, sin territorio ni XP, y libera su horario para otra actividad (la restricción de superposición excluye `rejected`).
- El cálculo vive en el proyecto puro `Terrun.Engine` (`Tracks/`: `Geo`, `TrackCleaner`, `AntiCheatJudge`), sin EF ni HTTP; la etapa `CleaningStep` lo conecta con la base.

Notas de las métricas (CTZ-31b, D-37):

- Las etapas activas en producción son `CleaningStep` (orden 100), `MetricsStep` (orden 200), `TerritoryStep` (orden 300, CTZ-40), `ProgressionStep` (orden 800, CTZ-51) y `StatsStep` (orden 900); las dos primeras entraron juntas (D-36). Una actividad `in_review` también recibe sus métricas, para que la revise un moderador.
- `StatsStep` suma cada actividad `processed` a `user_stats` (`total_distance_m`, `total_time_s` con el tiempo en movimiento, `total_activities` y `last_activity_at`), dentro de la misma transacción, así que nunca cuenta dos veces. Una actividad `in_review` no suma hasta que se apruebe. Eliminar una actividad (CTZ-32) tiene que ajustar estos totales; aprobar una revisión los suma al reprocesarla (CTZ-77a). XP, nivel y rachas siguen en CTZ-51.
- `elapsed_time_s = ended_at − started_at` (incluye las pausas); `moving_time_s` y el ritmo, solo los tramos válidos en movimiento; `max_speed_mps`, el tramo válido más rápido.
- *Splits*: la duración de un kilómetro es la de sus tramos válidos, así que una pausa entre segmentos no lo vuelve más lento; su `elevation_m` es el cambio neto de la altitud suavizada (nulo si el teléfono no dio altitud). Los cortes se interpolan dentro del tramo que cruza cada 1000 m.
- Elevación: media móvil centrada de 5 puntos (recortada en los bordes) e histéresis de 3 m, por segmento: lo que se sube durante una pausa no cuenta.
- Calorías: una velocidad fuera de la tabla MET toma la fila más cercana; `walk` usa la tabla de caminata y `run`/`jog` la de carrera. El peso sale del perfil o, si no está, de `calories.default_weight_kg`. Solo cuentan los tramos válidos en movimiento.
- Ruta: Douglas-Peucker con 5 m de tolerancia (en metros, con una proyección local) sobre los puntos conservados de cada segmento; los segmentos se unen en orden en un solo `LineString`.
- MT-05: si `elapsed_time_s < anticheat.min_duration_s`, la actividad queda `processed` con `status_reason = too_short` y no es elegible para territorio (`ActivityProcessingContext.IsEligibleForTerritory`, que también es falso para una actividad `in_review`).
- El recorte para terceros (§7.2, MT-21) es `RouteTrimmer.TrimForOthers` del motor; lo aplican los endpoints de lectura de CTZ-32.
- **Suavizado de la distancia (D-100, MT-22):** el error del GPS hace zigzaguear el recorrido y la suma de tramos cuenta ese zigzag como distancia. Con `activity.distance_smoothing_m2s3 > 0`, `DistanceSmoother` mide los tramos sobre un recorrido suavizado: filtro de Kalman de velocidad constante más una pasada hacia atrás (Rauch-Tung-Striebel), por segmento, donde cada punto pesa según su `accuracyM` (sin ella, la mediana del segmento; si ningún punto la trae, no se suaviza). De esos tramos salen la distancia, el tiempo en movimiento, el ritmo, la velocidad máxima, las calorías y los *splits*, y por tanto el XP por kilómetro y los totales. `anticheat.max_speed_kmh` se aplica al tramo ya suavizado, para que el ruido no quite distancia real y un vehículo siga sin sumar. **No cambia** la limpieza, el veredicto antitrampas, la ruta guardada ni el territorio, que usan los puntos grabados.
- Cambiar el parámetro solo afecta a las actividades que se procesen después. Excepción: al editar el tipo de una actividad anterior, sus calorías se recalculan con el valor vigente (D-38).

Tabla MET usada para las calorías (carrera): 8 km/h → 8,3; 9,7 km/h → 9,8; 11,3 km/h → 11,0; 12,9 km/h → 11,8; 14,5 km/h → 12,8; 16,1 km/h → 14,5. Caminata: 5 km/h → 3,5; 6,4 km/h → 5,0. Entre valores se interpola linealmente.

## 4.2 Territorio: de la ruta a la conquista

```text
applyTerritory(activity):
  cells = empty set
  for each valid leg (a, b):
    for each point q interpolated every territory.densify_step_m between a and b:
      cell     = latLngToCell(q, resolution 10)
      zone     = cellToParent(cell, 9)
      position = cellToChildPos(cell, 9)              # 0..6
      cells.add((zone, cell, position))

  for each (zone, cell, position) in cells:
    ensureZone(zone)                                  # INSERT ... ON CONFLICT DO NOTHING
    INSERT cell_visit(user, activity, zone, cell, position, visit_date)
      ON CONFLICT (activity_id, cell_h3) DO NOTHING

  for each touched zone:
    newMask = OR of (1 << position) for this activity's cells in the zone
    UPSERT zone_progress SET cell_mask = cell_mask | newMask
    if popcount(cell_mask) >= territory.conquest_threshold and no conquest(user, zone):
      INSERT conquest; newZones += 1; grant XP conquest
    recalculateOwnership(zone)                        # §4.3
```

**Por qué se usa el índice y no la geometría:** las 7 hijas H3 de un hexágono no cubren exactamente al padre. Por eso la zona de un punto se obtiene con `cellToParent` de su sub-celda y no con una intersección geométrica. Así cada sub-celda pertenece a una única zona, sin ambigüedad.

Notas de la implementación (CTZ-40, D-40):

- **Librería H3:** `pocketken.H3` 4.5.0.1 (Apache 2.0), un puerto en C# de H3 v4, dentro del proyecto puro `Terrun.Engine` (`Territory/`: `H3Grid`, `TerritoryTracer`, `ZoneMask`). Se comparó con la librería oficial `h3-py` 4.5.1 en 2.000 puntos (Santo Domingo y todo el mundo): misma sub-celda, zona, posición y vértices.
- **Tramos:** solo los válidos de la limpieza (§4.1); un tramo inválido, un punto descartado y el salto entre dos segmentos (pausa) no suman territorio. La interpolación es lineal en latitud y longitud, con un paso de `territory.densify_step_m`, e incluye los dos extremos de cada tramo.
- **Etapa `TerritoryStep`** (orden 300, entre las métricas y `StatsStep`): solo corre si la actividad sigue `pending` y es elegible (no `in_review` ni `too_short`, MT-05). Guarda en `activity.new_zones` las zonas conquistadas por primera vez (P-09, MT-07) y suma `user_stats.zones_conquered` y `zone.total_conquerors`.
- **`visit_date`:** el día de inicio de la actividad en el calendario del juego (`America/Santo_Domingo`), el mismo de `/me/summary` y de los trabajos.
- **`zone`:** se crea la primera vez que una ruta la toca, con su hexágono y su centro calculados por el motor; `city`, `country` y el barrio los toma del barrio que contiene su centro (CTZ-94).
- **Concurrencia:** los cambios de territorio de un mismo corredor (procesar y borrar) van de uno en uno con `pg_advisory_xact_lock` por corredor; la máscara se actualiza con un `UPSERT` que hace `OR`, y la conquista con `ON CONFLICT DO NOTHING` sobre (`user_id`, `zone_h3`), así que nunca se cuenta dos veces.
- **Lo que queda para después:** el dominio de 30 días (`recalculateOwnership`, `zone_ownership`, `zone_event`) entra con CTZ-50; el XP de la conquista lo paga CTZ-51 (referencia `conquest:<id>`; las anteriores las pagó la conciliación, D-44).

## 4.3 Dominio de una zona

```text
recalculateOwnership(zone):
  SELECT ... FROM zone_ownership WHERE zone_h3 = zone FOR UPDATE      # lock the row
  points = SELECT user_id, COUNT(*) FROM cell_visit
           WHERE zone_h3 = zone
             AND visit_date >= today - territory.ownership_window_days
             AND activity is valid (processed)
           GROUP BY user_id
  best   = user with most points; tie: current owner keeps it,
           otherwise whoever reached those points first
  if best.points < territory.min_ownership_points: best = none

  if best != current owner:
     type = (current owner == none) ? ownership_gained
          : (best == none)          ? lost_inactivity
          :                           stolen
     INSERT zone_event(type, best, previous owner)
     UPDATE zone_ownership(owner_id = best, owned_since = now, version += 1)
     if stolen: notify(previous owner, "zone_stolen"); grant XP steal to best
     if ownership_gained: grant XP ownership to best
  else if the activity belongs to the owner: INSERT zone_event(defended)
  owner_club = club with most points summed across its active members
```

Notas de la implementación (CTZ-50, D-43):

- **Puntos:** las visitas a sub-celdas (`cell_visit`) con `visit_date >= hoy − territory.ownership_window_days` en el calendario AST; una actividad suma como máximo 7 puntos por zona. "Quién llegó primero" en un empate sin dueño = quien tiene la visita más antigua entre sus últimas (la menor de sus `max(id)`). El juez es puro (`Terrun.Engine/Territory/OwnershipJudge`).
- **Cuándo se recalcula:** en la etapa de territorio, para cada zona que tocó la actividad; al borrar una actividad (§4.5), para sus zonas; y en `NightlyOwnershipJob`, para **todas las zonas con dueño** (no solo las que vencen ese día), así una noche sin correr no deja territorio sin perder. Una zona sin dueño no puede ganarlo solo porque venzan puntos.
- **Concurrencia:** se bloquea la fila de `zone_ownership` (`FOR UPDATE`) y las zonas se recorren en orden ascendente; la segunda actividad cuenta las visitas de la primera cuando esta confirma.
- **Eventos:** `ownership_gained`, `stolen` (también cuando el cambio viene del trabajo nocturno o de un borrado), `lost_inactivity` y `defended` (una actividad del dueño en una zona que conserva). `user_stats.zones_owned` y `total_steals` se ajustan con cada cambio.
- **Lo que queda para después:** la notificación `zone_stolen` la crea CTZ-62 al registrar el robo (también si viene del trabajo nocturno o de un borrado); los +40 XP del robo y los +30 del dominio los paga CTZ-51 al registrar el evento (referencias `steal:<evento>` y `ownership:<evento>`, D-44); `owner_club_id`, CTZ-69. El rey o reina del barrio llegó con CTZ-94 (notas abajo).

**Rey o reina del barrio.** Cada vez que una zona cambia de dueño se recalcula su barrio:

```text
recalculateRuler(neighborhood):
  SELECT ... FROM neighborhood_ruler WHERE neighborhood_id = n FOR UPDATE
  counts = SELECT owner_id, COUNT(*) FROM zone_ownership JOIN zone ON zone.h3 = zone_ownership.zone_h3
           WHERE zone.neighborhood_id = n AND owner_id IS NOT NULL GROUP BY owner_id
  best   = owner with most zones; tie: current ruler keeps the title
  if best.zones < territory.min_zones_for_ruler: best = none
  if best != current ruler:
     UPDATE neighborhood_ruler(ruler_id = best, ruler_since = now, version += 1)
     INSERT zone_event(ruler_gained / ruler_lost)
     notify(best, "neighborhood_ruler_gained"); notify(previous, "neighborhood_ruler_lost")
```

Notas de la implementación (CTZ-94, D-72):

- **Juez:** el mismo `OwnershipJudge` del dominio, con zonas dominadas en lugar de puntos y `territory.min_zones_for_ruler` como mínimo. Empate con el rey o reina: lo conserva (MT-20). Empate entre retadores: gana quien llegó primero a ese número de zonas (el menor de sus `max(owned_since)`). Por debajo del mínimo nadie lleva la corona (MT-19).
- **Cuándo se recalcula:** en la misma transacción que cambió el dueño de una zona del barrio (etapa de territorio, borrado de una actividad y trabajo nocturno), después de las zonas; los barrios también se bloquean (`FOR UPDATE` en `neighborhood_ruler`) en orden ascendente. `NightlyOwnershipJob` recalcula además **todos** los barrios, una transacción por barrio, como red de seguridad (por ejemplo, la primera corona después de cargar los barrios).
- **Eventos y avisos:** `ruler_gained` (`user_id` = nuevo rey o reina, `previous_owner_id` = el anterior) o `ruler_lost` (sin sucesor), con `points` = zonas dominadas, `neighborhood_id` y la zona que movió la corona. Notificaciones `neighborhood_ruler_gained` al nuevo y `neighborhood_ruler_lost` al anterior, con `data: { type, neighborhoodId }`. `ruler_gained` aparece en el muro. La corona no paga XP.
- **Zonas:** una zona nueva toma `neighborhood_id`, `city` y `country` del barrio que contiene su centro (`ST_Covers`); la migración asignó las que ya existían. Los 6 barrios del Distrito Nacional se cargan por migración desde `docs/producto/barrios/barrios-santo-domingo.geojson`, con ids fijos (UUID v5 de país y slug) iguales en todos los ambientes.
- **Importación (#217, D-75):** después de guardar los límites, cada zona de los barrios del archivo, y cada zona cuyo centro cae ahora dentro de uno de ellos, toma el barrio que contiene su centro (el de menor id en un borde compartido, como una zona nueva) con su ciudad y país, o ninguno. Las zonas se bloquean en orden ascendente y la corona de los barrios que perdieron o ganaron zonas se recalcula en la misma transacción; sus eventos no llevan zona, como los del trabajo nocturno. Dos importaciones a la vez se esperan (`pg_advisory_xact_lock`).

Un **trabajo nocturno** (`NightlyOwnershipJob`, 03:00 hora de Santo Domingo) recalcula las zonas cuyo dueño tiene visitas que salen de la ventana ese día. Así se pierde el territorio que no se defiende.

## 4.4 Progresión

- **XP:** cada otorgamiento inserta un `xp_transaction` con una `reference` única por corredor y motivo, lo que impide duplicarlo. `user_stats.total_xp` y `level` se actualizan en la misma transacción.
- **Nivel (D-44):** `1 +` el mayor `n` tal que `base × n^exponent ≤ total_xp` (parámetro `xp.level_curve`), con cada umbral redondeado hacia arriba a XP enteros. Se empieza en nivel 1; con la semilla: nivel 2 a los 100 XP, 3 a los 283, 4 a los 520, 5 a los 800 y 10 a los 2.700 (MT-17).
- **Racha:** semanas ISO consecutivas (en el calendario del juego, AST; D-47) con al menos una actividad procesada. Se rompe si una semana completa termina sin actividad.
- **Récords:** ventana deslizante sobre la distancia acumulada para encontrar el menor tiempo en 1, 5, 10, 21,0975 y 42,195 km; `longest` = la mayor distancia.
- **Logros:** después de cada actividad se evalúan las reglas `jsonb` de los logros activos que el usuario todavía no tiene. Métricas soportadas: `total_distance_m`, `activity_distance_m`, `total_activities`, `zones_conquered`, `zones_owned`, `total_steals`, `streak_weeks`, `started_before_hour` y `level`.
- **Retos:** la actividad suma al `progress` de cada participación activa cuya ventana la contiene. Al llegar a la `goal` se fija `completed_at`, se otorga el XP y se notifica.

Notas de la implementación (CTZ-51, D-44):

- **Qué paga XP y cuándo:** distancia válida (`floor(distance_m × xp.per_km / 1000)`, referencia `activity:<id>`) en `ProgressionStep`; conquista (`xp.conquest`, `conquest:<id>`) al insertar la conquista; dominio ganado (`xp.ownership`, `ownership:<evento>`) y robo (`xp.steal`, `steal:<evento>`, sin el +30 del dominio) al registrar el evento, también cuando viene del trabajo nocturno o de un borrado. Una actividad `in_review` no gana XP hasta que se apruebe.
- **`activity.xp_earned`:** la suma de los movimientos con su `activity_id` (P-09).
- **Borrar una actividad** (§4.5, MT-13): se revierten su XP de distancia y el de las conquistas que se pierden, con un `adjustment` negativo (`revert:<transacción>`); el XP de dominio y de robo se conserva porque esos eventos ocurrieron.
- **`XpReconciliationJob`** (03:30 AST): paga lo que falte (lo ganado antes de CTZ-51 y lo que un fallo haya saltado) y corrige los niveles si cambia `xp.level_curve`. Es seguro repetirlo.
- **Fuera de CTZ-51:** las rachas (`current_streak_weeks`, `StreakJob`) y los logros y retos van con CTZ-70; los récords, con CTZ-75 (P2).

Notas de la implementación (CTZ-70, D-47):

- **Etapa `GamificationStep`** (orden 950, después de `StatsStep`): recalcula la racha, el progreso de los retos y los logros del corredor, y guarda `activity.xp_earned` con todo lo que ganó la actividad. Una actividad `in_review` no cuenta.
- **Racha:** semanas ISO de lunes a domingo en el calendario del juego (AST; no hay zona horaria por usuario). Se recalcula desde las actividades procesadas al procesar, al borrar y en `StreakJob`; sigue viva durante una semana sin actividad todavía y se rompe cuando una semana completa termina vacía.
- **Logros:** cada logro se gana una vez (`user_achievement`), paga su XP (referencia `achievement:<id>`), avisa (`achievement`) y sale en el muro. La revisión se repite mientras haya logros nuevos (el XP puede subir el nivel). `activity_distance_m` y `started_before_hour` (hora de inicio en AST) solo se cumplen justo después de esa actividad; los demás también se revisan cada día en la conciliación. Borrar una actividad no quita logros.
- **Retos:** cuenta una actividad que empezó dentro de la ventana y después de inscribirse. `distance_m` suma la distancia, `activities` cuenta, `zones_conquered` cuenta las conquistas de la ventana y `zones_owned` toma las zonas dominadas actuales. Llegar a la meta fija `completed_at` una vez, paga el XP (`challenge:<id>`) y avisa (`challenge_completed`); completar no se deshace. Borrar una actividad recalcula los retos abiertos. Se puede abandonar mientras no se haya completado.
- **Retos recurrentes:** `ChallengeCloseJob` cierra los vencidos y, si tienen `recurrence_days`, abre la siguiente edición desde el final de la anterior (saltando las que ya habrían terminado) y avisa (`challenge_new`) a quienes participaban.

## 4.5 Eliminación de una actividad o de una cuenta

- **Actividad:** se borran sus visitas; se recalcula el `cell_mask` de `zone_progress` en las zonas afectadas a partir de las visitas restantes; si la zona queda por debajo del umbral, se elimina la conquista; se recalcula el dominio; se revierte su XP con transacciones de tipo `adjustment`. Desde CTZ-40 se hacen las tres primeras partes (también `first_visit_at` y `last_visit_at`, y se descuentan `user_stats.zones_conquered` y `zone.total_conquerors`); si otras actividades siguen cubriendo el umbral, la conquista se conserva con `activity_id` nulo. El dominio se recalcula con CTZ-50 y el XP con CTZ-51.
- **Cuenta:** `status = deleted` y revocación inmediata de las sesiones. `AccountDeletionJob` elimina en 24 h las actividades, puntos, visitas, progreso, conquistas, datos sociales, notificaciones y la foto de perfil del bucket (CTZ-105) del usuario; recalcula el dominio de sus zonas (con `zone_event` y `user_stats.zones_owned` de los nuevos dueños), descuenta `zone.total_conquerors` de sus conquistas y anonimiza el registro de `app_user` (el correo se reemplaza por un hash) para conservar la integridad de la auditoría. **Implementado en #219 (D-73):** el pedido (`POST /admin/account-deletions`; `DELETE /me` lo reutilizará con CTZ-76) pone `status = deleted` y `deleted_at`, sube `security_version` y borra los refresh tokens y los dispositivos push en la misma transacción, así que el token de acceso, la renovación, el inicio de sesión y las notificaciones dejan de funcionar al instante. `AccountDeletionJob` (cada hora, una transacción por cuenta) borra primero la foto del bucket (si falla, no se purga nada y se reintenta en la hora siguiente); retira al corredor del mapa: sus zonas dominadas quedan libres **sin evento** (nadie se las robó) y se recalculan, así que las gana quien tenga más puntos (`ownership_gained`, sin XP de robo), se recalcula la corona de los barrios afectados y se descuenta `zone.total_conquerors`; borra sus eventos de zona y deja en nulo `previous_owner_id` donde aparecía; borra actividades (con puntos, parciales y revisiones), récords, zapatillas, zonas de privacidad, XP, logros, inscripciones a retos, notificaciones, sesiones, códigos, inicios externos, preferencias, estadísticas y perfil; deja en nulo su autoría en revisiones, retos y parámetros; y anonimiza la fila: `email` = SHA-256 de `id:email` + `@deleted.invalid` (el id evita choques si la misma dirección se registra y se borra otra vez), sin contraseña. Se conservan los consentimientos (fecha, versión e IP) y la auditoría, como dice la Política de Privacidad v1.0 §6.3. Una cuenta con `status = deleted` y correo sin anonimizar es la marca de purga pendiente. Las notificaciones que otros recibieron con el `@handle` de la cuenta no se tocan. Los clubes (CTZ-69) deberán sumar aquí la salida del club de la cuenta borrada.

# 5. App móvil: diseño detallado

## 5.1 Máquina de estados del trackeo (`RecordingState`)

```text
idle ──start──▶ recording ──pause / auto-pause──▶ paused
                    ▲                                │
                    └──────resume / moving───────────┘
recording | paused ──finish──▶ finished ──save──▶ queued
queued ──online──▶ uploading ──202──▶ uploaded ──poll──▶ processed
uploading ──error──▶ queued (exponential backoff: 5 s, 30 s, 2 min, 10 min)
```

- **Auto-pausa:** velocidad por debajo de `activity.auto_pause_speed_mps` (0,5 m/s) durante `activity.auto_pause_delay_s` (10 s) → pausa; por encima de `activity.auto_resume_speed_mps` (1 m/s) → reanuda. La app lee los tres de `/settings/public`. Cada pausa abre un `segment` nuevo.
- **Distancia en vivo (D-98):** no suma los puntos con precisión peor que `activity.maxAccuracyM` de `/settings/public` (30 m sin red), y mide cada tramo desde el último punto preciso del mismo segmento. Un punto sin precisión se cuenta, como en el servidor (§4.1). Todos los puntos se guardan y se suben: la distancia oficial la decide el servidor.
- **Frecuencia del GPS:** precisión `BestForNavigation`, intervalo de 2 s o distancia de 5 m.
- **Android:** servicio en primer plano con permiso de ubicación *mientras se usa* y una notificación persistente de texto fijo: «Grabando carrera» / «Tu recorrido se está guardando.» (D-88). El avance (distancia y tiempo) en la notificación es P1, después del 6/1: `expo-location` no permite actualizar el texto en vivo con la pantalla bloqueada. Desde Android 13, la app declara `POST_NOTIFICATIONS` y lo pide en P-06 con un aviso previo; rechazarlo no impide grabar.
- **iOS:** `UIBackgroundModes: location`, indicador azul de ubicación y `pausesUpdatesAutomatically = false` durante el trackeo.
- **Persistencia:** cada punto se escribe en SQLite en cuanto llega. Si el sistema mata la app, al reabrirla se ofrece reanudar o finalizar la actividad.
- **Métricas en vivo:** la app las calcula solo para mostrarlas; las oficiales son las del servidor.
- **Avisos de voz:** cada `voiceCueIntervalKm` se leen la distancia, el tiempo y el ritmo del último km (expo-speech).

## 5.2 Pantallas y responsables

| ID | Pantalla (ruta) | Endpoints principales | Responsable | P |
|---|---|---|---|---|
| P-01 | Bienvenida (`(auth)/welcome`) | `/legal/current` | Rowlis | P0 |
| P-02 | Registro (`(auth)/register`) | `/auth/register`, `/auth/google` | Rowlis | P0 |
| P-03 | Inicio de sesión (`(auth)/login`) | `/auth/login`, `/auth/google`, `/auth/apple` | Rowlis | P0 |
| P-04 | Verificar correo (`(auth)/verify-email`) | `/auth/verify-email`, `/auth/resend-verification` | Rowlis | P0 |
| P-05 | Recuperar contraseña (`(auth)/forgot-password`) | `/auth/forgot-password`, `/auth/reset-password` | Rowlis | P1 |
| P-06 | Permisos: ubicación y notificaciones (`onboarding/permissions`) | `/me/devices` | Rowlis (CTZ-46, reparto del 16/12) | P0 |
| P-07 | Mapa de territorio, inicio (`(tabs)/map`) | `/zones`, `/me/territory` | Rowlis (mapa base, D-84) / Jorge (capa de zonas) | P0 |
| P-08 | Grabar (`(tabs)/record`) | `/settings/public`, `/me/shoes` | Jorge | P0 |
| P-09 | Resumen al terminar (`activity/[id]/summary`) | `/activities/{id}` | Rowlis (CTZ-34, reparto del 16/12) | P0 |
| P-10 | Historial (`profile/activities`) | `/me/activities`, `/me/summary` | Rowlis | P0 |
| P-11 | Detalle de actividad (`activity/[id]`) | `/activities/{id}`, `/route`, `/splits`, `/kudos`, `/comments` | Jorge (mapa y splits) / Rowlis (social) | P0 |
| P-12 | Editar actividad (`activity/[id]/edit`) | `PATCH`/`DELETE /activities/{id}`, `/gpx` | Rowlis | P0 |
| P-13 | Detalle de zona (`zone/[h3]`) | `/zones/{h3}`, `/zones/{h3}/events` | Jorge | P0 |
| P-14 | Muro (`(tabs)/feed`) | `/feed` | Rowlis | P1 |
| P-15 | Mi perfil (`(tabs)/profile`) | `/me`, `/me/personal-records`, `/me/owned-zones` | Rowlis | P0 |
| P-16 | Perfil de otro usuario (`user/[id]`) | `/users/{id}`, `/activities`, `/territory`, `/achievements`, `/follow`, `/block` | Rowlis | P2 |
| P-17 | Editar perfil (`settings/profile`) | `PATCH /me/profile`, `/me/photo/upload-url` | Rowlis | P0 |
| P-18 | Seguidores, seguidos y solicitudes (`user/[id]/followers`) | `/followers`, `/following`, `/me/follow-requests` | Rowlis | P2 |
| P-19 | Buscar (`search`) | `/users?search=`, `/clubs?search=` | Rowlis | P2 |
| P-20 | Clubes (`(tabs)/clubs`), con la pestaña oculta hasta después del 6/1 | `/clubs`, `/me/clubs` | Jorge (CTZ-71) | P1 |
| P-21 | Detalle de club (`club/[id]`) | `/clubs/{id}`, `/members`, `/territory`, `/leaderboards?scope=club` | Jorge (CTZ-71) | P1 |
| P-22 | Crear o editar club (`club/edit`) | `POST`/`PATCH /clubs` | Jorge (CTZ-71) | P1 |
| P-23 | Rankings (`leaderboards`) | `/leaderboards`, `/leaderboards/history` | Jorge (pantalla, CTZ-45); backend de Ashley (CTZ-42, D-78) | P1 |
| P-24 | Logros y nivel (`achievements`) | `/achievements`, `/me/xp` | Rowlis | P1 |
| P-25 | Retos (`challenges`) | `/challenges` | Rowlis | P1 |
| P-26 | Detalle de reto (`challenge/[id]`) | `/challenges/{id}`, `/enrollment`, `/standings` | Rowlis | P1 |
| P-27 | Notificaciones (`notifications`) | `/me/notifications`, `/unread-count`, `/read`, `/read-all` | Rowlis | P1 |
| P-28 | Zapatillas (`settings/shoes`) | `/me/shoes` | Rowlis | P2 |
| P-29 | Récords y estadísticas (`profile/records`) | `/me/personal-records`, `/me/summary` | Rowlis | P2 |
| P-30 | Preferencias (`settings/preferences`), con acceso desde P-15 → «Ajustes» (D-64, D-109) | `PUT /me/preferences` | Rowlis | P1 |
| P-31 | Privacidad y zonas de privacidad (`settings/privacy-zones`) | `/me/privacy-zones`, `/me/blocked-users` | Jorge | P2 |
| P-32 | Cuenta (`settings/account`) | `/me/password`, `/me/export`, `DELETE /me`, `/me/consents` | Rowlis | P2 |
| P-33 | Reportar, modal (`report`) | `/reports` | Rowlis | P2 |
| P-34 | Detalle de barrio (`neighborhood/[id]`) y capa de barrios en P-07 | `/neighborhoods`, `/neighborhoods/{id}`, `/me/neighborhoods` | Jorge (capa del mapa) / Rowlis (pantalla) | P1 |
| — | «Completa tu perfil» (`onboarding/profile`): opcional, después de verificar el correo (CTZ-107) | `/me`, `PATCH /me/profile`, `/me/photo` | Rowlis | P2 |
| — | «Ajustes» (`settings/index`): editar perfil, permisos, preferencias y cerrar sesión (CTZ-108) | `/auth/logout` | Rowlis | P2 |
| ADM | Moderación y administración | `/admin/*` (vía Swagger en QA; en producción, `scripts/moderation/reviews.sh` para las revisiones, D-70, y `scripts/admin/delete-account.sh` para borrar cuentas, D-73) | Ashley | P1 |

# 6. Trabajos en segundo plano

**Restricción de los planes gratis (D-25).** Render apaga el servicio tras 15 minutos sin tráfico entrante y tarda cerca de un minuto en despertar; Neon da 100 horas de cómputo al mes por proyecto y suspende la base tras 5 minutos sin uso. Por eso **nada consulta la base en bucle** y **los trabajos programados los dispara un programador externo**: un servicio dormido no ejecuta temporizadores propios.

- **Procesamiento de actividades:** `POST /activities` guarda la actividad como `pending` y deja su `id` en una cola en memoria (`Channel`) que un `BackgroundService` procesa de inmediato (§4.1); la subida es tráfico entrante, así que la API está despierta. Al arrancar, la API procesa las `pending` que hayan quedado (`FOR UPDATE SKIP LOCKED`), y la corrida programada recoge cualquier rezagada.
- **Programador:** el workflow `.github/workflows/jobs.yml` de GitHub Actions corre cada hora en el minuto 17 (lejos del minuto 00, cuando GitHub más retrasa los programados) y llama a `POST /internal/jobs/run` con la cabecera `X-Jobs-Key` (secreto en GitHub Actions y en la variable `Jobs__Key` de Render). Espera hasta 3 minutos para cubrir el arranque en frío.
- **Idempotencia:** el endpoint ejecuta solo los trabajos vencidos según `job_run` (último inicio, último éxito y último error de cada trabajo) y la expresión cron de cada uno (librería Cronos). Si GitHub retrasa o salta una corrida, la siguiente recupera lo pendiente.
- **Detalle (CTZ-104, D-35):** `POST /api/v1/internal/jobs/run` es anónimo pero exige la cabecera `X-Jobs-Key` igual a `Jobs__Key` (comparación en tiempo constante); sin la clave correcta, o si `Jobs__Key` no está configurada, responde `401 INVALID_TOKEN`. No aparece en el OpenAPI. Responde `200` con `{ "jobs": [{ "name", "outcome" }] }`, donde `outcome` es `succeeded`, `failed`, `not_due` o `already_running`. Un trabajo vence cuando su cron (en la hora de República Dominicana, `America/Santo_Domingo`) tiene una ocurrencia posterior a su último éxito; uno que nunca tuvo éxito siempre está vencido, así que un error se reintenta en la siguiente corrida. Se reserva con un único `UPDATE` condicional, así que dos llamadas simultáneas no lo ejecutan dos veces; una reserva de más de 30 minutos sin terminar se retoma (el proceso que la tenía murió).
- **Procesamiento por etapas (D-35):** el procesador toma cada actividad `pending` con `FOR UPDATE SKIP LOCKED` y ejecuta, en orden y en una sola transacción, las etapas registradas (`IActivityProcessingStep`: limpieza y veredicto en CTZ-31a, métricas en CTZ-31b, territorio y progresión después). Si ninguna etapa decide otro estado, la actividad queda `processed`. Un error deshace todo y suma un intento; al tercero queda `failed` con `status_reason = processing_failed`. Mientras no haya etapas registradas, no toma ninguna actividad y las subidas siguen `pending`.

| Trabajo | Disparo | Qué hace |
|---|---|---|
| `ActivityProcessorJob` | Al subir una actividad, al arrancar y en cada corrida horaria (rezagadas) | Ejecuta §4.1 sobre las actividades `pending` |
| `PushDispatchJob` | Después de procesar una actividad y en cada corrida horaria (reintentos) | Envía las notificaciones sin `push_sent_at` a Expo Push (lotes de 100, filas bloqueadas con `FOR UPDATE SKIP LOCKED`); hasta 5 intentos; consulta los recibos de los envíos de hace más de 15 min y desactiva los tokens `DeviceNotRegistered` (D-45) |
| `NightlyOwnershipJob` | Primera corrida después de las 03:00 (AST) | Recalcula todas las zonas con dueño, así una noche sin correr no deja territorio sin perder (D-43) |
| `XpReconciliationJob` | Primera corrida después de las 03:30 (AST) | Paga el XP que falte (también de logros y retos), corrige los niveles y desbloquea los logros ganados sin actividad (D-44, D-47) |
| `StreakJob` | Primera corrida después del lunes 00:10 | Cierra la semana y actualiza las rachas |
| `LeaderboardSnapshotJob` | Todos los días a las 00:05 (CTZ-42, D-78) | Guarda la última semana y el último mes cerrados que falten, cada métrica en global y por club, y las de territorio por barrio |
| `ChallengeCloseJob` | Cada corrida horaria | Cierra los retos vencidos y abre la siguiente edición de los recurrentes, avisando a sus participantes (D-47) |
| `AccountDeletionJob` | Cada corrida horaria | Ejecuta las eliminaciones de cuenta pendientes (§4.5), dentro de las 24 h |
| `TokenCleanupJob` | Primera corrida de cada día | Borra refresh tokens y tokens de verificación vencidos (un refresh revocado pero no vencido se conserva para detectar su reutilización, §7.1) |

- **Pruebas de campo y demo (RNF-08):** antes de empezar se despierta la API con `GET /health`; la app ya reintenta las subidas pendientes (CTZ-34), así que un arranque en frío no pierde datos.
- **Producción (CTZ-53, D-51):** proyecto de Neon aparte (`terrun-prod`), con su propia cuota de cómputo, y servicio propio en Render (`terrun-api-prod`). El mismo `jobs.yml` despierta los dos ambientes (variables `JOBS_API_URL`/`JOBS_API_URL_PROD`, secretos `JOBS_KEY`/`JOBS_KEY_PROD`); producción se salta mientras su variable no exista. Con un despertar por hora, cada servicio usa cerca de 180 de las 750 horas gratis de la cuenta.
- **Implementación:** cada trabajo registra su inicio, su fin y sus errores en el log estructurado y en `job_run`.

# 7. Seguridad detallada

## 7.1 Autenticación

- **Contraseña:** PBKDF2-HMAC-SHA512, 210.000 iteraciones, sal de 16 bytes. Mínimo 10 caracteres; se rechazan las 10.000 contraseñas más comunes.
- **JWT de acceso:** HS256 (clave de 256 bits por variable de entorno), 15 minutos. Claims: `sub`, `role`, `sv` (versión de seguridad: cambia al cambiar la contraseña o el rol e invalida los tokens anteriores).
- **Refresh token:** 32 bytes aleatorios; se guarda solo su SHA-256; 30 días; se rota en cada uso. Si se reutiliza un token ya rotado, se revoca toda la `family_id` (posible robo).
- **Google / Apple:** se valida la firma con las JWKS del proveedor, `aud` = el client id de la app, `iss` y `exp`. Si el correo coincide con una cuenta existente con correo verificado, se vinculan.
- **Verificación del correo (D-26):** código de 6 dígitos que el corredor escribe en P-04 (Gmail web no abre enlaces `terrun://`). Dura 24 h, se bloquea tras 5 intentos fallidos y solo hay uno activo por cuenta; reenviar tiene una espera de 60 s. El restablecimiento de contraseña (CTZ-15) usa el mismo mecanismo con vigencia de 1 h.
- **Validación en cada solicitud:** el token de acceso solo vale si su `sv` coincide con `app_user.security_version` y la cuenta está activa; suspender una cuenta o cambiar su contraseña o su rol corta sus tokens al instante. Todo endpoint de un controlador exige token salvo los marcados `[AllowAnonymous]`.
- **Login sin pistas:** el mismo error genérico y el mismo tiempo de respuesta tanto si el correo existe como si no; cada intento, exitoso o fallido, queda en `audit_log`. Un refresh revocado por un logout responde `401` sin revocar la familia; solo uno ya rotado dispara la revocación y el registro `refresh_token_reused`.
- **En el teléfono:** los tokens se guardan en `expo-secure-store` (Keychain / Keystore), nunca en AsyncStorage. La app no debe enviar dos refresh a la vez con el mismo token (CTZ-22): el segundo cuenta como reutilización y cierra la sesión.
- **Copia de seguridad de Android:** desactivada (`allowBackup: false` en `app.json`). Las carreras sin subir guardan en el teléfono la ruta completa, sin el recorte de privacidad, y no deben copiarse a Google Drive. Una carrera sin subir se pierde si se desinstala la app.

## 7.2 Autorización y visibilidad

| Recurso | Quién puede verlo |
|---|---|
| Actividad `public` | Todos los usuarios autenticados, excepto los bloqueados en cualquiera de los dos sentidos |
| Actividad `followers` | El dueño y sus seguidores con estado `accepted` |
| Actividad `private` | Solo el dueño (sigue sumando territorio) |
| Ruta de una actividad, vista por terceros | Se ocultan los primeros y los últimos `privacy.route_trim_m` metros, medidos sobre el recorrido completo de la actividad (no por segmento), y los puntos dentro de las zonas de privacidad del dueño. Si la ruta mide `2 × privacy.route_trim_m` o menos, a terceros no se les devuelve trazo. Se aplica al leer (`/activities/{id}/route`, `/feed` y cualquier vista futura), así que un cambio del parámetro aplica a todas las actividades. El dueño ve su ruta completa (D-29) |
| Perfil privado | Nombre, foto y nivel para todos; el resto solo para seguidores aceptados. Mientras no exista `follow`, sus actividades no las ve nadie más, ni en `/activities/{id}` ni en `/feed`; su territorio sigue siendo público (D-46) |
| Territorio (dueño de una zona) | Público, porque es la mecánica del juego. Solo se muestran el @handle y los puntos |
| Endpoints `/admin/*` | Según el rol (`moderator` o `admin`), verificado con políticas de autorización |

Toda consulta por `id` verifica la propiedad o la visibilidad dentro de la misma consulta SQL (no después), para evitar fugas de información y referencias directas inseguras (IDOR).

## 7.3 Otros controles

- Validación de todas las entradas (FluentValidation) y límites de tamaño de los cuerpos (2 MB en general, 8 MB para `POST /activities`).
- Fotos (CTZ-105, D-50): solo claves del propio bucket, nunca URL externas; la URL de subida vive 5 min, sirve para una sola clave nueva y lleva firmados el tipo y el tamaño y la API revisa el archivo antes de aceptarlo. Las llaves de R2 viven solo en Render.
- CORS cerrado (la app nativa no lo necesita; Swagger solo en QA).
- Cabeceras de seguridad; HSTS en producción.
- Los logs no registran coordenadas, tokens ni contraseñas.
- Escaneo de dependencias (Dependabot) y de secretos en la CI.
- Se registran en `audit_log`: inicio de sesión (éxito y fallo), cambio de `@handle` (`handle_changed`, D-32), cambio y restablecimiento de contraseña, eliminación de cuenta, cambio de parámetros (`setting_changed`), cambios del catálogo de retos y logros, importación de barrios (`neighborhoods_imported`, con los slugs creados y actualizados), cambio de rol, suspensión, y resolución de reportes y revisiones.

# 8. Configuración y observabilidad

| Variable de entorno | Descripción |
|---|---|
| `ConnectionStrings__Db` | Cadena de conexión de PostgreSQL (Neon) |
| `Jwt__Key` | Clave HS256 de al menos 32 bytes; **secreta**, solo en Render. Sin ella la API no arranca. `Jwt__Issuer` y `Jwt__Audience` están en `appsettings.json` |
| `Google__ClientIds` | Client IDs de Android, iOS y web |
| `Apple__ClientId`, `Apple__TeamId` | Validación de Sign in with Apple |
| `Email__SmtpHost`, `Email__SmtpPort`, `Email__SmtpUsername`, `Email__SmtpPassword`, `Email__Sender`, `Email__SenderName` | Envío por SMTP con cualquier proveedor (D-26). Sin `Email__SmtpHost` no se envían correos: en `Development` el código aparece en el log y en los demás ambientes solo se registra que no se envió |
| `Expo__AccessToken` | Envío de push; opcional, solo si el proyecto de Expo exige "enhanced push security" (D-45) |
| `R2__Endpoint`, `R2__AccessKey`, `R2__SecretKey`, `R2__Bucket`, `R2__PublicBaseUrl`, `R2__Region` | Fotos de perfil (CTZ-105, D-50). `R2__Endpoint` = `https://<cuenta>.r2.cloudflarestorage.com`; `R2__PublicBaseUrl` = dirección pública del bucket (r2.dev o dominio propio); `R2__Region` = `auto` por defecto. Sin los cinco primeros, los endpoints de la foto responden `503` y el resto de la API funciona |
| `Photos__MaxBytes`, `Photos__UploadUrlMinutes` | Tamaño máximo de la foto (5 MB) y vigencia de la URL de subida (5 min) |
| `Jobs__Key` | Clave de al menos 32 caracteres que exige `POST /internal/jobs/run` (§6); **secreta**, en Render y como secreto `JOBS_KEY` del repositorio. Sin ella la API arranca, pero no ejecuta trabajos programados. El workflow `jobs.yml` también necesita la variable de repositorio `JOBS_API_URL` |
| `Jobs__Key` | Clave que exige `POST /internal/jobs/run`; la misma va como secreto en GitHub Actions (§6) |
| `ASPNETCORE_ENVIRONMENT` | `Development` en local, `Staging` en QA (con Swagger) y `Production` en producción (sin Swagger) |
| `ASPNETCORE_FORWARDEDHEADERS_ENABLED` | `true` en Render: la API respeta el `X-Forwarded-Proto` del proxy (HTTPS) |
| `Database__MigrateOnStartup` | `true` por defecto (`appsettings.json`): la API aplica las migraciones pendientes al arrancar (D-22) |
| `RateLimiting__PerCallerPerMinute`, `RateLimiting__AuthPerIpPerMinute` | Límites de tasa del §3.1 (100 y 10 por defecto) |
| `Limits__MaxRequestBodyBytes` | Tamaño máximo del cuerpo de una solicitud (2 MB por defecto, §7.3) |

Ambientes desplegados (D-21, D-27, D-51): QA en Render (`terrun-api-qa`, https://terrun-api-qa.onrender.com, se despliega con cada merge a `development`) sobre la rama `qa` del proyecto de Neon `terrun`; producción en Render (`terrun-api-prod`, https://terrun-api-prod.onrender.com, se despliega con cada merge a `main`, `Production` sin Swagger) sobre el proyecto de Neon `terrun-prod`. Liberación y vuelta atrás: `docs/06-PRODUCCION.md`.

- **Logs:** JSON en consola con el logger nativo de .NET (en `Development`, texto legible), con el `TraceId` de cada solicitud en el contexto y una línea por solicitud con método, ruta, estado y duración, sin la query string ni el cuerpo. El `traceId` de las respuestas de error es el mismo que el del log (D-24).
- **Salud:** `/health` comprueba la API y la BD; Render la usa como health check.
- **Métricas:** duración del procesamiento por actividad y tamaño de la cola de pendientes, en el log y en el panel de Render.

# 9. Pruebas obligatorias del motor

Cada caso se calcula a mano y se documenta con su entrada y su resultado esperado en `docs/qa/04-CASOS/`. En el código, cada prueba lleva el atributo `[Trait("Case", "MT-NN")]`.

| ID | Caso | Resultado esperado |
|---|---|---|
| MT-01 | Dos puntos separados exactamente 1 km (fórmula de Haversine) | 1000 m ± 0,5 m |
| MT-02 | Punto con precisión de 45 m | Descartado, no suma distancia |
| MT-03 | Tramo a 40 km/h | Tramo inválido: no suma distancia ni territorio |
| MT-04 | Ritmo promedio de 2:10 min/km durante 20 min | Actividad `in_review` |
| MT-05 | Actividad de 2 min | Procesada, sin territorio |
| MT-06 | Ruta que recorre 4 sub-celdas de una zona | `in_progress` 4/7, sin conquista |
| MT-07 | Segunda actividad que suma 1 sub-celda nueva a la zona de MT-06 | Conquista (5/7), +50 XP, `newZones = 1` |
| MT-08 | Repetir exactamente la misma ruta de MT-07 | Sin conquista nueva; la máscara no cambia |
| MT-09 | Subir dos veces la misma actividad (mismo `clientId`) | Una sola actividad, sin efectos duplicados |
| MT-10 | El usuario B supera los puntos de A en una zona dominada por A | Evento `stolen`, dueño = B, notificación a A, +40 XP para B |
| MT-11 | Empate de puntos entre el dueño A y el retador B | A conserva el dominio |
| MT-12 | Las visitas del dueño salen de la ventana de 30 días | Evento `lost_inactivity` (o `stolen` si otro supera el mínimo) |
| MT-13 | Eliminar la actividad que produjo una conquista | Conquista revertida; dominio recalculado; XP ajustado |
| MT-14 | Actividad con una pausa de 10 min (dos segmentos) | No suma distancia entre segmentos; el tiempo en movimiento excluye la pausa |
| MT-15 | Splits de una carrera de 5,4 km | 5 splits completos + 1 parcial de 400 m |
| MT-16 | Récord de 5 km dentro de una carrera de 10 km | Se detecta la ventana de 5 km más rápida |
| MT-17 | Nivel con `total_xp` exactamente en un límite de la curva | Nivel correcto en el límite |
| MT-18 | Punto en una sub-celda cuyo padre geométrico parece ser otra zona | La zona se asigna por `cellToParent` |
| MT-19 | A domina 3 zonas de Naco y B le roba una (B queda con 1) | A pierde el título (2 < 3 mínimo): evento `ruler_lost` |
| MT-20 | Empate de zonas dominadas entre el rey actual y un retador | El rey actual conserva el título |
| MT-21 | Ruta de 3 km vista por otro usuario, y otra de 350 m | La de 3 km llega sin sus primeros ni sus últimos 200 m (medidos sobre el recorrido) y el dueño la ve completa; la de 350 m no devuelve trazo a terceros |
| MT-22 | Tres puntos a 0, 10 y 20 s, 0, 30 y 60 m al norte, con el del medio desviado 6 m al este | Sin suavizado: 61,19 m; suavizado con velocidad casi constante: 60 m |

# 10. Matriz de trazabilidad: tabla → endpoint → pantalla

Ninguna tabla queda sin uso: cada una se escribe o se lee desde al menos un endpoint o un trabajo, y se muestra en al menos una pantalla.

| Tabla | Escriben | Leen | Pantallas |
|---|---|---|---|
| `app_user` | `/auth/register`, `/auth/google`, `/auth/apple`, `DELETE /me`, `/admin/users/*`, `/admin/account-deletions` y `AccountDeletionJob` | `/me`, `/users/{id}` | P-02, P-03, P-15, P-32 |
| `external_login` | `/auth/google`, `/auth/apple` | `/auth/google`, `/auth/apple`, `/me` | P-02, P-03, P-32 |
| `refresh_token` | `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/reset-password` | `/auth/refresh` | P-03 (sesión) |
| `verification_token` | `/auth/register`, `/auth/forgot-password`, `/auth/resend-verification` | `/auth/verify-email`, `/auth/reset-password` | P-04, P-05 |
| `legal_document` | `/admin/legal` | `/legal/current` | P-01, P-02, P-32 |
| `consent` | `/auth/register`, `/auth/google`, `/me/consents` | `/me`, `/me/export` | P-02, P-03, P-32 |
| `profile` | `/auth/register`, `PATCH /me/profile`, `/me/photo/upload-url`, `PUT`/`DELETE /me/photo` | `/me`, `/users/{id}`, `/users?search=` | P-15, P-16, P-17, P-19 |
| `user_preference` | `PUT /me/preferences` | `/me`, `ActivityProcessorJob` (visibilidad por defecto), `PushDispatchJob` | P-08, P-30 |
| `privacy_zone` | `/me/privacy-zones` | `/activities/{id}/route`, `/feed` | P-31, P-11 |
| `user_stats` | `ActivityProcessorJob`, `StreakJob` | `/me`, `/users/{id}`, `/leaderboards` | P-15, P-16, P-23, P-24 |
| `activity` | `POST`/`PATCH`/`DELETE /activities`, `ActivityProcessorJob` | `/activities/{id}`, `/me/activities`, `/feed` | P-09, P-10, P-11, P-12, P-14 |
| `gps_point` | `POST /activities` | `ActivityProcessorJob`, `/activities/{id}/gpx`, `/me/export` | P-12 (GPX), P-32 |
| `split` | `ActivityProcessorJob` | `/activities/{id}/splits` | P-11 |
| `personal_record` | `ActivityProcessorJob` | `/me/personal-records`, `/users/{id}` | P-15, P-29 |
| `shoe` | `/me/shoes`, `ActivityProcessorJob` (km acumulados) | `/me/shoes`, `/activities/{id}` | P-08, P-12, P-28 |
| `zone` | `ActivityProcessorJob` (bajo demanda, con su barrio), `/admin/neighborhoods/import` (barrio, ciudad y país) | `/zones`, `/zones/{h3}` | P-07, P-13 |
| `neighborhood` | Migración de CTZ-94 (6 barrios); `/admin/neighborhoods/import` | `/neighborhoods`, `/neighborhoods/{id}`, `/me/neighborhoods`, `/zones/{h3}` | P-07, P-13, P-34 |
| `neighborhood_ruler` | `ActivityProcessorJob`, `NightlyOwnershipJob`, `/admin/neighborhoods/import` | `/neighborhoods`, `/neighborhoods/{id}`, `/me/neighborhoods` | P-07, P-34, P-27 |
| `cell_visit` | `ActivityProcessorJob` | Cálculo de dominio, `/zones/{h3}` (top 5) | P-13 |
| `zone_progress` | `ActivityProcessorJob` | `/zones` (`myProgress`), `/zones/{h3}` | P-07, P-13 |
| `conquest` | `ActivityProcessorJob` | `/me/conquests`, `/me/territory`, `/activities/{id}`, `/feed` | P-09, P-14, P-15 |
| `zone_ownership` | `ActivityProcessorJob`, `NightlyOwnershipJob` | `/zones`, `/me/owned-zones`, `/users/{id}/territory`, `/clubs/{id}/territory`, `/leaderboards` | P-07, P-13, P-15, P-16, P-21, P-23 |
| `zone_event` | `ActivityProcessorJob`, `NightlyOwnershipJob` | `/zones/{h3}/events`, `/feed` | P-13, P-14, P-27 |
| `follow` | `/users/{id}/follow`, `/me/follow-requests/*` | `/feed` (cuando exista, P2; hoy el muro es de la comunidad, D-46), `/followers`, `/following`, visibilidad, `/leaderboards?scope=friends` | P-14, P-16, P-18, P-23 |
| `kudos` | `/activities/{id}/kudos` | `/activities/{id}/kudos`, `/feed` | P-11, P-14 |
| `comment` | `/activities/{id}/comments`, `DELETE /comments/{id}` | `/activities/{id}/comments` | P-11 |
| `user_block` | `/users/{id}/block` | `/me/blocked-users`, todas las reglas de visibilidad | P-16, P-31 |
| `report` | `/reports` | `/admin/reports` | P-33, ADM |
| `club` | `/clubs`, `DELETE /clubs/{id}/members/{userId}` (rota `invite_code`) | `/clubs`, `/clubs/{id}`, `/clubs/join`, `/me/clubs` | P-20, P-21, P-22 |
| `club_member` | `/clubs`, `/clubs/join`, `/clubs/{id}/members*` | `/clubs/{id}/members`, dominio de club, `/leaderboards?scope=club` | P-21, P-23 |
| `xp_transaction` | `ActivityProcessorJob` (distancia, territorio, logros y retos), `NightlyOwnershipJob`, `XpReconciliationJob`, `DELETE /activities/{id}` | `/me/xp`, `/activities/{id}` (`xpEarned`) | P-09, P-24 |
| `achievement` | Semilla (CTZ-70), `/admin/achievements` | `/achievements` | P-24 |
| `user_achievement` | `ActivityProcessorJob`, `XpReconciliationJob` | `/achievements`, `/users/{id}/achievements`, `/feed` | P-09, P-14, P-16, P-24 |
| `challenge` | Semilla (CTZ-70), `ChallengeCloseJob` (ediciones), `/admin/challenges` | `/challenges`, `/challenges/{id}` | P-25, P-26 |
| `challenge_participant` | `/challenges/{id}/enrollment`, `ActivityProcessorJob`, `DELETE /activities/{id}` (recálculo) | `/challenges/{id}`, `/challenges/{id}/standings` | P-25, P-26 |
| `leaderboard_snapshot` | `LeaderboardSnapshotJob`, `DELETE /clubs/{id}` (borra las del club) | `/leaderboards/history` | P-21, P-23 |
| `push_device` | `/me/devices` | `PushDispatchJob` | P-06 |
| `push_ticket` | `PushDispatchJob` | `PushDispatchJob` (recibos) | — |
| `notification` | `ActivityProcessorJob`, `NightlyOwnershipJob`, `DELETE /activities/{id}` (robos), social, clubes, retos | `/me/notifications`, `PushDispatchJob` | P-27 |
| `activity_review` | `ActivityProcessorJob`, `/admin/reviews/{id}/resolve` (CTZ-77a) | `/admin/reviews` | P-09 (aviso "en revisión"), ADM |
| `audit_log` | Acciones sensibles (§7.3) | `/admin/audit-log` | ADM |
| `system_setting` | `/admin/settings/{key}` | `ActivityProcessorJob`, `/settings/public` | P-08, P-13, ADM |
| `job_run` | `POST /internal/jobs/run` | `POST /internal/jobs/run` | — |
