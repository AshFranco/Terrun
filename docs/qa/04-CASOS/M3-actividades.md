# Pruebas de API de actividades y privacidad (`CTZ-38`)

**Historia:** CTZ-38 · **Responsable:** Rangelis (QA) · **Fecha de ejecución:** 21/12/2026 (18:34 UTC)
**Ambiente:** QA (`https://terrun-api-qa.onrender.com/api/v1`) · **Colección Bruno:** `docs/qa/coleccion-api/M3-actividades/`
**Referencias:** `docs/producto/criterios-S2-S3.md` (`CTZ-38`), `docs/02-LLD.md` (§3, §4.1, §7.2, §9), `D-29`, `D-34`, `D-37`, `D-38`.

---

## 1. Resumen ejecutivo

- **Casos ejecutados en QA:** **18/18 en verde** (`M3-01` a `M3-18`).
- **Historias de backend cubiertas en esta verificación:** `CTZ-30`, `CTZ-31a`, `CTZ-31b`, `CTZ-32` (y procesamiento automático en cola de `CTZ-104`).
- **Defectos encontrados:** **0** (ningún defecto abierto en `docs/qa/02-REGISTRO-DEFECTOS.md`).
- **Datos usados:** coordenadas sintéticas en el mar Caribe (`lat 10.05..10.12, lon -60.05..-60.12`) con dos cuentas descartables `@example.test` (Runner A con `defaultVisibility = "public"` y Runner B como tercero). Todas las actividades de prueba fueron eliminadas al finalizar.

---

## 2. Resultados detallados en QA (18/18)

| ID | Criterio / Caso | Operación y escenario | Esperado | Resultado real en QA |
|---|---|---|---|---|
| M3-01 | `CTZ-30` | `POST /activities` 3 km (31 pts cada 100 m, 900 s) | `202 Accepted`, `status: pending` | `202`, `status: pending`, `id: 01a299e1-e118-7133-a22e-78b23876b38a` (1603 ms) ✅ |
| M3-02 | `CTZ-38` / `MT-09` | Reenvío de `POST /activities` con el mismo `clientId` | `200 OK`, mismo `id`, sin duplicar | `200 OK`, mismo `id: 01a299e1-e118-7133-a22e-78b23876b38a` (290 ms) ✅ |
| M3-03 | `CTZ-38` / `CTZ-30` | `POST /activities` con distinto `clientId` solapado en tiempo | `409 ACTIVITY_OVERLAP` | `409 ACTIVITY_OVERLAP` ✅ |
| M3-04 | `CTZ-38` / `CTZ-30` | `POST /activities` con `30.001` puntos (`> activity.max_points`) | `413 PAYLOAD_TOO_LARGE` | `413 PAYLOAD_TOO_LARGE` (2698 ms) ✅ |
| M3-05 | `CTZ-31b` / `RNF-04` | Sondeo `GET /activities/{id}` (dueño) hasta completar procesamiento | `processed` en `< 10 s`, ~3000 m, con `territory` | `processed` en **2,02 s**, `distanceM = 3000.0`, `calories = 177`, `xpEarned = 625`, `isOwner = true`, `territory` presente ✅ |
| M3-06 | `LLD §7.2` / `D-43` | `GET /activities/{id}` como tercero (Runner B) sobre actividad pública | `200`, `isOwner = false`, `territory = null`, `device = null` | `200`, `isOwner = false`, `territory = null`, `device = null` ✅ |
| M3-07 | `CTZ-31b` / `CTZ-32` | `GET /activities/{id}/splits` sobre carrera de 3 km | 3 *splits* de `1000 m` | `200`, 3 *splits* exactos: `1000.0 m / 300 s / 300 s/km` ✅ |
| M3-08 | `CTZ-38` / `MT-21` | `GET /activities/{id}/route` (3 km): dueño vs. tercero | Dueño: `3000 m` (`isTrimmed=false`); tercero: `2600 m` (`isTrimmed=true, trimM=200`) | Dueño: **3000,0 m** (`isTrimmed=false`); tercero: **2600,0 m** (`isTrimmed=true, trimM=200`) ✅ |
| M3-09 | `CTZ-38` / `CTZ-32` | `PATCH /activities/{id}` por tercero sobre actividad pública | `403 FORBIDDEN` | `403 FORBIDDEN` ✅ |
| M3-10 | `CTZ-38` / `CTZ-32` | `DELETE /activities/{id}` por tercero sobre actividad pública | `403 FORBIDDEN` | `403 FORBIDDEN` ✅ |
| M3-11 | `CTZ-32` / `D-38` | `PATCH /activities/{id}` por dueño: editar título y cambiar `type: run → walk` | `200`, actualiza título y recalcula calorías con tabla MET de caminata | `200`, `title = "Prueba 3K QA"`, `type = "walk"`, calorías recalculadas `177 → 78 kcal` ✅ |
| M3-12 | `LLD §7.2` / `D-38` | Cambiar actividad a `visibility: private` y consultar/borrar como tercero | `404 NOT_FOUND` en `GET`, `/route` y `DELETE` | `(404, 404, 404)` ✅ |
| M3-13 | `CTZ-31b` / `MT-05` | Actividad corta de `119 s` y `350 m` (`< 180 s`) | `processed`, `statusReason = too_short`, `newZones = 0` | `processed`, `statusReason = too_short`, `newZones = 0`, `distanceM = 350.0` ✅ |
| M3-14 | `CTZ-38` / `MT-21` | `GET /activities/{id}/route` (350 m `≤ 400 m`): dueño vs. tercero | Dueño: `LineString` (`isTrimmed=false`); tercero: `geometry = null` (`isTrimmed=true`) | Dueño: `LineString` presente; tercero: `geometry = null` (`isTrimmed=true, trimM=200`) ✅ |
| M3-15 | `CTZ-31a` / `MT-04` | Actividad a `2:26 min/km` (`< 2:30 min/km`, 200 s) | `in_review`, `statusReason = anticheat`; tercero recibe `404` | `status = in_review`, `statusReason = anticheat`; tercero `404` ✅ |
| M3-16 | `CTZ-32` | `GET /me/activities?limit=2` | `200`, 2 ítems y `nextCursor` no nulo | `200` (382 ms), 2 ítems y `nextCursor` presente ✅ |
| M3-17 | `CTZ-32` | `GET /me/activities?cursor=invalid-cursor!!!` | `400 VALIDATION_ERROR` en `errors.cursor` | `400` con `errors.cursor = ["The cursor is not valid."]` ✅ |
| M3-18 | `CTZ-38` / `CTZ-32` | `GET /me/summary?period=week\|month\|year` | `200`, cuenta solo las 2 `processed` (`3350 m`), excluye `in_review` | `week` (289 ms), `month` (242 ms), `year` (276 ms): todos `200`, `activities = 2`, `distanceM = 3350.0` ✅ |

*Nota sobre `30.001` puntos (`M3-04`):* por tamaño de archivo (~3 MB de JSON), la solicitud de 30.001 puntos se ejecutó mediante script contra QA y no se guarda un JSON de 3 MB dentro del repositorio; los demás 13 casos de `POST`, `GET`, `/route`, `/splits`, `PATCH`, `DELETE`, `/me/activities` y `/me/summary` están disponibles en `docs/qa/coleccion-api/M3-actividades/`.

---

## 3. Verificación contra criterios de aceptación de `CTZ-38`

- [x] Colección de API (Bruno) actualizada con casos para `POST /activities`, `GET /activities/{id}`, `/route`, `/splits`, `PATCH`, `DELETE` y `/me/summary` (`docs/qa/coleccion-api/M3-actividades/`).
- [x] Verificado en QA: reenvío con mismo `clientId` (`200`), `> 30.000` puntos (`413`), superposición (`409`), edición/borrado bloqueados a no-dueños (`403`).
- [x] Verificado `MT-21`: un tercero no ve los primeros ni los últimos `200 m` de la ruta (3000 m → 2600 m) y en rutas `≤ 400 m` (350 m) no recibe trazo (`geometry: null`), mientras el dueño la ve completa.
- [x] Resultados documentados en `docs/qa/04-CASOS/M3-actividades.md`; 0 fallos a registrar en `docs/qa/02-REGISTRO-DEFECTOS.md`.
