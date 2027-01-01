# Guía de trabajo del equipo — Terrun

Este archivo define **cómo trabaja el equipo** y es la primera lectura obligatoria para cualquier persona o asistente de código que trabaje en el repositorio. Si algo de aquí contradice otro documento, manda este archivo; si contradice el HLD/LLD en temas técnicos, mandan el HLD/LLD y se corrige esta guía.

## 1. El proyecto en 5 líneas

- App móvil para corredores: el mapa está dividido en hexágonos H3; al correr se **conquistan** zonas (5 de 7 sub-celdas, acumulado) y se **dominan** (más sub-celdas en los últimos 30 días).
- Stack: app **React Native + Expo (TypeScript)** en `mobile/`; API **.NET 10 + EF Core** en `backend/`; **PostgreSQL + PostGIS**.
- Asignatura: Construcción de Software. Sprints semanales de **sábado a viernes**, con weekly cada viernes (S6 y S7 cierran el miércoles 23 y el miércoles 30 de diciembre; ver `docs/03-BACKLOG.md`).
- **Congelamiento de código: miércoles 6 de enero de 2027.** Entrega final: **miércoles 20 de enero de 2027**.
- Diseño completo en `docs/01-HLD.md` y `docs/02-LLD.md` (43 tablas, 120 operaciones de API, 34 pantallas).

## 2. Mapa de documentos

| Documento | Para qué sirve | Quién lo actualiza |
|---|---|---|
| `docs/00-GUIA-DE-TRABAJO.md` | Reglas y protocolos del equipo (este archivo) | Ashley (SM) |
| `docs/01-HLD.md` | Diseño de alto nivel: alcance, arquitectura, plan | Ashley / Diana |
| `docs/02-LLD.md` | Diseño de bajo nivel: tablas, API, algoritmos, pantallas | Ashley (contrato de API) |
| `docs/03-BACKLOG.md` | Todas las historias del proyecto, por sprint y persona | Diana (PO) |
| `docs/04-ESTANDARES-DESARROLLO.md` | Reglas de código: idioma, nombres por capa, glosario, pruebas, formato | Ashley |
| `docs/05-PRIMER-DIA.md` | Texto para que Claude Code clone, configure y revise el entorno de cada integrante | Ashley |
| `docs/06-PRODUCCION.md` | Ambientes, liberación a producción y vuelta atrás | Ashley |
| `docs/ESTADO.md` | **Lo que toca ahora**: sprint en curso, tareas por persona, bloqueos | Cada persona marca lo suyo; Ashley lo rehace en cada planificación |
| [Tablero de GitHub Projects](https://github.com/users/AshFranco/projects/4) | Una tarjeta por historia CTZ (issue), en Pendiente / En curso / En revisión / Hecha | Cada persona mueve sus tarjetas; Diana lo mantiene |
| `docs/BITACORA.md` | Histórico: qué se hizo, quién, cuándo y con qué evidencia | Cada persona al cerrar una sesión de trabajo |
| `docs/DECISIONES.md` | Decisiones tomadas (técnicas o de producto) con fecha y motivo | Quien toma la decisión |
| `docs/sprints/` | Un archivo por sprint: compromiso, resultado y resumen de la weekly | Ashley |
| `docs/qa/` | Plan de pruebas, casos, registro de defectos, pruebas de campo | Rangelis y Jaime |
| `CONTRIBUTING.md` | Ramas, commits, PR, Definition of Ready y Definition of Done | Ashley |

## 3. Equipo y fronteras de trabajo

| Persona | Rol | Carpeta que toca | No toca |
|---|---|---|---|
| **Ashley** | Scrum Master + Backend (lo fundamental) | `backend/`, `.github/`, `docs/02-LLD.md` (contrato). Asigna a Rowlis sus funciones de backend y revisa esos PR | `mobile/` salvo coordinación explícita |
| **Diana** | Product Owner | `docs/03-BACKLOG.md`, `docs/DECISIONES.md`, `docs/producto/` | Código |
| **Jorge** | Front — experiencia de usuario y núcleo técnico | `mobile/src/theme`, `mobile/src/components` (CTZ-10: sistema de diseño y wireframes de P-01 a P-09), `mobile/src/recording`, `mobile/src/storage`, `mobile/src/map`, pantallas P-06 a P-09, P-11 (mapa/splits), P-13, P-31 | `backend/`; pantallas de Rowlis |
| **Rowlis** | Front — estructura y pantallas + backend puntual | `mobile/app/(auth)`, `mobile/src/i18n`, `mobile/src/api`, `mobile/src/state`, resto de pantallas. En el S0, el esqueleto de la app (CTZ-08) y la investigación de GPS y MapLibre (CTZ-09). En `backend/`, solo las funciones puntuales que Ashley le asigne en el backlog | Lo fundamental del backend (arquitectura, modelo de datos y migraciones, motor de territorio, seguridad, CI/CD); módulos de Jorge |
| **Rangelis** | QA — API y casos | `docs/qa/`, colección de pruebas de API | Código de producción |
| **Jaime** | QA — campo y regresión | `docs/qa/`, pruebas E2E (Maestro) | Código de producción |

Cambio de asignaciones (D-16, 13/11): Rowlis toma CTZ-08 y CTZ-09, Jorge toma CTZ-10 y Rowlis se suma al backend en funciones puntuales.

Cambio de asignaciones (D-84, 24/12): Rowlis toma el mapa base (CTZ-09 y CTZ-21), en `mobile/src/map` y P-07; Jorge sigue ahí después con la capa de zonas (CTZ-43 y CTZ-54).

Cambio de asignaciones (D-105, 1/1): Rowlis toma CTZ-54, en `mobile/src/map` y P-13; Jorge lo revisa.

Archivos compartidos (`README.md`, `.gitignore`, `mobile/package.json`, `mobile/app/_layout.tsx`): se cambian en un PR propio y se avisa en el grupo.

### Delegación de la Product Owner

Desde el 31/12 y hasta la entrega (20/1), las decisiones de producto se reparten así (D-103, que ajusta D-97 y reemplaza D-102):

- **Deciden Jorge o Ashley, sin esperar a Diana:** lo que se pueda corregir después: diseños, textos de la app, capturas, cierre de historias y orden de las tareas.
- **Esperan a Diana, con fecha acordada:** la aceptación del Hito P0 (CTZ-58), los textos legales, quitar o agregar requisitos del HLD, cambiar la prioridad de una historia (P0, P1 o P2) o dejarla fuera de la entrega, y lo que no se pueda deshacer. El P0 lo revisa el 5/1; si no puede ese día ni el 6/1 por la mañana, lo acepta Jorge, y Ashley las partes que hizo él.
- **Diana decide si un criterio del P0 se cumple**, probando la app. Cerrar una historia no es aceptar el P0.
- **Nadie aprueba lo suyo:** lo de Jorge lo valida Ashley, y lo de Ashley lo valida Jorge.
- **Cómo se registra:** en el PR y, si cambia una decisión, en `DECISIONES.md`: «Decidido por [nombre] (D-103); pendiente de la revisión de Diana». El acta de CTZ-58 dice quién aceptó cada parte.
- **Si Diana pide un cambio al revisar, su decisión vale.** Si ya está implementado, quien lo hizo estima el tiempo:
  - Si cabe antes del congelamiento (6/1) sin retrasar el P0, se corrige.
  - Si consume mucho tiempo, o lo pide después de su revisión del P0 (5/1, o 6/1 por la mañana), se queda como está y se abre un issue para corregirlo después de la entrega (20/1).
  - No se deja para después un defecto que incumpla un criterio del P0 ya escrito (backlog, `criterios-S2-S3.md`, HLD o `DECISIONES.md`), ni los fallos de seguridad, privacidad o pérdida de datos.
  - Si falta algo que no estaba escrito, se corrige antes de la entrega solo si impide usar una función del P0 de principio a fin; Diana y Ashley lo acuerdan. Si es una mejora, se abre un issue para después.
- **Asistentes de código:** pueden aplicar una decisión que Ashley o Jorge hayan dado por escrito. No deciden ni aprueban por su cuenta, ni usan la cuenta de Diana.

## 4. Protocolo: "¿qué nos toca trabajar?" / "¿qué me toca?"

Cuando alguien pregunte qué toca hacer, el asistente **debe**:

1. **Identificar a la persona.** Leer `CLAUDE.local.md` (dice quién usa esta máquina). Si no lo dice, preguntar el nombre antes de responder.
2. **Leer `docs/ESTADO.md`** completo y las últimas 5 entradas de `docs/BITACORA.md`.
3. **Responder con este formato**, sin inventar tareas que no estén en `ESTADO.md` o `03-BACKLOG.md`:
   - Sprint en curso, fechas y **días que faltan para la weekly**.
   - **Tus tareas pendientes**, en el orden en que conviene hacerlas (primero lo que bloquea a otros), cada una con su ID, sus criterios de aceptación y su dependencia.
   - **Lo que otros esperan de ti**: tareas de otras personas que dependen de las tuyas.
   - **Lo que tú esperas de otros**: tareas tuyas bloqueadas, y por quién.
   - Bloqueos abiertos que te afectan.
   - Una propuesta concreta: "Empezaría por CTZ-XX porque…".
4. **Si quien pregunta es Ashley (Scrum Master)**, añadir la vista de equipo: avance por persona (hechas/total), riesgos para la weekly y tareas sin dueño o atrasadas.
5. **Si quien pregunta es Diana (Product Owner)**, añadir: historias listas para aceptar, decisiones de producto pendientes y el estado de la validación con corredores.
6. Si `ESTADO.md` está desactualizado (el sprint ya terminó por fecha), decirlo y proponer a Ashley ejecutar el protocolo de weekly (§7).

## 5. Protocolo: empezar una tarea

1. Confirmar que la tarea está en `ESTADO.md` y asignada a quien la va a hacer. Si no está, **no se empieza**: se avisa a Diana o a Ashley.
2. Actualizar `development` y crear la rama: `git switch development && git pull && git switch -c feat/CTZ-XX-short-description`. El PR va contra `development`, nunca contra `main` (D-27).
3. Leer las secciones del LLD que correspondan (las cita cada historia del backlog) y `docs/04-ESTANDARES-DESARROLLO.md`.
4. Marcar la tarea en `ESTADO.md` como `🔄 en curso` y mover su tarjeta a **En curso** en el tablero.
5. Trabajar **solo dentro de tu carpeta** (§3). Si hace falta un endpoint que no existe o un cambio de contrato: primero se actualiza `docs/02-LLD.md` §3 en un PR propio, se avisa a Ashley y, mientras tanto, el front trabaja con un mock.
6. No adelantarse: si algo pertenece a un sprint futuro, no se construye ahora.
7. **Antes de abrir el PR, revisión de completitud.** Cumplir los criterios de aceptación no basta: el asistente revisa la tarea contra el LLD completo (§1–§10, no solo las secciones que cita la historia), los estándares y los criterios de las historias que dependen de ella en `03-BACKLOG.md`. Busca reglas que el diseño exige en otras secciones (seguridad §7, auditoría, fechas, índices para consultas que vienen, validaciones). Lo que falte se agrega en la misma tarea si le corresponde; si no, se abre un issue. Si el propio LLD tiene un hueco, se corrige. El PR lo resume en su sección "Revisión de completitud" (D-23). Para no depender de la memoria, se parte de `python3 scripts/revision_completitud.py CTZ-XX --claves tabla,/endpoint,...`, que junta en un solo listado los criterios del backlog y de `docs/producto/criterios-*.md`, los de todas las historias que dependen de la tarea, las filas del LLD (§2, §3, §5.2, §6, §10) que mencionan esas claves, los casos MT y la DoD; cada punto se cierra con evidencia (prueba o archivo) o con una decisión registrada.

## 6. Protocolo: cerrar una sesión de trabajo

Al terminar cada sesión (aunque la tarea no esté completa), el asistente **debe**:

1. Actualizar el estado de la tarea en `docs/ESTADO.md`: `⬜ pendiente`, `🔄 en curso`, `👀 en revisión (PR #n)`, `✅ hecha`, `⛔ bloqueada (motivo)`. En el tablero, la tarjeta pasa a **En revisión** al abrir el PR; a **Hecha** se mueve sola cuando el PR se mergea, si su descripción dice `Closes #n` con el número del issue (no el número CTZ).
2. Agregar una entrada **al principio** de `docs/BITACORA.md` con el formato de ese archivo: fecha, persona, tarea, qué se hizo, evidencia (PR, commit, captura, resultado de pruebas) y el siguiente paso.
3. Si se tomó una decisión, registrarla en `docs/DECISIONES.md`.
4. Si cambió el contrato de API o el modelo de datos, verificar que `docs/02-LLD.md` quedó actualizado.
5. Hacer commit de esos documentos en la misma rama de la tarea.

Una tarea solo pasa a `✅ hecha` cuando cumple la Definition of Done de `CONTRIBUTING.md` (PR mergeado y criterios verificados por alguien distinto del autor).

## 7. Protocolo: weekly y planificación (lo ejecuta Ashley)

Antes de la weekly del viernes, cuando Ashley pida "prepara la weekly":

1. Leer `ESTADO.md` y las entradas de `BITACORA.md` del sprint.
2. Crear o completar `docs/sprints/SN.md` (plantilla en `docs/sprints/README.md`) con: compromiso, hecho, no hecho y por qué, impedimentos, métricas (historias hechas/comprometidas, defectos abiertos) y demo.
3. Redactar el **resumen para el profesor** (máximo 10 líneas, sin detalles internos de infraestructura): avances, impedimentos y plan del próximo sprint.

Después de la weekly, cuando Ashley pida "planifica el siguiente sprint":

1. Mover lo no terminado al siguiente sprint (o a P2, si lo decide Diana).
2. Reescribir `ESTADO.md` con las historias del nuevo sprint, tomadas de `03-BACKLOG.md`.
3. Registrar en `BITACORA.md` el cierre del sprint y la apertura del siguiente.

## 8. Reglas no negociables

1. **Autoría humana.** Los commits y PR los firman las personas. Prohibido `Co-authored-by` de herramientas de IA y firmas tipo "Generated with…". Lo bloquean el hook `commit-msg` y la CI.
2. **Nadie hace push directo a `main` ni a `development`.** Todo entra por PR a `development` con los checks `autoria`, `integridad`, `backend` y `mobile` en verde (D-49); la revisión se pide siempre pero no bloquea el merge, y los cambios en `.github/` solo los hace Ashley (D-20). A `main` solo llega un PR desde `development`, cuando lo integrado se verificó en QA (D-27).
3. **El contrato de API vive en `docs/02-LLD.md` §3** y los tipos de la app se generan desde el OpenAPI. No se escriben a mano.
4. **Ningún parámetro del juego en el código** (umbral 5, 30 días, 25 km/h, XP…): todo sale de `system_setting`.
5. **El servidor siempre recalcula.** La app muestra; el backend decide la distancia oficial, la conquista y el dominio.
6. **Toda actividad lleva un `clientId` (UUID) generado en el teléfono.** Reenviar no duplica.
7. **Estándares de desarrollo** (`docs/04-ESTANDARES-DESARROLLO.md`): **todo el código en inglés** (identificadores, BD, API, comentarios, logs y commits) y documentación en español; nombres del glosario. Antes de escribir código, el asistente lee ese archivo.
8. **Probar antes de hacer commit.** No se hace commit de código que no compila o cuyas pruebas fallan.
9. **Sin secretos en el repo.** Las variables van en `.env` (ignorado) y en Render/EAS.
10. **No decir "listo" sin evidencia ni sin revisión de completitud:** pruebas ejecutadas, captura o PR, y la revisión del §5 paso 7. En proyectos anteriores quedaron cientos de cosas incompletas que parecían entregadas.

## 9. Plantilla de pedido para el asistente

```text
Soy [NOMBRE], [ROL]. Vamos a trabajar en [CTZ-XX: título] (ver docs/ESTADO.md).
Antes de escribir código, lee docs/00-GUIA-DE-TRABAJO.md, docs/04-ESTANDARES-DESARROLLO.md,
la historia en docs/03-BACKLOG.md y estas secciones del LLD: [§x.y].
Reglas: rama feat/CTZ-XX-...; solo toca [mi carpeta]; si necesitas cambiar el contrato
de API, detente y avísame; no implementes nada de sprints futuros.
Al terminar: corre las pruebas, haz commit en mi rama (sin push, sin merge),
actualiza docs/ESTADO.md y docs/BITACORA.md, y dime cómo probarlo.
```
