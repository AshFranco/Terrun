# Casos de administración y moderación en QA (`CTZ-28`)

**Historias:** CTZ-77a, #217, #219, D-76 y D-77 · **Ejecuta:** Rangelis · **Prepara las cuentas:** Ashley
**Ambiente:** solo QA (`https://terrun-api-qa.onrender.com/api/v1`). Nunca producción.
**Referencias:** LLD §3.3, `docs/06-PRODUCCION.md` §6 a §8.
**Estado:** sin ejecutar.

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
| ADM-01 | CTZ-77a | Enviar las dos carreras con la cuenta A y consultar `GET /activities/{id}` | Pasan de `pending` a `in_review`, sin XP | |
| ADM-02 | CTZ-77a | `scripts/moderation/reviews.sh list` | Salen las dos, con `min_pace=146` y límite `150` | |
| ADM-03 | CTZ-77a | `reviews.sh approve <revisión 1> "Prueba de QA"` | `approved`; en unos segundos la actividad queda `processed`, con `xpEarned` mayor que 0 | |
| ADM-04 | CTZ-77a | `reviews.sh reject <revisión 2>` | `rejected`; la actividad queda `rejected`, con 0 XP | |
| ADM-05 | CTZ-77a | Repetir ADM-04 con `approve` | `HTTP 409`, `REVIEW_ALREADY_RESOLVED`; la actividad sigue `rejected` | |
| ADM-06 | CTZ-77a | `reviews.sh approve 00000000-0000-4000-8000-000000000000` | `HTTP 404`, `NOT_FOUND` | |
| ADM-07 | D-76 | `scripts/admin/settings.sh list` | `HTTP 403`: un moderador no administra | |
| ADM-08 | #219 | `scripts/admin/delete-account.sh nadie@example.test`, confirmando con `DELETE` | `HTTP 403` | |

Solo se resuelven las revisiones propias. Si `list` muestra otras, no se tocan.

## 4. Parte 2 — Cuenta B con rol `admin`

### Parámetros

Se usa `activity.auto_pause_delay_s` porque es público y no cambia XP ni territorio.

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-09 | D-76 | `settings.sh list` y anotar el valor de `activity.auto_pause_delay_s` | Lista completa; valor inicial `10` | |
| ADM-10 | D-76 | `settings.sh set activity.auto_pause_delay_s 11` | `value: 11`; `GET /settings/public` lo muestra al instante | |
| ADM-11 | D-76 | **Restaurar:** `settings.sh set activity.auto_pause_delay_s <valor anotado>` | Vuelve al valor anotado, también en `/settings/public` | |
| ADM-12 | D-76 | `settings.sh set xp.steal 0` | `HTTP 400`, `VALIDATION_ERROR`; el valor no cambia | |
| ADM-13 | D-76 | `settings.sh set territory.zone_resolution 10` | `HTTP 400`; el valor no cambia | |
| ADM-14 | D-76 | `settings.sh set qa.no_existe 1` | `HTTP 404` | |

### Barrios

Un barrio nuevo **no se puede borrar** (D-75), así que en QA no se crea ninguno.

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-15 | #217 | `import-neighborhoods.sh docs/producto/barrios/barrios-santo-domingo.geojson` | Los 6 en `unchanged`; `created` y `updated` vacíos; `zonesReassigned: 0` | |
| ADM-16 | #217 | Importar una copia del primer barrio con otro slug (comando de abajo) | `HTTP 400`: el límite se superpone; `GET /neighborhoods` sigue con 6 | |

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
| ADM-17 | D-77 | `challenges.sh create reto.json` y `challenges.sh list` | Se crea y sale como `active` con 0 participantes | |
| ADM-18 | D-77 | `DELETE /admin/challenges/{id}` (Swagger, B) | `204`; ya no sale en la lista | |
| ADM-19 | D-77 | Crear otro, unirse con A (`POST /challenges/{id}/enrollment`) y borrarlo con B | `204`; `GET /admin/challenges/{id}` da `isActive: false` y A ya no lo ve entre los activos | |
| ADM-20 | D-77 | `POST /admin/challenges` con `endsAt` anterior a `startsAt` (Swagger, B) | `400 VALIDATION_ERROR` | |
| ADM-21 | D-77 | `POST /admin/achievements` con el cuerpo de abajo (Swagger, B) | `201`; A lo ve en `GET /achievements` | |
| ADM-22 | D-77 | Repetir ADM-21 con el mismo `code` | `400 VALIDATION_ERROR` en `code` | |
| ADM-23 | D-77 | `DELETE /admin/achievements/{id}` | `204`; ya no sale en el catálogo | |

```json
{ "code": "qa_admin_check", "name": "Logro QA", "description": "Prueba de administración", "icon": "trophy-outline",
  "category": "special", "rule": { "metric": "total_distance_m", "threshold": 1000000000000 }, "xp": 0, "sortOrder": 999 }
```

### Borrado de cuenta

Va al final, porque borra la cuenta A y **no tiene vuelta atrás**. Revisar dos veces el correo antes de confirmar.

| ID | Historia | Paso | Esperado | Resultado |
|---|---|---|---|---|
| ADM-24 | #219 | `delete-account.sh nadie@example.test` | `HTTP 404` | |
| ADM-25 | #219 | `delete-account.sh <correo de A>` | `userId`, `requestedAt` y `purgeBy` 24 h después | |
| ADM-26 | #219 | Con A: `GET /me` con el token viejo, renovar la sesión e iniciar sesión | Los tres dan `401` | |
| ADM-27 | #219 | Repetir ADM-25 enseguida, antes de la purga | Mismo `requestedAt` | |
| ADM-28 | #219 | Después de la siguiente corrida de `Jobs` (minuto 17 de cada hora; GitHub puede atrasarla), registrar una cuenta nueva con el correo de A | `201`, con otro `id` | |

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
