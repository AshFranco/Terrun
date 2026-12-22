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

**Primera liberación:** hecha el 14/12/2026 (PR #189, D-60, respaldo `pre-release-20261214`). Desde entonces los trabajos programados de producción corren con `JOBS_API_URL_PROD`.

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

## 5. Instaladores de la app (CTZ-63, D-71)

La app se entrega como **APK de Android de distribución interna**, generado con EAS Build en la organización `terrun` de Expo. No se publica en tiendas hasta CTZ-91, y no hay build de iOS (D-63).

| Perfil de `mobile/eas.json` | API | Para qué |
|---|---|---|
| `qa` | https://terrun-api-qa.onrender.com | Verificación de QA (Rangelis y Jaime) y pruebas del equipo. Cuentas y datos de prueba |
| `prod` | https://terrun-api-prod.onrender.com | Aceptación de la Product Owner (CTZ-58), demo y pilotos con corredores reales. **No** se usa para probar |
| `preview` | QA (valor por defecto del cliente) | Solo la pantalla de prueba del GPS de CTZ-20 (D-53) |

Los dos perfiles usan el mismo paquete (`com.terrun.app`): en un teléfono hay una sola versión instalada a la vez, y al instalar la otra se reemplaza. Para cambiar de ambiente se desinstala primero, porque la sesión guardada es del otro servidor.

**Generar un instalador** (lo hace Ashley o Jorge, cada uno con su sesión de Expo; no hay credenciales en el repositorio y el keystore de Android lo guarda EAS):

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile qa     # o --profile prod
```

- El `qa` se genera desde `development` actualizado; el `prod`, desde `main` después de una liberación (§2), para que la app y la API de producción tengan el mismo contrato.
- El número de versión de Android (`versionCode`) lo lleva EAS y sube solo en cada build (`autoIncrement`). La versión visible (`expo.version` en `app.json`) se cambia a mano al liberar.
- Al terminar, EAS da un enlace y un código QR de instalación. El enlace se comparte solo en el grupo del equipo, no en el repositorio, y se anota en `docs/BITACORA.md` el perfil, el commit y el número de build.

**Instalar:** abrir el enlace en el teléfono Android, descargar el APK y permitir «instalar apps de origen desconocido» para el navegador cuando lo pida.

## 6. Borrar una cuenta a pedido (#219, D-73)

La Política de Privacidad v1.0 (§6.3) promete **atender una solicitud en 10 días hábiles** y, una vez eliminada la cuenta, **borrar sus datos en un máximo de 24 horas**; este flujo bloquea la cuenta al momento y la purga en menos de una hora (D-79). **Buzones.** `privacidad@terrun-info.com` y `soporte@terrun-info.com` son **Grupos de Google** del Workspace de `terrun-info.com` (el MX del dominio es `smtp.google.com`), creados por Ashley el 18/12. Ambos aceptan correo de fuera de la organización («Quiénes pueden publicar: Externo»), solo sus miembros ven las conversaciones y solo se entra por invitación. Los miembros se administran en admin.google.com → Grupos. Quién responde los pedidos de privacidad lo decide Diana (#219).

**Dominio y cuenta del Workspace:** `terrun-info.com` se compró el 16/11/2026 desde Google Workspace (registrador: Squarespace Domains) y **se renueva el 16/11/2027**. El dominio, el Workspace y los Grupos están asociados a la cuenta de función `terrun@terrun-info.com`, la administradora del Workspace, y no a una cuenta personal. Entran con ella Ashley y Diana; tiene verificación en dos pasos y correo de recuperación. Su contraseña no se escribe en el repositorio ni en el grupo. La fecha de renovación se ve en admin.google.com → Cuenta → Dominios. Solo hay cuentas de función: el Workspace tiene una licencia, y cada cuenta personal costaría otra.

**Miembros de los buzones:** Diana en `soporte@` y `privacidad@`, y Rowlis en `soporte@` (21/12), como miembros externos. **Quién lo atiende (D-79):** Diana, miembro externa de los dos Grupos (el Workspace tiene una sola licencia y los miembros externos no la usan; solo los administradores pueden agregarlos), revisa la solicitud en `privacidad@` y Ashley ejecuta el borrado con su cuenta `admin`. Si Diana no puede revisarla en 3 días hábiles, la revisa Ashley.

Hasta que exista el botón en la app (`DELETE /me`, CTZ-76), se hace así:

1. **Regla obligatoria:** solo se atiende una solicitud que llega **desde el mismo correo con el que está registrada la cuenta**, para que nadie pueda pedir que se borre la cuenta de otra persona. Si llega de otra dirección, se pide que escriban desde la de la cuenta y no se borra nada.
2. Ejecutar el script con una cuenta de rol `admin` del ambiente (la contraseña se pide sin mostrarla y nunca va en la línea de comandos):

   ```bash
   TERRUN_API=https://terrun-api-prod.onrender.com/api/v1 TERRUN_EMAIL=<admin> scripts/admin/delete-account.sh <correo de la cuenta>
   ```

   Pide escribir `DELETE` para confirmar y responde `userId`, `requestedAt` y `purgeBy`. La cuenta queda bloqueada en ese momento: no puede entrar, sus sesiones dejan de funcionar y no recibe más avisos.
3. `AccountDeletionJob` purga y anonimiza la cuenta en la siguiente corrida horaria (LLD §4.5). Si una corrida falla (por ejemplo, el bucket de fotos no responde), no se borra nada a medias y se reintenta la hora siguiente; el error queda en `job_run.last_error`.
4. Responder al correo con la fecha de `requestedAt` y anotar en `docs/BITACORA.md` solo el `userId` y la fecha, **nunca el correo**.

No tiene vuelta atrás: el respaldo de Neon es la única forma de recuperar datos, y no se usa para eso. Nunca se borra una cuenta con `DELETE` directo en la base: dejaría mal el dominio de las zonas, las coronas y las estadísticas de otros corredores.

## 7. Corregir o agregar barrios (#217, D-75)

Los límites de barrios viven en `docs/producto/barrios/barrios-santo-domingo.geojson` (Diana, CTZ-93). Para corregir uno o agregar otros:

1. Cambiar el GeoJSON en un PR (cada barrio: `name`, `slug`, `city`, `country`, `source` y un `MultiPolygon`). El slug no se cambia: con el país, es lo que identifica al barrio.
2. Una vez mergeado, importarlo primero en QA y después en producción con una cuenta de rol `admin` del ambiente:

   ```bash
   TERRUN_API=https://terrun-api-qa.onrender.com/api/v1 TERRUN_EMAIL=<admin> scripts/admin/import-neighborhoods.sh docs/producto/barrios/barrios-santo-domingo.geojson
   ```

   Muestra los barrios del archivo, pide escribir `IMPORT` y responde `created`, `updated`, `unchanged` y `zonesReassigned`. Las zonas que cambian de barrio y las coronas afectadas se recalculan en la misma llamada.
3. Si responde `400` por superposición, se corrige el límite en el archivo: no se guardó nada.

Quitar un barrio del archivo **no** lo borra (D-75). Importar otra vez el mismo archivo no cambia nada.

## 8. Cambiar un parámetro del juego (D-76)

Los parámetros (umbral de conquista, ventana de dominio, XP, límites antitrampas…) viven en `system_setting`. Se cambian sin tocar la base, primero en QA:

```bash
TERRUN_API=https://terrun-api-qa.onrender.com/api/v1 TERRUN_EMAIL=<admin> scripts/admin/settings.sh list
TERRUN_API=https://terrun-api-qa.onrender.com/api/v1 TERRUN_EMAIL=<admin> scripts/admin/settings.sh set xp.steal 45
```

`set` pide escribir `SET` para confirmar. El cambio vale de inmediato y queda en `audit_log` con el valor anterior. Toda calibración se anota en `docs/DECISIONES.md` (CTZ-47).

## 9. Planes gratis

Render da 750 horas al mes por cuenta: con un despertar por hora, cada API usa cerca de 180. Neon da 100 horas de cómputo por proyecto, por eso producción tiene su propio proyecto. R2 gratis: 10 GB, 1 millón de escrituras y 10 millones de lecturas al mes, sumando los dos buckets. Ashley revisa los consumos cada semana. El plan gratis de EAS tiene un límite mensual de compilaciones: antes de compilar se revisa lo usado en expo.dev y no se compila por cada merge, solo cuando QA o la demo lo necesitan.
