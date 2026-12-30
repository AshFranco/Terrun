# Pruebas integrales de P1 (`CTZ-74`)

**Historia:** CTZ-74 · **Responsables:** Rangelis (API y casos especiales) y Jaime (móvil build 9) · **Fecha:** 2026-12-27 (parte móvil, Jaime) y 2026-12-29 / 2026-12-30 (parte API, Rangelis)
**Ambiente API:** QA (`https://terrun-api-qa.onrender.com/api/v1`)
**App móvil:** APK `qa` build 9 (`com.terrun.app`) · **Dispositivo:** Redmi Note 11 Pro

> **Reglas de datos y privacidad:** usar solo cuentas descartables `@example.test` y coordenadas sintéticas (origen `lat 10.0, lon -60.0` para actividades generales; puntos sintéticos dentro del polígono de un barrio para pruebas de corona). No subir contraseñas, correos personales ni coordenadas reales; limpiar las actividades/clubes de prueba al terminar.

---

## 1. Resumen ejecutivo

| Módulo | Casos propuestos | Ejecutados | En verde | Fallidos | Bloqueados / N/A |
|---|---:|---:|---:|---:|---:|
| Muro (`P-14`, `CTZ-65` / `CTZ-61`) | 5 | 5 | 5 | 0 | 0 |
| Logros (`P-24`, `CTZ-72` / `CTZ-70`) | 3 | 3 | 3 | 0 | 0 |
| Retos (`P-25` / `P-26`, `CTZ-72` / `CTZ-70` / `CTZ-73`) | 4 | 4 | 4 | 0 | 0 |
| Rankings v1 (`P-23`, `CTZ-45` / `CTZ-42`) — *desde 28/12* | 4 | 4 | 3 | 0 | 0 |
| Barrios (`M5`, `CTZ-94` / `CTZ-95`) | 3 | 3 | 3 | 0 | 0 |
| Clubes (`M7`, `CTZ-69` / `CTZ-71`) | 3 | 3 | 3 | 0 | 0 |
| Bandeja de notificaciones (`P-27`, `CTZ-65` / `CTZ-62`) | 1 | 1 | 1 | 0 | 0 |
| **Total** | **23** | **23** | **22** *(+ 1 parcial: `C74-RNK-02`)* | **0** | **0** |

**Defectos encontrados en esta ronda (desde `DEF-005`):** `DEF-005` (Baja — navegación «Volver al historial» desde actividad ajena en `P-14`, corregido en `#288` por verificar en build 12) y `DEF-006` (Baja — texto «1 carreras» en `C74-RET-02`, corregido en `#292` por verificar en próximo APK). **0 defectos nuevos en la parte de API (29/12).**

---

## 2. Datos previos preparados en QA (por API)

*Anotar aquí las cuentas descartables (`@example.test`, sin contraseñas) y los IDs de actividades/retos/clubes sintéticos creados en QA, junto con la confirmación de su limpieza al finalizar.*

- **Cuenta A (móvil de prueba, pública):** *[creada manualmente en la app; sin correo ni contraseña en el repositorio]*
- **Cuenta B (tercero público para `C74-MURO-01..04`, retador/clubes):** `qa-ctz74-b-4b1396@example.test` (`userId`: `01a2b8e2-5479-7785-bb7e-ba7e366e3883`)
- **Cuenta C (perfil privado para `C74-MURO-05`):** `qa-ctz74-c-4b1396@example.test` (`userId`: `01a2b8e2-5cf7-78c3-ba4a-045e978ba951`, `isPrivate: true`)
- **Actividades sintéticas subidas (`POST /activities`, coordenadas en mar Caribe):**
  - Cuenta B (`~3 km`): `01a2b8e2-6aa1-78c4-b979-8085255de667` (`status: processed`, `distanceM: 3000.00`, actualizada a `visibility: public`)
  - Cuenta C (`≤ 400 m`): `01a2b8e2-70d8-7ebe-a6f5-52af181a4588` (`status: processed`, `distanceM: 299.99`, actualizada a `visibility: public`)
- **Limpieza realizada por Jaime (`DELETE /activities/{id}`, PR #301):** [x] Sí — actividades sintéticas de B (`01a2b8e2-6aa1-78c4-b979-8085255de667`) y C (`01a2b8e2-70d8-7ebe-a6f5-52af181a4588`) borradas en QA (`204`; `GET` devuelve `404`); no hubo clubes que borrar y las cuentas B y C quedan.
- **Cuentas descartables usadas por Rangelis en la ronda de API (29–30/12, sin contraseñas en el repo):**
  - Ronda principal (`61e460`): `@qac74a61e460` (`01a2c2a4-ad24-76b1-8f6b-5b69d1edb704`), `@qac74b61e460` (`01a2c2a4-b878-7710-809f-bf13835b71b3`) y `@qac74c61e460` (`01a2c2a4-c997-7c7a-8c39-bc8a891ce5b8`, `isPrivate: true`).
  - Ronda de clubes y empates en rankings (`p2`): `@qac74p2a…`, `@qac74p2b…` y `@qac74p2c…` (cuentas `@example.test` con contraseñas aleatorias en memoria).
  - Cierre de `C74-RET-04` (30/12): cuenta descartable `@example.test` (`01a2c855…` / `qaret04b…`), sin contraseñas en el repo.
- **Limpieza realizada por Rangelis (ronda API 29–30/12):** [x] Sí — **18/18 actividades sintéticas**, **4/4 clubes de prueba** y la inscripción en `CTZ-73` eliminados con `DELETE` (`204`), `0` errores de limpieza (la corona de Evaristo Morales volvió a `ruler: null` y `CTZ-73` quedó en `participants: 0`).

---

## 3. Resultados por módulo

### 3.1 Muro (`P-14`, `CTZ-65` / `CTZ-61`)

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-MURO-01 | Móvil (build 9) | Visualización de actividades propias y de terceros (`es-DO`, distancia, fecha/hora, corona si aplica) | 1 actividad pública propia (Cuenta A) y 1 de tercero público (Cuenta B, `≥ 3 km`) | Jaime | ✅ Aprobado | Capturas: actividad de B correcta (`3.0 km`, `15 min`, `5:00/km`, `27 dic 08:15`) y actividad propia de Cuenta A visible en el Feed (5.4 km, 27 min, 5:00/km) |
| C74-MURO-02 | Móvil (build 9) | Paginación por cursor al hacer scroll, *pull-to-refresh* y estado vacío | > 20 actividades en feed o cuenta nueva vacía | Jaime | ✅ Aprobado | Redmi Note 11 Pro, build 9: al bajar carga más elementos ✅, actualizar deslizando (*pull-to-refresh*) funciona ✅; estado vacío no probado porque QA ya tiene datos |
| C74-MURO-03 | Móvil (build 9) | Privacidad visual en rutas de terceros (recorte de 200 m, sin datos reales) | Actividad pública de Cuenta B `> 400 m` | Jaime | ✅ Aprobado | Capturas (Android físico, build 9): en Muro muestra aviso de ruta recortada y en el detalle de la actividad de B se confirma la ruta sin inicio ni final (recorte de 200 m) |
| C74-MURO-04 | Móvil (build 9) | Manejo sin conexión / API dormida y legibilidad en modo oscuro (modo claro: No aplica en build 9) | Modo avión / red normal | Jaime | ✅ Aprobado | Capturas (Android físico, build 9): probado sin conexión (aviso "No pudimos conectar con el servidor. Revisa tu conexión a internet." + "Reintentar" y recarga al volver la red) y en modo oscuro legible. Modo claro: No aplica en build 9 (`followSystemScheme = false`) |
| C74-MURO-05 | API QA + Móvil | Cursor inválido (`400`), perfil privado (`isPrivate: true`) oculto en `/feed`, ruta `≤ 400 m` sin trazo (`isTrimmed=true`) | Cuenta C con `isPrivate: true` + actividad `≤ 400 m` (Cuenta B sigue pública) | Rangelis (API) + Jaime (móvil) | ✅ Aprobado | Parte móvil ✅ (Jaime, 27/12). Parte API ✅ (Rangelis, 29/12): `GET /feed?cursor=not-a-valid-cursor` → `400 VALIDATION_ERROR`; Cuenta C (`isPrivate: true`) oculta en `/feed` y `404` en `/activities/{id}`; ruta pública de `300 m` (`≤ 400 m`) devuelve `LineString` (`properties.isTrimmed: false`) al dueño y `geometry: null` (`properties.isTrimmed: true`) a terceros tanto en `/route` como en `/feed` |

### 3.2 Logros (`P-24`, `CTZ-72` / `CTZ-70`)

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-LOG-01 | Móvil (build 9) | Acceso desde `P-15` → `P-24` y listado completo de los 20 logros | Sesión activa en la app | Jaime | ✅ Aprobado | Capturas (Redmi Note 11 Pro, build 9): acceso desde Perfil, catálogo completo de 20 logros, 0 desbloqueados, filtros (Distancia y Territorio) y regreso a Perfil correctos |
| C74-LOG-02 | Móvil (build 9) | Distinción entre logros desbloqueados y bloqueados (criterio/progreso legible en modo oscuro; modo claro: No aplica en build 9) | Cuenta con ≥ 1 actividad `≥ 5 km` que desbloquee logros | Jaime | ✅ Aprobado | Capturas (Redmi Note 11 Pro, build 9): los bloqueados se distinguen por su progreso o «Pendiente» y son legibles en modo oscuro (modo claro: No aplica en build 9); 5 de 20 logros desbloqueados, distinguibles de los bloqueados |
| C74-LOG-03 | API QA | No duplicación de logros al repetir condiciones e integridad tras borrar actividad | 2 actividades válidas + `DELETE /activities/{id}` | Rangelis | ✅ Aprobado | 29/12: 1.ª carrera de `5.4 km` desbloqueó 6 logros (`first_footprint`, `five_k_milestone`, etc.) con 6 transacciones XP `achievement`; al subir una 2.ª carrera de `5.4 km` el conteo siguió en 6 sin duplicados, con idénticos `earnedAt` y 6 transacciones XP (1× por logro). Al borrar la 1.ª actividad (`DELETE` `204`), `GET /achievements` siguió íntegro (`200`, 20 logros, 6 desbloqueados) y `totalActivities` bajó a `1` |

### 3.3 Retos (`P-25` / `P-26`, `CTZ-72` / `CTZ-70` / `CTZ-73`)

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-RET-01 | Móvil (build 9) | Listado de retos activos (`P-25`) y apertura de detalle (`P-26`) | ≥ 1 reto activo en QA (`GET /challenges?status=active`) | Jaime | ✅ Aprobado | Capturas (Redmi Note 11 Pro, build 9): lista, pestañas y detalle de reto correctos |
| C74-RET-02 | Móvil (build 9) | Inscripción (`join`), actualización de progreso y *standings* (y salir si aplica) | Inscripción + actividad sintética posterior a `joinedAt` | Jaime | ✅ Aprobado | Capturas (Redmi Note 11 Pro, build 9): unirse, abandonar y volver a unirse funcionan con clasificación actualizada ✅. El progreso subió a 1 de 4 tras la actividad. Ver `DEF-006` (texto «1 carreras») |
| C74-RET-03 | Móvil (build 9) | Error sin red al intentar inscribirse o cargar *standings* | Modo avión | Jaime | ✅ Aprobado | Capturas (Redmi Note 11 Pro, build 9): al intentar unirse sin conexión muestra el mensaje de error correctamente |
| C74-RET-04 | API QA | Regla `D-47` (`startedAt < joinedAt` no suma; posterior sí), reto cerrado/inactivo, doble inscripción y reto `CTZ-73` | 1 actividad previa y 1 posterior a `joinedAt` | Rangelis | ✅ Aprobado | 29/12 y 30/12: carrera previa a `joinedAt` mantuvo `progress: 0.0` (D-47); 2.ª llamada a `POST /challenges/{id}/enrollment` fue idempotente (`200`) sin alterar `joinedAt`; carrera posterior (`600 m / 200 s`) subió `progress` a `1.0`; ID inexistente → `404 NOT_FOUND`. El 30/12 se completaron las dos pruebas restantes en QA: `GET /challenges?status=finished` listó 3 retos terminados y `POST /challenges/01a2c306-112d-776e-9be7-bcb53101dfd9/enrollment` respondió `422 BUSINESS_RULE_VIOLATION` («The challenge has already finished.»); el reto de `CTZ-73` («Arranca el año: 10 km a tu ritmo», `01a2c440-f2b9-7b18-ab3f-c9447b3bcac0`, `10 km`, `200 XP`) respondió `200` en detalle, inscripción y `standings`, y `204` al abandonarlo (`participants` de vuelta en `0`) |

### 3.4 Rankings v1 (`P-23`, `CTZ-45` / `CTZ-42`) — *desde el lunes 28/12*

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-RNK-01 | Móvil (build 9) | Acceso desde `P-15` y filtros por métrica (`zones_owned`, `zones_conquered`, `distance_m`, `xp`) y periodo (`week`, `month`, `all`) | Cuentas con actividades/XP/zonas en QA | Jaime | ✅ Aprobado | Redmi Note 11 Pro, build 9: acceso correcto; periodos Semana, Mes y Total; métricas zonas dominadas, zonas conquistadas, distancia (5.4 km) y XP (1,129) |
| C74-RNK-02 | Móvil (build 9) | Alcance `global` vs `neighborhood` (selector de los 6 barrios del Distrito Nacional) | Actividades en ≥ 1 barrio del Distrito Nacional | Jaime | 🟡 Parcial | Redmi Note 11 Pro, build 9: en Barrio aparecen los 6 barrios y solo se miden zonas; Naco muestra un mensaje claro sin datos. No se pudo probar una lista con datos |
| C74-RNK-03 | Móvil (build 9) | Puesto propio (`myRank`), formato `es-DO`, estado vacío y modo oscuro (modo claro: No aplica en build 9) | Cuenta con datos y cuenta nueva sin datos | Jaime | ✅ Aprobado | Redmi Note 11 Pro, build 9: puesto propio resaltado, formato es-DO, estados sin datos («Aún no apareces» y barrio vacío) y modo oscuro. No se usó una cuenta nueva |
| C74-RNK-04 | API QA + Móvil | Empates en métricas, `scope=club` (solo activos) y `/leaderboards/history` (semana cerrada vs abierta `400`) | 2 cuentas empatadas + club con miembro activo/expulsado | Rangelis | ✅ Aprobado | 29/12: dos cuentas con exactamente `3000.0 m` compartieron el mismo `rank` tanto en `scope=club` (`rank=1` ambas) como en `scope=global` (`rank=2` ambas); `scope=club` incluyó solo miembros `active` (excluyó miembro `pending` y expulsado); `/leaderboards/history` rechazó semana abierta (`start=2026-12-28` → `400`) y devolvió `200` en semana cerrada (`start=2026-12-21`) |

### 3.5 Barrios (`M5`, `CTZ-94` / `CTZ-95`) — *por API donde falta pantalla*

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-BAR-01 | API QA | `GET /neighborhoods`, `?bbox=`, `/neighborhoods/{id}` y `/me/neighborhoods` | Sesión activa + actividades en un barrio | Rangelis | ✅ Aprobado | 29/12: `GET /neighborhoods` sin `bbox` (`200`, 6 barrios), `?bbox=-70.05,18.40,-69.85,18.55` (`200`, 6 `MultiPolygon`), `GET /neighborhoods/{id}` en Evaristo Morales (`minZonesForRuler: 3`, `myZonesOwned: 3`) y `GET /me/neighborhoods` devolvió Evaristo Morales con `myZonesOwned: 3`, `myRank: 1` e `isRuler: true` |
| C74-BAR-02 | API QA | Corona del barrio: ganar con `≥ 3` zonas, empate conserva titular (`MT-20`), pérdida `< 3` (`MT-19`) y aviso | 2 cuentas + actividades en 3 zonas del mismo barrio | Rangelis | ✅ Aprobado | 29/12 en Evaristo Morales (`3017b128-a3fc-5d43-a20e-0797e74f984c`, 6 zonas H3 libres): A dominó 3 zonas → ganó corona (`zonesOwned: 3`) + aviso `neighborhood_ruler_gained`; B dominó otras 3 zonas (`3 = 3`) → A conservó la corona (`MT-20`); al borrar A 1 actividad (`2 < 3`) perdió la corona (`neighborhood_ruler_lost`) y pasó a B; al borrar B 1 actividad (`2 < 3`) `ruler` volvió a `null` (`MT-19`) + aviso `neighborhood_ruler_lost` |
| C74-BAR-03 | Móvil (build 9) | Confirmar en `P-07` si `CTZ-95` sigue pendiente y documentar cobertura de `P-34` por API | Sesión activa en build 9 | Jaime | ✅ Aprobado | Redmi Note 11 Pro, build 9: el mapa muestra hexágonos y no la capa de barrios; `P-34` queda cubierta por API *(sin captura por privacidad de ubicación)* |

### 3.6 Clubes (`M7`, `CTZ-69` / `CTZ-71`) — *por API (sin pantalla en S7)*

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-CLU-01 | API QA | Crear club, búsqueda con `%`/`_`, unirse por código o solicitud, aprobar/rechazar | 2 cuentas (`admin` y `runner`) | Rangelis | ✅ Aprobado | 29/12: creación de club `open` y `approval_required` (`201`/`201`); `GET /clubs?search=%25_%25` (`200`, sin fuga de comodines); `POST /clubs/join` por código (`200`, `myStatus: active`); solicitud `POST /clubs/{id}/members` (`200`, `myStatus: pending`), rechazo (`DELETE` `204`, eliminado de miembros) y aprobación (`PATCH {"status":"active"}` → `200`, `status: active`) |
| C74-CLU-02 | API QA | Cambio de roles, bloqueo de dejar club sin `admin`, expulsión con rotación de `inviteCode` (`404` al viejo), `/territory` y `DELETE` | 2 cuentas en el mismo club | Rangelis | ✅ Aprobado | 29/12: cambio de rol `member → admin → member` (`200`/`200`); bloqueo de último admin al degradarse o salir (`422 BUSINESS_RULE_VIOLATION` en ambos); expulsión (`204`) rotó `inviteCode` y el código viejo respondió `404`; `GET /clubs/{id}/territory` devolvió `200 FeatureCollection`; ambos clubes eliminados con `DELETE` (`204`/`204`) |
| C74-CLU-03 | Móvil (build 9) | Comprobar que Clubes no genera pantallas rotas ni errores bloqueantes en la navegación del build 9 | Sesión activa en build 9 | Jaime | ✅ Aprobado | Redmi Note 11 Pro, build 9: Clubes muestra la pantalla provisional sin errores |

### 3.7 Bandeja de notificaciones (`P-27`, `CTZ-65` / `CTZ-62`)

| ID | Canal | Caso | Datos requeridos | Responsable | Resultado | Evidencia / Notas |
|---|---|---|---|---|---|---|
| C74-NOTIF-01 | Móvil (build 9) | Apertura de bandeja (`P-27`), contador de no leídos, listado, marcar como leída / todas leídas, estado vacío y modo oscuro (modo claro: No aplica en build 9) | Sesión activa en build 9 (con y sin notificaciones) | Jaime | ✅ Aprobado | Captura (Redmi Note 11 Pro, build 9): estado vacío correcto ✅, «Marcar todas como leídas» deshabilitado ✅, «Volver» y flecha de Android regresan al Feed ✅; 5 avisos sin leer, marcar una bajó el contador a 4 y marcar todas lo dejó en 0 |

---

## 4. Defectos encontrados

*Numeración correlativa en `docs/qa/02-REGISTRO-DEFECTOS.md` a partir de **`DEF-005`** (ya existen `DEF-001` a `DEF-004` en `origin/docs/S7-planning`).*

| ID | Caso | Severidad | Resumen | Estado |
|---|---|---|---|---|
| DEF-005 | C74-MURO-03 (`P-11` desde `P-14`) | Baja | «Volver al historial» en actividad ajena abre el historial propio vacío en lugar de volver al Feed | Corregido, por verificar (#288 fusionado) |
| DEF-006 | C74-RET-02 | Baja | Texto «1 carreras» en lugar de «1 carrera» | Corregido en `#292`, por verificar en próximo APK |

### Observaciones

- **Visibilidad por defecto al subir actividades:** al crear las actividades sintéticas de las cuentas B y C en QA (`POST /activities`), ambas quedaron inicialmente con `visibility: "followers"` por defecto (se actualizaron a `"public"` con `PATCH /activities/{id}` para preparar la prueba del Muro). Se registra solo como observación, no como defecto, hasta confirmar qué establecen el LLD y las preferencias de privacidad.
- **Tarjetas de Dominio con ID técnico (`895f5e71...`):** en el Muro (`P-14`, build 9), las tarjetas de Dominio muestran el índice H3 técnico de la zona. Según [02-LLD.md](../../02-LLD.md) §3.3 (`GET /feed`), `zone` solo devuelve `{ h3, center }` (no existe nombre legible de zona en el contrato, a diferencia de `neighborhood: { id, name, slug }` en `ruler_gained`). Queda como observación de UX/producto, no como defecto técnico contra el contrato.
- **Múltiples tarjetas de Dominio por carrera:** una sola carrera genera varias tarjetas de Dominio seguidas en el Muro.
- **Corte visual sobre la barra inferior:** las tarjetas del Muro se cortan dejando una franja vacía encima de la barra de pestañas inferior.
- **Feed en caché sin conexión:** con contenido ya cargado y sin internet, el Feed lo sigue mostrando sin avisar que puede estar desactualizado.
- **Modo claro en build 9:** en [useTheme.ts](../../../mobile/src/theme/useTheme.ts) `followSystemScheme = false` intencionalmente, por lo que la app mantiene la paleta oscura aunque el teléfono esté en modo claro (`No aplica en build 9`; no es defecto).
- **Descripciones de logros bloqueados en pasado:** en `P-24`, las descripciones de los logros bloqueados están redactadas en tiempo pasado, como si ya se hubieran conseguido.
- **Plurales en textos de retos:** en `P-25`/`P-26` muestra «1 carreras» y «1 participantes» cuando el conteo es `1`.
- **Decimales con punto y coma mezclados en Logros:** en `P-24` se muestran cifras con punto y con coma mezclados.
- **Ruta de 181 puntos mostrada con 2 puntos:** se subieron 181 puntos por API y el detalle indica «Ruta registrada con 2 puntos». Puede deberse a una simplificación de la ruta (sin confirmar).
- **Detalle con «Zonas nuevas: 0»:** el detalle muestra «Zonas nuevas: 0» aunque el Feed indica dominio de zonas tomado.
