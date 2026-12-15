# Producción: ambientes, liberación y vuelta atrás

Procedimiento de CTZ-53 (D-51). Lo ejecuta Ashley. Nadie más despliega, toca variables ni entra a la base de producción.

## 1. Ambientes

| | QA | Producción |
|---|---|---|
| API | `terrun-api-qa` — https://terrun-api-qa.onrender.com | `terrun-api-prod` — https://terrun-api-prod.onrender.com |
| Se despliega desde | `development`, solo con cada merge | `main`, solo con cada merge |
| Base de datos (Neon) | proyecto `terrun`, rama `qa` | proyecto aparte `terrun-prod`, rama `main`, base `terrun` |
| `ASPNETCORE_ENVIRONMENT` | `Staging` (con Swagger) | `Production` (sin Swagger) |
| Fotos (R2) | bucket `terrun-photos-qa` | bucket `terrun-photos` |
| Trabajos programados | `jobs.yml`, variable `JOBS_API_URL` + secreto `JOBS_KEY` | `jobs.yml`, variable `JOBS_API_URL_PROD` + secreto `JOBS_KEY_PROD` |
| Datos | de prueba; se pueden borrar | de corredores reales; **nunca** se usan para pruebas ni se copian a QA |

Las dos APIs corren en Render (Virginia, plan gratis, Docker con `backend/Dockerfile`) y comprueban `/health`. Las migraciones se aplican solas al arrancar (`Database:MigrateOnStartup`), así que cada despliegue deja la base al día con su código.

Variables de producción en Render (LLD §8): `ASPNETCORE_ENVIRONMENT`, `ASPNETCORE_FORWARDEDHEADERS_ENABLED`, `ConnectionStrings__Db`, `Jwt__Key`, `Jobs__Key`, `R2__*` y, cuando exista, `Email__*`. Las claves se generaron con un script que no las muestra; no se copian a ningún documento ni chat.

## 2. Liberar a producción

Una liberación lleva a `main` lo que ya está en `development` y verificado en QA (D-27).

1. **Antes de abrir el PR:**
   - Las historias que se liberan están ✅ en `docs/ESTADO.md` (verificadas en QA por alguien distinto del autor).
   - No hay defectos abiertos de severidad alta en `docs/qa/`.
   - La CI de `development` está en verde.
2. **Respaldo de la base:** si la liberación trae migraciones, crear una rama de Neon como foto previa:
   ```bash
   neon branches create --project-id restless-hill-78346828 --name pre-release-AAAAMMDD
   ```
3. **PR de liberación:** `gh pr create --base main --head development --title "release: AAAA-MM-DD"`, con la lista de historias en la descripción. El check `integridad` rechaza cualquier PR a `main` que no venga de `development`.
4. **Merge** cuando los cuatro checks estén en verde. Render despliega producción solo.
5. **Verificación después del despliegue** (en menos de 15 minutos):
   - `render deploys list srv-dc6okalg1s2s73d98800 --output json --confirm` → el último deploy en `live` con el commit del merge.
   - `curl https://terrun-api-prod.onrender.com/health` → `Healthy`.
   - `curl https://terrun-api-prod.onrender.com/api/v1/legal/current` → los dos documentos vigentes.
   - **No** se crean cuentas de prueba en producción: todavía no existe `DELETE /me` y quedarían como corredores reales. Lo nuevo se prueba en QA.
6. Registrar la liberación en `docs/BITACORA.md` (commit, historias, resultado de la verificación).

**Primera liberación (pendiente):** `main` quedó en el código del 17/11. Después de esa primera liberación hay que activar los trabajos programados de producción:
```bash
gh variable set JOBS_API_URL_PROD --repo AshFranco/Terrun --body "https://terrun-api-prod.onrender.com"
gh workflow run jobs.yml --repo AshFranco/Terrun
```
Hasta entonces `jobs.yml` salta producción con un aviso, porque el código de `main` todavía no tiene `/internal/jobs/run`.

## 3. Vuelta atrás

- **El código falla y la base está bien:** en el panel de Render, `terrun-api-prod` → *Events* → **Rollback** al deploy anterior. Después, revertir el merge en `development` y liberar de nuevo; nunca se arregla con un push a `main`.
- **Una migración dañó datos:** restaurar desde la rama `pre-release-AAAAMMDD` del paso 2 (o con la restauración por punto en el tiempo de Neon, dentro de la ventana de historial del plan gratis) y volver al deploy anterior en Render. Las migraciones solo avanzan: el código anterior no sabe deshacerlas, por eso el respaldo se toma antes.
- **Corrección urgente:** rama `fix/...` desde `development`, PR, verificación en QA y PR de liberación. No hay atajos a `main`.

## 4. Secretos

| Secreto | Dónde vive | Si se cambia |
|---|---|---|
| `Jwt__Key` | Render (`terrun-api-prod`) | Todas las sesiones de producción se cierran; los corredores vuelven a iniciar sesión |
| `Jobs__Key` | Render y secreto `JOBS_KEY_PROD` de GitHub | Cambiar los dos a la vez o `jobs.yml` recibe 401 |
| `ConnectionStrings__Db` | Render | Viene de Neon (`terrun-prod`, rol `terrun_owner`, conexión directa sin pooler) |
| `R2__AccessKey`, `R2__SecretKey` | Render | Token de R2 limitado al bucket `terrun-photos`; se crea en el panel de Cloudflare |

Nunca se escriben en el repositorio, en un issue, en el chat del equipo ni en la conversación con el asistente.

## 5. Planes gratis

Render da 750 horas al mes por cuenta: con un despertar por hora, cada API usa cerca de 180. Neon da 100 horas de cómputo por proyecto, por eso producción tiene su propio proyecto. R2 gratis: 10 GB, 1 millón de escrituras y 10 millones de lecturas al mes, sumando los dos buckets. Ashley revisa los consumos cada semana.
