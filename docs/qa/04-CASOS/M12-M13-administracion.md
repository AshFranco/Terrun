# Casos de administración y moderación en QA (`CTZ-28`)

**Historias:** CTZ-77a, #217, #219, D-76 y D-77 · **Ejecuta:** Rangelis · **Prepara las cuentas:** Ashley
**Ambiente:** solo QA (`https://terrun-api-qa.onrender.com/api/v1`). Nunca producción.
**Referencias:** LLD §3.3, `docs/06-PRODUCCION.md` §6 a §8.
**Estado:** 28/28 ejecutados en verde (29/12/2026; auditoría confirmada por Ashley, cuenta B devuelta a `runner` y `ADM-28` verificado tras un disparo manual de `Jobs` a las 18:23 UTC; cuenta creada en `ADM-28` borrada por Ashley).

El rechazo a corredores (`403`) y sin sesión (`401`) ya está verificado en [M1-M2-y-verificacion-qa.md](M1-M2-y-verificacion-qa.md). Aquí va lo que falta: que un moderador y un administrador **sí** puedan hacer su trabajo.

## 1. Preparación

1. Hacen falta `curl`, `jq` y `python3`. En Windows, los scripts se ejecutan en Git Bash o WSL.
2. Rangelis registra dos cuentas descartables `@example.test` (carpeta `M1-identidad` de Bruno), con contraseña aleatoria:
   - **Cuenta A:** la corredora; sube las carreras y se borra al final.
   - **Cuenta B:** la que recibe el rol.
3. Rangelis le pasa a Ashley por privado **solo el handle** de la cuenta B. Correos y contraseñas no van al repositorio ni al grupo.
4. Ashley cambia el rol en el SQL Editor de Neon, **en el proyecto de QA**. Debe devolver una sola fila:

   ```sql
   UPDATE app_user SET role = 'moderator'
   WHERE id = (SELECT user_id FROM profile WHERE handle = '<handle de B>')
   RETURNING id, role;
   ```

   Para la segunda parte se repite con `'admin'`, y al terminar con `'runner'`.
5. El rol va dentro del token: después de cada cambio hay que iniciar sesión otra vez. Los scripts ya lo hacen en cada ejecución.
6. En la terminal, desde la raíz del repositorio:

   ```bash
   export TERRUN_API=https://terrun-api-qa.onrender.com/api/v1
   export TERRUN_EMAIL=<correo de B>
   ```

   Los scripts piden la contraseña sin mostrarla.

Los pasos marcados con **Swagger** se hacen en el Swagger de QA, con el token de la cuenta que se indica. Cada script inicia sesión y `/auth/*` admite 10 solicitudes por minuto: si aparece `429`, se espera un minuto.

## 2. Carrera que va a revisión

Guardar como `carrera.py` fuera del repositorio. Genera 1,64 km a 2:26 min/km en el mar Caribe: cada tramo es válido (24,66 km/h), pero el ritmo (146 s/km) baja del mínimo de 150.

```python
import json, random, sys, uuid
from datetime import datetime, timedelta, timezone

start = datetime.now(timezone.utc).replace(microsecond=0) - timedelta(hours=int(sys.argv[1]))
at = lambda s: (start + timedelta(seconds=s)).strftime("%Y-%m-%dT%H:%M:%SZ")
lat, lon = 10.2 + random.random() * 0.6, -60.0 - random.random() * 0.5
points = [{"seq": i, "segment": 0, "recordedAt": at(i * 5), "lat": round(lat + i * 0.000308, 7),
           "lon": round(lon, 7), "altitudeM": 10, "accuracyM": 5, "speedMps": 6.85} for i in range(49)]
print(json.dumps({"clientId": str(uuid.uuid4()), "type": "run", "startedAt": at(0), "endedAt": at(240),
                  "device": "QA", "appVersion": "1.0.0", "points": points}))
```

`python3 carrera.py 30` imprime una carrera de hace 30 horas y `python3 carrera.py 32`, otra de hace 32. Cada una se envía con `POST /activities` (Swagger, cuenta A) y se guarda su `id`.

## 3. Parte 1 — Cuenta B con rol `moderator`

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-01 | CTZ-77a | Enviar las dos carreras con la cuenta A y consultar `GET /activities/{id}` | Pasan de `pending` a `in_review`, sin XP | ✅ 29/12/2026 — `01a2c301-4b9a-7f95-82cf-7ffb19c979cb` y `01a2c301-52ac-751f-86af-f2294b24006a`: ambas `in_review` (`statusReason: anticheat`), `xpEarned: 0` |
| ADM-02 | CTZ-77a | `scripts/moderation/reviews.sh list` | Salen las dos, con `min_pace=146` y límite `150` | ✅ 29/12/2026 — `01a2c301-511b-70c6-b8f7-2b1e43504e3c` y `01a2c301-56f9-7045-873c-e64d936c5e5b`, ambas con `min_pace=146` (límite `150`) |
| ADM-03 | CTZ-77a | `reviews.sh approve <revisión 1> "Prueba de QA"` | `approved`; en unos segundos la actividad queda `processed`, con `xpEarned` mayor que 0 | ✅ 29/12/2026 — `200 approved` (`01a2c301-511b-70c6-b8f7-2b1e43504e3c`); actividad pasó a `processed` con `xpEarned: 261` |
| ADM-04 | CTZ-77a | `reviews.sh reject <revisión 2>` | `rejected`; la actividad queda `rejected`, con 0 XP | ✅ 29/12/2026 — `200 rejected` (`01a2c301-56f9-7045-873c-e64d936c5e5b`); actividad quedó `rejected`, `xpEarned: 0` |
| ADM-05 | CTZ-77a | Repetir ADM-04 con `approve` | `HTTP 409`, `REVIEW_ALREADY_RESOLVED`; la actividad sigue `rejected` | ✅ 29/12/2026 — `HTTP 409 REVIEW_ALREADY_RESOLVED`; actividad sigue `rejected` |
| ADM-06 | CTZ-77a | `reviews.sh approve 00000000-0000-4000-8000-000000000000` | `HTTP 404`, `NOT_FOUND` | ✅ 29/12/2026 — `HTTP 404 NOT_FOUND` |
| ADM-07 | D-76 | `scripts/admin/settings.sh list` | `HTTP 403`: un moderador no administra | ✅ 29/12/2026 — `HTTP 403 FORBIDDEN` |
| ADM-08 | #219 | `scripts/admin/delete-account.sh nadie@example.test`, confirmando con `DELETE` | `HTTP 403` | ✅ 29/12/2026 — `HTTP 403 FORBIDDEN` |

Solo se resuelven las revisiones propias. Si `list` muestra otras, no se tocan.

## 4. Parte 2 — Cuenta B con rol `admin`

### Parámetros

Se usa `activity.auto_pause_delay_s` porque es público y no cambia XP ni territorio.

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-09 | D-76 | `settings.sh list` y anotar el valor de `activity.auto_pause_delay_s` | Lista completa; valor inicial `10` | ✅ 29/12/2026 — 28 parámetros listados; valor inicial `10` |
| ADM-10 | D-76 | `settings.sh set activity.auto_pause_delay_s 11` | `value: 11`; `GET /settings/public` lo muestra al instante | ✅ 29/12/2026 — `200`, `value: 11`; `GET /settings/public` devolvió `activity.autoPauseDelayS: 11` |
| ADM-11 | D-76 | **Restaurar:** `settings.sh set activity.auto_pause_delay_s <valor anotado>` | Vuelve al valor anotado, también en `/settings/public` | ✅ 29/12/2026 — restaurado a `10` (`200`) y confirmado `activity.autoPauseDelayS: 10` en `/settings/public` |
| ADM-12 | D-76 | `settings.sh set xp.steal 0` | `HTTP 400`, `VALIDATION_ERROR`; el valor no cambia | ✅ 29/12/2026 — `HTTP 400 VALIDATION_ERROR`; `xp.steal` siguió en `40` |
| ADM-13 | D-76 | `settings.sh set territory.zone_resolution 10` | `HTTP 400`; el valor no cambia | ✅ 29/12/2026 — `HTTP 400 VALIDATION_ERROR`; `territory.zone_resolution` siguió en `9` |
| ADM-14 | D-76 | `settings.sh set qa.no_existe 1` | `HTTP 404` | ✅ 29/12/2026 — `HTTP 404 NOT_FOUND` |

### Barrios

Un barrio nuevo **no se puede borrar** (D-75), así que en QA no se crea ninguno.

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-15 | #217 | `import-neighborhoods.sh docs/producto/barrios/barrios-santo-domingo.geojson` | Los 6 en `unchanged`; `created` y `updated` vacíos; `zonesReassigned: 0` | ✅ 29/12/2026 — `200`, 6 en `unchanged`, `created: []`, `updated: []`, `zonesReassigned: 0` |
| ADM-16 | #217 | Importar una copia del primer barrio con otro slug (comando de abajo) | `HTTP 400`: el límite se superpone; `GET /neighborhoods` sigue con 6 | ✅ 29/12/2026 — `HTTP 400 VALIDATION_ERROR`; `GET /neighborhoods` sigue con 6 barrios |

```bash
jq '{type, features: [.features[0] | .properties.slug = "qa-solapado" | .properties.name = "QA solapado"]}' \
  docs/producto/barrios/barrios-santo-domingo.geojson > /tmp/qa-solapado.geojson
scripts/admin/import-neighborhoods.sh /tmp/qa-solapado.geojson
```

### Retos y logros

`reto.json`, con `startsAt` de ayer y `endsAt` de mañana:

```json
{ "title": "Reto QA", "description": "Prueba de administración", "metric": "distance_m", "goal": 1000000,
  "startsAt": "AAAA-MM-DDT04:00:00Z", "endsAt": "AAAA-MM-DDT04:00:00Z", "xp": 0 }
```

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-17 | D-77 | `challenges.sh create reto.json` y `challenges.sh list` | Se crea y sale como `active` con 0 participantes | ✅ 29/12/2026 — `201` (`01a2c306-09b5-7bf8-b223-303e8f3fe4e9`), `isActive: true`, `participants: 0` |
| ADM-18 | D-77 | `DELETE /admin/challenges/{id}` (Swagger, B) | `204`; ya no sale en la lista | ✅ 29/12/2026 — `204`, eliminado de `GET /admin/challenges` |
| ADM-19 | D-77 | Crear otro, unirse con A (`POST /challenges/{id}/enrollment`) y borrarlo con B | `204`; `GET /admin/challenges/{id}` da `isActive: false` y A ya no lo ve entre los activos | ✅ 29/12/2026 — `01a2c306-112d-776e-9be7-bcb53101dfd9` (`201`, enroll `200`, `DELETE 204`); `isActive: false` y oculto en `GET /challenges?status=active` de A |
| ADM-20 | D-77 | `POST /admin/challenges` con `endsAt` anterior a `startsAt` (Swagger, B) | `400 VALIDATION_ERROR` | ✅ 29/12/2026 — `HTTP 400 VALIDATION_ERROR` |
| ADM-21 | D-77 | `POST /admin/achievements` con el cuerpo de abajo (Swagger, B) | `201`; A lo ve en `GET /achievements` | ✅ 29/12/2026 — `201` (`01a2c306-1c10-7850-8716-da88838796c6`), visible en `GET /achievements` de A |
| ADM-22 | D-77 | Repetir ADM-21 con el mismo `code` | `400 VALIDATION_ERROR` en `code` | ✅ 29/12/2026 — `HTTP 400 VALIDATION_ERROR` en `errors.code` |
| ADM-23 | D-77 | `DELETE /admin/achievements/{id}` | `204`; ya no sale en el catálogo | ✅ 29/12/2026 — `204`, ausente en `GET /achievements` |

```json
{ "code": "qa_admin_check", "name": "Logro QA", "description": "Prueba de administración", "icon": "trophy-outline",
  "category": "special", "rule": { "metric": "total_distance_m", "threshold": 1000000000000 }, "xp": 0, "sortOrder": 999 }
```

### Borrado de cuenta

Va al final, porque borra la cuenta A y **no tiene vuelta atrás**. Revisar dos veces el correo antes de confirmar.

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-24 | #219 | `delete-account.sh nadie@example.test` | `HTTP 404` | ✅ 29/12/2026 — `HTTP 404 NOT_FOUND` |
| ADM-25 | #219 | `delete-account.sh <correo de A>` | `userId`, `requestedAt` y `purgeBy` 24 h después | ✅ 29/12/2026 — `202`, `userId: 01a2b959-449c-70f4-ba98-0eb83f961bfc`, `requestedAt: 2026-12-29T18:18:09.595664Z`, `purgeBy: 2026-12-30T18:18:09.595664Z` (+24 h) |
| ADM-26 | #219 | Con A: `GET /me` con el token viejo, renovar la sesión e iniciar sesión | Los tres dan `401` | ✅ 29/12/2026 — `GET /me: 401`, `POST /auth/refresh: 401`, `POST /auth/login: 401` |
| ADM-27 | #219 | Repetir ADM-25 enseguida, antes de la purga | Mismo `requestedAt` | ✅ 29/12/2026 — `202`, mismo `requestedAt: 2026-12-29T18:18:09.595664Z` |
| ADM-28 | #219 | Después de la siguiente corrida de `Jobs` (minuto 17 de cada hora; GitHub puede atrasarla), registrar una cuenta nueva con el correo de A | `201`, con otro `id` | ✅ 29/12/2026 — tras un disparo manual de `Jobs` (18:23 UTC), `201` con nuevo `userId: 01a2c30f-0d8d-7c5a-952c-944bdb3ef6e6` (`≠ 01a2b959-449c-70f4-ba98-0eb83f961bfc`); cuenta borrada después por Ashley |

## 5. Cierre

1. Confirmar que ADM-11 dejó el parámetro en su valor y que no queda ningún reto ni logro de prueba activo. El reto de ADM-19 queda guardado como inactivo: es lo esperado.
2. Si se hizo ADM-28, pedir a Ashley que borre esa cuenta nueva.
3. Ashley revisa la auditoría en el SQL Editor de QA. Deben salir las dos decisiones, los dos cambios del parámetro, los retos, el logro y el pedido de borrado:

   ```sql
   SELECT occurred_at, action, entity, entity_id FROM audit_log
   WHERE user_id = (SELECT user_id FROM profile WHERE handle = '<handle de B>')
   ORDER BY occurred_at;
   ```

4. Ashley devuelve la cuenta B a `runner`.
5. Rangelis completa la columna «Resultado» con ✅ o ❌ y la fecha, y registra los fallos en `docs/qa/02-REGISTRO-DEFECTOS.md`. En los resultados van ids, nunca correos ni contraseñas.

## 6. Lo que no se prueba aquí

Crear un barrio o mover sus límites, el traspaso de zonas y coronas, el borrado de la foto y la anonimización: dejarían cambios permanentes en QA o no se ven desde la API. Los cubren `NeighborhoodImportTests` y `AccountDeletionTests`.
