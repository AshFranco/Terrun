# 01 — Plan de pruebas v1

**Historia:** CTZ-11 · **Responsable:** Rangelis (QA: plan, casos y API) · **Estado:** v1.1 (ajustes de revisión de Ashley y Diana en #256 aplicados; listo para visto bueno final) · **Fecha:** 26/12/2026
**Base documental:** `docs/01-HLD.md` (v2.0, §3.1 y §3.4), `docs/01-HLD-v1.2-post-MVP.md` (Anexo B), `docs/02-LLD.md` (v1.48, §2.3, §3, §7 y §9), `docs/03-BACKLOG.md`, `docs/06-PRODUCCION.md`, `docs/producto/legal/CUMPLIMIENTO.md` y `docs/DECISIONES.md` (hasta D-85).

---

## 1. Objetivo y alcance

Establecer la estrategia, los niveles de prueba, los ambientes, los criterios de entrada y salida y el calendario de aseguramiento de calidad (QA) de **Terrun** para el periodo académico (congelamiento el **6 de enero de 2027** y entrega final el **20 de enero de 2027**).

### 1.1 Alcance incluido (HLD v2.0 — prioridades P0 y P1)

El alcance de pruebas cubre únicamente los requisitos funcionales **P0** (núcleo del MVP) y **P1** (complemento competitivo y social condicional al cierre del P0) distribuidos en los módulos del LLD §2.3 y §3.2:

| Módulo (LLD §2.3) | RF / Historias cubiertas | Qué se verifica en QA | Prioridad |
|---|---|---|---|
| **M1 — Identidad y cuenta** | `RF-01`, `RF-02`, `RF-03`, `RF-04`, `RF-05`, `RF-12` (`CTZ-13`, `14`, `15`, `17`, `22`, `23`, `23b`, `52`, `56`, `#211`) | Registro, verificación de correo, login, rotación y revocación de familia de refresh tokens, logout, recuperar/restablecer contraseña (D-65), consentimientos legales Ley 172-13, inicio y registro con Google nativo en `P-03` y `P-02` (**D-85**, reemplaza D-82; solo disponible en APK, oculto en Expo Go) y bienvenida | P0 / P1 |
| **M2 — Perfil y preferencias** | `RF-07`, `RF-11` (`CTZ-16`, `24`, `36`, `78`, `105`) | Consulta y edición `PATCH` merge-patch de perfil, validaciones (18+, peso, estatura, `@handle` único), foto de perfil prefirmada en R2 (D-50), preferencias (`PUT /me/preferences` y `P-30`, D-64) y estadísticas en `P-15` | P0 / P1 |
| **M3 — Actividades (y M11 P0)** | `RF-13` a `RF-18`, `RF-28` (`CTZ-20`, `30`, `31a`, `31b`, `32`, `33`, `34`, `35`) | Trackeo GPS en primer/segundo plano y SQLite, cola offline con reintentos, idempotencia por `clientId` (`MT-09`), límite de 30.000 puntos (`413`), superposición (`409`), limpieza GPS y antitrampas, métricas oficiales, *splits*, recorte de 200 m (`MT-21`, D-29), historial, resumen por periodo (`/me/summary`, parte P0 de M11), detalle, edición y borrado | P0 |
| **M5 — Territorio y barrios** | `RF-19` a `RF-23`, `RF-06`, `RF-08` (`CTZ-21`, `40`, `41`, `43`, `44`, `46`, `50`, `54`, `93`, `94`, `95`, `#217`, `#239`) | Densificación H3, conquista permanente (`territory.conquest_threshold`, valor actual `5` de 7 en `/settings/public`), mapa de zonas con `bbox` y límite `422 BBOX_TOO_LARGE` (`map.max_zones_per_bbox`), detalle `P-13` (7 sub-celdas), dominio móvil (`territory.ownership_window_days`, valor actual `30` días en `/settings/public`), robos, vencimiento nocturno, reversión al borrar (`MT-13`) y rey/reina de los 6 barrios del Distrito Nacional (D-72) | P0 / P1 |
| **M6 — Social (Muro básico)** | `RF-09` (`CTZ-61`, `65`) | Muro de comunidad (`GET /feed`, D-46) con paginación por cursor, visibilidad de perfiles privados y recorte obligatorio de 200 m en toda ruta mostrada a terceros | P1 |
| **M7 — Clubes básicos** | `RF-29` (`CTZ-69`, `71`) | Crear club, buscar (escape de comodines), unirse por código o solicitud, roles (`admin`/`member`), expulsión con rotación de `invite_code`, restricción de al menos un admin activo y territorio grupal | P1 |
| **M8 — Gamificación** | `RF-24`, `RF-25`, `RF-26` (`CTZ-37`, `51`, `57`, `70`, `72`, `73`) | Otorgamiento no duplicado de XP y curva de niveles (`MT-17`, D-44), evaluación automática de los 20 logros, racha semanal ISO (AST), inscripción/progreso/standings de retos recurrentes (D-47) | P1 |
| **M9 — Rankings** | `RF-27` (`CTZ-42`, `45`) | Rankings en vivo e históricos (`/leaderboards`, `/leaderboards/history`) por métrica (`zones_owned`, `zones_conquered`, `distance_m`, `xp`), periodo (`week`, `month`, `all`) y alcance (`global`, `neighborhood`, `club`), empates y puesto propio (D-78) | P1 |
| **M10 — Notificaciones** | `RF-10` (`CTZ-55`, `62`, `64`, `68`) | Registro/baja de token Expo, bandeja paginada, contador no leídos, marcar leídas, alertas de robo de zona, logros y coronas, silenciamiento de push sin ocultar bandeja (D-45) | P1 |
| **M12 — Moderación mínima y privacidad** | `CTZ-77a`, `#219` (D-70, D-73) | Control de acceso por rol (`403` a corredores en `/admin/*`), cola de revisión `in_review`, aprobar (reprocesa y suma territorio) o rechazar, bloqueo/purga de cuenta a pedido (`POST /admin/account-deletions`) y trazabilidad en `audit_log` | P1 |
| **M13 — Configuración y operación** | `CTZ-17`, `CTZ-104`, `CTZ-106`, `#217`, D-76, D-77 | `/health`, `/settings/public` (sin exponer `anticheat.*`), OpenAPI con `ApiProblem` (`D-33`), `/api/v1/internal/jobs/run` con `X-Jobs-Key` (LLD v1.47), administración de parámetros (`/admin/settings`), retos/logros e importación de barrios | P0 / P1 |

*Aclaración sobre M4 y M11 en el LLD:* el LLD §2.3 define tablas para `M1`–`M10`, `M12` y `M13` (`M4 — Equipamiento` queda en P2). En el LLD §3.2 («Actividades (M3, M4, M11)»), **M11** agrupa estadísticas y récords sin tabla propia (`personal_record` vive en M3): su parte **P0** (`/me/summary`) entra en el alcance de QA junto con M2/M3 (`CTZ-32`, `CTZ-36`, `CTZ-38`), mientras que su parte **P2** (récords personales `/me/personal-records`, `MT-16`, `CTZ-75`) queda fuera de alcance (§1.2).

### 1.2 Fuera de alcance (P2 y exclusiones aprobadas)

- **Plataforma iOS (`CTZ-20b`):** cerrada como «No aplica» por falta de cuenta Apple Developer en la etapa académica (`D-63`, `RNF-09`). Toda la validación móvil se ejecuta en **Android 10+**.
- **Publicación en Google Play (`D-80`, condicional):** mientras no se decida publicar en Google Play, la publicación abierta en tiendas (`CTZ-66`, `CTZ-85`, `CTZ-91`, `CTZ-92`) y `DELETE /me` desde la app (`CTZ-76`) quedan fuera de alcance. **Si en `D-80` se aprueba publicar en Play**, `DELETE /me` desde la app deja de estar fuera de alcance (Google exige borrado de cuenta dentro de la app según `docs/producto/legal/CUMPLIMIENTO.md`) y se suma además al alcance de QA la verificación del aviso destacado de ubicación en `P-06` (`D-53` / política de Google Play).
- **Módulos y funciones P2 (post-MVP):** equipamiento/zapatillas (`M4`), récords personales (`M11` P2: `/me/personal-records`, `MT-16`), zonas de privacidad configurables (`P-31`) y exportación GPX (`CTZ-75`); Apple Sign-In y exportación ZIP (`CTZ-76`); seguidores, perfiles de terceros (`P-16`), kudos, comentarios, bloqueos y reportes (`CTZ-67`, `CTZ-79`); panel web y moderación extendida (`CTZ-77`, `CTZ-81`, `CTZ-103`); relojes inteligentes, Strava/Garmin, fotos en actividades, temporadas y Terrun Pro (`CTZ-96` a `CTZ-102`).

---

## 2. Niveles de prueba

Alineado con `docs/01-HLD-v1.2-post-MVP.md` (Anexo B.1) y `docs/04-ESTANDARES-DESARROLLO.md` §6:

| Nivel | Qué verifica | Herramientas | Responsable | Frecuencia |
|---|---|---|---|---|
| **Unitarias del motor (`Engine`)** | Cálculos puros de Haversine, limpieza GPS, antitrampas, *splits*, calorías MET, recorte 200 m, densificación H3, conquista 5/7, dominio 30 días, coronas y curva XP contra casos calculados a mano | `xUnit` (.NET 10), sin BD | Ashley (autoría) y Rangelis (verificación manual `CTZ-48`) | En cada commit y PR (CI `backend`) |
| **Integración y BD (Backend)** | Flujos HTTP completos, migraciones EF Core, restricciones espaciales/exclusión, concurrencia y seguridad sobre PostgreSQL 16 + PostGIS real | `xUnit` + `Testcontainers.PostgreSql` + `WebApplicationFactory` | Ashley y Rowlis | En cada PR (CI `backend`) |
| **Contrato y API en QA** | Casos positivos, negativos, bordes, autorización por rol, idempotencia, recorte de privacidad y esquema `ApiProblem` contra la API desplegada | **Bruno** (`docs/qa/coleccion-api/`), Swagger QA y `scripts/qa/smoke-s6.sh` | **Rangelis** | Al integrarse cada historia en `development` y antes de liberar a `main` |
| **Componentes móviles** | Máquina de estados del tracker, formato numérico `es-DO`, navegación autenticada, manejo de errores y pantallas | `Jest` + `@testing-library/react-native` | Jorge y Rowlis | En cada PR (CI `mobile`, obligatorio D-49) |
| **Pruebas de campo en calle** | Precisión de distancia (`< 3 %`), GPS continuo `≥ 1 h` con pantalla bloqueada, consumo de batería, modo avión, conquista real de 3 zonas, antitrampas en bicicleta/vehículo, disputa entre 2 usuarios, voz y push | Teléfonos Android reales (APK EAS perfil `qa` / `preview`), rutas medidas de 1 km y 5 km | **Jaime** (+ voluntarios del equipo) | Según hitos del backlog (`CTZ-12`, `29`, `39`, `49`, `60`, `68`, `82`) |
| **Regresión y E2E** | Recorrido completo de los flujos P0 y P1 antes de cierres de hito y congelamiento | Casos manuales + colección Bruno + **Maestro** (E2E móvil) | **Rangelis** (API y plan de regresión `CTZ-59`, `74`, `87`) y **Jaime** (E2E y campo) | Hito P0 (`CTZ-59`), S7 (`CTZ-74`) y QA 1–2 (`CTZ-87`) |
| **Aceptación de producto** | Cumplimiento de requisitos de negocio, textos legales/marca y experiencia en calle con corredores | APK `prod` / demo guiada y criterios de `docs/producto/` | **Diana** (PO) | Hito P0 (`CTZ-58`), calibración (`CTZ-47`) y demo final (`CTZ-90`) |

---

## 3. Ambientes y datos de prueba

Según `docs/06-PRODUCCION.md` §1 y §5:

| Aspecto | Local | QA (pruebas continuas) | Producción (demo y entrega) |
|---|---|---|---|
| **API** | `http://localhost:5080` (Docker Compose) | `https://terrun-api-qa.onrender.com` (`Staging`, con `/swagger` y `/openapi/v1.json`) | `https://terrun-api-prod.onrender.com` (`Production`, sin Swagger) |
| **Base de datos** | PostgreSQL 16 + PostGIS 3.5 local | Neon proyecto `terrun`, rama `qa` | Neon proyecto `terrun-prod`, rama `main` |
| **Almacenamiento fotos** | Simulado / desactivado | Cloudflare R2 `terrun-photos-qa` | Cloudflare R2 `terrun-photos` |
| **Despliegue** | Manual | Automático en cada merge a `development` (D-27) | Automático solo tras PR `development` → `main` verificado en QA |
| **App móvil** | Expo Go / emulador (requiere un APK nativo para probar Google Sign-In `D-85` y MapLibre `CTZ-09`/`CTZ-21`) | APK interno EAS perfil `qa` (`com.terrun.app`, D-71) | APK interno EAS perfil `prod` (`com.terrun.app`, D-71) |
| **Uso por QA** | Depuración y pruebas `xUnit` del motor | **Ambiente principal de QA** (`CTZ-28`, `38`, `48`, `59`, `74`, `87`) | Solo verificación smoke de salud (`/health`, `/legal/current`) tras liberación; **nunca** crear cuentas ni carreras ficticias |

### Reglas de datos y cuentas de prueba

- **Cuentas descartables en QA:** usar dominios reservados que no envían correo real (`qa-<proposito>-<sufijo>@example.test`) para pruebas de API, generando correo y contraseña en memoria en cada corrida (como `scripts/qa/smoke-s6.sh` y los `script:pre-request` de Bruno) o mediante variables secretas locales (`vars:secret`), **nunca** con contraseñas fijas en el repositorio. Para flujos que exigen leer un correo real (verificación de código `P-04`, recuperación de contraseña `CTZ-15`/`23b`), usar buzones de prueba controlados por el equipo y nunca publicar credenciales ni correos personales en el repositorio.
- **Cuentas administrativas (`admin` / `moderator`):** no existen credenciales compartidas en el repo; las verificaciones de caminos felices en `/admin/*` (`CTZ-77a`, `#217`, `#219`, parámetros y catálogo) se ejecutan coordinando con Ashley mediante los scripts de `scripts/admin/` y `scripts/moderation/`. En QA de corredor se valida siempre el rechazo `401` (sin sesión) y `403` (rol `runner`).
- **Coordenadas sintéticas y privacidad en demos:** todos los casos de API y del motor usan coordenadas sintéticas en el mar Caribe (origen `lat 10.0, lon -60.0`, como en `docs/qa/04-CASOS/`). **Prohibido** subir al repositorio trazas GPS reales ni coordenadas de domicilios — tanto de integrantes del equipo como de **los corredores invitados en la demo (`CTZ-47`)**: toda evidencia de pruebas de campo o demo debe publicarse sin rutas reales ni domicilios (`docs/04-ESTANDARES-DESARROLLO.md` §6).
- **Arranque en frío de Render:** en el plan gratuito la API de QA se duerme tras 15 min sin tráfico; toda sesión de QA comienza despertando `/health` (hasta ~60 s) antes de medir tiempos de respuesta (`RNF-04`).

---

## 4. Criterios de entrada por sprint

Una historia puede pasar a verificación de QA únicamente cuando cumple:

1. Está registrada en `docs/ESTADO.md` con estado `👀 en revisión` o mergeada en `development` (esperando QA).
2. Su PR tiene los cuatro checks obligatorios de CI en verde (`autoria`, `integridad`, `backend` y `mobile`, D-49) y completó la revisión de completitud (`D-23`).
3. Cuenta con criterios de aceptación verificables en `docs/03-BACKLOG.md` y/o `docs/producto/criterios-*.md`, y su contrato está documentado en `docs/02-LLD.md` §3 y Swagger (si toca API).
4. Los cambios de backend están desplegados en QA (`https://terrun-api-qa.onrender.com/health` responde `Healthy`).
5. Si toca la app móvil, existe un APK actualizado del perfil `qa` (o build `preview` en su caso) con el commit correspondiente anotado en `docs/BITACORA.md`.

---

## 5. Criterios de salida por sprint

Una historia pasa a `✅ hecha` (Definition of Done de `CONTRIBUTING.md`) y el sprint cierra su verificación cuando:

1. Todos los criterios de aceptación de la historia fueron ejecutados y verificados en QA por una persona distinta del autor (QA o PO), con evidencia concreta (colección Bruno, capturas, salida de pruebas o casos en `docs/qa/04-CASOS/`).
2. No existen defectos abiertos de severidad **Alta** en las historias del sprint.
3. Todo defecto **Medio** o **Bajo** encontrado quedó registrado en `docs/qa/02-REGISTRO-DEFECTOS.md` con pasos reproducibles y responsable asignado.
4. La colección de API (`docs/qa/coleccion-api/`) quedó actualizada con los endpoints verificados del sprint.
5. `docs/ESTADO.md`, `docs/BITACORA.md` y la sección de resultados/métricas de `docs/sprints/SN.md` reflejan el estado verificado.
6. Para liberar `development` → `main` (`docs/06-PRODUCCION.md` §2, D-27): las historias incluidas están verificadas en QA, sin defectos altos abiertos y con la CI de `development` en verde.

---

## 6. Severidades de defectos y gestión

Los defectos se registran en `docs/qa/02-REGISTRO-DEFECTOS.md` con identificador correlativo `DEF-NNN` (usado luego en ramas `fix/CTZ-XX-DEF-NNN-short-description`).

| Severidad | Definición | Ejemplos en Terrun | Acción esperada |
|---|---|---|---|
| **Alta** | Bloquea un flujo P0, corrompe o pierde datos, rompe seguridad/privacidad o incumple un caso `MT` / `RNF` P0 | Cierre del servicio GPS antes de 1 h, fuga de los primeros/últimos 200 m a terceros, duplicación de actividades con mismo `clientId`, 500 en registro/login/subida, acceso de `runner` a `/admin/*`, conquista que no ocurre con 5/7 sub-celdas | **Bloquea cierre de historia y liberación a `main`.** Corrección prioritaria en el mismo sprint |
| **Media** | Falla una validación secundaria, una función P1 o un caso borde, pero existe rodeo o no compromete datos ni seguridad | Filtro de historial que exige recargar manualmente, mensaje de error genérico donde corresponde uno de campo, desajuste visual en tabla de rankings o en modo claro/oscuro que aún permite operar | Se registra y planifica corrección antes del congelamiento (`CTZ-83`) |
| **Baja** | Problema cosmético, ortográfico o de pulido menor sin impacto funcional | Espaciado irregular, texto con tilde faltante, icono ligeramente desalineado | Se corrige si hay capacidad en S7/S8 o pasa a post-MVP |

**Ciclo de vida del defecto:** `Abierto` → `En curso` (rama `fix/...`) → `Listo para re-prueba` (mergeado en `development` y desplegado en QA) → `Cerrado` (confirmado por QA con evidencia) o `Reabierto`.

---

## 7. Casos obligatorios del motor (`MT-01` a `MT-21`, LLD §9)

Cada caso matemático cuenta con su cálculo paso a paso en `docs/qa/04-CASOS/MT-NN.md` y su prueba automatizada etiquetada con `[Trait("Case", "MT-NN")]`. **Regla:** si la prueba y el cálculo a mano discrepan, se revisan los dos; si el cálculo está bien, se abre un defecto.

| Casos | Tema | Responsable de cálculo y pruebas | Verificación manual independiente | Estado en alcance |
|---|---|---|---|---|
| `MT-01` a `MT-05`, `MT-14`, `MT-15` | Haversine, precisión > 30 m, velocidad > 25 km/h, ritmo/antitrampas `in_review`, actividad corta < 180 s, pausas entre segmentos y *splits* | Ashley (`CTZ-31a`, `CTZ-31b`) | **Rangelis** (`CTZ-38` y `CTZ-48`) | P0 (activo) |
| `MT-06`, `MT-07`, `MT-08`, `MT-09`, `MT-13`, `MT-18` | Progreso 4/7, conquista 5/7 (+50 XP), repetición idempotente, idempotencia por `clientId`, reversión al borrar actividad y `cellToParent` H3 | Ashley (`CTZ-30`, `CTZ-40`) | **Rangelis junto con Ashley** (`CTZ-48`) | P0 (activo) |
| `MT-10`, `MT-11`, `MT-12` | Dominio 30 días, robo (+40 XP y aviso), empate conserva dueño y pérdida nocturna por inactividad | Ashley (`CTZ-50`) | **Rangelis** (`CTZ-48`) y **Jaime** en calle (`CTZ-60` para `MT-10`) | P0 (activo) |
| `MT-17` | Curva de niveles XP exacta en umbrales (`base × n^exponente`) | Ashley (`CTZ-51`) | **Rangelis** (`CTZ-48`) | P1 (activo) |
| `MT-19`, `MT-20` | Pérdida de corona del barrio (< 3 zonas) y empate conserva rey/reina | Ashley (`CTZ-94`) | **Rangelis** (`CTZ-48`) | P1 (activo) |
| `MT-21` | Recorte de privacidad de primeros/últimos 200 m a terceros y supresión de trazo en rutas `≤ 400 m` | Ashley (`CTZ-31b`, `CTZ-32`) | **Rangelis** en QA (`CTZ-38` y `CTZ-48`) | P0 (activo) |
| `MT-16` | Récord personal de 5 km dentro de carrera de 10 km | Ashley (`CTZ-75`) | Post-MVP | P2 (fuera del MVP) |

---

## 8. Pruebas no funcionales (HLD v2.0 §3.4)

| Código | Aspecto | Criterio medible | Método de verificación | Responsable |
|---|---|---|---|---|
| **RNF-01** | Precisión deportiva (P0) | Error de distancia `< 3 %` frente a ruta urbana medida | Recorridos en rutas medidas de 1 km y 5 km (`CTZ-12`, `CTZ-39`, `#220`) | Jaime (+ Ashley para ajuste) |
| **RNF-02** | Segundo plano (P0) | Captura GPS continua `≥ 1 h` con pantalla bloqueada sin cierre del servicio | Prueba de 1 h en teléfonos Android reales (`CTZ-20` ✅, `CTZ-29`, `CTZ-39`) | Rangelis (`CTZ-20`) y Jaime |
| **RNF-03** | Batería (P1) | Meta `≤ 10 %` por hora de trackeo activo en gama media | Medición inicial/final registrada en `06-GPS-SEGUNDO-PLANO.md` y `03-PRUEBAS-CAMPO.md` | Jaime |
| **RNF-04** | Tiempos de respuesta (P0) | Consultas mapa/perfil `< 500 ms` (p95) y procesamiento de carrera de 1 h `< 10 s` | Medición en QA con API despierta (Bruno / script) y pruebas de carga controlada (`CTZ-38`, `CTZ-59`) | Rangelis |
| **RNF-05** | Fluidez del mapa (P0) | Carga de hasta `map.max_zones_per_bbox` zonas (valor actual en `system_setting`: `2.000`) en `bbox` en `< 1 s` (`422 BBOX_TOO_LARGE` si excede) | Prueba de API en QA (`/zones?bbox=`) y desplazamiento en Android gama media (`CTZ-43`, `CTZ-59`) | Rangelis y Jaime |
| **RNF-06** | Seguridad (P0) | HTTPS, contraseñas hasheadas, JWT corto con rotación y revocación de familia, rate limiting `429`, `401`/`403` por rol | Casos negativos de M1 y `/admin/*` en Bruno (`CTZ-28`, `CTZ-59`) | Rangelis |
| **RNF-07** | Privacidad Ley 172-13 (P0) | Consentimiento explícito registrado, sin ubicación en vivo, recorte de 200 m a terceros (`MT-21`), perfiles privados protegidos | Verificación en QA de `/auth/register`, `/me/consents`, `/activities/{id}/route` y `/feed` (`CTZ-28`, `CTZ-38`) | Rangelis |
| **RNF-08** | Disponibilidad (P1) | Servidor operativo durante sesiones de campo y demo | Comprobación `/health` y `jobs.yml` antes de cada sesión y demo | Ashley y Rangelis |
| **RNF-09** | Compatibilidad móvil (P0) | Operación en Android 10+ (iOS excluido por `D-63`) | Inventario de teléfonos Android del equipo (`CTZ-12`, `CTZ-29`, `CTZ-59`) | Jaime y Rangelis |
| **RNF-10** | Usabilidad (P0) | Inicio de trackeo en máximo 2 toques y UI íntegra en español | Revisión funcional de APK `qa` y aceptación de PO (`CTZ-58`, `CTZ-59`) | Rangelis y Diana |
| **RNF-11** | Cobertura del motor (P0) | `≥ 80 %` de reglas del motor de territorio y antitrampas con pruebas automáticas | Suite `Terrun.Engine.Tests` y auditoría `MT-01` a `MT-21` (`CTZ-48`) | Ashley y Rangelis |
| **RNF-12** | Escalabilidad (P1) | Paginación por cursor (máx. 50) e índices espaciales sin N+1 | Revisión de endpoints paginados en QA (`CTZ-28`, `CTZ-38`) | Ashley y Rangelis |

---

## 9. Calendario de pruebas

Basado en `docs/03-BACKLOG.md` y el estado actualizado al 26/12/2026 (`docs/ESTADO.md`):

| Fase / Sprint | Fechas | Foco de QA | Historias QA |
|---|---|---|---|
| **S0–S5 (recuperación en S6)** | 10 nov – 18 dic | Prueba GPS 1 h completada (`CTZ-20` ✅ el 13/12). Pendientes arrastrados a S6 por atraso de QA y del tracker móvil | `CTZ-11`, `CTZ-12`, `CTZ-28`, `CTZ-29`, `CTZ-38`, `CTZ-48` |
| **S6** | 19 – 23 dic | Plan v1 (`CTZ-11`, `#256`), colección Bruno y verificación de API QA (`CTZ-28` `#257`, `CTZ-38` `#258`), auditoría de casos `MT` (`CTZ-48` `#259`), inventario y rutas medidas (`CTZ-12`) | `CTZ-11`, `CTZ-28`, `CTZ-38`, `CTZ-48`, `CTZ-12` |
| **S7 (en curso)** | 26 – 30 dic | Verificación móvil del APK `qa` (`CTZ-28`), cierre y regresión del Hito P0 cuando entren tracker y mapa (`CTZ-59`, `CTZ-39`, `CTZ-49`, `CTZ-82`, `CTZ-60`), y validación integral de P1 (`CTZ-74` del **26 al 28/12**: Muro, Clubes, Barrios, Logros, Retos y **Rankings `CTZ-45` v1 al final de la ronda, el lunes 28/12**, tras aplazarse la v2 `#246` por D-84) | `CTZ-28`, `CTZ-59`, `CTZ-74` + campo Jaime |
| **S8 — Cierre y congelamiento** | 31 dic – 6 ene | Re-prueba de correcciones de defectos altos y medios (`CTZ-83`), validación de versión candidata `1.0.0-rc` (`CTZ-84`) y **congelamiento de código (6 de enero)** (`CTZ-86`) | Re-pruebas `DEF-*` y smoke RC |
| **QA 1 y QA 2** | 7 – 19 ene | Ciclo completo funcional, API, campo y regresión E2E al 13/1 (`CTZ-87`); verificación de correcciones finales al 18/1 (`CTZ-88`, 0 defectos altos); informe final (`CTZ-89`) y apoyo al ensayo general del 18/1 (`CTZ-90`) | `CTZ-87`, `CTZ-89` |
| **Entrega final** | **Miércoles 20 ene 2027** | Demostración y defensa final del proyecto | Evidencia completa en `docs/qa/` |

---

## 10. Entregables de QA

Todos los artefactos de QA viven exclusivamente en `docs/qa/` y `docs/sprints/`:

1. `docs/qa/01-PLAN-PRUEBAS.md` — Plan de pruebas v1 (`CTZ-11`, este documento).
2. `docs/qa/02-REGISTRO-DEFECTOS.md` — Registro vivo de defectos con severidad, pasos, ambiente y trazabilidad a ramas `fix/...`.
3. `docs/qa/03-PRUEBAS-CAMPO.md` — Inventario de teléfonos Android, rutas medidas (1 km y 5 km) y evidencias de campo (`CTZ-12`, `29`, `39`, `49`, `60`, `68`, `82`).
4. `docs/qa/04-CASOS/` — Casos de prueba por módulo (`M1-M2`, `M3`, `S6`, etc.) y verificación manual de los casos del motor (`MT-01` a `MT-21`, `CTZ-48`).
5. `docs/qa/06-GPS-SEGUNDO-PLANO.md` — Informe de prueba de GPS en segundo plano de 1 hora (`CTZ-20` ✅).
6. `docs/qa/coleccion-api/` — Colección ejecutable en **Bruno** (ambientes `Local` y `QA`) para `CTZ-28`, `CTZ-38` y regresión de API.
7. `docs/sprints/SN.md` — Resumen de resultados de QA y métricas de defectos de cada sprint.
8. `docs/qa/05-INFORME-FINAL.md` — Informe final de pruebas para la entrega del 20 de enero (`CTZ-89`).
