# Bitácora del proyecto

Registro histórico de lo que se hace en el proyecto. **Las entradas nuevas van al principio.** Una entrada por sesión de trabajo (no por commit).

Formato:

```text
## AAAA-MM-DD — Persona — CTZ-XX título corto
- Hecho: qué se hizo, en concreto.
- Evidencia: PR #, commit, resultado de pruebas, captura o archivo.
- Decisiones: (si hubo) → registradas en DECISIONES.md como D-NN.
- Siguiente paso: qué queda y quién lo hace.
```

---

## 2027-01-02 — Rowlis — Rediseño y modo claro
- Hecho: (1) rediseño de mapa, acceso, permiso de ubicación, perfil, historial, actividad, resumen, Muro, notificaciones, logros, retos y barrio, con las piezas comunes en `mobile/src/components`; (2) **modo claro**: la app sigue el tema del teléfono y el mapa tiene su propio estilo claro (`terrun-light-style.json`), generado con el mismo script y las mismas capas que el oscuro; (3) pantallas nuevas «Completa tu perfil» (CTZ-107) y «Ajustes» (CTZ-108). Sin cambios en la API.
- También: al cambiar el tema con el mapa abierto se perdían los puntos y las rayas de las zonas; ahora el mapa se crea de nuevo y conserva la vista. De paso se corrigieron dos fallos: el aviso «No pudimos cargar el mapa» podía quedarse puesto con el mapa ya cargado, y las zonas libres podían no volver a dibujarse. El ejemplo de nombre y usuario del registro ya no es el de una persona del equipo.
- Evidencia: rama `feat/redesign-app`; `tsc`, `eslint` y `prettier` limpios y 521 pruebas de la app en verde. Visto en el emulador (Android, API falsa local) con datos inventados, cada pantalla en oscuro y en claro: `docs/producto/capturas/rediseno/`. Sin probar en iOS ni en un teléfono; sin ver en pantalla: perfil sin carreras, foto de perfil real, carrera «calculando», algunos errores de carga y letra grande en claro.
- Incluye #298, #309, #318, #296 y #324, integrados con el rediseño.
- Revisión de completitud (D-23): los colores de los dos temas salen de `mobile/src/theme`; umbral y días, de `/settings/public`; LLD §5.2 y §10 al día. Quedan sin rediseñar P-13 (salvo su historial), P-08 y Rankings.
- Decisiones: D-109.
- Siguiente paso: Jorge revisa las capturas el 3/1 y el código; probarlo en un teléfono con el próximo APK `qa`.

## 2027-01-01 — Rowlis — CTZ-54 Leyenda, historial de la zona y estados que se distinguen de lejos
- Hecho: (1) **leyenda** en P-07 con los cinco estados, los mismos colores y patrones del mapa; se cierra con su botón o con el de atrás de Android; (2) **historial** en P-13 con `GET /zones/{h3}/events`: robos, defensas, dominios y pérdidas; muestra hasta 5 movimientos, agrupa las defensas seguidas de la misma persona y, si falla, el resto de la ficha sigue a la vista; (3) al alejar el mapa, «La dominas» se ve más llena y con el borde grueso, y «Conquistada por ti», tenue y con el borde fino. De cerca no cambia nada (D-69) y las zonas libres quedan como estaban: su ajuste va con #298, después de la entrega. Textos y dibujos: los aprobados en #322; las muestras de la leyenda usan las medidas del dibujo.
- También: por acuerdo del equipo (1/1) esta rama es la base y suma lo que tenía la de Ashley (#323): las medidas de los cinco estados viven en `zoneMapStyle.ts` y las usan el mapa y la leyenda, el botón usa el icono del dibujo, la leyenda se adapta al alto de la pantalla y «Reintentar» muestra que está cargando.
- Evidencia: rama `feat/CTZ-54-zone-legend`, sobre `development` y sin #298, como pidió Diana en #319; `tsc` y `eslint` limpios y 461 pruebas de la app en verde. Visto en el emulador (Android, API falsa local) con datos inventados alrededor del Centro Olímpico: de lejos, a media distancia y de cerca, leyenda e historial, en oscuro y en claro, y la leyenda con letra a 2,0. Capturas en `docs/producto/capturas/05-*`. Sin probar en un teléfono.
- Revisión de completitud (D-23): los seis tipos de `zone_event` tienen texto, salvo `ruler_gained` y `ruler_lost`, que son del barrio y el endpoint no los devuelve; umbral y días salen de `/settings/public`; los robos entre dos personas reales los prueba CTZ-60. «En riesgo» en el mapa queda fuera: va con el rediseño, después del 20/1.
- Siguiente paso: revisión de Jorge (4/1) y visto bueno de Diana a las capturas; verlo en un teléfono con el APK completo.

## 2027-01-01 — Ashley — CTZ-63 Google en el perfil `prod` de EAS
- Hecho: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` en el perfil `prod` de `mobile/eas.json`, con el mismo Client ID web de `qa`. El próximo APK `prod` mostrará «Continuar con Google».
- Evidencia: `eas.json` es JSON válido y el valor coincide con el de `qa`. Sin probar en un APK `prod`: todavía no se ha generado con este cambio.
- Hecho también: Ashley agregó `Google__ClientIds` en Render producción. La versión del 14/12 no la usa; empieza a valer con la próxima liberación.
- Siguiente paso: liberar, generar el APK `prod` y probar el acceso con Google. El consentimiento de Google sigue en modo de prueba: quien entre con Google en producción debe estar como usuario de prueba.

## 2027-01-01 — Ashley — CTZ-58 Lista de aceptación del P0 y plan del S8
- Hecho: lista con los 17 RF y 9 RNF P0 del HLD, cómo probarlos y la evidencia que hay; plan del S8 con las fechas de #305. Aparecieron pendientes sin dueño o sin fecha: el avance de sub-celdas en P-09 (CTZ-44), CTZ-49, CTZ-82, CTZ-60, CTZ-59 y la hora con pantalla bloqueada usando P-08 (CTZ-39).
- Evidencia: `docs/qa/07-ACEPTACION-P0.md`, `docs/sprints/S8.md` y `mobile/app/activity/[id]/summary.tsx`. Solo documentación.
- Decisiones: Diana respondió las dos dudas y pidió tres ajustes a la lista en #317 → D-104.
- Siguiente paso: acordar esas fechas en el grupo; Diana revisa el P0 el 5/1.

## 2027-01-01 — Ashley — CTZ-44 Celdas por zona en el resumen de la carrera (P-09)
- Hecho: P-09 lista las zonas de la carrera con las celdas que visitó en cada una («5 de 7 celdas en esta actividad»), primero las conquistas nuevas y, en cada grupo, las de más celdas; al tocar una se abre P-13. Con más de 5 zonas, el resto sale con «Ver las N zonas». Cumple el criterio de `criterios-S2-S3.md` que faltaba en CTZ-44. Diseño validado por Jorge y textos aprobados por Diana («Conquista nueva» y «Zona recorrida», 1/1, #318).
- Evidencia: `TerritoryZoneList.tsx` y sus pruebas; `tsc`, `eslint` y la suite de la app en verde, en local (432 pruebas). Emulador (Android 17, API local, junto con #309): carrera sintética de 6 km con 18 zonas, 5 conquistadas; lista, «Ver las 18 zonas», salto a P-13 y vuelta, y letra a 1,3 y 2,0. Sin probar en un teléfono.
- Siguiente paso: Rowlis revisa el código; verlo en el APK completo.
## 2027-01-01 — Ashley — CTZ-33 puntos perdidos tras «Reanudar»
- Hecho: encontrada la causa de que la carrera se quedara en «Buscando señal…» después de un cierre forzado (Jorge, Galaxy A21s, build 16: unos 4 min sin un solo punto). Si un punto llega mientras la app todavía está abriendo, `expo-task-manager` 14.0.9 borra 2 s después el receptor de la app: Android sigue entregando puntos y ninguno llega a la carrera hasta que el proceso muere. Es un defecto conocido de Expo (expo/expo#50060), corregido en expo/expo#47958 solo para versiones posteriores al SDK 54. Se aplica ese mismo cambio con `patch-package` (`mobile/patches/`) y se compilan desde el código `expo-task-manager` y `unimodules-app-loader` (`buildFromSource`), porque Android usaría la versión ya compilada, sin el parche.
- Evidencia: emulador con Android 11, forzando un punto antes de abrir la app. Sin el parche, 5 de 5 intentos pierden los puntos (18 a 21 entregados, 1 o 2 procesados de la apertura) y «Reanudar» no lo arregla. Con el parche, 3 de 3 los procesan todos, y el recorrido cierre de más de 60 s, aviso y «Reanudar» llega a «Grabando». Al matar el proceso en segundo plano, la carrera sigue (20 de 20). 722 pruebas en verde.
- Siguiente paso: APK nuevo y repetir en el A21s; hasta entonces no está confirmado en ese teléfono.

## 2027-01-01 — Ashley — CTZ-33 Puntos perdidos después de «Reanudar» (#313)
- Hecho: en el A21s con el build 15, Jorge perdió lo caminado después de «Reanudar» en 3 de 3 cierres; en dos no quedó ningún punto y en el otro, solo los primeros 22 s. Causa probable: la regla 9 detenía las ubicaciones al interrumpir la carrera y las volvía a registrar al reanudar. Ahora no se detienen. Además, después de «Reanudar» P-08 muestra «Buscando señal…» hasta que llega el primer punto; antes decía «Grabando» aunque no llegara ninguno.
- Evidencia: 719 pruebas de la app, `tsc`, `eslint` y `prettier` en verde. En el emulador (Android 17, Auto-pausa encendida, este cambio junto con CTZ-34, notificaciones y #309): tres cierres forzados de unos 70 s y uno de unos 20 s, corriendo después de cada «Reanudar»; se conservaron tiempo y distancia en los cuatro, el aviso salió en los tres largos y no en el corto. El emulador nunca repitió el fallo, así que no confirma la causa: falta el A21s.
- Decisiones: D-93, regla 9 ajustada. Diana acepta que la notificación pueda seguir visible durante la interrupción (#313, 1/1).
- Siguiente paso: APK `qa` nuevo y repetir en el A21s los tres cierres de más de 60 s y el de 30 s, caminando después de cada «Reanudar».

## 2026-12-31 — Ashley — CTZ-43 Las zonas desaparecían al alejar el mapa (#298)
- Hecho: al escribir las pruebas cerca del límite de 2000 zonas que pidió Jorge, apareció un error de la precarga: la app calculaba las zonas con el área promedio mundial de una celda y el servidor usa la de la celda del centro, que en Santo Domingo es cerca de 25 % menor. Con unas 450 zonas a la vista, la precarga pasaba del límite, el servidor respondía `422` y el mapa quedaba sin zonas. `estimateZonesInBounds` usa ahora la misma área que el servidor.
- Evidencia: 11 pruebas nuevas en `zonesLayer.test.tsx` (10 fallan con el código anterior); `tsc`, `eslint` y 442 pruebas de la app en verde. En el emulador, con la misma vista: antes, sin zonas y con «Acerca el mapa para ver las zonas»; ahora, completas. Diana mantiene la aprobación del aspecto con el contraste corregido (D-99).
- Siguiente paso: Jorge lee el código; fluidez al alejar el mapa en un teléfono con el próximo APK `qa`.

## 2026-12-30 — Ashley — CTZ-43 Borde de los hexágonos libres más visible de lejos
- Hecho: en #298, por relevo de Rowlis, subida la opacidad del borde de los hexágonos libres (`FREE_ZONE_LINE_OPACITY_BY_ZOOM`): de 0.18 a 0.35 en zoom 11.5 y de 0.3 a 0.45 en zoom 13.5. De cerca sigue como en D-69.
- Evidencia: en el emulador, en modo oscuro y zoom 13, el contraste del borde sube de 2.24 a 2.99 (3.35 con el estilo actual; medido sobre el mar). **Corrección del 31/12, por una pregunta de Jorge:** esas cifras estaban infladas; las correctas sobre el mar son 1,82, 2,44 y 2,90 (D-99). `tsc`, `eslint` y 97 pruebas de `src/map` en verde.
- Siguiente paso: Diana revisa las capturas; si las aprueba, se registra en `DECISIONES.md`. La fluidez se prueba en un teléfono con el próximo APK `qa`.

## 2026-12-30 — Rowlis — CTZ-43 Precarga espacial (*overscan*), caché de sectores/vértices H3 e interpolación por zoom en `P-07`
- Hecho: optimizada la carga y presentación visual de la capa de hexágonos H3 en `mobile/src/map/zones/zoneMapData.ts`, `mobile/src/map/zones/useViewportZones.ts`, `mobile/src/map/zones/ZonesLayer.tsx` y `mobile/app/(tabs)/map.tsx`: (1) *overscan* fuera de pantalla (`~2,1× × 2,1×`, acotado dinámicamente con la misma estimación esférica de `H3Grid.EstimateZonesInBox` bajo el tope de `2.000` zonas para no inducir falsos `422 BBOX_TOO_LARGE`); (2) reducción del *debounce* tras el gesto de `350 ms` a `90 ms`, omitiendo consultas redundantes solo mientras una petición en vuelo (`query.isFetching`) o un sector fresco (`< 30 s`) ya cubren la vista y refrescando al vencer los `30 s`; (3) retención en memoria de los últimos sectores confirmados (`200 OK`, TTL `30 s`) y caché de polígonos `cellToBoundary(h3)` manteniendo la invariante anti-parpadeo de `#276`; y (4) curvas GPU `interpolate` sobre `['zoom']` + transiciones de opacidad en MapLibre para celdas `free` (sin relleno gris y con trazo más fino al alejar, y tokens exactos de `D-69` de cerca).
- Evidencia: PR #298 (rama `perf/CTZ-43-zones-prefetch-and-zoom-polish`); `npm run typecheck`, `npm run lint` y `npm test` en verde (incluidas pruebas de carga lenta de `300 ms` y refresco tras `30 s`).
- Siguiente paso: visto bueno visual de Diana con capturas en modo oscuro (lejos, media distancia y cerca) para registrar la decisión en `DECISIONES.md`, y verificación de fluidez en el próximo APK `qa`.

## 2026-12-31 — Ashley — CTZ-35 y CTZ-34 Mapa del recorrido en P-11 y P-09
- Hecho: `RouteMap` dibuja la ruta oficial sobre el mapa base, encuadrada, con el inicio (punto hueco) y el final (punto lleno). Es una imagen fija: los gestos están apagados para que la página se desplace. La usan P-11 (detalle) y P-09 (resumen), porque los criterios de las dos la piden. Sin conexión muestra «No pudimos cargar el mapa…» y, sin el mapa nativo, el número de puntos.
- Evidencia: `tsc`, `eslint` y 438 pruebas de la app en verde. En el emulador, con tres recorridos inventados: una vuelta de varios km, una recta de 60 m y un trazo de norte a sur.
- Siguiente paso: revisa Jorge, que tenía asignado el mapa de P-11. Falta verlo con una carrera real en un teléfono.

## 2026-12-31 — Ashley — Jorge valida lo que le toca a la Product Owner
- Hecho: guía §3 actualizada. Jorge valida diseños, textos, cierre de historias, alcance, prioridades y la aceptación del P0 (CTZ-58) hasta la entrega; lo de Jorge lo valida Ashley.
- Evidencia: `docs/00-GUIA-DE-TRABAJO.md` §3.
- Decisiones: D-102 (amplía D-97).
- Siguiente paso: Jorge resuelve lo que esperaba a Diana, empezando por las fechas de la S7 (#305).

## 2026-12-29 — Ashley — CTZ-63 Quitar el permiso de mostrar sobre otras apps
- Hecho: `app.json` bloquea `SYSTEM_ALERT_WINDOW`, que venía de la plantilla de Expo y la app no usa (aviso de Jorge). `VIBRATE` y los de almacenamiento no cambian: los de almacenamiento también los declaran `expo-image-picker` y `expo-file-system`, y se revisan aparte.
- Evidencia: prueba nueva en `appPermissions.security.test.ts`, que falla sin el cambio; `tsc`, ESLint y Prettier en verde.
- Decisiones: ninguna nueva; aplica la minimización de permisos de D-55.
- Siguiente paso: confirmar en el próximo APK `qa` que el permiso no aparece en el manifiesto fusionado (Ashley).
## 2026-12-31 — Ashley — CTZ-33 La notificación espera a «Reanudar» (#313)
- Hecho: con la carrera interrumpida, el servicio y su notificación ya no vuelven al abrir la app ni «Grabar»; vuelven al pulsar «Reanudar» (Diana, #313). Si un lote de ubicaciones interrumpe la carrera con la app abierta, también se detienen.
- Evidencia: `tsc`, `eslint` y 718 pruebas de la app en verde; 6 de `src/recording` fallaban antes del cambio.
- Decisiones: D-93, regla 9.
- Siguiente paso: tres cierres forzados de más de 60 s en el A21s con un APK de esta rama, antes de llevarla a #247.

## 2026-12-31 — Ashley — CTZ-33 Hueco contado tras un cierre forzado en el A21s
- Hecho: Jorge repitió el cierre forzado en el A21s (build 14, Auto-pausa apagada): en 2 de 3 intentos (esperas de ~3:00 y 1:30) no salió el aviso y el hueco se sumó al contador; en el otro salió y no se sumó. Causa probable: al reabrir, Android entrega primero una ubicación del proceso anterior, de menos de 60 s después del último punto; con ella la app daba la carrera por viva. Ahora un punto anterior al arranque no cuenta como prueba (D-93, regla 8).
- Evidencia: 7 pruebas nuevas en `runtimeOrigin.test.ts`; 6 fallaban antes del cambio, también con la regla 7. `tsc`, `eslint` y 714 pruebas de la app en verde.
- Siguiente paso: repetir los tres cierres en el A21s con un APK que lleve el arreglo. La causa sale del código y de las pruebas; no está confirmada en el teléfono.

## 2026-12-31 — Ashley — CTZ-33 Aviso tras un cierre forzado seguido de silencio (reserva para #247)
- Hecho: arreglo de reserva para lo que Jorge vio en el A21s (3 de 5 cierres de más de 60 s sin aviso y con el hueco contado). Si Android relanza la app, guarda un punto pronto y luego deja de recibir ubicaciones, la carrera parecía viva. Ahora, al abrir la app, se interrumpe si lleva más de 60 s sin puntos (D-93, regla 7). Va sobre `feat/CTZ-33-open-record` de Jorge.
- Evidencia: `tsc`, `eslint` y 707 pruebas de la app; la del caso falla sin la regla. En el emulador (`am crash`, 14 s de movimiento y 72 s sin moverse): sale el aviso y el silencio no se cuenta.
- Siguiente paso: usarlo solo si las pruebas de Jaime repiten el fallo; no está demostrado que sea la causa en el A21s.

## 2026-12-30 — Jorge — CTZ-33 arranque en frío de D-93 y keys de los botones de P-08
- Hecho: commit `c2ee556` con la regla del arranque en frío de Ashley (#247, 30/12): si la primera escritura de un entorno nuevo cortó el tramo fuera de pantalla (o mantuvo la auto-pausa) tras un hueco de más de 60 s, el primer `active` de la app decide una sola vez: hasta 10 s (`<=`) desde el arranque del entorno JS, la carrera queda interrumpida con «Tu carrera quedó en pausa»; más tarde, sigue grabando. Se evalúa en `recordingTaskEntry.ts`, no al abrir P-08. `RECOVERY_COLD_START_MAX_S` = 10 s, provisional y sin medir. Commit `57ab15f`: `key` distintas por estado en «Pausar», «Reanudar» y «Terminar» de P-08, para que React no reutilice el botón al cambiar «Pausar» por «Reanudar» (hipótesis de Ashley sobre «Terminar» cortado con letra grande, sin confirmar). No cambian el relleno, `Button`, la altura ni la escala de fuente.
- Evidencia: lint, tsc estricto y Prettier en verde; Jest completo 73/73 suites y 682/682 pruebas. Arranque en frío: el bloque nuevo de `runtimeOrigin.test.ts` (8 pruebas) sustituye al `it.todo`; antes del código fallaban las 4 que piden comportamiento nuevo, y cinco mutaciones (el `<=` de los 10 s, no anotar la carrera, quitar el tope de 10 s, quitar la evaluación única y guardar puntos tras la interrupción) las detecta una prueba. Keys: la prueba nueva de `RecordScreen.test.tsx` fallaba antes del cambio (el botón de «Reanudar» era el mismo que el de «Pausar»). Sin probar todavía en el teléfono.
- Decisiones: D-93 recoge la regla del arranque en frío de Ashley y los 10 s como provisionales.
- Siguiente paso: en el A21s, medir cuánto tarda la app en llegar a `active` (aproximación con `am start -W`; el valor exacto, a decidir con Ashley); comprobar «Terminar» con letra 1.0, 1.3, 1.5 y 2.0, y con TalkBack al pasar de «Pausar» a «Reanudar» (el foco puede moverse porque el botón se monta de nuevo); si «Terminar» aún se corta, Ashley propone apilar los botones.

## 2026-12-30 — Rangelis — CTZ-74 Ejecución completa de los 8 casos de API P1 en QA
- Hecho: ejecutados en vivo contra `https://terrun-api-qa.onrender.com/api/v1` (29/12 y cierre de `C74-RET-04` el 30/12) los 7 casos de API pendientes y la parte de API de `C74-MURO-05` para completar `docs/qa/04-CASOS/CTZ-74-pruebas-integrales-P1.md` (consolidando 23/23 casos ejecutados: 22 ✅ y 1 parcial móvil `C74-RNK-02`, 0 defectos nuevos en API). Verificados: `C74-MURO-05` (`400` cursor inválido, perfil privado oculto en `/feed`/`404`, ruta `≤ 400 m` sin trazo con `properties.isTrimmed: true`), `C74-LOG-03` (sin duplicación de logros ni XP al repetir carrera de `5.4 km` e integridad tras `DELETE`), `C74-RET-04` (regla `D-47` antes/después de `joinedAt`, doble inscripción idempotente, `404` en ID inexistente, rechazo `422 BUSINESS_RULE_VIOLATION` en reto terminado `status=finished` y verificación completa del reto activo de `CTZ-73` «Arranca el año: 10 km a tu ritmo» con detalle/inscripción/`standings` `200` y baja limpia `204`), `C74-RNK-04` (empates compartiendo `rank` en `club` y `global`, `scope=club` excluyendo `pending` y expulsados, `/leaderboards/history` `400` semana abierta `2026-12-28` y `200` semana cerrada `2026-12-21`), `C74-BAR-01` y `C74-BAR-02` (corona en vivo en Evaristo Morales: ganar con 3 zonas + aviso `neighborhood_ruler_gained`, empate `3 = 3` conserva titular `MT-20`, pérdida `< 3` `MT-19` con `ruler: null` y avisos `neighborhood_ruler_lost`), `C74-CLU-01` y `C74-CLU-02` (clubes `open`/`approval_required`, escape `%_%`, código/solicitud/rechazo/aprobación, roles, protección último admin `422 BUSINESS_RULE_VIOLATION`, expulsión con rotación de `inviteCode` y `404` al viejo, `/territory` y `DELETE`). Todas las 18 actividades, 4 clubes sintéticos y la inscripción en `CTZ-73` fueron eliminados al terminar (`0` errores de limpieza), conservando también la limpieza ya confirmada por Jaime (#301).
- Evidencia: `docs/qa/04-CASOS/CTZ-74-pruebas-integrales-P1.md` (rama `docs/CTZ-74-api-tests`, 8/8 casos API en verde, 0 defectos nuevos).
- Siguiente paso: revisión final de Diana y Ashley en #293 para fusionar en `development`.

## 2026-12-30 — Ashley — CTZ-54 significado de los eventos de zona en el LLD
- Hecho: aclarado en el LLD §3.3 (v1.52) qué significan `points`, `user` y `previousOwner` en cada tipo de evento de `GET /zones/{h3}/events`, por una duda de Jorge. El contrato y el código no cambian.
- Evidencia: leído en `TerritoryLedger.RecalculateOwnershipAsync`, `OwnershipJudge` y `TerritoryQueryService.EventsAsync`; pruebas existentes: `TerritoryEndpointsTests.Events_GainedDefendedThenStolen_AreListedNewestFirst` y MT-10 y MT-12 de `OwnershipTests`. No se corrieron de nuevo: solo cambia documentación.
- Siguiente paso: Jorge lo aplica en P-13 (CTZ-54).

## 2026-12-30 — Jorge — CTZ-33 reglas de D-93 para el hueco tras un relanzamiento
- Hecho: merge de `wip/CTZ-33-gap-segment` en `feat/CTZ-33-tracker` con `--no-ff` (`2c50368`, sin conflictos) y commit `f92899b` con las reglas de Ashley del 29/12 en #247: un hueco de hasta 60 s (`<=`) sigue el mismo tramo; uno más largo, sin pantalla, abre un tramo nuevo que no suma distancia ni tiempo, y con pantalla deja la carrera interrumpida con «Tu carrera quedó en pausa». El hueco se mide desde el último punto (o desde el inicio del tramo, si no tiene puntos) hasta la hora del punto nuevo, no desde la última escritura. La auto-pausa sigue sin pantalla y la pausa manual no cambia. Los 60 s quedan en `RECOVERY_MAX_GAP_S` (`recoveryFallback.ts`), con la excepción documentada en el código y en D-93. Se elimina `RECOVERY_SERVICE_SURVIVES_RESTART`. Sin cambios en el esquema SQLite ni en el servidor.
- Evidencia: lint, tsc estricto y Prettier en verde. El bloque nuevo de reglas D-93 de `runtimeOrigin.test.ts` se escribió antes del código y, corrido solo, dio 5 en rojo, 1 en verde y 1 pendiente; con el código, el archivo completo da 29 pruebas en verde y 1 pendiente. Prueba de mutación: con el hueco medido desde la última escritura (`updatedAt`), falla 1 de las 6 pruebas del bloque D-93. Jest completo: la primera corrida tuvo 1 fallo en `src/profile/profileEdit.test.tsx` (P-17, ajeno a este cambio), que pasó 9/9 sola; la segunda, 73/73 suites, 671 pruebas en verde y 1 pendiente. Sin probar todavía en el teléfono.
- Decisiones: D-93 actualizada con lo que dijo Diana (citas de #247), las reglas técnicas y la excepción de Ashley, y lo pendiente.
- Siguiente paso: Ashley define la regla del arranque en frío (prueba `it.todo`); PR aparte con las condiciones de Diana (abrir en «Grabar» y reactivar el servicio al abrir la app), sin el cual CTZ-33 no se acepta; prueba en el teléfono del relanzamiento con un hueco de 60 s o menos y de más de 60 s, de la auto-pausa y de Forzar detención y reabrir.

## 2026-12-30 — Rowlis — CTZ-21 Separación de permiso vs. ubicación del teléfono y diálogo nativo de Android en `P-07` y `P-06`
- Hecho: separado el estado de falta de permiso de la app (`!foregroundGranted`, que redirige a `P-06` con su aviso previo obligatorio `D-53`) del estado con permiso concedido pero ubicación del teléfono apagada (`foregroundGranted && !servicesEnabled`) en `mobile/src/onboarding/locationPermissions.ts`, `mobile/src/map/base/useMapLocation.ts`, `mobile/src/map/base/BaseMap.tsx` y `mobile/app/onboarding/permissions.tsx`. En `P-07` se reemplazó el botón secundario por una tarjeta superior clicable con los textos aprobados por Diana («La ubicación del teléfono está desactivada» / «Toca aquí para activarla.») que, al tocarla, invoca `Location.enableNetworkProviderAsync()` (diálogo nativo de Android sin salir del mapa ni abrir la ficha de permisos de la app), con respaldo a `android.settings.LOCATION_SOURCE_SETTINGS` y guarda de `AppState` para no entrar en bucle si la persona pulsa «No, gracias» (`DEF-002`). Agregada prueba en `permissionsScreen.test.tsx` para el botón «Activar ubicación del teléfono» de `P-06`.
- Evidencia: PR #297 (rama `fix/CTZ-21-device-location-native-prompt`); `npm run typecheck`, `npm run lint` y `npm test` en verde.
- Siguiente paso: probar en un teléfono con el próximo APK `qa`.

## 2026-12-30 — Rowlis — CTZ-52 Usuario (`@handle`) aleatorio neutro sin partes del correo al registrarse con Google (`D-96`)
- Hecho: ajustado `GoogleAuthService` (`backend/src/Terrun.Api/Modules/Identity/Services/GoogleAuthService.cs`) para que las cuentas nuevas creadas mediante `POST /api/v1/auth/google` sin `handle` explícito reciban un `@handle` aleatorio neutro (`corredor_<6 caracteres a-z0-9>`) sin utilizar nunca la parte local del correo electrónico, y para que `ResolveDisplayName` use `"Corredor"` como respaldo cuando Google no entrega `name` o este contiene una dirección de correo. Agregadas pruebas de integración en `GoogleAuthTests.cs`.
- Evidencia: PR #299 (rama `fix/CTZ-52-google-random-handle`); `dotnet format --verify-no-changes`, `dotnet build -c Release` y suite de backend en verde.
- Decisiones: D-96 (registrada en #300).
- Siguiente paso: revisión de Ashley en #299 y #300.

## 2026-12-30 — Rowlis — CTZ-78 / CTZ-23 Salto de línea en enlaces de login (`D-96`) y recorte de voz y notificaciones en `P-30` (`D-95`)
- Hecho: habilitado el salto de línea centrado en los botones `ghost` (`mobile/src/components/Button.tsx`, `D-96`) para que textos largos como «¿Aún no tienes cuenta? Crear cuenta» no se corten en pantallas angostas (`P-02`/`P-03`), y ocultados en `P-30` Preferencias (`mobile/app/settings/preferences.tsx`, `D-95`) los avisos de voz, su frecuencia, los interruptores de «Robo de zona dominada» y «Retos deportivos» y la tarjeta completa «Notificaciones», quitando las menciones a voz y notificaciones en `mobile/src/i18n/es.json` mientras `PUT /api/v1/me/preferences` preserva los valores actuales del servidor. Registrada `D-96` en `docs/DECISIONES.md`.
- Evidencia: PR #300 (rama `fix/CTZ-78-auth-wrap-and-preferences-d95`); `npm run typecheck`, `npm run lint` y `npm test` en verde.
- Decisiones: D-95 (aplicación en P-30) y D-96 (nueva).
- Siguiente paso: revisión de Ashley en #299 y #300, y verificación en el siguiente APK `qa`.

## 2026-12-29 — Jorge — CTZ-33 punto 3 de D-93 según el A21s
- Hecho: merge de `development` en #247 (conflictos en `BITACORA.md` y `DECISIONES.md`, se conservaron los dos lados). En D-93, el punto 3 dice ahora que, si Android relanza la app sola, por ahora la carrera queda en pausa y P-08 muestra «Tu carrera quedó en pausa» (`run.recovered`), con la evidencia del A21s (Android 12, build 11): tras `am crash`, el servicio volvió en 1 de 2 intentos; tras `am force-stop`, Android no relanza la app. Esto contradice la respuesta de Diana del 29/12 en #247 (seguir grabando); queda marcado como pendiente de Diana y Ashley. D-93 sigue como propuesta.
- Evidencia: lint, tsc estricto y Prettier en verde; Jest completo 73/73 suites y 647/647 pruebas. Pruebas en el teléfono hechas en interior y a paso lento: la distancia, el ritmo y la pausa automática no están validados en exterior.
- Decisiones: ninguna nueva; D-93 sigue como propuesta.
- Siguiente paso: Diana y Ashley deciden el caso del relanzamiento; prueba en exterior con el A21s.

## 2026-12-29 — Ashley — S7 al día con #271 y #295, y D-95 ajustada
- Hecho: `development` integrado en la rama del S7. `ESTADO.md` y `S7.md` reflejan los 28 casos de administración en verde (#295), CTZ-57 abierta hasta verificar P-09 y el total de 12 historias móviles (#271). D-95 ajustada con lo que confirmó Diana el 29/12. Borrador del resumen de la weekly en `S7.md`.
- Evidencia: solo documentos; conflictos de `BITACORA.md` y `ESTADO.md` resueltos conservando las entradas de todos.
- Decisiones: D-95 (ajuste).
- Siguiente paso: weekly del 30/12; Rowlis oculta en P-30 lo que indica D-95.

## 2026-12-29 — Rangelis — CTZ-28 Ejecución completa de moderación y administración en QA (`ADM-01` a `ADM-28`)
- Hecho: ejecutados en vivo contra QA los **28/28 casos** de `docs/qa/04-CASOS/M12-M13-administracion.md` junto con Ashley (`CTZ-77a`, `#217`, `#219`, `D-76`, `D-77`): Parte 1 (`moderator`, `ADM-01` a `ADM-08`, `8/8` ✅) aprobando una carrera rápida (`processed`, `261` XP), rechazando otra (`rejected`, `0` XP), validando `409 REVIEW_ALREADY_RESOLVED`, `404 NOT_FOUND` y `403` en `settings` y `account-deletions`; Parte 2 (`admin`, `ADM-09` a `ADM-28`, `20/20` ✅) validando cambios y restauración de `activity.auto_pause_delay_s` (`10 → 11 → 10` en `/settings/public`), validaciones `400`/`404`, importación idempotente de los 6 barrios y rechazo de solapamiento, alta/baja/desactivación de retos y logros sin residuos activos, solicitud de borrado de la cuenta descartable A (`202`, `purgeBy` +24 h, `401` en `/me`, `/auth/refresh` y `/auth/login`, idempotencia al repetir) y re-registro `201` con nuevo `userId` (`01a2c30f-0d8d-7c5a-952c-944bdb3ef6e6`) tras un disparo manual de `Jobs` (18:23 UTC). Ashley verificó el `audit_log` completo en QA, borró la cuenta nueva de `ADM-28` y devolvió la cuenta B a `runner`.
- Evidencia: `docs/qa/04-CASOS/M12-M13-administracion.md` (rama `docs/CTZ-28-admin-moderation-qa`; `28/28` ✅, `0` defectos; sin correos ni contraseñas).
- Siguiente paso: repasar `VERIFICACION-MT.md` con Ashley para cerrar `CTZ-48` y completar las rutas medidas en `CTZ-12`.

## 2026-12-29 — Rangelis — CTZ-28 Verificación móvil en Android (APK qa build 12)
- Hecho: ejecutada la ronda móvil en Samsung Galaxy A14 5G (`SM-A146U`, Android 14 / API 34, modo barra/gestos) con el APK `qa` build 12 sobre QA (`8/8` bloques en verde, `0` defectos bloqueantes nuevos). Verificados: Google Sign-In (`CTZ-56`/`CTZ-52`/`#211`: cancelar, entrada, `P-06` tras reinstalar y selector al cerrar sesión), 4 pestañas finales (`#279`: Mapa, Muro, Grabar y Perfil; sin Clubes ni Trackear; `DEF-001` en 3 botones queda para A21s), mapa base y hexágonos `< 1 s` con aviso al alejar (`CTZ-21`, `CTZ-43`), centrado sin diálogo con «Precisión de la ubicación» de Google apagada (`DEF-002` y `DEF-004` ✅), aviso único sin conexión sobre fondo neutro oscuro y recarga al reconectar (`DEF-003` y `#280` ✅), detalle de zona `P-13` con «Volver» neutro (`CTZ-44`, `D-69` v2), Muro/Notificaciones y retorno al Muro desde «Ver detalle de actividad» de actividad ajena (`CTZ-65` y `DEF-005` ✅), y Rankings v1 con 6 barrios sin Distancia/XP (`CTZ-45`, `D-81`). Además se entregaron capturas limpias de `P-11` y `P-12` (cuenta descartable de QA) a Diana para `CTZ-80`.
- Evidencia: `docs/qa/04-CASOS/APK-QA-build12-movil.md` (rama `docs/CTZ-28-mobile-apk-build12`).
- Siguiente paso: revisión y aprobación de Diana en PR #294; actualizar `ESTADO.md` y `02-REGISTRO-DEFECTOS.md` con las verificaciones del build 12; completar el repaso de cierre de `CTZ-48` con Ashley (los 28 casos de administración ya se ejecutaron en `#295`) y cerrar `CTZ-12`.

## 2026-12-28 — Ashley — CTZ-74 parte móvil mergeada y medición de D-93
- Hecho: revisado y mergeado #291 (informe de pruebas de CTZ-74, `DEF-005` y `DEF-006`). `DEF-006` asignado a Rowlis. Medido en el emulador qué pasa cuando Android relanza la app durante una carrera (build 11).
- Evidencia: 16 de 23 casos ejecutados, 14 aprobados y 2 parciales. Tras el relanzamiento, el servicio siguió activo y la tarea de GPS se ejecutó 8 veces en 18 s, pero la carrera quedó en pausa y no guardó esos puntos (#247).
- Siguiente paso: Jorge mide en el Galaxy A21s y Diana opina sobre seguir grabando; Rangelis ejecuta los casos por API de CTZ-74.

## 2026-12-27 — Ashley — Push y voz a P2, revisiones y prueba del build 11
- Hecho: `S7.md` y `ESTADO.md` con la decisión de Diana de pasar a P2 el push en la app y la voz por kilómetro. Revisados y mergeados #284 (casos de administración), #288 (`DEF-005`) y #289 (criterio de CTZ-33). APK `qa` build 11 (EAS `e6c41cc6`, rama de #247, `1dcbc9d`) probado en emulador con Android 17.
- Evidencia: tras «Forzar detención», la carrera aparece en pausa con el aviso, el servicio vuelve y el hueco no suma distancia ni tiempo (2 de 2; con el build 10 fallaba). Con la pantalla bloqueada sigue grabando. Si Android cierra la app y la relanza sola, la carrera queda en pausa y el resto no se graba: es el punto (3) de D-93, que se pidió cambiar en #247. La notificación no se ve en Android 13 o superior, porque falta declarar el permiso.
- Decisiones: D-95.
- Siguiente paso: Jorge responde sobre D-93 y mide en el Galaxy A21s; Diana cambia la prioridad en `03-BACKLOG.md`; al actualizarse #271 se ajustan aquí CTZ-57 y el total de 12.

## 2026-12-27 — Ashley — CTZ-27 Términos v1.1 (vigentes desde el 4/1)
- Hecho: `terminos-v1.1.md` con los textos de Diana para §5.2 y §9.1, semilla, migración `AddTermsV11` y documentos que citan la versión. Las pruebas legales ya no dependen de la fecha en que corren.
- Contexto: el 27/12 el check `backend` de #288 y #289 falló en `AcceptConsents_NewEffectiveVersion_RecordsSettingsConsentWithClockAndAppVersion`, sin relación con esos cambios: la prueba adelanta el reloj 2 horas y en ese lapso entraba en vigor la política v1.1. Pasada esa hora no se repite.
- Evidencia: compilación, formato y comprobación del modelo contra las migraciones en local; la suite completa corre en la CI del PR.
- Decisiones: D-94.
- Siguiente paso: Diana revisa el texto; Ashley avisa por mensaje a las cuentas existentes.

## 2026-12-27 — Ashley — Cierre de revisiones del 26/12 y puesta al día del S7
- Hecho: revisión de la cola de subida (#281) en tres vueltas, con pruebas de fallo propias: carrera subida con otra cuenta, carrera dañada que frenaba los reintentos, espera sin límite y reintentos sin pausa. Revisión y conflicto de #272, LLD §5.1 y §5.2 de P-08 (#283), política de privacidad v1.1 (#282, D-91) y guía de 28 casos de administración para QA (#284).
- Evidencia: #279, #280, #281, #282, #283 y #272 mergeadas con los 4 checks en verde; app 424/424 y backend 603/603. La v1.1 está desplegada en QA y entra en vigor el 28/12 a las 00:00 UTC (27/12, 8:00 p. m. en República Dominicana).
- Decisiones: D-91 y D-92 (CTZ-12 pasa a Rangelis y CTZ-29 a Rowlis). Diana confirmó el 26/12 los Términos v1.1 antes del 6/1 y retirar CTZ-35 de las verificadas, porque falta el mapa de P-11.
- Siguiente paso: Diana pasa los textos de los Términos v1.1; Rowlis conecta la cola con P-08 cuando entre #247; Rangelis ajusta #271 y ejecuta los casos de #284.

## 2026-12-26 — Ashley — Revisión del mapa (#268 y #269) y planificación del S7
- Hecho: aprobado y mergeado #268 (MapLibre, CTZ-09) con D-87 aprobada. En #269 (mapa base, CTZ-21), cambios pedidos: el centrado inicial se puede perder o quedar en una ubicación vieja, el botón de centrar puede quedarse cargando y el GPS sigue encendido en otras pestañas. Creado `docs/sprints/S7.md` y `ESTADO.md` pasado al S7. El S6 se cierra por fecha; faltan los acuerdos, la demo y la retrospectiva de la weekly del 23.
- Evidencia: #268 con los 4 checks en verde (`47a6773`). #269 en local: formato, lint y tipos en verde y Jest 368/368; los hallazgos salen de leer el código nativo de MapLibre y de pruebas temporales, sin probar en teléfono.
- Decisiones: D-87 aprobada.
- Por la tarde: #269 aprobado y mergeado tras los arreglos de Rowlis (`f6a73e8`, 4 checks en verde, 371/371 en local); conflicto de #263 (D-83) con `development` resuelto en su rama. Jorge probó la tarea de GPS en un Galaxy A21s (Android 12): 11 min y 119 puntos, con la pantalla bloqueada y la app quitada de Recientes. Registrado `DEF-001` (barra de pestañas tapada). CTZ-43 pasa a Rowlis.
- APK `qa` build 7 compilado desde `ac21a7f` (EAS `2901d4ed`) y probado en emulador con Android 17: el mapa carga y el aviso sin permiso funciona. Registrados `DEF-002` (alta) y `DEF-003` (media); el centrado quedó sin confirmar. No se reparte.
- Por la noche: #274 (`DEF-002`) y #275 (`DEF-001`) revisados y mergeados; APK `qa` build 8 (EAS `6c438a50`, `fa4524d`) probado en emulador: el diálogo ya no aparece y la barra queda sobre los 3 botones. Registrado `DEF-004` (media): sin la precisión de Google, el mapa no se centra. #276 (CTZ-43) revisado dos veces, con un ajuste pendiente.
- Cierre del día: mergeados #276 (CTZ-43, D-89), #278 (`DEF-003` y `DEF-004`) y #277 (D-88). APK `qa` build 9 (EAS `a3bb4e6c`, `b4124f7`) probado en emulador con Android 17: hexágonos libres y «de otro», apertura de P-13, aviso de área grande, centrado con la precisión de Google apagada y aviso sin internet con «Reintentar». Sin probar: fluidez en un teléfono y los patrones de en progreso, conquistada y dominada por mí.
- Siguiente paso: el equipo confirma el compromiso del S7; Diana decide los P1 que faltan (push y voz) y pasa los textos de la política de privacidad v1.1; Jorge implementa P-08; Jorge y Rangelis verifican el build 9 en sus teléfonos; falta probar la recuperación tras «Forzar detención» y la notificación en Android 13 o superior.

## 2026-12-27 — Diana — CTZ-33 criterio de la notificación (D-88) y módulos de CTZ-11
- Hecho: ajustada CTZ-33 en `docs/producto/criterios-S2-S3.md`: la notificación persistente lleva texto fijo en el P0, y el avance (distancia y tiempo) pasa a P1, después del 6/1. Corregido el alcance de CTZ-11 en `docs/03-BACKLOG.md`: `M1–M13` en lugar de `M1–M15`, porque el LLD §2.3 no define M14 ni M15.
- Evidencia: D-88, LLD §5.1 y [comentario en #247](https://github.com/AshFranco/Terrun/pull/247#issuecomment-8103176737); solo documentos.
- Decisiones: ninguna nueva; aplica D-88.
- Siguiente paso: Rangelis usa el criterio nuevo para verificar CTZ-33.

## 2026-12-27 — Jorge — CTZ-33 P-08 fase 1 (alta fidelidad v3.1) en #247
- Hecho: pantalla P-08 con los estados de la alta fidelidad v3.1 (D-88): listo, buscando señal, sin permiso, GPS apagado, grabando, en pausa, en auto-pausa y carrera recuperada; iniciar, pausar, reanudar y terminar con confirmación; ritmo promedio; token `overlay.scrim`; `clientId` con `expo-modules-core`; escrituras con versión y un reintento ante `stale` en lugar de un solo escritor de la sesión. Seis commits (`76227e7` a `1da4e5e`) y merge de `development` en `0deb5f6` (conflictos resueltos en `BITACORA.md`, `ESTADO.md` y `TabScreenPlaceholder.test.tsx`).
- Evidencia: lint, tsc estricto y Prettier en verde; Jest 71/71 suites y 621/621 pruebas; `src/storage` y `src/recording` 237/237 con el esquema v2 de la cola; CI de #247 en verde en `0deb5f6` (autoria, integridad, mobile y backend). Las corridas locales completas de Jest fueron intermitentes por el timeout de 5 s en suites ajenas (router real y `appPermissions.security`); pasan solas con los cambios de P-08 y sin ellos (comprobado con `git stash`).
- Pruebas (`a05599f`): render previo en `beforeAll` de `RecordScreen.test.tsx`, cuya primera prueba bajó de unos 800 ms a unos 60 ms; y `recordRoute.test.tsx`, que comprueba que P-08 trata la auto-pausa como activa sin preferencia del corredor. Jest 72/72 suites y 624/624 pruebas en dos corridas completas; CI de #247 en verde en `a05599f`.
- Recuperación tras cierre forzado (`d22fca3`, `80a7b39`, `c852b7e`, `022d02d`): al abrir P-08 con la tarea de ubicación activa se vuelve a arrancar el servicio en primer plano, que Android no puede arrancar al restaurar la tarea en segundo plano; si P-08 se abre antes de que la app esté activa, se arranca en el primer paso a activa, una sola vez. Una carrera grabando o en auto-pausa cuya última escritura es anterior al arranque del entorno JS actual queda en pausa «interrumpida» en la primera escritura de ese entorno (pantalla o tarea), sin columna nueva (`runtimeOrigin.ts`); la pausa manual no cambia. Propuesta en D-93. Evidencia: lint, tsc estricto y Prettier en verde; `src/recording`, `src/storage` y `app` 263/263; una prueba de mutación por cada pieza. Pendiente de medir en el APK: Forzar detención, Recientes, salir con Atrás y Doze.
- Decisiones: ninguna nueva. La desviación del escritor único queda pendiente del visto bueno de Ashley.
- Siguiente paso: APK de prueba en un teléfono real (Jorge); fase 2: permiso `POST_NOTIFICATIONS` y aviso previo; integración de `finishRun` con la cola de subida (CTZ-34), que se decide aparte.

## 2026-12-24 — Jorge — CTZ-33 ESTADO al día con el registro de la tarea
- Hecho: corregida la línea de CTZ-33 en `docs/ESTADO.md`, que todavía daba como pendiente registrar la tarea en `mobile/index.ts`; ya está en #247 (commit `66c7580`).
- Evidencia: este commit; tsc y lint en verde.
- Decisiones: ninguna.
- Siguiente paso: build `preview` de EAS y prueba en un teléfono Android real.

## 2026-12-24 — Jorge — CTZ-33 registro de la tarea de GPS
- Hecho: en #247, `mobile/src/recording/recordingTaskEntry.ts` registra la tarea de GPS del tracker con el store SQLite real (se abre en el primer despertar) y un `onOutcome` vacío documentado; dónde se registran los resultados queda en «Pendiente» de #247. `mobile/index.ts` gana una sola línea, el import de ese módulo después del de `probeTask` y antes de `expo-router/entry`; la descripción de #247 lleva el aviso. Sin cambios en `app.json` ni `package.json`.
- Evidencia: commit `66c7580`; `recordingTaskEntry.test.ts` comprueba que la entrada define la tarea sin montar pantallas y sin abrir la base. tsc y lint en verde; Jest 57 suites / 479 pruebas.
- Decisiones: ninguna.
- Siguiente paso: build `preview` de EAS con una pantalla temporal sin commitear y prueba en un teléfono Android real.

## 2026-12-24 — Jorge — CTZ-33 al día con la revisión de Ashley de D-86
- Hecho: traídos con `git pull --ff-only` los commits de Ashley en #247 (`5406175`, fusión de `development`, y `b9502d4`, dueño de la carrera y correcciones del tracker). Corrido `npm ci` en `mobile/` por la dependencia nueva de Google Sign-In; `package.json` y `package-lock.json` no cambiaron. Actualizadas la descripción de #247 («Qué falta», `userId`, las firmas nuevas de `create` y `findUnfinished` y el límite del reloj adelantado) y la línea de CTZ-33 en `ESTADO.md`. Sin cambios de código.
- Evidencia: tsc y lint en verde; Jest 56 suites / 476 pruebas en `b9502d4`. [Comentario de Ashley en #247](https://github.com/AshFranco/Terrun/pull/247#issuecomment-8015921318).
- Decisiones: ninguna nueva.
- Siguiente paso: registrar la tarea en `mobile/index.ts` (PR propio) y P-08 con el usuario con sesión iniciada.

## 2026-12-23 — Ashley — CTZ-33 revisión de D-86 y correcciones del tracker en #247
- Hecho: revisado el store de grabación contra lo que valida `POST /activities` y corregido en la rama de #247, al día con `development`:
  - **Carreras que el servidor habría rechazado enteras (400):** si la app moría en una auto-pausa, la hora de fin quedaba antes de los últimos puntos; y se guardaban ubicaciones en caché anteriores al inicio o a la reanudación. Ahora el fin nunca es anterior al último punto y esos puntos se descartan (`isOutdatedFix`). La velocidad o precisión negativa se guarda como `null`.
  - **Dueño de la carrera:** `user_id` en la v1 de la base; `create` lo recibe y `findUnfinished(userId)` filtra por cuenta (`null` solo para la tarea de GPS).
  - **Auto-pausa con la pantalla bloqueada:** una parada sin puntos del GPS se cierra como pausa automática al volver a moverse; un hueco con avance real (señal perdida) sigue en la carrera.
  - `RecordingDatabaseError` trae el `clientId`, y `busy_timeout` va antes de activar WAL.
- Evidencia: cada caso con su prueba; los cuatro del tracker se reprodujeron antes de corregirlos. `format:check`, `lint` y `typecheck` en verde; Jest 56 suites, 476/476. Sin probar en un teléfono.
- Decisiones: D-86 revisada, con la excepción escrita a la regla 4 para los umbrales de respaldo.
- Siguiente paso: Jorge registra la tarea, hace P-08 pasando el usuario con sesión iniciada y graba una carrera real; Rowlis filtra por `user_id` en la cola de subida (CTZ-34). La copia de seguridad de Android se desactiva en un PR aparte (`app.json`).

## 2026-12-27 — Ashley — Barrios de prueba que se encimaban (prueba de rankings inestable)
- Hecho: el check `backend` de #282 falló una vez en `Neighborhood_TieSharesTheRankAndSuspendedRunnersLeave` y pasó al repetirlo. Las pruebas ubicaban sus barrios y zonas al azar; si dos se encimaban, una zona iba al barrio de otra prueba. Ahora toman lugares de una cuadrícula y no se repiten. Solo cambian pruebas.
- Evidencia: con dos barrios encimados a propósito, el ranking da 1 corredor en lugar de 2, igual que en la falla. Suite del backend 603/603 y formato en verde.
- Siguiente paso: ninguno.

## 2026-12-26 — Rangelis — CTZ-28 Verificación móvil del APK `qa` build 4 en teléfono Android
- Hecho: instalado el APK interno EAS perfil `qa` build 4 (`development` `ebadf81`) en un **Samsung Galaxy A14 5G (`SM-A146U`, Android 14 / API 34)** sobre la compilación anterior y verificados **10/10 bloques** contra `https://terrun-api-qa.onrender.com`: marca/Saira/claro-oscuro (`CTZ-10`, `CTZ-63`), bienvenida `P-01` con el texto aprobado sin «sub-celdas» («Recorre tu ciudad, conquista zonas y defiende tu dominio.», `#241`), registro y verificación real de correo desde `no-reply@terrun-info.com` (`CTZ-23`, cierre total de `CTZ-14`), login/sesión persistente/cierre de sesión y recuperación real de contraseña en `P-05` (`CTZ-22`, `CTZ-15`, `CTZ-23b`), permisos `P-06` (`CTZ-46`), navegación de 5 pestañas, perfil `P-15` con Nivel 6 / `1410 XP` / `8.5 km` (`es-DO`, `#249`, `CTZ-36`; `CTZ-57` permanece en `👀` hasta verificar `P-09`), edición de perfil y foto real en Cloudflare R2 (`CTZ-24`), preferencias `P-30` con persistencia (`CTZ-78`), logros y retos `P-24`–`P-26` con progreso `1/4` e inscripción (`CTZ-72`), e historial/detalle/edición `P-10`–`P-12` con 6 parciales (`5.4 km`), recálculo de calorías al cambiar `Caminar → Correr` y eliminación (`CTZ-35`, que permanece en `👀` hasta que se conecte el mapa del recorrido en `P-11`). Para los bloques 6, 9 y 10 se usó la cuenta sintética descartable `@qarangelis2612` con 4 actividades sintéticas procesadas. Pasadas a ✅ **12 historias/ítems** en `docs/ESTADO.md` (+ `P-30` de `CTZ-78`).
- Evidencia: `docs/qa/04-CASOS/APK-QA-build4-movil.md`; **10/10 bloques en verde**, **0 defectos encontrados en el build 4** (rama `docs/CTZ-28-mobile-apk-qa`, PR #271).
- Siguiente paso: verificar el mapa y hexágonos en el APK `qa` build 12 (`CTZ-21`, `CTZ-43`, `CTZ-44`), rankings (`CTZ-45`), Muro/Bandeja (`CTZ-65`) y Google Sign-In (`CTZ-56`), y ejecutar los 28 casos de administración/moderación preparados por Ashley (#284).

## 2026-12-26 — Rangelis — CTZ-11 Ajustes de revisión de Ashley y Diana al plan de pruebas y colección Bruno
- Hecho: aplicados todos los puntos pedidos por Ashley y Diana en los comentarios del PR #256 sobre `docs/qa/01-PLAN-PRUEBAS.md` y `docs/qa/coleccion-api/`: (1) eliminadas las contraseñas, correos y handles fijos de `QA.bru` y `Local.bru` (pasando contraseñas/tokens a `vars:secret` y generando cuentas descartables aleatorias en memoria en cada corrida mediante `script:pre-request` en `M1-identidad/01`, `03` y `05`, además de comprobar en vivo contra QA que `qa-bruno-a@example.test` y `qa-bruno-b@example.test` devolvieron `401 INVALID_CREDENTIALS`, por lo que nunca existieron cuentas reales con esas credenciales); (2) alineado §5.6 con `docs/06-PRODUCCION.md` §2 (D-27); (3) corregida la regla de discrepancia en §7 («se revisan los dos; si el cálculo está bien, se abre un defecto»); (4) actualizado M1 a D-85 (Google Sign-In nativo en `P-03`/`P-02`, solo en APK), movido `CTZ-104` solo a M13 (`/api/v1/internal/jobs/run`, LLD v1.47), aclarado que el ambiente local requiere APK para Google y MapLibre, y citados los parámetros configurables `map.max_zones_per_bbox`, `territory.conquest_threshold` y `territory.ownership_window_days`; (5) condicionado `DELETE /me` y el aviso destacado de `P-06` en §1.2 a `D-80` (Google Play, `CUMPLIMIENTO.md`); (6) documentado el alcance de `M11` (`/me/summary` P0 incluido en M3 y `/me/personal-records` P2 excluido); (7) extendida la prohibición de trazas reales y domicilios a los corredores invitados en `CTZ-47`; y (8) actualizado el calendario S7 con `CTZ-74` (26–28/12, dejando `CTZ-45` v1 para el lunes 28/12 tras D-84) y base documental hasta `D-85`.
- Evidencia: `docs/qa/01-PLAN-PRUEBAS.md`, `docs/qa/coleccion-api/environments/QA.bru`, `Local.bru`, `M1-identidad/01`, `03`, `05` y `README.md` (rama `docs/CTZ-11-plan-review-fixes`); verificación en QA (`401 INVALID_CREDENTIALS` en ambos correos de ejemplo previos).
- Siguiente paso: abrir PR de seguimiento contra `development` para visto bueno final de Ashley y Diana y cierre de `CTZ-11` a ✅.

## 2026-12-26 — Ashley — CTZ-28 guía de casos de administración para QA
- Hecho: 28 casos para los caminos felices de `admin` y `moderator` (CTZ-77a, #217, #219, D-76 y D-77), con preparación de cuentas, datos de prueba, restauración y cierre. **Ningún caso se ha ejecutado en QA todavía.**
- Evidencia: `docs/qa/04-CASOS/M12-M13-administracion.md`; resultados esperados tomados del LLD §3.3 y de las pruebas automáticas; la carrera de prueba da 146 s/km y 24,66 km/h, calculada con el radio de `MT-01`.
- Siguiente paso: Rangelis registra las dos cuentas descartables, Ashley pone los roles en QA y Rangelis ejecuta los casos.

## 2026-12-26 — Jorge — CTZ-33 D-88 alta fidelidad de P-08 y criterio de la notificación
- Hecho: registrada **D-88** en `DECISIONES.md`: Diana aprobó la alta fidelidad de P-08 (v3), con la pestaña «Grabar» y el aviso de carrera recuperada «La app se cerró mientras grababas…», y ajustó el criterio de CTZ-33: en el P0 queda la notificación persistente con texto fijo y el avance en la notificación pasa a P1, después del 6/1. `ESTADO.md` ya no da por pendiente su aprobación de los textos de la notificación.
- Evidencia: [comentario de Diana en #247](https://github.com/AshFranco/Terrun/pull/247#issuecomment-8103176737); este PR, solo documentos.
- Decisiones: D-88.
- Siguiente paso: Diana ajusta el criterio de CTZ-33 en `docs/producto/criterios-S2-S3.md`; Jorge aplica en #247 la alta fidelidad y los textos aprobados.

## 2026-12-25 — Rowlis — CTZ-21 mapa base MapLibre en P-07 (`RF-19`, `D-87`)
- Hecho: implementada la pantalla real de mapa base en `mobile/app/(tabs)/map.tsx` (`P-07`) mediante `mobile/src/map/base/` (`mapConfig.ts`, `useMapLocation.ts`, `BaseMap.tsx`). Carga los estilos vectoriales públicos de OpenFreeMap según el tema activo (`dark` / `positron`, sin API keys, con sobrescritura opcional por `EXPO_PUBLIC_MAP_STYLE_*`), espera a `onDidFinishLoadingStyle` antes de ejecutar el centrado automático (`MLRNCamera.kt`), limita `getLastKnownPositionAsync` con `maxAge` (2 min) y actualiza a la posición fresca cuando llega salvo interacción manual del usuario, aplica límite de tiempo (10 s) en `getCurrentPositionAsync` para no dejar bloqueado el botón de recentrar, desactiva `<UserLocation>` cuando la pestaña del mapa pierde foco para ahorrar batería, navega a `P-06` con `?from=map` (`router.back()` al volver), re-centra tras reintentar el estilo, protege Expo Go (`MLRNMapViewModule`) y expone `children`, `overlay`, `onViewportChange` (con emisión inicial al cargar estilo), `onUserLocationChange`, `onMapPress`, `mapRef` y `cameraRef` para `CTZ-43` y `CTZ-95`. Aplicados todos los cambios de revisión de Jorge, Diana y Ashley; actualizado `docs/ESTADO.md`.
- Evidencia: `format:check`, `lint`, `typecheck` y suite completa de Jest en verde.
- Decisiones: aplica `D-84` y `D-87`.
- Siguiente paso: nueva revisión de Ashley y Jorge sobre `#269` ya contra `development`, fusión y compilación del APK `qa` con MapLibre.

## 2026-12-24 — Rowlis — CTZ-09 configuración de MapLibre RN (`D-87`)
- Hecho: instalado `@maplibre/maplibre-react-native ^11.5.2` (y `@types/geojson ^7946.0.16` en `devDependencies`), registrado el plugin `"@maplibre/maplibre-react-native"` en `mobile/app.json` y documentada la decisión técnica `D-87` (versiones, compatibilidad con SDK 54 / RN 0.81 / Nueva Arquitectura, guarda de Expo Go vía `MLRNMapViewModule` y estilos OpenFreeMap sin API key).
- Evidencia: `format:check`, `lint`, `typecheck`, `expo-doctor` (18/18) y `appPermissions.security.test.ts` en verde (esta prueba valida los plugins de `app.json`; el manifiesto propio de la librería en `node_modules/@maplibre/maplibre-react-native/android/src/main/AndroidManifest.xml` solo declara `INTERNET`, `ACCESS_COARSE_LOCATION` y `ACCESS_FINE_LOCATION`, pendiente de confirmación final en el manifiesto fusionado del APK).
- Decisiones: `D-87` en `docs/DECISIONES.md`.
- Siguiente paso: PR de `CTZ-21` con el mapa base en `P-07` apilado sobre esta rama y compilación de APK `qa` con MapLibre enlazado.

## 2026-12-23 — Ashley — CTZ-56 Google Sign-In mergeado y APK `qa` build 6
- Hecho: revisados los ajustes de Rowlis (`dca462c`), compilado el APK `qa` build 6 desde ese commit y mergeada #243. `ESTADO.md` al día con #243 y #264. Diana aceptó Google también en «Crear cuenta» (P-02) con las casillas legales propias de ese registro (Ley 172-13); LLD v1.48 con `/auth/google` en P-02.
- Evidencia: en local `lint` y `typecheck` en verde y Jest 48 suites, 349/349; CI de `development` (`db09bee`) en verde. En emulador, el build 6 instala encima del 5 y «Continuar con Google» en «Crear cuenta» abre la pantalla de Google. Rowlis inició sesión con Google en su teléfono con el build 5. **Sin probar en el emulador** (no tiene cuenta de Google): inicio de sesión completo, selector y salto de P-06.
- Siguiente paso: Rowlis deja en #243 lo que probó con el build 6; QA suma el registro con Google desde P-02 a la ronda de pruebas (lo pidió Diana); Jorge opina si conviene subir el botón de Google arriba del formulario (PR aparte); Ashley configura Google en producción. #246, #247 y #263 tienen conflictos de documentos tras este merge.

## 2026-12-23 — Rowlis — CTZ-56 ajustes tras prueba en teléfono (build 5)
- Hecho: correcciones sobre `#243` tras probar Google Sign-In en el APK `qa` build 5: (1) `performNativeGoogleSignIn` limpia la sesión previa del SDK (`GoogleSignin.signOut()`) antes de `signIn()` y el botón de cierre de sesión en `P-15` también llama a `signOutNativeGoogleSession()`, para que Android siempre muestre el selector de cuentas de Google al volver a iniciar sesión; (2) `resolvePostGoogleSignInRoute` reutiliza `@/onboarding` (se elimina la copia duplicada de `hasCompletedPermissionsOnboarding` en `src/auth`) y omite `P-06` si el permiso de ubicación ya está concedido (`granted`) en el sistema; (3) agregado `<GoogleSignInSection>` también en `P-02` (`mobile/app/(auth)/register.tsx`) con los mismos textos ya aprobados por Diana.
- Evidencia: `format:check`, `lint`, `typecheck`, `googleSignIn.test.tsx`, `authScreens.test.tsx`, `myProfile.test.tsx` y `permissionsScreen.test.tsx` en verde.
- Siguiente paso: compilar APK `qa` actualizado y confirmar cuenta nueva (consentimiento), reingreso y cancelación del selector.

## 2026-12-23 — Ashley — CTZ-56 el APK `qa` no mostraba el botón de Google
- Hecho: el build 3 ocultaba «Continuar con Google» porque `readGoogleClientConfig` leía el Client ID a través de un alias de `process.env`, y Expo solo incluye en el APK la expresión literal `process.env.EXPO_PUBLIC_*`. Corregido en `mobile/src/auth/googleSignIn.ts` con su prueba. Rama de #243 al día con `development` (conflicto solo en la bitácora).
- Evidencia: build 3 instalada en emulador, sin el botón; `expo export` de Android sin el Client ID antes del cambio y con él después; `format:check`, `lint` y `typecheck` en verde; Jest 48 suites, 348/348.
- Siguiente paso: APK `qa` build 5 desde esta rama; Rowlis prueba el inicio de sesión con Google en un teléfono.

## 2026-12-22 — Jorge — CTZ-33 paso 2: lógica de la tarea de GPS sin teléfono
- Hecho: en #247, `processLocationBatch(store, clientId, fixes)` en `mobile/src/recording/locationBatch.ts`: lee la carrera y su `autoPause`, aplica `applyLocation` a cada punto en orden de hora y guarda con `appendPoint`/`saveSession` y la versión esperada. Ante `stale` relee, reaplica y reintenta una vez, y descarta el punto si la carrera ya lo vio. Sin carrera, con la carrera sin empezar o terminada no escribe; los errores del store, incluido `RecordingDatabaseError`, se devuelven en vez de lanzarse. En `recordingTask.ts`: `buildRecordingLocationOptions()` (BestForNavigation, 2 s / 5 m, `pausesUpdatesAutomatically: false`, Fitness, notificación de texto fijo, `killServiceOnDestroy: false`), `toLocationFix`, el manejador de la tarea y `registerRecordingTask`, que no se llama todavía: la tarea no está registrada en `mobile/index.ts`. Textos propuestos en es.json, pendientes de Diana: `recording.notification.title` «Grabando carrera» y `recording.notification.body` «Tu recorrido se está guardando.».
- Evidencia: commits `48f6186` (lote; 13 casos contra el store en memoria y contra SQLite sobre `node:sqlite`, más uno con la base dañada) y `41ae378` (opciones con `expo-location` simulado, manejador y registro con `expo-task-manager` simulado). tsc y lint en verde; Jest 55 suites / 458 pruebas.
- Decisiones: notificación de texto fijo (opción (a), aceptada por Jorge el 22/12): con expo-location 19 el texto solo se puede cambiar con la app en primer plano.
- Siguiente paso: PR propio para registrar la tarea en `mobile/index.ts`, con aviso al grupo; APK para probarla; textos de Diana en la weekly.

## 2026-12-22 — Jorge — CTZ-33 copia de los umbrales de auto-pausa en cada carrera
- Hecho: en #247, `create(clientId, session, autoPause, now)`: cada carrera guarda al crearse una copia de los umbrales de auto-pausa y de la preferencia del corredor, y `get` y `findUnfinished` la devuelven en `StoredRecording.autoPause`. `appendPoint` y `saveSession` no la cambian ni suben la versión por ella. El store en memoria guarda y devuelve copias. En SQLite va en la columna `auto_pause_json TEXT NOT NULL` de la migración v1 (editada, sin v2); un JSON ilegible o al que le falta un campo lanza `RecordingDatabaseError` con `unreadable_session` y no borra nada. D-86 lleva una frase con esto; sigue pendiente de Ashley. No se tocaron `recordingSession.ts`, la tarea de GPS ni `mobile/src/api`, y no hay `saveAutoPause`.
- Evidencia: commits `a3aaa00` (interfaz, memoria, contrato y la columna en SQLite, que el contrato necesita para pasar), `e2f5c35` (validación en SQLite: reabrir conserva los umbrales, 5 casos de JSON malo, columna comprobada al migrar desde cero y al repetir) y el de este documento. tsc y lint en verde; Jest 53 suites / 424 pruebas.
- Decisiones: D-86 ampliada (propuesta de Jorge, revisión técnica pendiente de Ashley).
- Siguiente paso: paso 2 de CTZ-33, la tarea de GPS leyendo `autoPause` del store.

## 2026-12-22 — Jorge — CTZ-33 umbrales de auto-pausa desde `/settings/public`
- Hecho: en #247, `resolveAutoPauseSettings(settings, isEnabled)` en `mobile/src/recording/autoPauseSettings.ts` toma `autoPauseSpeedMps`, `autoPauseDelayS` y `autoResumeSpeedMps` de `/settings/public`. Sin settings usa `AUTO_PAUSE_FALLBACK` para los tres; si un valor no es un número finito mayor que cero, usa el fallback solo para ese valor. `isEnabled` es la preferencia del corredor. El hook `useAutoPauseSettings(isEnabled)` combina `usePublicSettingsQuery` con esa función. Actualizado el comentario de `autoPauseFallback.ts`, que decía que el fallback solo se usaba hasta tener los valores reales. No se tocaron la sesión, la tarea de GPS, el store ni `mobile/src/api`.
- Evidencia: commits `9af479c` (función, 9 pruebas) y `fab9606` (hook, 3 pruebas con un QueryClient de prueba y `fetch` falso: fallback mientras carga, valores del servidor al cargar, fallback si falla, cambio de preferencia sin otra petición). tsc y lint en verde; Jest 53 suites / 414 pruebas.
- Decisiones: ninguna.
- Siguiente paso: decidir en el paso 2 cómo le llegan los umbrales a la tarea de GPS, que corre sin React Query.

## 2026-12-22 — Jorge — CTZ-33 D-86 en DECISIONES.md
- Hecho: escrita la fila **D-86** en `docs/DECISIONES.md` (rama de #247): `version` y `stale` en el store de grabación, esquema SQLite con WAL y `synchronous = FULL`, `RecordingDatabaseError` como clase aparte (`newer_schema`, `unreadable_session`, `inconsistent_points`) que nunca borra la carrera, `recording_upload` como tabla propia de Rowlis y `node:sqlite` en las pruebas mediante `SqlDriver`. Antes se comprobó que D-86 seguía libre en `development` y en las ramas remotas.
- Evidencia: PR #247 (borrador); checks de `9af5729` en verde antes del cambio; tsc y lint en verde.
- Decisiones: D-86, propuesta de Jorge con revisión técnica pendiente de Ashley.
- Siguiente paso: Ashley revisa D-86.

## 2026-12-22 — Jorge — D-83 formato de números es-DO
- Hecho: registrada **D-83** en `DECISIONES.md` (formato es-DO, kilómetros con un decimal), con los enlaces a la decisión de Diana en #240 y el alcance extra de #249 marcado como pendiente de su confirmación. Agregada la corrección 13 a `docs/producto/marca/FE-DE-ERRATAS.md` (pp. 21 y 29 del manual: «6,82 km» → «6.8 km» y la regla de coma decimal), con su estado propuesto y la fuente. `ESTADO.md` apunta las tres líneas de D-83 a este PR.
- No se corrigió aquí: `docs/02-LLD.md:869` («3,2 km», de Ashley); `mobile/src/recording/probe/probeFormat.ts` (coma decimal) y `mobile/src/components/components.test.tsx` («12,4 km»), de Jorge; el boceto de P-08, que solo existe en #247 y se corrige allí.
- Evidencia: PR #263, solo documentos.
- Decisiones: D-83, pendiente de la aprobación de Diana en el PR.
- Siguiente paso: Diana aprueba (o ajusta) D-83, la corrección 13 y el alcance extra de #249.

## 2026-12-21 — Jorge — CTZ-33 pasada del store SQLite en Expo Go
- Hecho: pasada manual del store SQLite de #247 en Expo Go, en el emulador Android (Pixel 7, API 35), con una pantalla temporal que no se commiteó y una base aparte (`terrun-recording-check.db`).
  - Las 6 comprobaciones salieron ✅: WAL y `user_version = 1`; crear, leer y 3 puntos en orden; `stale` con dos conexiones; `ROLLBACK` si la escritura falla a mitad; `nextSeq` incoherente con error tipado y sin borrar nada; reabrir el archivo conserva la carrera.
  - Cierre forzado: con la grabación de prueba escribiendo un punto cada 200 ms, se cerró Expo Go con `adb shell am force-stop host.exp.exponent`. Al reabrir, «Verificar recuperación» mostró `kill-check` con 317 puntos, `nextSeq = 317`, `version = 317` y `state = recording`: coinciden.
  - Se borró la base de prueba desde la misma pantalla («Base de prueba borrada») y luego el archivo temporal.
- Evidencia: capturas de las comprobaciones, de la recuperación y del borrado.
- Decisiones: ninguna nueva.
- Siguiente paso: la tarea de GPS (paso 2). El cierre forzado por el sistema durante una carrera real y la escritura desde la tarea en segundo plano quedan para el APK.

## 2026-12-21 — Jorge — CTZ-33 store SQLite del recorrido
- Hecho: paso 1 de la parte SQLite en #247, en tres commits.
  - `RecordingStore` suma `version` (0 al crear, +1 por escritura) y el código `stale`. `appendPoint` y `saveSession` reciben la versión esperada y devuelven la nueva. El contrato suma 2 pruebas y el store en memoria copia también `lastFixWhilePaused`.
  - Esquema v1 (`recording` y `recording_point`) con migraciones por `PRAGMA user_version`, WAL y `synchronous = FULL`. Adaptador `SqlDriver` sobre `expo-sqlite` para la app y sobre `node:sqlite` solo para pruebas.
  - `createSqliteRecordingStore`: cada escritura en una transacción. Si una sesión no coincide con sus puntos o no se puede leer, lanza un error tipado y no borra nada.
- Evidencia: commits f8e9587, b743325 y c3d7053. Jest: 49 suites, 384 pruebas; de CTZ-33, 4 suites y 60 pruebas, con el contrato corrido también contra SQLite real. tsc y lint sin errores. `node:sqlite` en Jest comprobado antes de escribir (Node 24.16, SQLite 3.53).
- Decisiones: versión y `stale`, y el adaptador de pruebas con `node:sqlite`. Número y texto propuestos a Ashley, sin registrar todavía.
- Siguiente paso: pasada manual del contrato en Expo Go (Jorge, código temporal sin commit). La tabla `recording_upload` (migración v2) es de Rowlis, cuando confirme quién inserta en ella. Luego, la tarea de GPS (paso 2).

## 2026-12-22 — Rowlis — Entrada «Rankings» en P-15 (`CTZ-45`, `D-81`)
- Hecho: agregado el acceso directo «Rankings» (`my-profile-rankings-button`) en `mobile/app/(tabs)/profile.tsx` (`P-15`) navegando a `/leaderboards` (`P-23`, ya mergeado con `#240`), con su clave `myProfile.rankingsAction` en `mobile/src/i18n/es.json` y cobertura en `myProfile.test.tsx`, según lo aprobado por Diana en `#240`.
- Evidencia: `format:check`, `lint`, `typecheck` y `myProfile.test.tsx` + `i18n/index.test.ts` en verde.
- Siguiente paso: PR a `development`.

## 2026-12-21 — Ashley — Fusiones de la tarde y APK `qa` build 4
- Hecho: mergeadas #255 (prueba determinista de la revocación de llaves de Google), #181 (P-13), #240 (P-23 v1), #206 (P-06) y #185 (P-14 y P-27). #246 pasó a apuntar a `development` antes de fusionar #240. Conflictos resueltos fusionando `development` en las ramas: bitácora en #240 y #243, `mobile/src/api/index.ts` en #206. APK `qa` build 3 desde la rama de #243 (Google nativo, para que lo pruebe Rowlis) y build 4 desde `development` `ebadf81` para QA.
- Evidencia: #206 en local 296/296 pruebas; #243 330/330; #185 342/342; #255 15/15 en 6 corridas. CI verde en todas.
- Siguiente paso: Rowlis prueba Google con el build 3; Jorge saca #246 de borrador; build 5 con #185 y #243.

## 2026-12-21 — Ashley — Revisión de la documentación de QA
- Hecho: `CONTRIBUTING.md` dice quién revisa `docs/qa/` (Diana, y Ashley si toca el contrato o el backend) y que fusionar no cierra la historia sin la verificación de la DoD. La DoD ya no pide probar en iOS, por D-63. Lo pidió Diana tras la fusión de #256.
- Siguiente paso: confirmarlo con el equipo en la weekly del 23.

## 2026-12-21 — Rangelis — CTZ-48 Auditoría manual y en QA de los casos MT del motor
- Hecho: verificados de forma independiente los 20 casos `MT` del MVP (`MT-01` a `MT-15` y `MT-17` a `MT-21`; `MT-16` es P2) mediante recálculo matemático (Haversine `R = 6.371.008,8 m`, velocidades, *splits*, MET, distancias de sub-celdas de Zona Z, máscaras de 7 bits y curva XP), cruce línea a línea con todas las pruebas `[Trait("Case", "MT-NN")]` en `Terrun.Engine.Tests` y `Terrun.Api.Tests`, y ejecución en vivo contra `https://terrun-api-qa.onrender.com` para `MT-04`, `MT-05`, `MT-06` (`mask=15`, 4/7), `MT-07` (`mask=31`, 5/7, conquista +50 XP, `newZones=1`), `MT-08` (`mask=31`, `newZones=0`), `MT-09`, `MT-13` (`DELETE` revierte `31→15` y borra la conquista), `MT-15` y `MT-21`. Actualizado `docs/qa/04-CASOS/README.md` para incluir `MT-19` y `MT-20` en la tabla índice y documentada la observación menor de redondeo en prosa de `MT-01.md` (`0,008993216°` vs `0,008993204°`, sin impacto funcional).
- Evidencia: `docs/qa/04-CASOS/VERIFICACION-MT.md` y `docs/qa/04-CASOS/README.md` (rama `docs/CTZ-48-engine-mt-verification`); 0 defectos encontrados.
- Siguiente paso: abrir PR contra `development` y hacer el repaso breve de cierre junto con Ashley (criterio de `CTZ-48`).

## 2026-12-21 — Rangelis — CTZ-38 Pruebas de API de actividades y privacidad en QA
- Hecho: agregadas 13 solicitudes Bruno en `docs/qa/coleccion-api/M3-actividades/` y ejecutados los 18 casos funcionales, de privacidad y de autorización contra `https://terrun-api-qa.onrender.com` (`docs/qa/04-CASOS/M3-actividades.md`). Verificados en QA: `POST /activities` (`202`), idempotencia por `clientId` (`200`, `MT-09`), `30.001` puntos (`413 PAYLOAD_TOO_LARGE`), solapamiento (`409 ACTIVITY_OVERLAP`), procesamiento automático en `2,02 s` (`< 10 s`, `RNF-04`), *splits* exactos, recorte de privacidad `MT-21` (3 km: `3000,0 m` dueño vs. `2600,0 m` tercero; 350 m: `LineString` dueño vs. `geometry: null` tercero), `MT-05` (`too_short`), `MT-04` (`in_review`, oculta `404` a terceros), `PATCH`/`DELETE` bloqueados a no-dueños (`403 FORBIDDEN`), actividad privada oculta (`404`), recálculo de calorías al cambiar `run → walk` (`177 → 78 kcal`, D-38), paginación y cursor inválido (`400`) en `/me/activities` y totales en `/me/summary?period=week|month|year` excluyendo `in_review`.
- Evidencia: 18/18 pruebas en QA en verde, 0 defectos en `docs/qa/02-REGISTRO-DEFECTOS.md`; `docs/qa/04-CASOS/M3-actividades.md` y `docs/qa/coleccion-api/M3-actividades/` (rama `docs/CTZ-38-activities-api-tests`). Cubre la verificación en QA de `CTZ-30`, `CTZ-31a`, `CTZ-31b` y `CTZ-32`.
- Siguiente paso: abrir PR contra `development` después de `CTZ-28` (sin conflictos dentro de `docs/qa/coleccion-api/`).

## 2026-12-21 — Rangelis — CTZ-28 Colección Bruno y verificación de API en QA
- Hecho: creada la colección ejecutable en Bruno (`docs/qa/coleccion-api/` con ambientes `QA` y `Local` y carpetas `M13-sistema`, `M1-identidad`, `M2-perfil` y `S6-humo`) y ejecutadas 81 comprobaciones reales contra `https://terrun-api-qa.onrender.com` (13/13 de `scripts/qa/smoke-s6.sh`, M1 identidad con rotación y revocación de familia de refresh tokens, M2 perfil/preferencias, subida real de JPEG a Cloudflare R2 en `CTZ-105`, `MT-02`/`03`/`14`/`15` en vivo, robo de zona `MT-10` con `+40 XP` y alerta `zone_stolen` en bandeja + empate `MT-11`, perfil privado oculto en `/feed`, 6 logros desbloqueados automáticamente y progreso de reto D-47, clubes con rotación de `inviteCode` al expulsar y escape `%`/`_`, barrios con y sin `bbox`, rankings global/barrio/club, `401` en `/api/v1/internal/jobs/run` sin clave y `403` de corredor en `/admin/*`), más 3/3 solo lectura en producción (`CTZ-53`) y verificación 66/66 de `mobile/src/api/schema.d.ts` (`CTZ-19`). Actualizadas a ✅ las 20 historias/ítems de backend completamente verificados en `docs/ESTADO.md` y resumido en `docs/sprints/S6.md`.
- Evidencia: 81/81 comprobaciones en QA en verde (103/103 sumando `CTZ-38` y `CTZ-48`), 3/3 en producción (solo lectura), 0 defectos abiertos en `docs/qa/02-REGISTRO-DEFECTOS.md`; `docs/qa/04-CASOS/M1-M2-y-verificacion-qa.md` y `docs/qa/coleccion-api/` (rama `docs/CTZ-28-api-collection-and-qa`).
- Siguiente paso: abrir PR contra `development`; instalar el APK `qa` (build 2) en teléfono Android para verificar las pantallas móviles mergeadas y los códigos reales por correo (`CTZ-14`/`15`), y coordinar con Ashley los caminos felices con cuenta `admin`/`moderator` (`CTZ-77a`, `#217`, `#219`, parámetros y catálogo).

## 2026-12-21 — Rangelis — CTZ-11 Plan de pruebas v1
- Hecho: completadas las 10 secciones de `docs/qa/01-PLAN-PRUEBAS.md` alineadas con el HLD v2.0 (§3.1 y §3.4), el HLD v1.2 (Anexo B), el LLD (§2.3, §3, §7 y §9), `docs/06-PRODUCCION.md` y las decisiones vigentes (incluyendo D-27, D-29, D-49, D-60, D-63, D-70 a D-73 y D-76 a D-78). Cubre alcance P0/P1 por módulo (M1–M13), exclusiones P2 e iOS (D-63), niveles de prueba, ambientes y reglas de datos descartables/sintéticos, criterios de entrada y salida por sprint, severidades y ciclo de defectos, tabla completa de casos obligatorios `MT-01` a `MT-21`, matriz de verificación de `RNF-01` a `RNF-12`, calendario hasta la entrega del 20/01/2027 y lista de entregables.
- Evidencia: `docs/qa/01-PLAN-PRUEBAS.md` (rama `docs/CTZ-11-test-plan`); revisión de completitud ejecutada con `scripts/revision_completitud.py CTZ-11`.
- Siguiente paso: abrir PR contra `development` para revisión de Ashley y Diana (criterio de aceptación de `CTZ-11`).

## 2026-12-21 — Jorge — CTZ-44 pruebas de P-13 en el emulador
- Hecho:
  - 08/12: la versión anterior al diseño se probó en el emulador Pixel 7 contra QA (cuenta `@jorge.qa.p13`, ver comentarios en #181). Quedaron sin probar `conquered` sin dueño y `owned_by_other`.
  - 21/12: la v2 aprobada (D-69) se revisó visualmente en el emulador Android (Pixel 7, API 35), en claro y oscuro, con estados de ejemplo por rutas temporales ya retiradas: «En progreso» (claro) y «Dominada por mí» (oscuro).
- Evidencia: revisión visual de Jorge en el emulador; las rutas temporales no están en la rama. No se probó contra QA, en iOS ni en un teléfono físico.
- Siguiente paso: probar P-13 contra QA, en iOS y en un teléfono físico cuando CTZ-43 le dé una entrada desde el mapa.

## 2026-12-21 — Jorge — CTZ-44 dibujos P-13 v2 con «Llevas»
- Hecho: reemplazados `P-13v2-alta-fidelidad-claro/oscuro` (SVG y PNG) en `docs/producto/wireframes/` por la versión con la etiqueta «Llevas» que pidió Diana en #181. Los de la v1 no cambian. `P-13-alta-fidelidad.md` solo nombra «De ti» para explicar el cambio, así que no se toca.
- Evidencia: commit 69291ae; los SVG nuevos no tienen «De ti» y tienen 6 «Llevas» cada uno. Los PNG nuevos son de 1946×2080 (los anteriores eran de 2780×2972).
- Siguiente paso: #181 sigue en borrador. Queda pendiente `zone.subtitle`, que Diana no respondió.

## 2026-12-21 — Jorge — CTZ-44 P-13 v2 aprobada por Diana
- Hecho: aplicadas las respuestas explícitas de Diana del 21/12 en #181 (https://github.com/AshFranco/Terrun/pull/181#issuecomment-7901285111). Son tres: «Llevas» en lugar de «De ti» (`zone.owner.you`); `zone.state.minePointsOnly` = «La dominas con {{points}} puntos.»; y «Volver» en neutro, con la prop nueva `tone` de `Button` (por omisión `accent`, sin cambios en el resto de pantallas). La insignia «Conquistada» en zonas de otra persona queda como está, como pidió. D-69 pasa a «v2 aprobada por Diana» y registra el 40 pt de `heroNumber` y el radio de casilla 17 del hero como excepción a la escala del manual. `P-13-alta-fidelidad.md` queda con la v2 como vigente.
- Evidencia: commits fb94271 (código), 25d794c (D-69) y ea460c0 (diseño) en `feat/CTZ-44-zone-detail`; `tsc` sin errores, `eslint --max-warnings 0` en verde y Jest 38 suites, 264/264 (nueva prueba: «Volver» no es cian).
- Decisiones: D-69 actualizada (v2 aprobada).
- Siguiente paso: #181 sigue en borrador hasta que Jorge diga. Queda pendiente lo que Diana no respondió: `zone.subtitle` («{{owner}} · {{progress}}», que el lector de pantalla lee como «Llevas · 3 de 7 celdas»). Los SVG y PNG v2 todavía dicen «De ti». `auth.subtitle` no se toca en esta tarea.

## 2026-12-21 — Jorge — CTZ-45 #240 al día con `development` y lista para revisión
- Hecho: fusionado `development` (con #249, #253 y #241) en `feat/CTZ-45-leaderboards`; los conflictos fueron solo BITACORA y DECISIONES (D-81 y D-82 se conservan). #253 agrega `club` a `LeaderboardScope`: P-23 usa ahora `RankingScope` (`Exclude<LeaderboardScope, 'club'>`), sin pestaña Club ni textos nuevos; el club es de P-21. Las 2 pruebas de P-23 y el comentario de `leaderboardText.ts` pasan a «412.8 km» (#249). D-81 queda aprobada por Diana el 21/12 por escrito en #240. La descripción pasa a `Refs #84`: la fila «Rankings» de P-15 la hace Rowlis en un PR aparte.
- Evidencia: commits b22c6ad (tipo), 8f0ed88 (pruebas) y b1869d8 (D-81 y ESTADO); `tsc` sin errores, `eslint --max-warnings 0` en verde y Jest 37 suites, 241/241.
- Decisiones: D-81 aprobada (21/12).
- Siguiente paso: revisión y fusión de #240 tras #181; luego #246 con su base cambiada a `development`.

## 2026-12-21 — Rowlis — Prueba determinista de revocación JWKS (`#234`)
- Hecho: eliminada la condición de carrera en `GoogleIdTokenVerifierTests.VerifyAsync_RealConfigurationManager_RevokedKeyAfterCooldown_Returns401` (y ajustado el conteo de sincronización en segundo plano en la prueba de throttle): `FakeOidcConfigurationRetriever.PublishKeyForNextFetchOnly` entrega la llave rotada únicamente en la descarga directa del paso 1, de modo que el `RequestRefresh()` en segundo plano de `ConfigurationManager` nunca cachea la llave ya retirada con el reloj real.
- Evidencia: `GoogleIdTokenVerifierTests` 15/15 en 10 corridas consecutivas, `dotnet build -c Release` y `dotnet format whitespace` en verde.
- Siguiente paso: PR a `development`.

## 2026-12-21 — Rowlis — CTZ-56 Google Sign-In nativo en P-03 (`D-85`)
- Hecho: migrado `#243` de `expo-auth-session` a `@react-native-google-signin/google-signin ^17.0.0` (eliminados `expo-auth-session`, `expo-web-browser` y `expo-crypto`, más `expo-web-browser` en `app.json`). Configurado únicamente con `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`webClientId`), con comprobación de `TurboModuleRegistry.get('RNGoogleSignin')` para no romper Expo Go, redirigiendo cuentas nuevas o sin onboarding completado a `/onboarding/permissions` (`P-06`) antes del mapa, y manteniendo el consentimiento de Ley 172-13 (`400 CONSENT_REQUIRED`) con `idToken` solo en memoria y los textos aprobados por Diana.
- Evidencia: PR #243; `format:check`, `lint`, `typecheck`, `googleSignIn.test.tsx`, `authScreens.test.tsx`, `appPermissions.security.test.ts` y `expo-doctor` en verde.
- Decisiones: `D-85` (reemplaza `D-82`).
- Siguiente paso: revisión de Ashley y Diana; compilar APK `qa` con `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` y probar con cuenta Gmail de prueba.

## 2026-12-21 — Ashley — LLD v1.47: ruta de `/internal/jobs/run`
- Hecho: la tabla de §3.2 decía «Fuera de `/api/v1`», pero la ruta real es `/api/v1/internal/jobs/run` (`ApiConventions.RoutePrefix`), como ya decía §6. Corregida; el endpoint sigue fuera de Swagger (`IgnoreApi`). Lo detectó Rangelis con la colección de Bruno (CTZ-28).
- Evidencia: `docs/02-LLD.md` v1.47, `backend/src/Terrun.Api/Jobs/JobsController.cs`.

## 2026-12-21 — Ashley — CTZ-56 Google Sign-In: Google Cloud y QA
- Hecho: proyecto **Terrun** en Google Cloud con la cuenta `terrun@`; pantalla de consentimiento para usuarios externos, en modo de prueba, sin logotipo ni enlaces (con logotipo Google pide verificación, y los enlaces exigen un dominio autorizado: se completan cuando la política esté en `terrun-info.com`). Clientes de OAuth web y Android (`com.terrun.app` + SHA-1 del keystore «Default» de EAS). `Google__ClientIds` con los dos IDs en Render QA: `POST /auth/google` con un token falso pasó de 503 a `401 INVALID_TOKEN`. Producción sin configurar. Los JSON descargados de Google se borraron; el secreto del cliente web no se usa.
- Problema: #243 usa `expo-auth-session`, que en Android vuelve con un esquema propio (`com.terrun.app:/oauthredirect`). Google ya no lo admite (*«Custom URI schemes are no longer supported on Android»*, guía de OAuth para apps nativas). Las pruebas no lo detectan porque simulan a Google. Ashley retiró su aprobación y pidió `@react-native-google-signin/google-signin` con `webClientId` = ID web.
- Decisiones: D-85 pendiente (Rowlis, reemplaza D-82).
- Siguiente paso: Rowlis cambia la librería; Ashley define `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` en EAS, compila un APK `qa` y agrega al equipo como usuarios de prueba. Si se publica en Play (D-80), agregar un cliente Android con la SHA-1 de Play.

## 2026-12-21 — Ashley — CTZ-42 alcance `club` probado en QA
- Hecho: con dos cuentas descartables `@example.test`: club inexistente 404, `scope=club` sin `ref` 400, ranking del club con las 4 métricas 200, historial 200 y, tras borrar el club, 404. 12/12. El orden con valores lo cubren las pruebas automáticas (los rankings salieron vacíos porque las cuentas no tenían carreras).
- Siguiente paso: verlo con datos reales en P-21 (CTZ-71).

## 2026-12-21 — Ashley — Borrador de la weekly del S6
- Hecho: `docs/sprints/S6.md` con el resultado de cada historia al 21/12, el borrador del resumen para el profesor y las métricas. Demo y retrospectiva se completan en la weekly del 23.
- Evidencia: `docs/sprints/S6.md`.
- Siguiente paso: cerrar el S6 en la weekly y planificar el S7.

## 2026-12-21 — Ashley — CTZ-42 alcance `club` en `/leaderboards`
- Hecho: `scope=club` con `ref` = id del club en `/leaderboards` y `/leaderboards/history` (LLD v1.46). Ordena a los miembros `active` (no a las solicitudes `pending`) con sus propios totales y las 4 métricas; lo ve cualquier usuario con sesión, como los miembros y el territorio del club; club inexistente: 404. `LeaderboardSnapshotJob` guarda también cada club, con los miembros que tiene al guardar el periodo, y `DELETE /clubs/{id}` borra sus rankings guardados (`scope_ref` no tiene FK). Migración `AddClubLeaderboardScope`: `ALTER TYPE leaderboard_scope ADD VALUE 'club'`; su `Down` solo borra los rankings de clubes, porque PostgreSQL no puede quitar un valor de un enum (el `Down` que generaba EF fallaba).
- Evidencia: `LeaderboardTests` 18/18 (3 nuevas o ampliadas: miembros activos y pendientes, historial y borrado del club, `ref` y club inexistente); suite de la API 466/467 y del motor 134/134. La que falla es `GoogleIdTokenVerifierTests.VerifyAsync_RealConfigurationManager_RevokedKeyAfterCooldown_Returns401` (#234), que no toca este cambio: falla 5 de 5 veces en local y pasó en la CI. Es una carrera: el `RequestRefresh()` del paso 1 carga la llave rotada en la caché de `ConfigurationManager` en segundo plano, y esa caché no usa el reloj de la prueba, así que la llave revocada se sigue aceptando hasta que la caché se renueva. El código está bien; la prueba exige más de lo que el diseño garantiza. Se avisó a Rowlis.
- Siguiente paso: PR a `development`; Jorge lo usa en P-21 (CTZ-71).

## 2026-12-21 — Ashley — Dueño y renovación del dominio
- Hecho: `06-PRODUCCION.md` §6 dice ahora a quién pertenecen el dominio y el correo, como pidió Diana. `terrun-info.com` (Squarespace Domains, comprado desde Google Workspace) se renueva el 16/11/2027. El dominio, el Workspace y los Grupos están en la cuenta de función `terrun@`, a la que entran Ashley y Diana, con verificación en dos pasos y correo de recuperación. No hay cuentas personales.
- Evidencia: fecha de renovación confirmada por Ashley en la consola de administración.
- Siguiente paso: probar con Diana si se puede responder como `soporte@` y `privacidad@`, y anotarlo en §6.

## 2026-12-21 — Ashley — Cuenta de Google Play Console y revisiones de la tarde
- Hecho (Play Console): cuenta de desarrollador **personal** creada a nombre de Ashley, con la identidad y el teléfono verificados. Jorge, Rowlis y Diana están invitados como usuarios (los correos no se anotan aquí). **Todavía no se creó la app:** se espera a D-80 en la weekly del 23/12, porque el nombre del paquete del primer AAB queda fijo para siempre (el nuestro es `com.terrun.app`, en `mobile/app.json`).
- Lo que hay que saber para D-80:
  - **Prueba cerrada antes de producción:** a las cuentas personales nuevas Google les exige una prueba cerrada con **al menos 12 personas durante 14 días seguidos** antes de abrir producción (confirmarlo en la consola, porque la regla cambia). Si la prueba empieza el 23/12, producción no llega antes del 6 al 8 de enero, más la revisión de Google: justo después del congelamiento y antes de la entrega del 20/01.
  - **Alternativa:** la pista de **prueba interna** (hasta 100 personas, sin los 14 días, se instala desde Play) alcanza para la demo de la asignatura.
  - **Ficha de la tienda:** URL de la Política de Privacidad; formulario de Seguridad de los datos (ubicación, correo, foto de perfil); **URL para borrar la cuenta**, obligatoria porque la app crea cuentas (por eso D-80 implica `DELETE /me`, su botón y el enlace web); clasificación de contenido; público objetivo; declaración de anuncios (no hay); y una **cuenta de prueba para los revisores de Google**, porque la app pide iniciar sesión.
  - **Formato:** Play pide un **AAB**. Hoy los tres perfiles de `mobile/eas.json` generan APK: si D-80 es sí, hay que agregar un perfil de tienda con `app-bundle`.
- Hecho (PR): mergeados #191 (`expo-sqlite`, D-68), #244, #245, #248, #234 (#211, llaves de Google), #242 (D-82), #236 (P-34), #237 (P-09) y #249 (km con un decimal). Antes de fusionar #242, la base de #243 se cambió a `development` para que no se cerrara al borrarse la rama de #242. Aprobado #243 (Google Sign-In en P-03); espera el visto bueno de Diana a los textos de consentimiento. Revisión publicada en el borrador #247 (CTZ-33): la reanudación automática no funciona cuando el teléfono no da la velocidad (probado: tras una parada de 10 minutos reanuda recién a los ~900 m), y los tres parámetros de auto-pausa ya salen de `/settings/public`.
- Evidencia: los 4 checks en verde en cada PR antes de fusionarlo; `GoogleIdTokenVerifierTests` 15/15 en #234; app 204/204 en #242, 210/210 en #243 y 213/213 en #237.
- Incidente: #249 se fusionó antes de que Diana confirmara el alcance extra (separador de miles en desnivel, calorías y conteos, y «0.2 km» en Splits), cosa que Jorge y Rowlis habían pedido esperar. Si Diana no lo aprueba, se deshace en un PR chico. **D-83** (formato `es-DO` con un decimal en km) falta en `DECISIONES.md`: la registra Rowlis cuando Diana la confirme.
- Para activar Google Sign-In (Ashley): `Google__ClientIds` en Render debe incluir los Client IDs de Android, iOS y web, porque el token llega con el ID del cliente que lo pidió. Las `EXPO_PUBLIC_GOOGLE_*` van en EAS. El backend responde `400 CONSENT_REQUIRED` en el primer registro; la prueba de #243 dice 428, y Rowlis la corrige.
- Siguiente paso: D-80 en la weekly del 23 (prueba interna o producción). Fusionar #181 → #240 → #246, con merge commit y cambiando antes la base de #246 a `development`. Cuando entre #246, agregar `/settings/public` a la fila de P-23 en el LLD §5.2. Diana: visto bueno de #243, #206 y #241, y confirmar D-83.

## 2026-12-21 — Rowlis — Formato `es-DO` con un decimal en km (`formatMetrics.ts`)
- Hecho: actualizado `mobile/src/utils/formatMetrics.ts` para aplicar la decisión aprobada por Diana en #240: formato numérico `es-DO` (coma para miles, punto para decimales, determinista entre Hermes y Jest) con **un decimal en kilómetros** en `formatDistanceKm` y `formatSignedDistanceDeltaKm` (umbral de cero ajustado a `< 0.05 km` para evitar `+0.0 km`), además de separador de miles en elevación, calorías y deltas de conteo. Actualizadas las expectativas en `formatMetrics.test.ts`, `activityScreens.test.tsx`, `achievementsScreen.test.tsx`, `challengesScreens.test.tsx` y `myProfile.test.tsx`.
- Evidencia: `format:check`, `lint`, `typecheck` y suite completa de Jest en verde (34/34 suites, 213/213 pruebas).
- Siguiente paso: revisión de Ashley y Jorge; cuando entre, #240 (P-23) heredará automáticamente el formato de 1 decimal en km.

## 2026-12-21 — Ashley — Prueba de rankings que fallaba los lunes
- Hecho: `LeaderboardTests.Global_DistanceOfTheWeekIsTheSumOfTheRuns` creaba carreras «hace 1 y 2 horas» con el reloj real: si la CI corría justo después del lunes 00:00 de Santo Domingo, caían en la semana anterior y el ranking de la semana salía vacío (lo reportó Jorge). Ahora fija el reloj en el miércoles a mediodía, como ya hacía `SnapshotJob_SavesTheClosedWeekForTheHistory`.
- Evidencia: `LeaderboardTests` 15/15.
- Siguiente paso: PR a `development`.

## 2026-12-21 — Ashley — Revisión y fusión de PR del equipo
- Hecho: aprobados y mergeados CTZ-69 clubes (#203 y #204; la entrada de clubes del LLD pasó a v1.45 porque development ya usaba la v1.44) y la capa de barrios de la app (#235, CTZ-95 1/2). Revisión de #234 (#211): la descarga directa del JWKS con espera de 5 minutos está bien; se pidió que las llaves descargadas directamente no se acepten para siempre. #237 alineado con `development`. `/neighborhoods` sin `bbox` y `/leaderboards?scope=neighborhood` probados en QA con una cuenta descartable. Rowlis agregado al buzón `soporte@` (miembro externo).
- Evidencia: suite del backend 595/595 con #204 sobre `development`; los 4 checks en verde en #204, #235 y #237. La primera fusión de #203 la bloqueó la protección de `development` (rama atrasada) y su rama se borró antes de confirmar la fusión: se restauró desde el commit, se reabrió y quedó mergeada con #204.
- Siguiente paso: alcance `club` en `/leaderboards`; revisar #236 (P-34) y #237; weekly del 23.

## 2026-12-20 — Jorge — CTZ-44 P-13 v2 (composición del progreso)
- Hecho: sobre la fase 1 ya subida en #181, la pantalla `zone/[h3]` pasa a la composición v2. El título en `titleLg` lleva su icono y la píldora «Conquistada» a la derecha. La tarjeta de progreso tiene las 7 celdas a radio 17 y, al lado, «De ti», el número en Saira 800 a 40 pt y «de 7 celdas». Debajo quedan el mensaje, los conquistadores y el top. Las tarjetas van en `background.primary` con borde sobre la pantalla en `surface`. Mismos textos (ninguna clave de `es.json` cambia): el número sale de `zone.progress` partida en `{{visited}}` (`zoneProgressParts`). Tokens nuevos: `typography.scale.heroNumber` y `progressHero.cellRadius`. Dibujos v2 en `docs/producto/wireframes/` y los de la v1 renombrados con `-v1`.
- Evidencia: commits e38e1af (tokens), 4a73c49 (pantalla y pruebas), 92604fe (wireframes y D-69), sin push. tsc 0, eslint 0, Jest 38 suites, 263/263.
- Decisiones: D-69 anota «v2 propuesta por Jorge, pendiente de aprobación de Diana».
- Siguiente paso: Diana revisa la v2 en #181; push cuando Jorge lo pida. La bajada del mapa (56 pt) va con la fase 2 (CTZ-43).

## 2026-12-20 — Jorge — CTZ-45 P-23: cambios de la revisión de Diana y PR en borrador
- Hecho: aplicados los 5 cambios que pidió Diana: selección neutra (segmentos, chips y hexágono del 1.º en `text.primary`; cian solo en la fila propia y en «Tu puesto»), distancia y XP ocultas con barrio, degradado de 32 pt en el borde de la fila de chips cuando un chip queda cortado, texto vacío por ámbito (`ranking.empty.global` y `ranking.empty.neighborhood`) y rango «14–20 dic» sin año. Diseño de `docs/producto/wireframes/` sustituido por la versión final (.md y SVG; los PNG no llegaron). D-81 corregida para que coincida con el diseño.
- Evidencia: commits 9df8bab (código y es.json), 6503a4e (diseño), 398e780 (D-81) en `feat/CTZ-45-leaderboards`; `tsc` sin errores, `eslint --max-warnings 0` en verde y Jest 35 suites, 228/228. PR en borrador contra `development` (Closes #84).
- Decisiones: D-81 sigue como propuesta; Diana la aprobó de palabra con los 5 cambios y falta su comentario escrito.
- Siguiente paso: Diana deja su comentario escrito en el PR y confirma el texto vacío global; decidir desde dónde se entra a P-23; la pestaña Barrio funciona contra QA cuando entre el PR de Ashley que hace opcional el bbox; añadir los PNG si llegan.

## 2026-12-20 — Jorge — CTZ-45 P-23 rankings
- Hecho: pantalla P-23 (`/leaderboards`) con selectores de ámbito, barrio, métrica y periodo que cambian la lista sin recargar; con barrio solo zonas dominadas y conquistadas (distancia y XP desactivadas, vuelta a `zones_owned`); puesto con hexágono y número; barra «Tu puesto» solo si el corredor no está en la lista; estados de carga, vacío, error con reintento y `me = null`. Lista de barrios con `GET /neighborhoods` sin bbox (respuesta de Ashley), barrio inicial el primero por nombre. Distancia con `formatDistanceKm` («412.80 km») y XP con miles es-DO («12,500 XP»). Textos propuestos en `ranking.*` de `es.json`. Diseño de alta fidelidad copiado a `docs/producto/wireframes/` (sin los PNG, que no llegaron).
- Evidencia: commits 7ba703b (textos), 4154365 (API), 8376cb3 (pantalla), 9556eed (diseño) en `feat/CTZ-45-leaderboards`; `tsc` sin errores, `eslint --max-warnings 0` en verde y Jest 35 suites, 225/225 (25 de CTZ-45).
- Decisiones: D-81 registrada como propuesta, pendiente de Diana.
- Siguiente paso: Diana aprueba diseño y textos; decidir desde dónde se entra a P-23 (el LLD §5.2 y los wireframes no lo dicen); la pestaña Barrio funciona contra QA cuando entre el PR de Ashley que hace opcional el bbox; push y PR cuando Jorge lo pida.

## 2026-12-20 — Ashley — Atención de privacidad@ (D-79)
- Hecho: `06-PRODUCCION.md` §6 con quién atiende las solicitudes (Diana revisa, Ashley ejecuta, Ashley revisa si pasan 3 días hábiles), la regla del mismo correo como obligatoria y el plazo real de la política (10 días hábiles para atender, 24 h para borrar los datos). ESTADO corregido. Diana agregada como miembro externa de los Grupos `soporte@` y `privacidad@` (Workspace con una sola licencia: los miembros externos no la usan; solo los administradores pueden agregarlos).
- Evidencia: PR de esta rama.
- Decisiones: D-79 (de Diana).
- Siguiente paso: weekly del 23: decidir si se publica en Google Play (D-80 reservado) y, si es sí, `DELETE /me` con su botón y su enlace web.

## 2026-12-20 — Ashley — `bbox` opcional en `/neighborhoods` (CTZ-45)
- Hecho: a pedido de Jorge (comentario en #232), `GET /neighborhoods` sin `bbox` devuelve todos los barrios, para el selector de barrio de P-23; con `bbox` sigue igual. Antes el OpenAPI lo marcaba opcional pero la API respondía `400`. LLD v1.44 y tipos de la app regenerados.
- Evidencia: `NeighborhoodTests` 10/10 (nueva `Map_WithoutBbox_ReturnsEveryNeighborhood`).
- Siguiente paso: PR a `development`; Jorge arma el selector con `GET /neighborhoods`.

## 2026-12-20 — Jorge — CTZ-44 P-13 fase 1 (diseño aprobado, D-69)
- Hecho: aplicada la revisión de Diana del 20/12 en #181: el .md de alta fidelidad queda «aprobado» (sin la sección de pendientes, «aro de selección de alto contraste», regla del glosario) y D-69 pasa a aprobada con sus tokens. En `tokens.ts` solo se crea `radius.card` (14); el radio 26, el botón de 52, las opacidades del mapa y el borde al 100 % se crean con CTZ-43. Fase 1 de `zone/[h3]`: textos de la tabla del 10/12 en `es.json`, `ZoneProgress` grande en la cabecera (sustituye al dibujo H3), icono por estado (Ionicons; el hexágono en SVG), insignia «Conquistada» según el umbral de la API o `conqueredAt`, «conquista en proceso» (`pendingConquest`), «De ti · {x} de 7 celdas», top con la fila propia en negrita sobre fondo elevado (sin cian), contorno punteado al cargar y error en dos líneas sin celdas. Sin «Correr aquí» (CTZ-33).
- Evidencia: commits e19eb15 (.md), e2e39c7 (D-69), 21a70b8 (`radius.card`) y a0469be (pantalla y textos) en `feat/CTZ-44-zone-detail`, sin push. `tsc` 0, `eslint --max-warnings 0` 0, Jest 38 suites y 262/262 (`zoneText.test.ts` y `zoneDetailScreen.test.tsx` cubren los 6 casos de estado y sus textos). #181 sigue en borrador.
- Decisiones: D-69 aprobada por Diana (20/12). Sin decisiones nuevas.
- Siguiente paso: Jorge hace push cuando lo decida y saca #181 de borrador; Diana revisa `minePointsOnly` («Tienes {{points}} puntos.», fuera de su tabla) y «De ti» (`zone.owner.you`); Ashley añade «En la interfaz se dice "celda"» al glosario de `04-ESTANDARES-DESARROLLO.md`; Rowlis decide `auth.subtitle`.

## 2026-12-20 — Jorge — CTZ-44 P-13 en alta fidelidad
- Hecho: `git pull` sin rebase y `npm ci` en #181 y en la rama de #191, sin conflictos. Subidos a #181 el `testID` `zone-progress-cells` (8c0edf6) y los textos con «celdas» que Diana aprobó el 10/12 (64cf73d). Consulta a Ashley en #232 sobre cómo listar los 6 barrios para el selector de P-23 (CTZ-45). Diseño de P-13 en alta fidelidad copiado a `docs/producto/wireframes/` (.md con los textos aprobados, 7 estados en claro y oscuro, componentes; PNG regenerados a 2× desde los SVG); el wireframe de baja fidelidad se conserva como histórico. `zoneDrawingStyle.ts` ya dibujaba `conquered` con puntos y `owned_by_me` con doble borde y reloj desde 2f4128d (D-62); solo se corrigió su comentario. Comparadas las claves de `es.json` de #181 con la tabla de Diana: falta `pendingConquest` y difieren `remaining`, `remainingOne`, `state.conqueredNoOwner`, `state.mine`, `state.other`, `conquerors`, `conquerorsOne`, `top.title`, `top.titleNoWindow`, `top.empty` y `top.emptyNoWindow`.
- Evidencia: commits 09f53ad, f712832, 7e7a2e5 y 11cf76b en `feat/CTZ-44-zone-detail` (sin push); `jest src/map` 45/45 y la suite completa 250/250 tras el pull; #181 sigue en borrador.
- Decisiones: D-69 (P-13 en alta fidelidad), propuesta y pendiente de aprobación de Diana.
- Siguiente paso: Jorge decide las claves de `es.json` (commit propio); Diana aprueba o corrige D-69 y los 5 puntos pendientes del .md; Ashley responde en #232 sobre los barrios.

## 2026-12-20 — Rowlis — CTZ-56 (2/2) Google Sign-In y consentimientos en P-03
- Hecho: cliente `loginWithGoogle` / `useGoogleLoginMutation` (`POST /api/v1/auth/google`), módulo `mobile/src/auth/googleSignIn.ts` + `GoogleSignInSection.tsx` y botón «Continuar con Google» en `P-03` (`mobile/app/(auth)/login.tsx`, visible solo cuando los Client IDs públicos están configurados por variable de entorno). Ante el primer registro (`400 CONSENT_REQUIRED`), mantiene el `idToken` únicamente en memoria y muestra las dos casillas separadas de Ley 172-13 (`LegalConsentCheckbox`) antes de completar el alta. Cero `fontWeight` (`D-67`) y mensajes de error saneados.
- Evidencia: `googleSignIn.test.tsx` y `authScreens.test.tsx` en verde, `format:check`, `typecheck` y `lint` sin errores (`Closes #66`).
- Decisiones: aplica D-82 (PR 1/2 #242).
- Siguiente paso: revisión de Ashley y Diana (textos); configurar `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` en EAS y `Google__ClientIds` en Render cuando se active Google Sign-In.

## 2026-12-20 — Rowlis — CTZ-56 (1/2) Dependencias de Google Sign-In en la app
- Hecho: instaladas con `npx expo install` las versiones de SDK 54 `expo-auth-session ~7.0.11`, `expo-web-browser ~15.0.11` (plugin en `mobile/app.json` sin permisos sensibles) y `expo-crypto ~15.0.9` en un PR de archivos compartidos aparte; registrada decisión propuesta `D-82` en `docs/DECISIONES.md`.
- Evidencia: `expo-doctor`, `format:check`, `typecheck`, `lint` y `appPermissions.security.test.ts` en verde (`Refs #66`).
- Decisiones: D-82 (propuesta; pendiente de revisión de Ashley).
- Siguiente paso: PR 2/2 apilado con `loginWithGoogle` y el flujo de Google Sign-In + consentimientos (`428 CONSENT_REQUIRED`) en `P-03`.

## 2026-12-19 — Rowlis — CTZ-69 Ajustes de revisión en clubes (rotación de invite_code y LLD v1.45)
- Hecho: resueltos en `feat/CTZ-69-clubs-endpoints` (#204, sobre la migración `AddClubsTables` ya regenerada por Ashley en #203) los puntos de la revisión: (1) `RemoveMemberAsync` rota `club.invite_code` para que un miembro expulsado no pueda volver a entrar con el código que había visto; (2) `SearchAsync` escapa `\`, `%` y `_` en `ILike`; (3) `UpdateMemberAsync` rechaza asignar rol `admin` a una solicitud `pending` (`400 VALIDATION_ERROR` en `errors.role`); (4) `docs/02-LLD.md` actualizado a `v1.45` (`club.invite_code` en §2.3, `POST /clubs/join` en §3.2 con 121 operaciones, trazabilidad en §9 y nota en `zone_ownership.owner_club_id` diferido a `CTZ-100` en P2).
- Evidencia: PR #204; `dotnet build -c Release` sin advertencias y `ClubsTests` en verde con nuevas pruebas de expulsión + intento de reingreso con código viejo (`404`), unión con código nuevo, bloqueo de `admin` en miembro `pending` y escape de comodines `%`/`_` en búsqueda.
- Siguiente paso: revisión final de Ashley y fusión conjunta de #203 y #204 a `development` para habilitar `scope=club` en `/leaderboards` y desbloquear `CTZ-71` (Jorge).

## 2026-12-19 — Rowlis — CTZ-95 (2/2) Pantalla P-34 de detalle de barrio y corona
- Hecho: pantalla `P-34` (`mobile/app/neighborhood/[id].tsx` + `mobile/src/neighborhoods/*`, sobre el PR 1/2 #235) con silueta SVG del `MultiPolygon` del barrio (`react-native-svg`), tarjeta de corona activa o vacante (usando `minZonesForRuler` de la API sin fijar el 3 en el código), posición propia del corredor, tabla de dominio con marcas textuales `(tú)` y `♛ CORONA` (sin depender solo del color, D-52) y acceso rápido a otros barrios donde el corredor domina zonas (`/me/neighborhoods`). Cero usos de `fontWeight` (compatible con Saira D-67) y textos en `es.json` siguiendo la voz sobria y sin género del Manual de Identidad.
- Evidencia: `neighborhoodDetailScreen.test.tsx` en verde con router real, `typecheck`, `lint` y `format:check` sin errores (`Refs #83`).
- Siguiente paso: revisión de Ashley, Jorge y Diana (textos); Jorge conecta la capa de barrios en `P-07` hacia `/neighborhood/{id}`.

## 2026-12-19 — Rowlis — CTZ-95 (1/2) Consultas y caché de barrios en la app
- Hecho: módulo compartido `mobile/src/api/neighborhoods.ts` (reexportado en `src/api/index.ts`) con consultas tipadas desde OpenAPI para `GET /api/v1/neighborhoods?bbox=`, `GET /api/v1/neighborhoods/{id}` y `GET /api/v1/me/neighborhoods`, validación previa de UUID y `bbox`, bloqueo sin sesión y aislamiento de caché por `userId` bajo `['me', 'neighborhoods', ...]`. Sirve tanto a la pantalla `P-34` (Rowlis) como a la capa del mapa `P-07` (Jorge).
- Evidencia: `neighborhoods.test.tsx` en verde, `typecheck`, `lint` y `format:check` sin errores (`Refs #83`).
- Siguiente paso: PR 2/2 con la pantalla `P-34` (`mobile/app/neighborhood/[id].tsx`).

## 2026-12-19 — Rowlis — CTZ-52 Refrescar llaves JWKS de Google ante un kid nuevo (#211)
- Hecho: `GoogleIdTokenVerifier.VerifyAsync` detecta cuando un `idToken` firmado con `RS256` trae un `kid` ausente en las llaves cacheadas de Google y descarga directamente el JWKS con `IConfigurationRetriever.GetConfigurationAsync` en el reintento (sin mezclar llaves previas en la primera validación, para que una llave retirada por Google deje de aceptarse), limitado a una descarga cada 5 minutos con `SemaphoreSlim` y `TimeProvider`, y luego llama a `_configurationManager.RequestRefresh()` para sincronizar la caché. Nunca refresca ante tokens `HS256`, sin `kid` o con `kid` ya conocido.
- Evidencia: `GoogleIdTokenVerifierTests` 15/15 en verde con el `ConfigurationManager<OpenIdConnectConfiguration>` real de IdentityModel 8.19.2 y un `IConfigurationRetriever` falso (incluyendo rotación inmediata, throttling de 5 min, bloqueo de `HS256` y rechazo `401` tras retirar una llave del JWKS); cierra #211.
- Siguiente paso: revisión de Ashley para dejar el backend listo antes de configurar `Google__ClientIds` en producción y avanzar con `CTZ-56` (Google Sign-In en `P-03`).

## 2026-12-19 — Rowlis — CTZ-34 P-09: título según el estado y límite al sondeo
- Hecho: el título de `P-09` cambia según el estado (procesada «Actividad completada», en cola o procesando «Actividad registrada», en revisión «Actividad en revisión», rechazada «Actividad rechazada», fallida «No pudimos procesar tu actividad», decisión de Diana en #210); la tarjeta de territorio solo se muestra si la actividad está `processed`; el sondeo se corta a los 2 min (`ACTIVITY_SUMMARY_POLL_LIMIT_MS`) con el aviso «Sigue en cola; la verás en tu historial cuando esté lista» (sugerencias de Ashley en #210); el motivo del antitrampas ya no dice «a pie».
- Evidencia: `activitySummaryScreen.test.tsx` 9/9, suite completa de la app, `typecheck`, `lint` y `format:check` sin errores (`Refs #43`).
- Siguiente paso: el PR 2/2 de CTZ-34 (cola de subida con reintentos) sigue esperando el almacenamiento del tracker de Jorge (#191).

## 2026-12-19 — Ashley — Fusión de los PR del 19/12
- Hecho: mergeados a `development` en orden #226 (cierre S5 y plan S6), #227 (Dependabot de la app), #228 (humo de QA del S6), #229 (#217), #230 (parámetros), #231 (retos y logros) y #232 (CTZ-42); #217 y #82 cerrados. Comentario a Rowlis en #204 (rebase y regenerar la migración de clubes). `ESTADO.md` al día.
- Evidencia: los 7 PR con `autoria`, `integridad`, `backend` y `mobile` en verde antes de fusionar.
- Siguiente paso: tras el despliegue de QA, `scripts/admin/import-neighborhoods.sh` con el GeoJSON de CTZ-94 (6 `unchanged`) y `scripts/qa/smoke-s6.sh`; avisar a Jorge (CTZ-45), Rowlis (CTZ-42 y clubes) y Diana (`challenges.sh` para CTZ-73).

## 2026-12-19 — Ashley — CTZ-42 rankings
- Hecho: módulo `Leaderboards` con `GET /leaderboards` (zonas dominadas, zonas conquistadas, distancia y XP; semana, mes o todo; global o por barrio; mi puesto aunque quede fuera del top), `GET /leaderboards/history`, tabla `leaderboard_snapshot` (migración `AddLeaderboardSnapshots`) y `LeaderboardSnapshotJob` diario; la purga de una cuenta borra sus filas. Ashley tomó CTZ-42 de Rowlis (D-78). Revisión de los PR de clubes #203 y #204: sin cambios desde el 18/12 y con conflictos con `development` (snapshot del modelo, `MigrationTests`, ESTADO, bitácora y tipos de la app; su migración es anterior a la de barrios y hay que regenerarla).
- Evidencia: `LeaderboardTests` 15/15 (tabla de barrio con top y puesto propio, empate y corredor suspendido, distancia de la semana igual a la suma de las carreras, snapshot de una semana cerrada sin duplicar al repetir el trabajo, 10 consultas inválidas, semana abierta, barrio inexistente y sin sesión). `GamificationTests.Run_FirstConquest_…` ahora recorre las páginas del muro: solo leía la primera y las carreras de otra prueba en una semana posterior empujaban sus medallas fuera (también explica su fallo intermitente del 15/12 en la CI). Suite completa 587/587 dos veces seguidas; en corridas anteriores fallaron una vez, cada una por separado, `ActivityUploadTests.Upload_OverlappingActivitiesAtTheSameTime_…` y `PasswordResetTests.ResetPassword_ConcurrentReplayOfSameCode_…` (pruebas de concurrencia que pasan 6 de 6 aisladas).
- Decisiones: D-78.
- Siguiente paso: PR a `development` (cierra #82); avisar a Jorge (CTZ-45 desbloqueada) y a Rowlis (cambio de dueño de CTZ-42 y conflictos de sus PR de clubes); el alcance `club` cuando entre CTZ-69.

## 2026-12-19 — Ashley — Retos y logros desde la administración
- Hecho: CRUD de `/admin/challenges` (retos globales) y `/admin/achievements` con las reglas de D-77 (un reto empezado conserva métrica, meta e inicio; con participantes o ganado, se desactiva en vez de borrarse; código de logro fijo), auditoría y `scripts/admin/challenges.sh` para que Diana cree el reto de la demo (CTZ-73) en producción; LLD v1.42.
- Evidencia: `AdminCatalogTests` 16/16 (reto creado visible y con inscripción, edición antes y después de empezar, borrado frente a cancelación, 5 cuerpos inválidos, logro en el catálogo con código único y fijo, borrado frente a desactivación de un logro ganado, 5 cuerpos inválidos, 403 y 401); `shellcheck` sin avisos.
- Decisiones: D-77.
- Siguiente paso: revisar los PR de clubes de Rowlis (#203 y #204) y CTZ-42.

## 2026-12-19 — Ashley — Parámetros del juego desde la administración
- Hecho: revisión del backend contra el LLD (P0 y P1); faltaban `/admin/settings`, `/admin/challenges` y `/admin/achievements`, CTZ-42 rankings y CTZ-69 clubes (PR #203 y #204 de Rowlis), y `GET /users/{id}` figuraba en P0 cuando su pantalla y su historia son P2 (corregido). Hechos `GET /admin/settings` y `PUT /admin/settings/{key}` con validación de forma, auditoría `setting_changed` y `scripts/admin/settings.sh`; `06-PRODUCCION.md` §8, LLD v1.41 y D-76.
- Evidencia: `AdminSettingsTests` 13/13 (lista, cambio leído al momento y auditado, decimales y objetos, 8 valores inválidos que no tocan el guardado, 404, 403 y 401); `shellcheck` sin avisos.
- Decisiones: D-76.
- Siguiente paso: `/admin/challenges` y `/admin/achievements` (para CTZ-73 de Diana), revisar los PR de clubes y CTZ-42.

## 2026-12-19 — Ashley — #217 importar barrios
- Hecho: `POST /admin/neighborhoods/import` (solo `admin`). Recibe el GeoJSON de CTZ-93; identifica cada barrio por país y slug (el UUID v5 de D-72, así que reimportar el archivo de CTZ-94 no cambia nada); crea o actualiza sin borrar los que faltan; rechaza límites superpuestos; reasigna las zonas (barrio, ciudad y país) y recalcula las coronas afectadas en una transacción, con auditoría `neighborhoods_imported`. Script `scripts/admin/import-neighborhoods.sh`, `06-PRODUCCION.md` §7, LLD v1.40, D-75 y tipos de la app regenerados.
- Evidencia: `NeighborhoodImportTests` 13/13 (archivo de CTZ-94 sin cambios, barrio nuevo sobre zonas existentes que da la corona, límite achicado que saca zonas y quita la corona, superposición rechazada sin guardar nada, 8 archivos mal formados, 403 y 401); suite completa 543/543; `dotnet format`, `format:check` y `typecheck` de la app en verde; `shellcheck` del script sin avisos.
- Decisiones: D-75.
- Siguiente paso: PR a `development` (cierra #217); después del despliegue, importar el archivo de CTZ-94 en QA, que debe responder los 6 barrios en `unchanged`.

## 2026-12-19 — Ashley — Prueba de humo del backend del S6 para QA
- Hecho: `scripts/qa/smoke-s6.sh` registra un corredor descartable en QA y comprueba CTZ-94 (6 barrios del Distrito Nacional con su geometría, detalle, 404, bbox mal formado, 401 y `/me/neighborhoods` vacío), #219 y CTZ-77a (un corredor recibe 403 y sin sesión 401). Es un apoyo para CTZ-28: no reemplaza la verificación de Rangelis ni el camino con cuenta admin (`scripts/admin/delete-account.sh` y `scripts/moderation/reviews.sh`).
- Evidencia: corrida contra QA el 19/12 con 13/13 en verde; contra una API apagada reporta las 13 fallas y sale con código 1; `shellcheck` sin avisos. Quedaron 4 cuentas `qa-smoke-…@example.test` en QA, de las corridas de prueba.
- Siguiente paso: Rangelis lo corre, registra el resultado en el informe del sprint y sigue con los casos de pantalla.

## 2026-12-19 — Ashley — Alertas de Dependabot de la app
- Hecho: revisadas las 31 alertas abiertas, todas de dependencias transitivas de `mobile/package-lock.json`. `minimatch` sube de 11.0.9 a 11.0.19 (dentro de `^11`, solo lint). Las otras 30 no se pueden cerrar dentro del SDK 54 de Expo (ya en su última versión, 54.0.38): `tar`, `image-size` y `glob` solo se usan al compilar o probar; `css-what` y `decode-uri-component` van en la app pero sus versiones corregidas son solo ESM y rompen a `react-native-svg` y `expo-router`. Se aceptan hasta subir de SDK después de la entrega (D-74).
- Evidencia: en `mobile/`, `lint`, `typecheck`, `format:check` y 200/200 pruebas en verde con el lockfile nuevo.
- Decisiones: D-74.
- Siguiente paso: PR a `development` (archivo compartido: se avisa en el grupo); descartar en GitHub las 30 alertas con el motivo de D-74 cuando Ashley lo apruebe.

## 2026-12-19 — Ashley — Cierre del S5 y planificación del S6
- Hecho: S5 cerrado por fecha (3 de 9; el 18/12 no hubo weekly con demo) con lo que entró el último día, la demo posible en QA y los puntos para la retrospectiva del 23 en `docs/sprints/S5.md`. Nuevo `docs/sprints/S6.md`: primero el P0 que arrastra (CTZ-33, CTZ-34 2/2, CTZ-46, CTZ-21, CTZ-43, CTZ-44, CTZ-54, CTZ-63, CTZ-58, CTZ-59, CTZ-28 y CTZ-12) y después lo del S6 (CTZ-42, CTZ-95, CTZ-45; CTZ-94, CTZ-70, CTZ-72 y CTZ-77a ya mergeadas). Clubes, push, voz y muro quedan fuera del compromiso salvo que cierre el P0. `ESTADO.md` pasa al S6.
- Evidencia: PR de esta rama.
- Decisiones: ninguna; el compromiso del S6 es una propuesta a confirmar en la weekly del 23.
- Siguiente paso: weekly del miércoles 23 (revisión de S5 y S6, demo y retrospectiva); que alguien del equipo instale el APK `qa`.

## 2026-12-18 — Ashley — Buzones de privacidad y soporte
- Hecho: `privacidad@terrun-info.com` y `soporte@terrun-info.com` creados como Grupos de Google en el Workspace del dominio (el MX es `smtp.google.com` según los DNS de Squarespace, de Google y de Cloudflare; el valor raro que da el DNS de la Mac del banco no es el real). Ambos aceptan correo externo, solo los miembros ven las conversaciones y solo se entra por invitación. Procedimiento en `06-PRODUCCION.md` §6.
- Evidencia: configuración en admin.google.com (capturas de Ashley); correos de prueba enviados desde una cuenta de Gmail externa a los dos buzones llegaron sin rebotar.
- Siguiente paso: Diana decide quién responde los pedidos de privacidad (#219); sumar al equipo a `soporte@`.

## 2026-12-18 — Ashley — #219 probado en QA
- Hecho: con dos cuentas descartables (una con rol `admin` puesto en la base de QA), `scripts/admin/delete-account.sh` borró la otra: `202` con `requestedAt` y `purgeBy`, y al instante token viejo, renovación e inicio de sesión en `401` y dispositivos push borrados. El workflow `Jobs` (corrida manual) purgó la cuenta: correo anonimizado, sin contraseña ni perfil, 2 consentimientos conservados y auditoría `account_deletion_requested` y `account_purged`; `job_run.account_deletion` sin error. La cuenta admin descartable se borró con el mismo script.
- Evidencia: PR #223 (4 checks en verde, un primer fallo de precisión de `requestedAt` corregido en la misma rama); corrida 50424260108 de `Jobs`.
- Hecho (después): cuenta `admin` de producción creada (`@terrunadmin`, id `01a28be5-562c-7961-a029-f8cba570a9fc`): registrada por Ashley contra la API de producción y con el rol puesto en el SQL Editor de Neon (`terrun-prod`). El correo y la contraseña los guarda Ashley, no van al repositorio.
- Siguiente paso: liberar `development` a `main` para que el endpoint llegue a producción; Diana nombra quién atiende el buzón.

## 2026-12-18 — Ashley — #219 Borrado de cuenta a pedido
- Hecho: `POST /admin/account-deletions` (solo `admin`, `202 { userId, requestedAt, purgeBy }`) bloquea la cuenta al momento (estado `deleted`, sesiones y dispositivos push borrados, tokens viejos rechazados). `AccountDeletionJob` (cada hora) borra la foto del bucket y los datos de la cuenta, libera sus zonas sin evento de robo para que las gane el siguiente corredor, recalcula las coronas y anonimiza la fila (hash de `id:email` + `@deleted.invalid`). Se conservan los consentimientos y la auditoría (`account_deletion_requested`, `account_purged`). Script `scripts/admin/delete-account.sh` y procedimiento en `06-PRODUCCION.md` §6.
- Evidencia: `AccountDeletionTests` 9/9 (403 a corredor y moderador, 401, 404, 400, bloqueo inmediato, traspaso de zonas y corona sin robo, datos borrados y cuenta anonimizada, foto borrada del bucket y correo libre para registrarse otra vez, cuentas activas intactas).
- Decisiones: D-73 (LLD v1.39, 120 operaciones).
- Siguiente paso: PR a `development`; probar el script en QA con una cuenta descartable; crear la cuenta `admin` de producción; Diana nombra quién atiende el buzón.

## 2026-12-18 — Ashley — Revisión de incongruencias del repositorio
- Hecho: LLD v1.38 alineado con el HLD v2.0 y el backlog: `/leaderboards` y P-23 a P1 (RF-27), recuperar contraseña y P-05 a P1 (RF-03), a P2 los 40 endpoints y 8 pantallas que el backlog tiene en P2 (CTZ-75, CTZ-76, CTZ-77, CTZ-79 y D-46), responsables de P-06 y P-09 (Rowlis), P-20 a P-23 (Jorge) y total de 43 tablas. Guía (sprints de sábado a viernes, 43 tablas), README (CTZ-01 a CTZ-106), ESTADO (CTZ-94 mergeada y probada en QA, D-68 y D-69 pendientes de sus PR) y `CUMPLIMIENTO.md` (CTZ-27 hecha).
- Hecho: issues #219 (borrar una cuenta en 24 h como promete la política, sin procedimiento en producción), #220 (RNF-01: la distancia oficial caminando salió inflada; medir contra rutas conocidas) y #221 (el backend social de P2 no tiene historia).
- Evidencia: cruce de issues contra PR fusionados (los abiertos con código fusionado son historias a medias), de backlog contra issues (responsables y prioridades coinciden) y de pantallas y endpoints del LLD contra HLD y backlog. Las etiquetas `sprint:S1` de CTZ-09 a CTZ-12 se dejan: así se planificó en S1 (`sprints/S0.md`).
- Decisiones: ninguna nueva; #219 y #221 quedan para Diana.
- Siguiente paso: en la weekly, Diana decide #219 y agrega la historia de #221; Jaime prepara las rutas medidas de #220.

## 2026-12-18 — Ashley — CTZ-94 Barrios en el backend: rey o reina, endpoints y muro (D-72)
- Hecho: tablas `neighborhood` y `neighborhood_ruler`, `zone.neighborhood_id` y, en `zone_event`, `neighborhood_id` con `zone_h3` opcional (CHECK que separa eventos de zona y de barrio). La migración `AddNeighborhoodsAndRulers` carga los 6 barrios del GeoJSON de CTZ-93 (ids fijos UUID v5), crea su fila de corona y asigna las zonas existentes. Una zona nueva toma barrio, ciudad y país del barrio que contiene su centro.
- Hecho: `NeighborhoodRulerLedger` recalcula la corona en la misma transacción que cambia el dueño de una zona (procesar, borrar y trabajo nocturno) con el juez del dominio: empate conserva (MT-20), por debajo de 3 zonas nadie la lleva (MT-19); `NightlyOwnershipJob` recalcula además todos los barrios. Eventos `ruler_gained`/`ruler_lost`, notificaciones `neighborhood_ruler_gained`/`_lost`, `ruler_gained` en el muro, `neighborhood` en `/zones/{h3}`, y `/zones/{h3}/events` sin coronas.
- Hecho: endpoints `GET /neighborhoods?bbox=`, `GET /neighborhoods/{id}` (rey o reina, top 10, mis zonas y posición) y `GET /me/neighborhoods`; tipos de la app regenerados; LLD v1.37.
- Evidencia: 10 pruebas nuevas en `NeighborhoodTests` (MT-19, MT-20, carga de los 6 barrios válidos y sin superposición, asignación de zonas, endpoints, 404, bbox inválido, muro y trabajo nocturno); casos a mano en `docs/qa/04-CASOS/MT-19.md` y `MT-20.md`. Suite completa: 521/521 en verde, `dotnet format` sin cambios y build Release sin advertencias; `typecheck` y `format:check` de la app en verde.
- Decisiones: D-72.
- Siguiente paso: PR a `development`; Rowlis arranca CTZ-42 (rankings por barrio) y Jorge/Rowlis CTZ-95 (capa y P-34). `POST /admin/neighborhoods/import` en #217.

## 2026-12-18 — Ashley — CTZ-63 Primer APK `qa`
- Hecho: build Android `qa` en EAS (build 2, `versionCode` 2, API de QA) desde la rama de PR #216, que es `development` al día más los perfiles.
- Evidencia: build `9601e0c2-1708-4aa7-bc2e-3e867b736c5e` de la organización `terrun` en expo.dev, estado FINISHED. El enlace de instalación se comparte solo en el grupo del equipo.
- Siguiente paso: que Rangelis lo instale y empiece a verificar lo mergeado (CTZ-28); falta instalarlo en los teléfonos de prueba para cerrar el criterio de CTZ-63.

## 2026-12-18 — Ashley — CTZ-63 Perfiles EAS `qa` y `prod` (D-71)
- Hecho: `mobile/eas.json` suma los perfiles `qa` y `prod` (APK de Android de distribución interna, `EXPO_PUBLIC_API_URL` de cada ambiente, `autoIncrement` con `appVersionSource: remote`); `preview` se queda para la prueba del GPS (D-53). Procedimiento para compilar e instalar en `docs/06-PRODUCCION.md` §5; de paso, la nota de la primera liberación pasa de «pendiente» a hecha (14/12).
- Evidencia: `eas config --profile qa|prod --platform android` válido con la cuenta de la organización `terrun` (paquete `com.terrun.app`, projectId `9ca8c8c5…`, API de QA y de producción respectivamente); `npm run format:check` en verde.
- Decisiones: D-71 (mismo paquete para `qa` y `prod`, sin variante `.qa`).
- Siguiente paso: compilar el primer APK `qa` desde `development` y que Rangelis lo instale para empezar a verificar lo mergeado; el `prod` sale tras la próxima liberación a `main`.

## 2026-12-18 — Ashley — Weekly del S5: ESTADO al día y archivos de sprint S3, S4 y S5
- Hecho: reescribí `docs/ESTADO.md` con el estado real al 18/12: historias de Rowlis mergeadas en S3 a S5 (CTZ-22, 23, 23b, 24, 35, 36, 57, 72) pasan de «en revisión» a «mergeadas esperando QA»; CTZ-20 ✅; CTZ-93 ✅ y CTZ-94 desbloqueada; CTZ-53 con la liberación del 14/12; CTZ-20b cerrada «No aplica» (D-63); bloqueos rehechos (tracker, mapa, instalador, verificación de QA y #211); avance del S5 y propuesta del S6.
- Hecho: completé `docs/sprints/S3.md` (resultados y métricas) y creé `S4.md` (hito P0 no cumplido, plan B D-60) y `S5.md` (compromiso, resumen para el profesor y métricas). S3 y S4 se completaron a posteriori con lo que consta en GitHub.
- Evidencia: PR mergeados del 28/11 al 18/12 (#146 a #214) e issues cerrados en GitHub; 31 alertas de Dependabot abiertas en `mobile/package-lock.json` (24 altas).
- Decisiones: ninguna nueva. El plan del S6 queda como propuesta hasta la weekly.
- Siguiente paso: en la weekly, completar la demo del S5 y planificar el S6 (primero el P0: CTZ-33, CTZ-34 2/2, CTZ-46, mapa y CTZ-63). Ashley: perfiles EAS de CTZ-63 y CTZ-94.

## 2026-12-17 — Ashley — Revisión y merge de CTZ-78, CTZ-15 (D-65), CTZ-34 (P-09) y CTZ-52; cambios pedidos en CTZ-69
- Hecho (#199 y #200, CTZ-78): aprobé `PUT /me/preferences` con las 10 propiedades `required` (un cuerpo incompleto responde `400 VALIDATION_ERROR` sin tocar los valores guardados) y la pantalla P-30. #200 estaba apilado sobre #199: cambié su base a `development` antes de borrar la rama de #199, actualicé la rama y lo volví a aprobar (la actualización descartó la aprobación).
- Hecho (#209, CTZ-15, D-65): aprobé que restablecer la contraseña verifique el correo dentro de la misma transacción y bloqueo de `ResetAsync`, venza los códigos `email_verification` pendientes y registre `email_verified` una sola vez. Nit: `VerifyAsync` no toma el mismo bloqueo (posible `email_verified` duplicado en `audit_log` si coinciden).
- Hecho (#210, CTZ-34 1/2): aprobé P-09. Probado local con `development` al día: lint, formato, typecheck y 200/200 pruebas. Sugerencias para el PR 2/2: limitar el sondeo (si el procesamiento al subir falla, la actividad espera al `jobs.yml` de cada hora) y ocultar la tarjeta de territorio cuando la actividad no está `processed`.
- Hecho (#205, CTZ-52): aprobé `POST /auth/google` (solo RS256, `iss`, `aud` contra `Google__ClientIds`, vigencia, `email_verified`, 503 si falta configuración, vinculación solo con correo verificado). Abrí #211 (Rowlis): las llaves de Google van fijas en `IssuerSigningKeys` y no se refrescan cuando Google las cambia; hay que resolverlo antes de configurar `Google__ClientIds` en producción.
- Hecho (#185, CTZ-65): re-aprobado; la aprobación del 15/12 se descartó con un merge de `development`. Espera a #181, que trae `/zone/[h3]`.
- Hecho (#204, CTZ-69): cambios pedidos. Un miembro expulsado vuelve a entrar con el código de invitación por `POST /clubs/join` (también en clubes `approval_required`); el LLD no tiene `club.invite_code` ni `POST /clubs/join`, y dice que `zone_ownership.owner_club_id` llega con CTZ-69. #203 (modelo) se fusiona junto con #204.
- Hecho: resolví los conflictos con `development` de #209, #210 y #205 (solo en `BITACORA.md` y `ESTADO.md`, conservando ambos lados).
- Evidencia: merges #199 (`a09feaa`), #200 (`df7e91f`), #209 (`e7bfd4b`), #210 (`579479d`) y #205 (`0ab7319`, cierra #61), todos con CI en verde sobre el último commit; issue #211.
- Decisiones: ninguna nueva.
- Siguiente paso: Rowlis corrige #204 (y #203 entra con él), atiende #206 y #211; Jorge resuelve los conflictos de #181 y #191; después entra #185.

## 2026-12-16 — Rowlis — CTZ-34 Pantalla P-09 resumen post-carrera con sondeo (1/2, RF-18)
- Hecho: implementada la primera mitad de `CTZ-34` (reparto del P0 aprobado el 16/12): pantalla `P-09` en `mobile/app/activity/[id]/summary.tsx` sin dependencias nuevas y sin `fontWeight` (D-67 Saira). Sondea `GET /api/v1/activities/{id}` cada `5 s` mientras el estado es `pending` o `processing` y, al terminar, invalida `['me']` y muestra las métricas oficiales, el progreso de experiencia y nivel reutilizando `XpProgressBar` (`GET /me/xp` + insignia `+xpEarned XP`), la tabla de parciales (`SplitsTable`), el resumen de ruta y el hueco `activity-summary-new-zones-slot` con el conteo de `newZones` y zonas recorridas listo para que Jorge conecte el dibujo de zonas nuevas de `CTZ-44`. Valida estrictamente UUID en `[id]`, exige sesión y propiedad (`isOwner === true`), y traduce estados `in_review` / `rejected` / `failed` a español sin exponer códigos internos.
- Evidencia: PR 1/2 de `CTZ-34` (`Refs #43`); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde incluyendo `activitySummaryScreen.test.tsx` con router real (`renderRouter`: redirección sin sesión/expirada con cero llamadas, rechazo de IDs malformados / *path traversal* sin red, bloqueo si `isOwner === false`, sondeo `pending → processing → processed` que se detiene al completar y aviso en español para `in_review`).
- Siguiente paso: revisión de Ashley y Jorge sobre `P-09`; Jorge enchufa las zonas nuevas de `CTZ-44` en `activity-summary-new-zones-slot`, y Rowlis construye el PR 2/2 (cola de subida offline con reintentos exponenciales `RF-16`) en cuanto entre el almacenamiento `SQLite` del tracker (`CTZ-33` / #191, D-68).

## 2026-12-16 — Rowlis — CTZ-15 Restablecer la contraseña verifica el correo (D-65)
- Hecho: aplicada la decisión `D-65` (#195) en `PasswordResetService.ResetAsync`: si la cuenta tenía `IsEmailVerified == false`, al restablecer la contraseña con un código válido enviado a ese buzón queda marcada con `IsEmailVerified = true`, vence cualquier código `email_verification` pendiente de uso y registra `email_verified` en `audit_log` en la misma transacción. Si el correo ya estaba verificado o si el código de restablecimiento falla, no altera ni duplica `email_verified`.
- Evidencia: PR de `D-65` (Refs #22); compilación `Release` sin advertencias y prueba `ResetPassword_UnverifiedEmail_MarksEmailVerifiedOnlyWhenResetSucceeds` en `PasswordResetTests.cs`.
- Decisiones: aplica `D-65` (registrada en `docs/DECISIONES.md` por Diana en #195).
- Siguiente paso: revisión de Ashley sobre este PR.

## 2026-12-16 — Rowlis — CTZ-78 Endpoint PUT /me/preferences y pantalla P-30 Preferencias
- Hecho: completada la parte de Rowlis en `CTZ-78` dividida en 2 PRs pequeños: (1/2, PR #199) endpoint `PUT /api/v1/me/preferences` en `MeController`/`ProfileService`/`ProfileValidators` con `UpdatePreferencesRequest` usando propiedades `required` (rechaza cuerpos incompletos con `400 VALIDATION_ERROR`), validación de enums y rango/precisión `0.25–50 km` (2 decimales, acorde con `numeric(4,2)`), pruebas de persistencia/seguridad en `MeTests.cs` y tipos OpenAPI regenerados en `mobile/src/api/schema.d.ts`; (2/2, PR #200) `updateMyPreferences`/`useUpdatePreferencesMutation` en `mobile/src/api/profile.ts` y pantalla `P-30` (`mobile/app/settings/preferences.tsx`) exponiendo solo «Métrico (km)» y los avisos activos del MVP (robo de zona y retos) mientras oculta «Imperial (mi)» y los avisos P2 (kudos, comentarios y nuevos seguidores) según decisión de Diana en #200, sin usos de `fontWeight` (D-67).
- Evidencia: PR #199 y PR #200 (`Refs #75`, la síntesis de voz en segundo plano `RF-15` queda para Jorge sobre `CTZ-33`); `dotnet build --configuration Release` sin advertencias, `OpenApiTests`/`OpenApiErrorResponsesTests` (26/26), `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde con `preferencesScreen.test.tsx` (router real, redirección sin sesión/expirada con cero llamadas, ocultamiento de Imperial y avisos P2 preservando sus valores al enviar `PUT`, saneamiento de errores y purga al cerrar sesión).
- Siguiente paso: revisión final de Ashley sobre #199 y #200; Jorge lee `me.preferences` en el tracker (`CTZ-33`) para conectar los avisos de voz `RF-15`.

## 2026-12-16 — Rowlis — CTZ-46 Pantalla P-06 permisos y onboarding (RF-06)
- Hecho: implementada la pantalla `P-06` (`mobile/app/onboarding/permissions.tsx` y `mobile/app/onboarding/_layout.tsx`, descubierta automáticamente por `expo-router`) junto con el módulo `mobile/src/onboarding/locationPermissions.ts`, sin dependencias nuevas (reutilizando `expo-location`, `expo-linking` y `expo-secure-store`) y sin `fontWeight` (D-67 Saira). Muestra el aviso destacado previo en español aprobado por Diana (`docs/producto/legal/README.md` §3.2) con los ajustes editoriales de voz e inclusión de la revisión; solicita únicamente permiso de ubicación en primer plano (`requestForegroundPermissionsAsync`) conforme a `D-53` y `D-61` (`isAndroidBackgroundLocationEnabled: false`, servicio en primer plano con notificación fija y sin `ACCESS_BACKGROUND_LOCATION`), considerando `granted` cuando hay permiso en primer plano + GPS encendido. Re-comprueba al volver de Ajustes (`AppState`), omite tarjetas sin funcionalidad (las notificaciones entran con `CTZ-55`) y nunca bloquea ni rompe la app si el corredor rechaza el permiso, tiene el GPS apagado o falla el módulo nativo. Enlazada al terminar de verificar correo en `P-04` (primera vez) y desde `P-15` («Permisos de ubicación»).
- Evidencia: PR #206 (cierra issue #53); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde, incluyendo `locationPermissions.test.ts` y `permissionsScreen.test.tsx` con router real (`renderRouter`: redirección sin sesión con cero llamadas a `expo-location`, texto literal aprobado antes del diálogo nativo, llegada a `granted` incluso cuando `getBackgroundPermissionsAsync` lanza `NoPermissionInManifestException` como en Android real, denegación con apertura de ajustes y continuación segura, GPS apagado, fallo nativo, sanitización de parámetro `from` y transición `P-04` → `P-06`).
- Siguiente paso: nueva revisión de Ashley, Diana y Jorge sobre #206; desbloquea `CTZ-55` (Jorge) y la redirección desde el tracker en `CTZ-33` cuando falte el permiso.

## 2026-12-16 — Ashley — D-64 Preferencias en P1 en el LLD
- Hecho: LLD v1.35: `PUT /me/preferences` (§3.2) y `P-30` (§5.2) pasan de P0 a P1, como pide D-64; P-30 mantiene el acceso desde P-15.
- Evidencia: este PR (Refs #137).
- Decisiones: ninguna nueva (aplica D-64 de Diana).
- Siguiente paso: Diana cierra #137 cuando entre.

## 2026-12-16 — Ashley — CTZ-77a Moderación mínima de actividades en revisión (D-70)
- Hecho: `GET /admin/reviews` y `POST /admin/reviews/{id}/resolve` (módulo `Moderation/`, solo `moderator` y `admin`). Aprobar devuelve la actividad a `pending` y la cola la reprocesa completa; `CleaningStep` ya no la manda otra vez a revisión si tiene una revisión aprobada. Rechazar la deja `rejected`. Cada decisión va a `audit_log`. Error nuevo `409 REVIEW_ALREADY_RESOLVED` (también en `mobile/src/api/errors.ts` y `es.json`, que lo exigen por tipo) y tipos de la app regenerados. Script `scripts/moderation/reviews.sh` (`list`, `approve`, `reject`) para moderar en producción, donde Swagger está apagado. LLD v1.34.
- Evidencia: 11 pruebas nuevas (`ActivityReviewEndpointsTests`); sin el cambio en `CleaningStep`, la aprobación falla con `uk_activity_review_activity_id`. Backend 480/480, app 191/191, `tsc` y `lint` sin errores. Prueba de punta a punta del script contra una API local con base PostGIS desechable: lista la revisión, aprueba (la actividad pasa a `processed` con 1497 XP), repetir da 409 y un corredor recibe 403.
- Decisiones: D-70 (opción 1 de #142, decidida por Diana el 15/12).
- Siguiente paso: PR #207 (Closes #142) abierto con CI en verde; pedir revisión. Diana revisa la fila CTZ-77a del backlog; Rowlis, el código de error en `errors.ts`/`es.json`.

## 2026-12-15 — Rowlis — CTZ-52 Endpoint POST /auth/google (RF-04)
- Hecho: implementado `POST /api/v1/auth/google` en `Terrun.Api/Modules/Identity` (`GoogleAuthOptions`, `GoogleIdTokenVerifier`, `GoogleAuthService`, `GoogleAuthRequest`, `GoogleAuthRequestValidator`, `AuthController.GoogleAsync`) sin agregar paquetes NuGet (reutilizando `Microsoft.IdentityModel.Protocols.OpenIdConnect` y `JsonWebTokenHandler` incluidos con `JwtBearer`). Valida firma RS256 contra las JWKS OIDC de Google, `aud` contra `Google__ClientIds` (LLD §7.4, soporta arreglo y lista separada por comas), `iss`, `exp` y `email_verified=true`; falla cerrado con `503 SERVICE_UNAVAILABLE` si `Google__ClientIds` no está configurado o falla el descubrimiento OIDC. Vincula automáticamente `external_login` solo si existe una cuenta con el mismo correo **ya verificada** (`403 EMAIL_NOT_VERIFIED` si no está verificada, evitando secuestro previo de cuentas) y exige consentimientos legales vigentes (Ley 172-13, `400 CONSENT_REQUIRED`) en el primer registro. Tipos OpenAPI regenerados en `mobile/src/api/schema.d.ts`.
- Evidencia: PR #205 (cierra issue #61); `dotnet build --configuration Release` sin advertencias; pruebas criptográficas unitarias (`GoogleIdTokenVerifierTests`, 12 casos con llaves RSA-2048 reales: firma inválida, audiencia incorrecta → `401`, emisor incorrecto, expiración, confusión HS256, `email_verified=false`, falta de configuración y caída OIDC), pruebas de contrato OpenAPI (`OpenApiTests`, `OpenApiErrorResponsesTests`) y pruebas de integración (`GoogleAuthTests` sobre PostGIS).
- Siguiente paso: revisión de Ashley sobre el PR #205 y configuración de `Google__ClientIds` en QA/Render para habilitar pruebas de integración desde la app móvil.

## 2026-12-15 — Diana — CTZ-58 Registro de decisiones de la PO (D-63 a D-66)
- Hecho: registradas en `DECISIONES.md` cuatro decisiones de la Product Owner tomadas el 10/12 y el 14/12 que no estaban escritas: sin cuenta de Apple Developer en la etapa académica (D-63), preferencias en P1 (D-64), restablecer la contraseña verifica el correo (D-65) y CTZ-92 en P2 con el nombre y el lema actuales para la demo (D-66).
- Evidencia: PR de esta rama; revisión del Hito P0 en #68; CTZ-20b cerrada como «No aplica» en #79; #137; #179; corrección 10 de la fe de erratas en #182.
- Decisiones: D-63, D-64, D-65 y D-66.
- Responsables: CTZ-34 pasa a Rowlis y CTZ-46 queda solo en Rowlis (reparto del P0 aprobado por Ashley el 16/12).
- Siguiente paso: Ashley corrige el LLD (§3.2 y §5.2) por D-64; Rowlis hace el PR de D-65. P-30 y `PUT /me/preferences` siguen en CTZ-78 (#199, #200).

## 2026-12-15 — Rowlis — CTZ-69 M7 Backend de clubes básicos (modelo, endpoints y territorio del club)
- Hecho: implementado el módulo `M7` de clubes básicos en 2 PRs apilados: (1/2, PR #203) entidades `Club`/`ClubMember` y enums `ClubPrivacy`/`ClubRole`/`ClubMemberStatus` (`Terrun.Domain/Clubs`), configuración EF Core (`ClubsConfiguration.cs`, índices únicos `uk_club_slug`/`uk_club_invite_code`, `ck_club_member_count`) y migración `AddClubsTables`; (2/2) `ClubsController`, `ClubService`, `ClubContracts`, `ClubValidators` y `ClubsModule` (`GET /clubs`, `GET /me/clubs`, `POST /clubs`, `GET/PATCH/DELETE /clubs/{id}`, `POST /clubs/join` por código, `POST /clubs/{id}/members`, `DELETE /clubs/{id}/members/me`, `GET /clubs/{id}/members`, `PATCH/DELETE /clubs/{id}/members/{userId}` y `GET /clubs/{id}/territory` GeoJSON con zonas dominadas de miembros activos), bloqueo transaccional `FOR UPDATE` para garantizar al menos un admin activo por club (`422 BUSINESS_RULE_VIOLATION`), ocultamiento de `inviteCode` a no miembros y de solicitudes `pending` a no admins, y tipos regenerados en `mobile/src/api/schema.d.ts`.
- Evidencia: PR #203 y PR 2/2 (cierra issue #73); build `Release` sin advertencias, `OpenApiTests`/`OpenApiErrorResponsesTests`, `Terrun.Engine.Tests`, suite `ClubsTests` (creación, búsqueda, unión por código, ocultamiento de `inviteCode`, invariante de último admin, permisos `403`, aprobación de solicitudes y suma/GeoJSON de zonas dominadas del club) y `npm run typecheck` en `mobile/`.
- Siguiente paso: revisión de Ashley sobre #203 y PR 2/2; desbloquea `CTZ-71` (Jorge), `CTZ-73` (Diana) y `CTZ-100`.

## 2026-12-15 — Rowlis — CTZ-72 Pantallas P-24 logros y racha y P-25/P-26 retos deportivos
- Hecho: implementada `CTZ-72` dividida en 3 PRs pequeños siguiendo `CONTRIBUTING.md`: (1/3, PR #196) cliente API tipado y hooks en `mobile/src/api/achievements.ts` y `mobile/src/api/challenges.ts` con validación estricta de UUID, consultas condicionadas a sesión y actualización/invalidación de caché; (2/3, PR #197) pantalla `P-24` (`mobile/app/achievements.tsx`) reutilizando `XpProgressBar`, tarjeta de racha semanal desde `/me`, filtros por categoría y barras de progreso accesibles; (3/3) pantallas `P-25` (`mobile/app/challenges.tsx`) con pestañas `active`/`upcoming`/`finished` y `P-26` (`mobile/app/challenge/[id].tsx`) con progreso, inscripción/abandono (`POST`/`DELETE /enrollment`), clasificación (`/standings`) y validación estricta de UUID en enlaces profundos, accesibles desde `P-15` (`mobile/app/(tabs)/profile.tsx`), sin usos de `fontWeight` (compatible con #190).
- Evidencia: PRs #196, #197 y PR 3/3 (cierra issue #85); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (29 suites, 185 pruebas) incluyendo `gamification.test.tsx`, `achievementsScreen.test.tsx` y `challengesScreens.test.tsx` con router real (`renderRouter`: redirección sin sesión con cero llamadas, rechazo sin red de IDs malformados / *path traversal*, inscripción y abandono, errores `422` saneados y purga de caché al cerrar sesión).
- Siguiente paso: revisión de Ashley y Jorge sobre #196 → #197 → PR 3/3; desbloquea `CTZ-73` (Diana) y `CTZ-74` (Rangelis y Jaime).

## 2026-12-14 — Jorge — CTZ-10 Cargar Saira en la app

- Hecho: `@expo-google-fonts/saira` con solo los pesos 400, 500, 700 y 800 (`mobile/src/theme/brandFonts.ts`); `app/_layout.tsx` mantiene la splash hasta que cargan y, si fallan, abre con la fuente del sistema. Los tokens devuelven solo `fontFamily` (`typography.font.<peso>` nuevo; se quita `typography.weight` y `brandFontEnabled`). Seis estilos que cambiaban solo `fontWeight` (chips seleccionados y casillas de Rowlis, cabecera y etiquetas de pestañas) pasan a `typography.font.*`. Se agrega `expo-asset` (`expo-splash-screen` ya entró con #182).
- Evidencia: PR #190. `npm run typecheck` y `npm run lint` sin errores; `npx jest` tras rehacer la rama sobre `development` (15/12): 7 corridas de 27 suites y 177 pruebas; la primera tuvo 1 prueba fallida que no quedó identificada y las otras seis pasaron (en cinco se vio el 177/177). Pruebas nuevas: `brandFonts.test.tsx`, que cubre la splash mientras carga, la carga correcta y la carga fallida. Emulador Android (Pixel 7, API 35) con Expo Go: antes de quitar `fontWeight`, bold y extrabold salían en Roboto; después, los cuatro pesos se ven distintos y en Saira, las cifras tabulares quedan alineadas, y los chips (incluido «Prefiero no decirlo» seleccionado) y los botones no se desbordan. No comprobado: el APK `preview` (necesita un build nuevo), un development build, iOS, la carga fallida en pantalla (solo en pruebas) y las pantallas con datos reales del perfil (sin backend local).
- Decisiones: D-67 (propuesta; pendiente de revisión de Ashley). Ashley asignó el número: D-63 a D-66 son de Diana. Incluye la regla «no usar `fontWeight` con Saira» y la regla de ESLint que la hace cumplir, ya activa: `npm run lint` pasa sin errores en todo `mobile/`. `npx expo-doctor`: 18/18 comprobaciones sin problemas.
- Siguiente paso: revisión de Ashley y de Rowlis (toca seis líneas de sus archivos); probar en el próximo build `preview`. Jorge vuelve a CTZ-33.

## 2026-12-14 — Jorge — CTZ-63 / CTZ-10 Aprobación de Diana: D-58, D-62 y fe de erratas

- Hecho: D-58 y D-62 marcadas como aprobadas por Diana (14/12/2026) en `docs/DECISIONES.md`, citando su comentario en la PR #182 (https://github.com/AshFranco/Terrun/pull/182#issuecomment-7718535831). En `FE-DE-ERRATAS.md`, la fe de erratas queda aprobada completa (correcciones 1 a 12), la corrección 10 recoge su decisión sobre CTZ-92 (queda en P2 y se mantienen el nombre y el lema para la demo académica) y la 12 queda aprobada. El `README.md` de la marca se actualizó igual.
- Evidencia: el comentario de Diana citado arriba.
- Decisiones: ninguna nueva. La de CTZ-92 la registra Diana en un PR aparte, con el número D-63 reservado para ella.
- Siguiente paso: Diana vuelve a aprobar #182 si el push descarta su aprobación; después del merge, rebasar #190 (Saira) sobre `development`.

## 2026-12-14 — Jorge — CTZ-63 / CTZ-10 Fe de erratas del manual y estados del territorio
- Hecho:
  - Diana cerró #183, así que el manual vigente queda en #182.
  - `docs/producto/marca/FE-DE-ERRATAS.md` reúne las 11 observaciones de Diana más una nueva (12, el texto de `zone.lost`). La observación 4 ya estaba corregida en el PDF del 30/11.
  - La fe de erratas incluye la equivalencia entre los tokens del manual y los de `mobile/src/theme/tokens.ts`, y la tabla de estados del mapa con los valores de `ZoneStatus` y su orden en el API (LLD §3.3, D-43).
  - No se tocó el PDF.
- Evidencia:
  - Búsqueda de texto en el PDF: «a pie» solo aparece en la p. 4 (en las pp. 6, 11 y 33 es «pieza»). Las referencias a una herramienta de programación están en las pp. 25 y 35.
  - `ZoneStatus` en `mobile/src/api/schema.d.ts`.
- Decisiones: D-62 (estados del territorio en el dibujo), propuesta por Jorge y pendiente de aprobación de Diana.
- Siguiente paso:
  - Visto bueno de Diana a la fe de erratas y a D-62.
  - Aplicar D-62 en #181 (los puntos pasan a `conquered`; `owned_by_me` lleva doble borde y reloj).
  - Regenerar el PDF (v0.8).

## 2026-12-14 — Ashley — CTZ-17 Bloqueo mutuo al aceptar consentimientos en paralelo
- Hecho: `POST /me/consents` respondía 500 de vez en cuando si llegaban varias aceptaciones simultáneas del mismo corredor. La causa es un bloqueo mutuo de PostgreSQL (`40P01`) en `uk_consent_user_id_legal_document_id`: cada petición insertaba sus documentos en un solo lote, y dos lotes podían esperarse entre sí. El servicio solo atrapaba el choque de duplicados (`23505`). Ahora `LegalConsentService.AcceptAsync` guarda un consentimiento por transacción, así una transacción nunca espera por una segunda fila; si otra petición ya guardó el mismo consentimiento, el choque de duplicados se ignora porque ya está registrado. Se quita el ciclo de reintentos.
- Evidencia: lo detectó Jorge en el CI de #182 (`LegalEndpointsTests.AcceptConsents_SimultaneousOverlappingRequests_AllSucceedAndKeepOneRowPerDocument`, 500 en 1 de 6 peticiones; el registro muestra `40P01 deadlock detected`). Repitiendo esa prueba 200 veces en un mismo contenedor: 6 fallos antes del cambio y 0 después, en dos corridas. Formato, build `Release` y 469 pruebas en verde.
- Siguiente paso: liberar el arreglo a producción con la próxima liberación. Solo afecta a aceptaciones simultáneas del mismo corredor, así que no frena la liberación en curso.

## 2026-12-14 — Ashley — CTZ-33 Ajustes de auto-pausa en `/settings/public`
- Hecho: la auto-pausa del LLD §5.1 usaba tres valores y solo uno estaba en `system_setting`. Se agregan `activity.auto_pause_delay_s` (10) y `activity.auto_resume_speed_mps` (1.0), públicos, con la migración `AddAutoPauseTimingSettings`. `/settings/public` los devuelve en `activity` como `autoPauseDelayS` y `autoResumeSpeedMps`. LLD v1.33 (§2.4, §3.2 y §5.1) y tipos de la app regenerados desde el OpenAPI local.
- Evidencia: pruebas de `/settings/public` y de la semilla (28 parámetros, lista de públicos) actualizadas. Formato, build `Release` y 469 pruebas en verde; `npm run typecheck` en `mobile/` sin errores.
- Siguiente paso: Jorge lee los tres valores de `/settings/public` en el tracker (CTZ-33) y quita las constantes de respaldo.

## 2026-12-14 — Ashley — CTZ-53 Primera liberación a producción
- Hecho: PR de liberación #189 (`development` → `main`) fusionado, commit `e4bade9`, con la excepción de D-60. Render desplegó `terrun-api-prod` y las migraciones se aplicaron al arrancar. Se activaron los trabajos programados de producción: variable `JOBS_API_URL_PROD` y corrida manual de `jobs.yml`.
- Evidencia: respaldo previo en la rama de Neon `pre-release-20261214`. Después del despliegue: `/health` → `Healthy`; `/api/v1/legal/current` → términos y privacidad 1.0 vigentes; `/api/v1/settings/public` → 200. `jobs.yml` (corrida 49439241621): `run (prod)` y `run (qa)` en verde. No se crearon cuentas de prueba en producción.
- Siguiente paso: la verificación de QA de lo liberado (Rangelis y Jaime, D-60); los arreglos #192 y #193 van en la próxima liberación.

## 2026-12-14 — Jorge — CTZ-44 P-13: estados del dibujo según D-62
- Hecho:
  - `zoneDrawingStyle.ts` y `ZoneDrawing.tsx` aplican D-62: los puntos del contorno pasan a `conquered` («Mía»), y `owned_by_me` («Dominada») lleva un segundo borde interior y un reloj (trazo 2, dibujado con SVG porque Tabler todavía no está instalado).
  - Las pruebas fijan que cada estado tiene un patrón distinto.
  - En el wireframe de P-13 se actualizaron la tabla de estados y el punto abierto 2; el dibujo de Excalidraw se regenera cuando Diana apruebe D-62.
  - La PR #181 sigue en borrador.
- Evidencia:
  - typecheck y lint en verde; `jest src/map/zone`: 39 pruebas en verde.
  - Suite completa de `mobile`: en la primera corrida fallaron 3 pruebas (`profileEdit.test.tsx`, `appPermissions.security.test.ts` y `activityScreens.test.tsx`) en archivos que este cambio no toca.
  - Esas 3 suites pasan corridas por separado (25 de 25), y la segunda corrida completa salió en verde (215 de 215).
- Decisiones: D-62 (en la PR #182), pendiente de aprobación de Diana.
- Siguiente paso:
  - Aprobación de Diana de D-62 y del diseño de alta fidelidad.
  - Rehacer la capa visual de P-13 según el manual.
  - Mirar el dibujo en el emulador.
  - Quitar el borrador de la PR para la revisión de Rowlis.

## 2026-12-14 — Jorge — CTZ-33 Agregar `expo-sqlite`

- Hecho: `expo-sqlite ~16.0.10` en `mobile/package.json`, en un PR de archivos compartidos aparte. No se agregó su plugin a `app.json`: sin opciones no cambia nada y chocaría con #182.
- Evidencia:
  - `npx expo-doctor`: 18/18 comprobaciones sin problemas;
  - `typecheck` y `lint` sin errores; `npx jest` en verde;
  - prueba de humo en Expo Go (emulador Android, código temporal que no está en el PR): abre la base, escribe y lee una fila, y el diario queda en modo WAL.
- Decisiones: D-68 (propuesta; pendiente de revisión de Ashley; número asignado por Ashley).
- Siguiente paso: después del merge, el almacenamiento de puntos y la recuperación de la sesión en `feat/CTZ-33-tracker`.

## 2026-12-14 — Jorge — CTZ-33 Recuperación tras cierre forzado y almacenamiento del recorrido

- Hecho:
  - En `recordingSession.ts`, `interruptRecording`: una sesión restaurada después de un cierre forzado queda en pausa (`pauseReason: 'interrupted'`), y su tramo se cierra en el último punto guardado. Si el corredor termina sin reanudar, la hora de fin es la del cierre, no la de la recuperación.
  - `mobile/src/storage/recordingStore.ts`, interfaz `RecordingStore`. Métodos: crear, `appendPoint` atómico (punto y sesión juntos; `seq` en orden), guardar sesión, leer, listar puntos, buscar la grabación sin terminar y borrar.
  - Primera implementación en memoria (`memoryRecordingStore.ts`). Las pruebas de contrato (`recordingStore.contract.ts`) servirán también para la versión SQLite.
  - Todavía no está acoplado a `expo-sqlite` (espera el PR #191).
  - Sin claves nuevas en `es.json`: el módulo no muestra texto.
  - Valores de respaldo de la auto-pausa en un solo archivo, `mobile/src/recording/autoPauseFallback.ts`, con referencia a LLD §5.1: por debajo de 0,5 m/s durante 10 s, pausa; por encima de 1 m/s, reanuda. Se comprobó que el LLD tiene los tres valores en §5.1. Solo el 0,5 tiene parámetro en `system_setting` (`activity.auto_pause_speed_mps`, servido por `/settings/public`); los 10 s y el 1 m/s no lo tienen, y Ashley decide si pasan a serlo. Las pruebas usan estos valores en vez de repetirlos.
- Evidencia: commits `3d0336b`, `96aebd3` y `b3694ee` en `feat/CTZ-33-tracker` (sin subir). `npx jest` completo: 28 suites, 205 pruebas en verde. `typecheck` y `lint` sin errores.
- Decisiones: ninguna.
- Siguiente paso: implementación SQLite del contrato cuando entre #191; pantalla P-08 cuando entren #190 y #191. La rama no se sube hasta que entren las dependencias.

## 2026-12-14 — Jorge — CTZ-33 Máquina de estados del tracker

- Hecho: `mobile/src/recording/recordingSession.ts`, la sesión de grabación como máquina de estados pura (`idle → recording ↔ paused → finished`, LLD §5.1). Hace cinco cosas:
  - numera los puntos (`seq`) y abre un segmento nuevo en cada pausa, con los mismos campos que `GpsPointRequest`;
  - auto-pausa tras el tiempo de espera por debajo del umbral, evaluada al llegar cada punto y también con un `tick` periódico, porque con el filtro de 5 m un corredor detenido deja de recibir puntos;
  - reanuda por encima de la velocidad de reanudación;
  - no cuenta la espera previa a la auto-pausa como tiempo en movimiento;
  - calcula distancia, tiempo en movimiento y ritmo medio en vivo (solo para mostrar).

  Los umbrales entran como parámetros (`AutoPauseSettings`), sin valores fijos.
- Evidencia: `recordingSession.test.ts`, 17 pruebas en verde; `npx jest src/recording` 41/41; `typecheck` y `lint` sin errores. Sin PR todavía.
- También: boceto de baja fidelidad de P-08 en `docs/producto/wireframes/P-08-tracker.{md,svg,png}`. Jorge pasó el `.md` y el `.svg`; el `.png` se generó desde ese `.svg` con Chrome sin interfaz, porque no llegó el adjunto.
- Decisiones: ninguna nueva. Respuestas de Jorge:
  - los 10 s y el 1 m/s siguen como parámetros y decide Ashley;
  - `expo-sqlite` va en un PR aparte con su decisión propuesta;
  - el chip «Zona actual» queda fuera de CTZ-33 (falta el OK de Diana, pero no bloquea).
- Siguiente paso: almacenamiento en SQLite cuando entre `expo-sqlite`; después, la tarea en segundo plano y la pantalla P-08. La rama no se sube todavía.


## 2026-12-14 — Ashley — CTZ-20 Resultado de la prueba de GPS en segundo plano
- Hecho: analizado el archivo de la prueba de 1 hora de Rangelis (13/12, Samsung Galaxy A14 5G con Android 14, build `preview`): 65,3 min, 778 puntos, 0 errores, servicio activo al detener y batería del 95 % al 90 %. Una sola pérdida real en movimiento (~57 s). Además se pasó la traza por el limpiador del servidor: 6,26 km válidos frente a 8,23 km de la suma simple. Fila e informe completos en `docs/qa/06-GPS-SEGUNDO-PLANO.md`.
- Evidencia: archivo `terrun-gps-probe-202612132324.json` (fuera del repositorio, con ubicaciones reales) y capturas de Rangelis.
- Decisiones: D-61 (se cierra caminando; no se repite corriendo).
- Siguiente paso: CTZ-33 (tracker) y CTZ-34 (cola de subida); CTZ-29 con más teléfonos.

## 2026-12-14 — Ashley — Destrabar el check `backend` (vulnerabilidad de `Microsoft.Bcl.Cryptography`)
- Hecho: desde el 10/12 el check `backend` fallaba en el `restore` de todo PR (NU1903 como error) por GHSA-jhxf-6qff-p2jg en `Microsoft.Bcl.Cryptography 10.0.2`, que llega por `JwtBearer` → `Microsoft.IdentityModel.Tokens`. Se fija `10.0.16` en `Directory.Packages.props` con referencia directa en `Terrun.Api.csproj`.
- Evidencia: `dotnet list package --vulnerable --include-transitive` sin hallazgos; `dotnet format --verify-no-changes`, build `Release` sin advertencias y `dotnet test` con 469 pruebas, 0 errores.
- Decisiones: D-59.
- Siguiente paso: tras el merge, Rowlis actualiza #184 y #185 con `development` para que `backend` pase.

## 2026-12-13 — Rowlis — CTZ-57 Nivel y barra de progreso de XP en P-15 (y componente reutilizable para P-09)
- Hecho: añadidos `fetchMyXp`, `useMyXpQuery` (condicionado a `status === 'authenticated'`) y tipos `XpResponse`/`XpMovement`/`XpReason` en `mobile/src/api/profile.ts`; creado el componente accesible `XpProgressBar` (`mobile/src/profile/XpProgressBar.tsx`) con cálculo puro `computeLevelProgress` basado exclusivamente en `currentLevelXp` y `nextLevelXp` devueltos por `GET /api/v1/me/xp` (sin parámetros de curva fijos en la app) y soporte opcional de insignia `+N XP` para `P-09`; integrado en la tarjeta «Nivel y constancia» de `P-15` (`mobile/app/(tabs)/profile.tsx`) junto con los últimos 5 movimientos de XP traducidos al español (`mobile/src/i18n/es.json`) y estado de error recuperable con reintento.
- Evidencia: PR en revisión (cierra issue #67); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (`XpProgressBar.test.tsx`, `profile.test.ts`, `myProfile.test.tsx` y `profileSecurityFlow.test.tsx` verificando cero llamadas `/me/xp` tras cerrar sesión y limpieza de caché).
- Siguiente paso: revisión de Ashley; Jorge reutiliza `XpProgressBar` en `P-09` al construir `CTZ-34`.

## 2026-12-13 — Rowlis — CTZ-65 Pantallas P-14 muro de actividad y P-27 bandeja de notificaciones
- Hecho: añadida la capa de API tipada en `mobile/src/api/feed.ts` (`fetchFeed`, `useFeedQuery` con paginación infinita por cursor de 20 elementos) y `mobile/src/api/notifications.ts` (`fetchNotifications`, `fetchUnreadNotificationsCount`, `markNotificationRead` con validación estricta UUID y `encodeURIComponent`, `markAllNotificationsRead`, hooks de consulta con `enabled: status === 'authenticated'` y mutaciones con actualización inmediata de caché e invalidación); componentes y formateadores en `mobile/src/feed/` (`FeedItemCard`, `NotificationCard`, etiquetas en español para los 5 tipos de evento del muro y los 13 tipos de `NotificationType`, aviso dinámico de recorte de privacidad desde `route.properties.trimM` sin valores fijos, y `resolveNotificationTarget` con validación estricta de UUID y de índice H3 de 15 hex normalizado a minúsculas para navegar a `/activity/{id}` o `/zone/{h3}` y bloquear redirecciones no confiables en `notification.data`); pantallas `P-14` (`mobile/app/(tabs)/feed.tsx`) y `P-27` (`mobile/app/notifications.tsx`) y textos en `mobile/src/i18n/es.json`.
- Evidencia: PR #185 en revisión (cierra issue #77; ajustada la navegación de notificaciones de zona a `/zone/{h3}` tras revisión de Ashley); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde incluyendo las nuevas suites `feedNotifications.test.ts` y `feedAndNotifications.test.tsx` con router real (`renderRouter`: redirección de enlaces profundos sin sesión o con sesión vencida con cero llamadas, los 5 tipos del muro, paginación por cursor en muro y notificaciones, contador de no leídas, marcar individual y marcar todas como leídas, navegación verificada a `/activity/{id}` y `/zone/{h3}`, bloqueo de `activityId`/`h3` maliciosos, saneamiento de errores sin filtrar `detail` y purga de caché al cerrar sesión).
- Siguiente paso: revisión final de Ashley sobre #185; cuando Jorge tenga el mapa listo, conectar la miniatura de ruta recortada en `feed-activity-route-slot-*` de `P-14`.

## 2026-12-07 — Jorge — CTZ-63 Ícono, splash y archivos de marca
- Hecho:
  - Revisión de los zips de marca de Descargas:
    - `TERRUN_kit_de_marca_SeisDeSiete_SVG_PNG.zip` es una copia de `TERRUN_kit.zip`.
    - `TERRUN_kit_de_marca_SVG_PNG.zip` es una versión anterior.
    - `terrun_marca_referencia.zip` coincide con el manual: wordmark de esquinas achaflanadas y variantes claras en `#006B96`.
  - La referencia queda en `docs/producto/marca/`, sin el kit viejo. El README dice qué archivos usa la app y de dónde salen.
  - `mobile/assets/`:
    - `icon.png`, `adaptive-icon-foreground.png` y `favicon.png` son copias exactas.
    - `splash-icon.png` se generó desde `terrun_isotipo_oscuro.svg`, con los colores exactos.
  - `app.json`: `icon`, `android.adaptiveIcon` (primer plano y color `#0B0D12`), `web.favicon` y el plugin `expo-splash-screen`.
  - Dependencia `expo-splash-screen ~31.0.13` (D-58).
- Evidencia:
  - `npx expo config` resuelve las cuatro rutas.
  - `expo prebuild --platform android` en una copia temporal genera el ícono adaptativo y el splash sobre `#0B0D12` en todas las densidades.
  - typecheck, lint y 165 pruebas en verde (en la primera corrida falló 1 prueba que no se repitió en las dos siguientes; el cambio no toca código).
- Decisiones: D-58, propuesta por Jorge y pendiente de aprobación de Diana.
- Siguiente paso:
  - Aviso al grupo: `app.json`, `package.json` y `package-lock.json` son compartidos.
  - PR #182 abierto contra `development`.
  - Ver el ícono y el splash en un build `preview` de EAS (Expo Go no muestra el splash real).
  - El ícono de notificación va con CTZ-64.

## 2026-12-07 — Jorge — CTZ-44 Pantalla P-13 detalle de zona
- Hecho: dibujo de la zona en `mobile/src/map/zone/` (proyección de los polígonos `[lon, lat]` de la API corregida por la latitud, sin librería H3; sub-celdas visitadas con relleno y punto; contorno encima con el estilo de cada estado según D-52). Pantalla P-13 en `app/zone/[h3]` con progreso, estado, conquistadores y top 5; estados de cargando, zona no válida (sin llamar a la API), `400`, error con reintentar y `/settings/public` caído. Fechas de solo día (`pointsExpireOn`) sin correrse a la víspera en UTC−4. Hooks `useZoneDetailQuery` y `usePublicSettingsQuery` en `src/api` (carpeta de Rowlis, con su revisión) y bloque `zone` al final de `es.json` (commit aparte). Wireframe actualizado: punto abierto 1 resuelto con #176 («Más activos en los últimos {n} días»).
- Evidencia: typecheck, lint, formato y 206 pruebas en verde con la caché vacía (nuevas: geometría y máscara, dibujo, textos, API y la pantalla con el router real y un servidor falso). La máscara dibujada coincide con `cellMask` con el mismo orden de bits que el backend (`ZoneMask.Bit`). Verificación visual del dibujo de los 5 estados con Chrome sin ventana. No se probó todavía en un teléfono contra QA.
- Pendiente: Diana aprueba los textos y el dibujo de `conquered` (puntos 2 y 3 del wireframe); la parte de P-09 de CTZ-44 espera al tracker (CTZ-33); CTZ-47 (demo de Diana) depende de CTZ-44.
- Siguiente paso: PR de la pantalla con Rowlis (API y `es.json`) y Diana (textos) como revisoras; probar P-13 en el emulador contra QA.

## 2026-12-06 — Rowlis — CTZ-23b Pantalla P-05 recuperar y restablecer contraseña
- Hecho: añadidos `requestPasswordReset`, `resetPasswordWithCode`, `useForgotPasswordMutation` y `useResetPasswordMutation` en `mobile/src/api/auth.ts` sobre los tipos generados de `CTZ-15`; validaciones y mapeo tipado de errores (`newPassword`, confirmación de contraseña y saneamiento `sanitizeEmailParam` a 254 caracteres para enlaces profundos) en `mobile/src/auth/validation.ts`; textos en `mobile/src/i18n/es.json`; pantalla `P-05` (`mobile/app/(auth)/forgot-password.tsx`) con solicitud de código de 6 dígitos, espera de 60 s para reenviar, acceso directo «Ya tengo un código» para no invalidar códigos recibidos al cambiar de app, campos de nueva contraseña y confirmación, limpieza de caché/sesión residual al restablecer y conexión completa de ida y vuelta con `P-03` (`mobile/app/(auth)/login.tsx`).
- Evidencia: PR en revisión (cierra issue #31, apilado sobre PR #179 de `CTZ-15`); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde con nuevas pruebas de seguridad y router real (`auth.test.ts`, `authScreens.test.tsx` y `authFlow.test.tsx`).
- Siguiente paso: revisión de Ashley sobre #179 (`CTZ-15`) y este PR (`CTZ-23b`).

## 2026-12-06 — Rowlis — CTZ-15 Recuperar y restablecer contraseña por correo
- Hecho: implementados `POST /api/v1/auth/forgot-password` (`202 Accepted` siempre, sin enumeración de cuentas aunque el correo no exista, esté suspendido/eliminado o falle el envío SMTP; código CSPRNG de 6 dígitos en `verification_token` con `TokenType.PasswordReset`, vigencia de 1 h, espera de 60 s y bloqueo transaccional por usuario) y `POST /api/v1/auth/reset-password` (`204 NoContent` o `400 VERIFICATION_CODE_INVALID`; comparación en tiempo constante, hash SHA-256 con separación de dominio e `id` de token, bloqueo tras 5 intentos fallidos incluso concurrentes, uso único, incremento de `security_version` para invalidar al instante los JWT activos, revocación de todos los `refresh_token` del usuario y registro en `audit_log`), plantilla en español `PasswordResetEmail` con escape HTML en `displayName` y tipos regenerados en `mobile/src/api/schema.d.ts`.
- Evidencia: PR #179 en revisión (cierra issue #22; 4 checks de CI en verde en GitHub Actions); compilación `Release`, formato `.editorconfig`, pruebas `OpenApiTests`/`OpenApiErrorResponsesTests`, `Terrun.Engine.Tests` y suite de integración `PasswordResetTests` (11 escenarios de seguridad y concurrencia).
- Decisiones: aplica D-26.
- Siguiente paso: revisión de Ashley; implementar `CTZ-23b` (`P-05` recuperar y restablecer contraseña en la app).

## 2026-12-03 — Rowlis — CTZ-35 Pantallas P-10 historial, P-11 detalle y P-12 editar o eliminar actividad
- Hecho: cliente y hooks de actividades (`mobile/src/api/activities.ts`: `GET /me/activities` con cursor, `GET /activities/{id}`, `/splits`, `/route`, `PATCH` y `DELETE`), lógica y componentes en `mobile/src/activities/` (filtros por tipo y fecha, formulario de edición con *merge patch*, tarjeta de lista, tabla de *splits*, selector de opciones accesible) y las pantallas `P-10` (`app/profile/activities.tsx`, lista con paginación continua y filtros), `P-11` (`app/activity/[id]/index.tsx`, métricas oficiales idénticas a la API, *splits*, resumen de ruta y avisos de estado) y `P-12` (`app/activity/[id]/edit.tsx`, edición y eliminación con confirmación). `P-11` deja el hueco `activity-route-map-slot` para el mapa de Jorge. Seguridad: el `id` de la ruta solo llega a la API si es un UUID (enlaces profundos), se codifica en la URL, las consultas esperan a tener sesión, solo el dueño ve «Editar» y la pantalla de edición bloquea a quien no lo es, y al borrar se invalida todo `['me']` (estadísticas, territorio y resúmenes).
- Evidencia: PR en revisión (cierra issue #44); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (25 suites, 160 pruebas; 29 nuevas con el router real: paginación, filtros, estados vacío y error, métricas y *splits*, no dueño, id malformado, edición mínima, confirmación y borrado).
- Decisiones: D-57.
- Siguiente paso: revisión de Ashley y Jorge; Jorge enchufa el mapa de la ruta en `P-11`.

## 2026-12-02 — Ashley — CTZ-44 Ventana del dominio en `/settings/public`
- Hecho: `territory.ownership_window_days` pasa a `is_public` (migración `PublishOwnershipWindowSetting`) y `/settings/public` lo devuelve como `territory.ownershipWindowDays`. Así P-13 puede decir «Más activos en los últimos N días» sin escribir el 30 en la app (estándares §3.1). Responde la pregunta de Jorge en #174. LLD v1.32 (§3.3) y `mobile/src/api/schema.d.ts` regenerado (solo agrega el campo).
- Evidencia: `PublicSettingsEndpointTests` y `MigrationTests` actualizadas. Suite del backend 455/456: la que falla es `GamificationTests.Process_TwoActivitiesAtOnce_UnlockAndCompleteOnlyOnce` (espera 1 y da 2), que también falla en `development` sin este cambio; se revisa aparte.
- Siguiente paso: Jorge usa `ownershipWindowDays` en el texto de P-13.

## 2026-12-02 — Jorge — CTZ-44 Wireframe de P-13 (detalle de zona)
- Hecho: mientras no se puede hacer la prueba de 1 hora de CTZ-20, se adelanta CTZ-44 por pedido de Ashley. Wireframe de P-13 en `docs/producto/wireframes/P-13-detalle-de-zona.md`: estructura, origen de cada dato en `GET /zones/{h3}`, los 5 estados de la zona con sus textos y su dibujo (D-52), los estados de la pantalla (cargando, sin conexión, 400, top vacío), accesibilidad y lo que queda fuera (historial de CTZ-54, barrios, perfil de P-16). Índice en `docs/producto/wireframes/README.md`, enlazado desde `docs/producto/README.md`.
- Puntos abiertos: (1) la ventana de 30 días del top y del dominio no está en `/settings/public`, así que la app no puede escribir el número sin dejar un parámetro fijo: agregar `ownershipWindowDays` (contrato, Ashley) o usar "este mes"; (2) D-52 no define cómo se ve una zona `conquered` que nadie domina (Diana); (3) los textos los aprueba Diana.
- Evidencia: el wireframe se basa en LLD §3.3 (`/zones/{h3}`, regla de dominio D-43), §5.2 (P-13) y los tipos generados en `mobile/src/api/schema.d.ts` (`ZoneDetailResponse`, `ZoneStatus`).
- Siguiente paso: revisión del wireframe; PR de `react-native-svg` (archivo compartido, avisar al grupo); pantalla P-13 en `feat/CTZ-44-zone-detail`.

## 2026-12-02 — Ashley — Vulnerabilidades de dependencias de la app (D-56)
- Hecho: `overrides` en `mobile/package.json` para `cross-spawn`, `postcss`, `terser`, `node-forge`, `tar` (7.5.24), `glob` y `minimatch`; `npm audit` pasa de 15 a 4 avisos (todos *high*: `tar` < 8, `image-size`, `decode-uri-component`). De las 34 alertas de Dependabot se cierran 11, incluida la crítica (`cross-spawn`).
- Evidencia: lint, formato, typecheck, 69 pruebas, `expo-doctor` 18/18, `expo export --platform android`, `expo prebuild --platform android` (en una copia) y `@expo/fingerprint` en verde. Se probaron y descartaron `tar` 8 (rompe el prebuild), `image-size` 2 (rompe el bundle) y `decode-uri-component` 0.5 (falla en el teléfono).
- Decisiones: D-56.
- Siguiente paso: las 23 alertas restantes se cierran al actualizar Expo SDK; descartarlas en Dependabot con el motivo de D-56 si se quiere limpiar el panel.

## 2026-12-02 — Rowlis — CTZ-36 Actualización de #172 con #170 y pruebas de seguridad de cierre de sesión y aislamiento de caché
- Hecho: integrada la rama actualizada de `CTZ-24` (#170) en `CTZ-36` (#172), quitado `<Stack.Screen name="profile" />` de `mobile/app/_layout.tsx` (Expo Router registra automáticamente las subrutas sin advertencias de rutas sobrantes) y condicionados `useMySummaryQuery` y `useMyTerritoryQuery` a `status === 'authenticated'` en `mobile/src/api/profile.ts` para evitar peticiones `401` en vuelo al cerrar sesión desde `P-15` (que de otro modo pisarían `lastSignOutReason: 'manual'` con `'expired'`). Ampliado `profileSecurityFlow.test.tsx` con router real probando cierre de sesión desde `P-15` con access token vencido (renovación, revocación del refresh nuevo, cero llamadas posteriores a `/me*`, limpieza total de caché y aterrizaje en `/welcome`), aislamiento entre dos cuentas consecutivas y navegación completa a `P-10`, `P-17` y `P-30`.
- Evidencia: PR #172 actualizado; `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (22 suites, 131 pruebas).
- Siguiente paso: revisión de #170 y luego de #172 por Ashley.

## 2026-12-02 — Rowlis — CTZ-24 Ajustes de revisión de #170 y pruebas de seguridad de permisos, rutas y R2
- Hecho: aplicados los dos cambios solicitados en la revisión de #170: (1) en `mobile/app/settings/profile.tsx`, cambiar la foto ya no llama a `setValues(profileToFormValues(updated.profile))`, conservando cualquier edición sin guardar del formulario mientras el avatar se actualiza desde `meQueryKey`; (2) en `mobile/app.json`, fijados `cameraPermission: false` y `microphonePermission: false` en el plugin de `expo-image-picker` (verificado con `npx expo config --type introspect`: desaparecen `RECORD_AUDIO`, `NSCameraUsageDescription` y `NSMicrophoneUsageDescription`), documentado en `D-55`. Endurecida además la seguridad y consistencia de `CTZ-24`: validación estricta `https:` y limpieza de cabeceras `Authorization`/`Cookie` antes del `PUT` a R2, validación de esquema `https:` en `AvatarBadge`, liberación nativa garantizada con `try/finally` en `photoCompressor.ts`, `enabled: isAuthenticated` en `useMeQuery` para impedir peticiones `401` tras cerrar sesión y paridad exacta en año bisiesto (`29-feb` → `28-feb`) con `DateOnly.AddYears(-18)` del backend.
- Evidencia: PR #170 actualizado; `npx expo config --type introspect`, `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde con nuevas suites de seguridad (`appPermissions.security.test.ts`, `profileSecurityFlow.test.tsx`, `profile.test.ts` y `profileEdit.test.tsx`).
- Decisiones: D-55 actualizado.
- Siguiente paso: cierre de la revisión de #170 y actualización de la rama de #172 (`CTZ-36`).

## 2026-12-02 — Ashley — CTZ-23 Cambios de la revisión de #168 (P-04 tras registro y login)
- Hecho: la guardia (`resolveAuthRedirect`) recibe `isEmailVerified` y lleva a `P-04` a quien sale de `(auth)` con el correo sin verificar. Antes, al registrarse o entrar sin verificar, la guardia reaccionaba a la sesión nueva antes que la pantalla y el corredor terminaba en el mapa (D-26 pide `P-04`). «Continuar a la app por ahora» sigue llevando al mapa. D-54 punto (3).
- Evidencia: `src/navigation/authFlow.test.tsx` monta el router real con la guardia y las pantallas (`renderRouter`): 3 de sus 4 casos fallan sin el arreglo y pasan con él; lint, formato, typecheck y 106 pruebas en verde.
- Siguiente paso: Rowlis hace `git pull` en sus ramas; revisar #170 y #172.

## 2026-12-02 — Ashley — CTZ-22 Cambios de la revisión de #167 (cierre de sesión)
- Hecho: en `mobile/src/api/client.ts`, (1) si `POST /auth/logout` responde `401 INVALID_TOKEN` (access de 15 min vencido), se renueva y se revoca el refresh nuevo; antes solo se borraba la sesión local y el refresh seguía válido 30 días en el servidor; (2) `logout()` espera la renovación en curso y `performRefresh` descarta la respuesta si la sesión cambió mientras esperaba; antes, cerrar sesión con un refresh en vuelo volvía a iniciarla. Un refresh fallido ya no borra una sesión más nueva. D-54 punto (5).
- Evidencia: 3 pruebas nuevas en `client.test.ts` que fallan con el código anterior y pasan con el arreglo; lint, formato, typecheck y 93 pruebas en verde. Se trajo `development` (choques solo en BITACORA y DECISIONES).
- Siguiente paso: Rowlis revisa el cambio y trae esta rama a #168, #170 y #172.

## 2026-11-30 — Rowlis — CTZ-36 Pantalla P-15 de mi perfil con estadísticas propias y comparativa por periodo
- Hecho: creada la capa de formato de unidades SI en `mobile/src/utils/formatMetrics.ts` (`04-ESTANDARES-DESARROLLO.md` §3.2), ampliado `mobile/src/api/profile.ts` con `fetchMySummary` (`GET /api/v1/me/summary?period=week|month|year`), `fetchMyTerritory` (`GET /api/v1/me/territory`), `useMySummaryQuery` y `useMyTerritoryQuery` (más `useLogoutMutation` en `auth.ts`), y construida la pantalla `P-15` (`mobile/app/(tabs)/profile.tsx` + `mobile/src/profile/PeriodComparisonCard.tsx`) con datos del corredor, aviso de correo pendiente, nivel/XP/racha semanal, acumulado histórico, balance territorial, selector interactivo `Semana`/`Mes`/`Año` comparando contra el periodo anterior, accesos directos a historial (`P-10`, `/profile/activities`), editar perfil (`P-17`, `/settings/profile`) y preferencias (`P-30`, `/settings/preferences`), y cierre de sesión.
- Evidencia: PR en revisión (cierra issue #45); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (15 suites, 88 pruebas).
- Siguiente paso: revisión y merge de la cadena `CTZ-22` (#167) → `CTZ-23` (#168) → `CTZ-24` (#170) → `CTZ-36` en `development`, y continuar con `CTZ-35` / `CTZ-46` o `CTZ-15` según priorice Ashley.

## 2026-11-30 — Rowlis — CTZ-24 Pantalla P-17 de edición de perfil propio y foto en Cloudflare R2
- Hecho: instaladas `expo-image-picker` y `expo-image-manipulator` (SDK 54) con plugin de permisos en `mobile/app.json`. Implementados los métodos y hooks TanStack Query de perfil (`GET /api/v1/me`, `PATCH /api/v1/me/profile` RFC 7396 y el flujo de 3 pasos para foto en R2 `POST /me/photo/upload-url` → `PUT` binario sin JWT → `PUT /me/photo` y `DELETE /me/photo` en `mobile/src/api/profile.ts`), la compresión en teléfono a `512 × 512 px` JPEG calidad `0.75` (~100–200 KB, protegiendo el plan gratis de R2) en `mobile/src/profile/photoCompressor.ts`, la validación de mayoría de edad (`≥ 18` años UTC), país ISO-2, peso, estatura y privacidad en `mobile/src/profile/validation.ts`, `AvatarBadge` y la pantalla completa `P-17` (`mobile/app/settings/profile.tsx`).
- Evidencia: PR #170 (cierra issue #32); `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (13 suites, 81 pruebas).
- Decisiones: D-55.
- Siguiente paso: revisión y merge del PR de `CTZ-24` en `development` (toca `package.json`, `app.json` y `app/_layout.tsx`) y continuar con `CTZ-36` (`P-15` mi perfil con estadísticas).

## 2026-11-30 — Rowlis — CTZ-23 Pantallas P-01 a P-04 de bienvenida, registro, login y verificación de correo
- Hecho: implementados los hooks TanStack Query de autenticación y documentos legales (`mobile/src/api/auth.ts`), la validación local y mapeo de errores por campo en español (`mobile/src/auth/validation.ts`), los bloques accesibles `LegalConsentCheckbox`, `PasswordField` y `AuthBanner` (`mobile/src/auth/`, sin tocar `src/components/`), y las 4 pantallas de `(auth)`: `P-01` bienvenida con enlaces legales desde `/legal/current`, `P-02` registro con las dos casillas independientes exigidas por la Ley 172-13 y declaración de mayoría de edad (`D-26`, `D-28`), `P-03` inicio de sesión y `P-04` verificación de correo de 6 dígitos con enfriamiento de 60 s para reenvío.
- Evidencia: PR #168; `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (11 suites, 72 pruebas, 8 nuevas sobre la base de CTZ-22).
- Siguiente paso: revisión y merge del PR #168 en `development` (apilado sobre `CTZ-22`, cierra issue #30) y continuar con `CTZ-24` (`P-17` perfil propio y foto en R2) y `CTZ-36` (`P-15` mi perfil con estadísticas).

## 2026-11-30 — Rowlis — CTZ-22 Navegación protegida, cliente API y sesión en SecureStore
- Hecho: instaladas `expo-secure-store`, `zustand` y `@tanstack/react-query` (SDK 54). Implementado `sessionStore` (`mobile/src/state/sessionStore.ts`) sobre `SecureStore` con hidratación segura y limpieza de refresh vencidos; `ApiError` y `NetworkError` (`mobile/src/api/errors.ts`) con traducciones exhaustivas en `mobile/src/i18n/es.json` para los 19 códigos de `ErrorCode` (guarda en tiempo de compilación), soporte de `Retry-After` en `429` y `traceId` en `500` sin mostrar `detail`; cliente HTTP `createApiClient` (`mobile/src/api/client.ts`) con rotación *single-flight* en `401 INVALID_TOKEN`, preservación de sesión ante cortes de red y `logout`; y guardia `AuthNavigationGate` con grupo `(auth)` (`welcome`, `login`, `register`) y migración de `app/_layout.tsx` y `app/(tabs)/_layout.tsx` a `useTheme()`. Revisado y aprobado también el PR #166 de Jorge (`es.json` y ajustes compartidos).
- Evidencia: PR #167; `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` en verde (9 suites, 64 pruebas, 21 nuevas).
- Decisiones: D-54.
- Siguiente paso: revisión y merge del PR #167 en `development` (cierra issue #29; toca archivos compartidos `package.json`, `app.json`, `app/_layout.tsx` y `app/(tabs)/_layout.tsx`) y continuar con `CTZ-23` y `CTZ-24`.

## 2026-11-30 — Diana — CTZ-93 Límites GeoJSON de los 6 barrios iniciales
- Hecho: generados los polígonos en formato GeoJSON (`MultiPolygon`, WGS84, sentido antihorario RFC 7946, sin solapamientos ni huecos) de los 6 barrios iniciales del Distrito Nacional (Paraíso, Serrallés, Piantini, Naco, Evaristo Morales y Bella Vista) en `docs/producto/barrios/barrios-santo-domingo.geojson` con su documentación en `docs/producto/barrios/README.md`, usando intersecciones reales de avenidas de OpenStreetMap (Nominatim) y `source = "manual"` compatible con `LLD §2.3`; actualizados `docs/producto/README.md` y `docs/ESTADO.md`.
- Evidencia: verificación visual por Diana en `geojson.io` sobre el mapa de Santo Domingo (0 errores de geometría, features verificados); rama `docs/CTZ-93-barrios-geojson` → `development`.
- Decisiones: ninguna nueva (aplica D-04 y D-13).
- Siguiente paso: revisión y merge de Ashley para desbloquear `CTZ-94` (semilla y reinado de barrios en el backend).

## 2026-11-30 — Diana — Aprobaciones de producto (D-46, D-47, D-52) y ajuste de CTZ-20
- Hecho: aprobadas formalmente como Product Owner las decisiones `D-46` (muro de comunidad en el MVP y privacidad de perfiles privados), `D-47` (retos recurrentes y reglas de logros/rachas) y los puntos 8–11 de `D-52` (`brand.onPrimary`, `border.strong`, ajustes de contraste en modo claro y escalas `spacing`/`typography.size`, dejando constancia de la aprobación de la marca el `26/11/2026`); actualizado `CTZ-20` en `docs/03-BACKLOG.md` a build `preview` de EAS y 1 hora con pantalla bloqueada (`RNF-02`, `D-53`) y actualizado `docs/ESTADO.md`.
- Evidencia: rama `docs/po-aprobaciones-d46-d47-d52-ctz20` → `development`, `docs/DECISIONES.md`, `docs/03-BACKLOG.md` y `docs/ESTADO.md`.
- Decisiones: cierre de validación de D-46, D-47 y D-52; alineación con D-53.
- Siguiente paso: avanzar en `CTZ-93` (GeoJSON de los 6 barrios iniciales) para desbloquear `CTZ-94`.

## 2026-11-30 — Jorge — CTZ-20 Cambios pedidos en la revisión de #166
- Hecho: (1) si Android detiene el servicio a mitad de la prueba, la pantalla muestra «Interrumpida» y ofrece Detener (no Iniciar); Detener cierra la sesión con `serviceAliveAtStop: false` y deja exportarla; iniciar otra prueba con una sin exportar pide confirmación («Iniciar y borrar la prueba anterior»); (2) la tarea de ubicación se define en `mobile/index.ts`, nuevo `main` de `package.json`, antes de `expo-router/entry`; (3) los puntos recientes pasan por `normalizePoints` (sin claves repetidas). Claves nuevas dentro de `gpsProbe` en un commit aparte de `es.json`. D-53 indica quién aprobó qué: la parte técnica, Ashley (#163); la duración de 1 h, pendiente de Diana. El informe suma la columna «Servicio activo al detener».
- Evidencia: typecheck, lint, formato y pruebas en verde con la caché vacía; `entry.test.ts` falla si se quita el import de la tarea en `index.ts` (comprobado); `npx expo export --platform android` genera el bundle con `index.ts` como entrada.
- El build de EAS lanzado antes de estos cambios (a68b23d7) no sirve para la prueba de 1 hora: no tiene estos arreglos.
- Siguiente paso: nuevo build `preview` con estos cambios; Rowlis revisa las claves nuevas de `es.json`; aviso al grupo del cambio de `main` en `package.json` (archivo compartido).

## 2026-11-30 — Jorge — CTZ-20 Pantalla de prueba del GPS e informe
- Hecho: en `mobile/src/recording/probe/`, tarea de ubicación con la configuración de LLD §5.1 (precisión máxima, 2 s o 5 m, servicio en primer plano con notificación), almacenamiento con un archivo por lote (un cierre forzado no pierde lo recibido), análisis de la prueba (puntos, hueco máximo y su hora, huecos de más de 10 s, distancia de referencia, precisión mediana) y exportación en JSON por el menú de compartir. La pantalla reemplaza el marcador de la pestaña Trackear (P-08) solo con `EXPO_PUBLIC_ENABLE_GPS_PROBE` (perfil `preview`). Bloque `gpsProbe` al final de `es.json`, en un commit aparte: decisión de Jorge, pendiente de revisión de Rowlis. Plantilla del informe en `docs/qa/06-GPS-SEGUNDO-PLANO.md`, con los resultados vacíos.
- Arreglo de CTZ-10 en su propio commit `fix(theme)`: `typography.tabularNumbers` no se podía usar en un estilo y `Button` acepta `accessibilityLabel`. Pendiente de revisión de Rowlis y Ashley.
- Numeración: D-52 es la marca (renumerada al mergear #160) y D-53 el GPS.
- Evidencia: typecheck, lint, formato y pruebas en verde sobre el resultado final. No se ejecutó en un teléfono ni en un emulador.
- Siguiente paso: mergear #163 y luego este PR; build `preview` con EAS y la prueba de 1 hora con un teléfono real; llenar el informe.

## 2026-11-30 — Jorge — CTZ-20 Dependencias y build de prueba del GPS
- Hecho: lectura de CTZ-20 (backlog, LLD §5.1, HLD RNF-02, D-18) y de la documentación y el código de `expo-location` para SDK 54. En la rama `chore/CTZ-20-location-deps` (archivos compartidos, PR propio): `expo-location`, `expo-task-manager`, `expo-file-system`, `expo-sharing`, `expo-battery` y `expo-font` con `npx expo install`; plugin de `expo-location` en `app.json` (servicio en primer plano, sin ubicación en segundo plano); `eas.json` nuevo con el perfil `preview` (APK interno).
- Hallazgos: (1) Expo Go no permite servicios en primer plano en Android, así que hace falta un build nativo; (2) un *development build* carga el código desde Metro y no sirve para una prueba de 1 hora lejos de la computadora: se usa `preview`; (3) `development` ya traía `expo-font@58` duplicado por `@expo/vector-icons@15.1.1`, que podía romper el build nativo; `expo-font ~14.0.12` lo corrige (expo-doctor 18/18); (4) CTZ-20 pide 30 min y RNF-02 pide 1 hora: se prueba 1 hora.
- Evidencia: `npx expo-doctor` 18/18; permisos Android resultantes (`expo config --type introspect`): `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, sin `ACCESS_BACKGROUND_LOCATION`; typecheck, lint, formato y pruebas en verde.
- Decisiones: D-53.
- Pendiente (aplazado): PR de Saira, Tabler y StatusBar (CTZ-10); el icono `alert-circle` del error de `TextField` espera a Tabler.
- Siguiente paso: PR de dependencias (avisar al grupo; puede chocar con CTZ-09 de Rowlis en `package.json`, el lock y los plugins de `app.json`). Jorge corre `eas login` y `eas build --profile preview --platform android`. Después, la pantalla de prueba en `feat/CTZ-20-background-gps-poc` y el informe en `docs/qa/`.

## 2026-11-30 — Ashley — Corrección: el MX de `terrun-info.com` está bien
- Hecho: se revisó el aviso de la entrada "Correo (Resend) y R2 de producción". El MX es `1 smtp.google.com.` (Google Workspace) y coincide con el SPF de la raíz (`include:_spf.google.com`); lo responden igual los servidores de Squarespace, 1.1.1.1 y 8.8.8.8. El valor `ipnz74i5v1rm8q65.dom.` venía del DNS local de la máquina de Ashley, que pasa por un filtro de red que reescribe respuestas. No hay nada que cambiar.
- Evidencia: `dig MX terrun-info.com @nsb1.squarespacedns.com` → `1 smtp.google.com.`
- Siguiente paso: ninguno. Para diagnosticar DNS, consultar siempre un resolvedor público o el servidor autoritativo.

## 2026-11-30 — Jorge — CTZ-10 Sistema de diseño base (tokens y componentes)
- Hecho: valores de la marca en `mobile/src/theme/tokens.ts` sin cambiar la forma de los exports (`colors`, `spacing`, `typography`, `radius`, `layout`); los layouts compartidos siguen compilando sin tocarlos. Paletas `darkColors` y `lightColors` con la misma forma (`colors` es la oscura) y hook `useTheme()`. Nuevos: `typography.scale` (6 estilos), `typography.fontFamily` (un nombre de Saira por peso), `tabularNumbers`, `motion`, `opacity` e `icon`. Componentes `Button` (principal, secundario y fantasma; deshabilitado y cargando), `Card` (normal y como botón, con `accessibilityLabel` obligatorio por tipos) y `TextField` (etiqueta, ayuda, error y deshabilitado con `opacity.disabled`) en `mobile/src/components`.
- Cambios visibles: el teal y el coral pasan al cian. `spacing` (4–32) y `typography.size` (11–34) cambian de valor con los mismos nombres (`spacing.md` 16 → 12); el layout de pestañas de Rowlis se ve distinto y debe revisarlo.
- Hallazgos de la revisión de completitud: (1) los layouts compartidos siguen fijos en oscuro, así que seguir el esquema del sistema mezclaría pantallas claras con barras oscuras: `followSystemScheme = false` mantiene todo oscuro, como antes de CTZ-10, hasta el PR de layouts; (2) `border.strong` oscuro sobre `background.elevated` da 2,98:1, así que un campo no va sobre `elevated`; (3) el manual no trae un color de error: el error se marca con borde grueso y mensaje con rol de alerta; (4) P-02 (registro, CTZ-23) necesita aceptar los términos y no hay casilla de verificación en el sistema de diseño: se propone a Diana como componente nuevo.
- Evidencia: `npm run typecheck`, `lint`, `format:check` y `test` en verde: 43 pruebas, 38 nuevas. `tokens.test.ts` comprueba AA del texto y 3:1 de bordes y gráficos del mapa en los dos modos.
- Decisiones: D-52 (marca aprobada por Diana; `brand.onPrimary`, `border.strong`, ajustes del modo claro y escalas de `spacing` y `typography.size` pendientes de validar; fecha y captura por adjuntar).
- Pendiente (aplazado hasta después del tracker y el mapa): PR de archivos compartidos con `@expo-google-fonts/saira` + `expo-font` (activar `brandFontEnabled`), `@tabler/icons-react-native` + `react-native-svg` (iconos de pestañas y el icono `alert-circle` junto al error de `TextField`, que no se añadió porque Tabler no está instalado), `StatusBar` según el esquema, migrar los layouts a `useTheme()` y activar `followSystemScheme`.
- Siguiente paso: PR #160 en revisión (Rowlis revisa su layout de pestañas por el cambio de escalas). Los wireframes de P-01 a P-09 se entregan por pantalla, a pedido. Después, CTZ-20.

## 2026-11-30 — Ashley — Correo (Resend) y R2 de producción
- Hecho: dominio `terrun-info.com` verificado en Resend (registros DKIM `resend._domainkey`, CNAME `send` y `rsend`, DMARC `p=none` en el DNS de Squarespace; el SPF de Google de la raíz no se tocó); variables `Email__*` en QA y producción (`smtp.resend.com`, puerto 2587, remitente `no-reply@terrun-info.com`, una API key por ambiente); llaves de R2 de producción (token limitado a `terrun-photos`). Todo cargado con scripts que no muestran las llaves.
- Evidencia: registro en QA con `delivered+…@resend.dev` → 201 y sin errores de SMTP en los logs; variables verificadas por nombre y largo en Render; producción `Healthy` tras el redespliegue.
- Siguiente paso: primera liberación `development` → `main` cuando QA verifique lo integrado; revisar el MX de la raíz (`ipnz74i5v1rm8q65.dom.`), que no parece un servidor de correo válido para `privacidad@` y `soporte@`.

## 2026-11-30 — Ashley — CTZ-53 Producción
- Hecho: proyecto de Neon `terrun-prod` (Postgres 16, us-east-1, base `terrun`, PostGIS 3.3.10); servicio `terrun-api-prod` en Render desde `main` con `Production`, claves propias generadas sin mostrarse y secreto `JOBS_KEY_PROD` en GitHub; bucket R2 `terrun-photos` con acceso público; `jobs.yml` despierta QA y producción (producción se salta hasta la primera liberación); procedimiento de liberación y vuelta atrás en `docs/06-PRODUCCION.md`; LLD v1.31.
- Evidencia: primer deploy `live` con el commit de `main` (3fe018f); `/health` → `Healthy`; `/swagger` → 404; `__EFMigrationsHistory` con las 2 migraciones de `main`; actionlint sin errores en `jobs.yml`.
- Decisiones: D-51.
- Siguiente paso: llaves de R2 de producción (panel de Cloudflare + script); correo con Resend; primera liberación `development` → `main` cuando QA verifique.

## 2026-11-30 — Ashley — CTZ-105 R2 en QA y errores del bucket
- Hecho: R2 activado en la cuenta de Cloudflare (plan gratis: 10 GB, 1 M escrituras y 10 M lecturas por mes); bucket `terrun-photos-qa` (ENAM) con acceso público r2.dev; token de R2 limitado a ese bucket; variables `R2__*` cargadas en Render QA con un script que no muestra las llaves. Arreglo: si el bucket rechaza las llaves o no responde, la API responde `503 SERVICE_UNAVAILABLE` en vez de `500`, y `DELETE /me/photo` igual quita la foto del perfil.
- Evidencia: prueba real en QA: URL de subida 200 → PUT a R2 200 → otro tamaño 403 → confirmar 200 → URL pública 200 con los mismos bytes → quitar 204 → URL pública 404. 3 pruebas nuevas (llaves inválidas, bucket caído, borrar con bucket caído) que fallan con el código anterior.
- Siguiente paso: QA verifica CTZ-105; el front reduce la foto antes de subirla (aviso al equipo sobre el plan gratis).

## 2026-11-30 — Ashley — CTZ-105 Foto de perfil
- Hecho: `POST /me/photo/upload-url` (URL prefirmada PUT de 5 min que firma tipo y tamaño exacto, clave nueva `profiles/{userId}/{uuid}.ext`), `PUT /me/photo` (confirma revisando el archivo en el bucket; borra la foto anterior) y `DELETE /me/photo`; `photoUrl` = `R2__PublicBaseUrl` + clave. Firma SigV4 propia; sin R2 configurado responde `503 SERVICE_UNAVAILABLE` (código nuevo). LLD v1.29 (§3.2, §3.3, §3.4, §4.5, §7.3, §8, §10) y tipos de la app regenerados.
- Evidencia: 453 pruebas en verde. `S3RequestSignerTests` reproduce el ejemplo oficial de AWS; `ProfilePhotoTests` (23) sube de verdad a un servidor S3 que valida firmas (Versity Gateway en contenedor; las imágenes de MinIO ya no están disponibles): el bucket rechaza otro tamaño, otro tipo, otra clave y una URL vencida. Mutaciones (no firmar el tamaño, no validar el dueño de la clave, no borrar la foto anterior) → cada una la detecta una prueba.
- Decisiones: D-50.
- Siguiente paso: Ashley crea la cuenta y el bucket público de R2 y carga `R2__*` en Render; Diana agrega la fila de CTZ-105 en `docs/03-BACKLOG.md`; QA verifica.

## 2026-11-30 — Ashley — Check `mobile` obligatorio
- Hecho: `mobile` pasa a ser check requerido en `development` y `main` (antes solo `autoria`, `integridad` y `backend`); guía §8, `CONTRIBUTING.md` y LLD §1 (v1.28) actualizados. PR #157 (estado del S3 y enlaces legales) mergeado y verificado en QA: `/api/v1/legal/current` devuelve los enlaces `blob/HEAD` y ambos abren (200).
- Evidencia: `gh api .../required_status_checks` → `["autoria","backend","integridad","mobile"]`.
- Decisiones: D-49.
- Siguiente paso: que el front atienda las 10 alertas de Dependabot de `mobile/package-lock.json`.

## 2026-11-30 — Ashley — Scrum Master: estado del S3, cierre de S1 y S2, enlaces legales
- Hecho: `docs/ESTADO.md` rehecho para el S3 (28/11 – 4/12) con tareas por persona, arrastres de S1 y S2, bloqueos y avance; `docs/sprints/S1.md` cerrado con el resultado real (10 de 23; hito GPS del 20/11 no cumplido); `S2.md` y `S3.md` creados. Las partes de la weekly (lo que se dijo, demo y retrospectiva) quedan para completar.
- Hallazgo y arreglo: los enlaces de `/legal/current` apuntaban a `blob/main`, donde no están los textos legales (404 en QA) → ahora apuntan a `blob/HEAD`, con migración para las filas ya sembradas (D-48).
- Evidencia: suite completa 391 de 394 en verde; las 3 que fallaron (`Upload_ShoeOfAnotherRunner…`, `Get_NotPublicActivityOfAnotherRunner…`, `AcceptConsents_SimultaneousOverlapping…`) pasan solas, son intermitentes y no tocan lo cambiado. `MigrationTests` y `LegalEndpointsTests` 14/14.
- Decisiones: D-48.
- Siguiente paso: PR de esta rama; cuentas de R2 y producción (CTZ-105, CTZ-53); seguimiento de CTZ-93 con Diana.

## 2026-11-30 — Ashley — CTZ-70 Logros, rachas y retos
- Hecho: tablas `achievement`, `user_achievement`, `challenge` (con `recurrence_days`) y `challenge_participant` con la semilla de CTZ-37 (20 logros, 3 retos recurrentes desde el 1-dic); motor `StreakCalculator` y `AchievementRule`; etapa `GamificationStep` (racha, progreso de retos, logros y `xp_earned`); `StreakJob` (lunes 00:10) y `ChallengeCloseJob` (cada hora, abre la siguiente edición); `GET /achievements`, `GET /users/{id}/achievements`, `GET /challenges`, `GET /challenges/{id}`, `POST`/`DELETE /challenges/{id}/enrollment`, `GET /challenges/{id}/standings`; logros en el muro y avisos `achievement`, `challenge_completed` y `challenge_new`. D-47, LLD v1.27.
- Decisión de la usuaria: retos recurrentes. CTZ-93 (límites de barrios) queda para Diana; CTZ-94 espera esa entrega.
- Hallazgo: la conciliación diaria no reponía el XP perdido de logros y retos → corregido.
- Evidencia: 429 pruebas en verde (nuevas: `GamificationTests`, `StreakCalculatorTests`, `AchievementRuleTests`). Revalidación a pedido de la usuaria: mutación «contar carreras de antes de inscribirse» → la detecta `GamificationTests`; mutación «pagar el logro aunque ya exista» no la detectaba ninguna prueba → se agregó `Process_TwoActivitiesAtOnce_UnlockAndCompleteOnlyOnce` y `RunnerLock` también en `GamificationStep` y en el borrado. Dos carreras del mismo corredor ya se serializan por el bloqueo de fila de `user_stats` (por eso esa prueba pasa incluso sin las protecciones); las protecciones (`ON CONFLICT` + `inserted == 0`, `marked == 1`) cubren la conciliación diaria contra el procesamiento.
- Para Diana (CTZ-93, issue #55): OpenStreetMap solo tiene el punto de cada barrio (Naco tiene algunos polígonos catastrales o postales; Serrallés no aparece) y la capa oficial de barrios de la ONE del Censo 2010 es de acceso restringido. Pistas: anexo I de la Ordenanza 18-2025 del ADN (plan de desarrollo urbano de los sectores, en adn.gob.do), el documento del ADN «Barrios y sub-barrios del Distrito Nacional» y los mapas por barrio de citypopulation.de.
- Siguiente paso: PR de CTZ-70; CTZ-94 cuando Diana entregue CTZ-93.

## 2026-11-30 — Ashley — CTZ-61 Muro de actividad
- Hecho: `GET /feed` (comunidad mientras no exista «seguir»): actividades propias y públicas, conquistas, dominios y robos, con cursor por (hora, id); `RouteView` compartido con `/activities/{id}/route` para el recorte de 200 m; perfiles privados fuera de la vista de terceros en toda la API (`ActivityVisibility`); índices del muro (migración `AddFeedIndexes`). D-46, LLD v1.26.
- Decisión de la usuaria: muro de la comunidad pública.
- Hallazgos: (1) CTZ-32 dejaba ver a terceros las actividades públicas de un perfil privado (§7.2) → corregido; (2) la prueba de paginación encontró que, con empates de hora, la consulta podía saltar un ítem → ahora se ordena por hora e id también en SQL; (3) varias pruebas de API creaban la app sin sender falso y podían llamar al Expo real → ahora todas usan `SilentPushSender` por defecto; (4) los fallos intermitentes con 401 y las corridas de 40 min y 2,5 h eran el Mac suspendido durante las pruebas (tokens vencidos), confirmado con `pmset`; con `caffeinate` la suite pasa completa (394) en 84 s.
- Evidencia: pruebas de mutación: sin el recorte falla la del muro y sin la regla de perfil privado falla la de visibilidad.
- Siguiente paso: PR de CTZ-61; después CTZ-94 (barrios).

## 2026-11-29 — Ashley — CTZ-62 Notificaciones
- Hecho: tablas `push_device`, `notification` y `push_ticket` (enums `device_platform` y `notification_type`); aviso `zone_stolen` al registrar un robo (MT-10); `POST`/`DELETE /me/devices`, `GET /me/notifications` (cursor), `/unread-count`, `/{id}/read` y `/read-all`; `PushDispatcher` (Expo Push en lotes de 100, `FOR UPDATE SKIP LOCKED`, 5 intentos, preferencias `notify_*`) después de cada actividad y en `PushDispatchJob` (cada hora), que además revisa los recibos de Expo y desactiva tokens muertos. D-45, LLD v1.25.
- Revisión de completitud al empezar y al cerrar: la de cierre encontró que Expo informa la mayoría de los `DeviceNotRegistered` en el recibo y no en el ticket; se agregó `push_ticket` y la consulta de recibos para cumplir de verdad "tokens inválidos se desactivan".
- Evidencia: 387 pruebas en verde (nuevas: `NotificationTests`, 14); la prueba de dos envíos simultáneos falla si se quita el `FOR UPDATE SKIP LOCKED` (comprobado) y pasa con él. Ninguna prueba llama a Expo (`CapturingPushSender`).
- Siguiente paso: PR de CTZ-62; en QA no hay teléfonos registrados todavía (llega con CTZ-55/CTZ-64), así que el push real se verificará con la app.

## 2026-11-29 — Ashley — CTZ-51 XP y niveles
- Hecho: tabla `xp_transaction` (enum `xp_reason`, referencia única por corredor y motivo); motor `Terrun.Engine/Progression` (`LevelCurve`, `XpRules`); `XpLedger` paga la conquista al insertarla, el dominio y el robo al registrar el evento (también desde el trabajo nocturno), y la distancia en la nueva etapa `ProgressionStep` (orden 800), que llena `activity.xp_earned`; borrar una actividad revierte su distancia y las conquistas que pierde; `XpReconciliationJob` (03:30 AST) paga lo anterior a CTZ-51 y corrige niveles; `GET /me/xp` con nivel, umbrales y movimientos. D-44, LLD v1.24; caso MT-17.
- Decisión de la usuaria: se empieza en nivel 1 y cada umbral de la curva sube un nivel (2 a los 100 XP, 3 a los 283).
- Revisión de completitud desde el inicio con `scripts/revision_completitud.py`, ampliado para leer también las viñetas del LLD (antes solo tablas, por eso no veía §4.4).
- Evidencia: 373 pruebas en verde (nuevas: `LevelCurveTests`, `XpRulesTests`, `XpTests`); la conciliación corrida dos veces no paga dos veces.
- Siguiente paso: PR de CTZ-51; luego CTZ-70 (logros, rachas y retos) o lo que priorice la usuaria.

## 2026-11-29 — Ashley — CTZ-50 Dominio de 30 días
- Hecho: tablas `zone_ownership` y `zone_event` (migración `AddZoneOwnershipAndEvents`, enum `zone_event_type`, parámetros `territory.at_risk_days` y `territory.at_risk_margin`); juez puro `OwnershipJudge`; recálculo al procesar, al borrar y en `NightlyOwnershipJob` (03:00 AST, todas las zonas con dueño); `user_stats.zones_owned` y `total_steals`; mapa y ficha con dueño, `owned_by_me` / `owned_by_other` y `pointsExpireOn` (solo para el dueño); `/me/territory` con dominadas y en riesgo; nuevos `GET /zones/{h3}/events` y `GET /me/owned-zones`. D-43, LLD v1.23; casos MT-10, MT-11 y MT-12 en `docs/qa/04-CASOS/`.
- Decisiones de la usuaria: el robo queda en `zone_event` (notificación con CTZ-62, XP con CTZ-51); en riesgo = vence en 7 días o el segundo a 2 puntos o menos.
- Evidencia: 332 pruebas en verde; prueba de concurrencia (dos actividades de dos corredores procesadas a la vez en la misma zona, 5 rondas) repetida 4 veces sin fallos; las pruebas del territorio ahora usan zonas propias (`TestZone.Fresh`) para no depender de otras pruebas.
- Revisión de completitud (criterios de Diana en `docs/producto/criterios-S2-S3.md`, HLD y LLD §10): faltaban para CTZ-44 la geometría de las 7 sub-celdas en `/zones/{h3}` y el territorio de la actividad en `/activities/{id}` (P-09, solo para el dueño), y la prueba de RNF-04 (p95 < 500 ms de `/me/territory`, `/me/conquests` y `/me/owned-zones`). Agregados con sus pruebas; 338 en verde.
- Segunda revisión, con `scripts/revision_completitud.py` (nuevo, en la guía §5 paso 7): faltaban `docs/qa/04-CASOS/MT-13.md` (lo pide CTZ-48 de Rangelis), una prueba del estado `conquered` en la API, y tres textos del LLD que no reflejaban lo implementado (§6 trabajo nocturno, §2.3 bloqueo de `zone_ownership`, §4.5 borrado de cuenta). Corregidos; 339 pruebas en verde; cobertura del motor 99,0 % de líneas y 91,7 % de ramas.
- Siguiente paso: PR de CTZ-50 (después de #150 y de la rama de D-42); luego CTZ-51 (XP y niveles).

## 2026-11-29 — Ashley — Números estrictos en el JSON de la API (D-42)
- Hecho: `JsonNumberHandling.Strict` en la API; el OpenAPI ya no tipa los números como `number | string` y `mobile/src/api/schema.d.ts` regenerado (0 apariciones de `number | string`). LLD v1.22 (§3.1).
- Evidencia: pruebas nuevas (`PostValidated_NumberWrittenAsText_…` y `GetOpenApiDocument_AnyNumber_IsTypedOnlyAsANumber`) que fallan sin el cambio y pasan con él; `typecheck`, `lint` y pruebas de la app en verde.
- Siguiente paso: PR después de fusionar #150 (esta rama sale de la de CTZ-41).

## 2026-11-29 — Ashley — CTZ-41 Endpoints del mapa y del territorio
- Hecho: `GET /zones?bbox=` (GeoJSON con el estado para el corredor), `GET /zones/{h3}` (máscara, conquista, conquistadores y top 5 de 30 días), `GET /me/territory` y `GET /me/conquests` (cursor). Motor: `H3Grid.ToHex`, `TryParseZone` y `EstimateZonesInBox`. D-41, LLD v1.21. Tipos de la app regenerados.
- Evidencia: 314 pruebas en verde (34 nuevas: `TerritoryEndpointsTests`, `H3GridTests` y OpenAPI); unas 2.000 zonas en el bbox responden en menos de 1 s (RNF-05); bbox de 1° × 1° → `422 BBOX_TOO_LARGE`.
- Hallazgo (no es de esta historia): todos los números del OpenAPI salen como `number | string` en los tipos de la app, porque la API acepta números escritos como texto (opción por defecto de .NET).
- Siguiente paso: PR de CTZ-41; después CTZ-50 (dominio de 30 días).

## 2026-11-29 — Ashley — CTZ-40 Motor de territorio (conquista)
- Hecho: tablas `zone`, `cell_visit`, `zone_progress` (con `visited_cells` generada) y `conquest` (migración `AddTerritoryConquestTables`); motor puro `Terrun.Engine/Territory` (`H3Grid`, `TerritoryTracer`, `ZoneMask`) con `pocketken.H3` 4.5.0.1; etapa `TerritoryStep` (orden 300) que guarda visitas, máscara y conquistas, y llena `activity.new_zones`, `user_stats.zones_conquered` y `zone.total_conquerors`; borrar una actividad revierte su territorio (§4.5). D-40, LLD v1.20. Casos MT-06, MT-07, MT-08 y MT-18 en `docs/qa/04-CASOS/` con referencia de `h3-py`.
- Decisiones de la usuaria: el XP de la conquista va en CTZ-51; solo las tablas de la conquista (dominio con CTZ-50, barrios con CTZ-94).
- Evidencia: `pocketken.H3` igual a `h3-py` en 2.000 puntos; 280 pruebas en verde (motor 63, cobertura del motor 98,8 % de líneas y 89,8 % de ramas); migración aplicada en una rama temporal de Neon copiada de `qa` (PostGIS 3.3.10) y borrada.
- Siguiente paso: PR de CTZ-40 y, tras el merge, comprobar en QA una carrera que conquiste; después CTZ-41 (endpoints del mapa).

## 2026-11-29 — Ashley — Revisión de CTZ-17 y CTZ-19 (PR #147 y #146)
- Hecho (#147, CTZ-17): `POST /me/consents` ahora solo acepta las versiones vigentes (una versión superada responde `400`); las peticiones simultáneas del mismo corredor insertan en el mismo orden y reintentan ante el índice único (la prueba nueva encontró un `500` intermitente en la primera versión); `legalDocumentIds` es obligatorio en el contrato (antes salía `null | string[]` en los tipos de la app); contrato en LLD v1.19 (§3.3) y D-39; `schema.d.ts` regenerado con los tres endpoints desde la API local.
- Hecho (#146, CTZ-19): la prueba de tipos ya no fija la cantidad de códigos de error (fallaba con cada código nuevo); `schema.d.ts` verificado idéntico al que genera QA.
- Evidencia: 243 pruebas del backend en verde; la prueba de concurrencia corrida varias veces; `lint`, `format:check`, `typecheck` y `test` de la app en verde.
- Siguiente paso: fusionar #146 y luego #147; tras el despliegue, comprobar los tres endpoints en QA.

## 2026-11-27 — Diana — CTZ-37 Catálogo inicial de logros y retos
- Hecho: definido el catálogo inicial de 20 logros (`achievement`) y 3 retos globales (`challenge`) en `docs/producto/logros-y-retos.md`, validado contra el esquema de `LLD §2.3` y las 9 métricas soportadas en `LLD §4.4` (con diseño motivacional *White Hat*, tono inclusivo sin sesgo de velocidad y criterios de accesibilidad para `P-24`/`P-25`); actualizado `docs/producto/README.md`.
- Evidencia: rama `docs/CTZ-37-catalogo-logros-retos` → `development`, `docs/producto/logros-y-retos.md`.
- Decisiones: ninguna nueva.
- Siguiente paso: revisión de Ashley y carga en el seed de `CTZ-70`.

## 2026-11-25 — Rowlis — CTZ-17 Endpoints legales vigentes, consentimientos y parámetros públicos
- Hecho: implementados `GET /api/v1/legal/current` (público, última versión vigente por tipo según `TimeProvider`), `POST /api/v1/me/consents` (autenticado, registra aceptación de versiones vigentes con `method = settings` de forma idempotente sin sobrescribir la evidencia previa exigida por la Ley 172-13) y `GET /api/v1/settings/public` (público, esquema tipado por dominio vía `SystemSettingsReader` filtrando `is_public = true` sin exponer límites antitrampas). Verificado `/health` existente.
- Evidencia: PR #147; compilación `Release` sin advertencias (`0 warnings`), formato verificado, pruebas del motor (`33/33`), contratos OpenAPI y convenciones en verde, y nuevas suites `LegalEndpointsTests` y `PublicSettingsEndpointTests`.
- Siguiente paso: revisión y merge del PR #147 en `development` (cierra issue #24, revisa Ashley), y continuar con `CTZ-22`.

## 2026-11-25 — Rowlis — CTZ-19 Tipos de la app generados desde el OpenAPI de QA
- Hecho: verificado `/health` = `Healthy` en QA y regenerado `mobile/src/api/schema.d.ts` (1.817 líneas) con `openapi-typescript` desde `https://terrun-api-qa.onrender.com/openapi/v1.json`, incorporando los contratos de autenticación (`CTZ-14`), perfil (`CTZ-16`), errores `ApiProblem` (`CTZ-106`) y actividades (`CTZ-30` a `CTZ-32`). Exportados `ApiProblem` y la unión exhaustiva `ErrorCode` (18 códigos) en `mobile/src/api/index.ts`, con prueba automatizada en `mobile/src/api/index.test.ts` (incluyendo verificación negativa `@ts-expect-error` para códigos fuera del catálogo). Documentado el procedimiento en `README.md` y `mobile/README.md`.
- Evidencia: PR #146; `npm run lint`, `npm run format:check`, `npm run typecheck` y `npm test` (3 suites, 5 pruebas en verde).
- Siguiente paso: revisión y merge del PR #146 en `development` (cierra issue #26, revisa Ashley), y continuar con `CTZ-22` y `CTZ-17`.

## 2026-11-25 — Ashley — CTZ-32 Lectura y edición de actividades
- Hecho: `GET /activities/{id}`, `/route` (GeoJSON, con el recorte de 200 m para terceros), `/splits`, `GET /me/activities` (cursor y filtros por tipo y fechas), `GET /me/summary` (semana, mes y año en AST, con el periodo anterior), `PATCH /activities/{id}` (*merge patch*; recalcula las calorías si cambia el tipo) y `DELETE /activities/{id}` (borra en cascada y resta de `user_stats`). La visibilidad va dentro de la consulta SQL (`ActivityVisibility`). Se extrajo `ProcessingSettings`, que comparten las etapas y el recálculo. LLD v1.18 (§3.3) con el entregable regenerado.
- Hallazgos corregidos al generar los tipos de la app: los parámetros de consulta salían en PascalCase en el OpenAPI (`Limit`) y también en las claves de los errores, y los mensajes de validación seguían el idioma del servidor; además, `type` de la ruta GeoJSON salía opcional. Los tipos generados con `openapi-typescript` 7.13 ahora compilan con `tsc --strict`.
- Evidencia: 232 pruebas en verde (34 más, en `ActivityEndpointsTests` y en las pruebas del OpenAPI, incluida una que vigila los parámetros en camelCase); las clases de actividades repetidas 3 veces sin fallas; `dotnet format` limpio.
- Decisiones: D-38 (`followers` solo del dueño por ahora y recálculo de calorías al cambiar el tipo, decididos por la usuaria).
- A tener en cuenta (quedan fuera de CTZ-32):
  - **Parte social (P1):** ampliar `ActivityVisibility.VisibleTo` con los seguidores aceptados (`followers`) y excluir a los bloqueados en los dos sentidos (§7.2). Es un solo lugar.
  - **Zonas de privacidad (P1):** el recorte de `/route` también tiene que ocultar los puntos dentro de ellas.
  - **Jorge (CTZ-34, P-09):** sondear `GET /activities/{id}` hasta que `status` deje de ser `pending`; explicar en español `statusReason` (`anticheat` → en revisión, `too_short` → sin territorio, `processing_failed`); `/route` puede traer `geometry: null`.
  - **Rowlis (CTZ-35, CTZ-36):** P-10 con `/me/activities` (pasar `nextCursor` tal cual); P-15 con `/me/summary`, cuyos totales salen de las `processed` y coinciden con `GET /me` `stats`; `DELETE` responde `204`. Los tipos se generan en CTZ-19.
  - **CTZ-40 y CTZ-51:** al borrar una actividad hay que revertir también su territorio y su XP (§4.5, MT-13); hoy solo se restan los totales.
  - **Moderación (#142):** al aprobar una revisión, la actividad tiene que sumarse a `user_stats`.
  - Falta verificar en QA después del merge.
- Siguiente paso: PR #145 a `development` (revisan Jorge y Rowlis); después del merge, verificar en QA.

## 2026-11-24 — Ashley — CTZ-31b Métricas oficiales, splits y ruta
- Hecho: motor `Terrun.Engine/Tracks` con `MetricsCalculator` (distancia, tiempo en movimiento, ritmo, velocidad máxima, elevación con media móvil de 5 puntos e histéresis de 3 m, calorías por tabla MET y peso, *splits* cada 1000 m interpolados) y la ruta simplificada con Douglas-Peucker en metros (`RouteSimplifier`), además de `RouteTrimmer` para lo que ven terceros (MT-21). Etapa `MetricsStep`: guarda las métricas, los *splits* y la ruta (`LineString` SRID 4326), y marca `too_short` (MT-05). **`CleaningStep` y `MetricsStep` quedan registradas en producción:** las subidas ya se procesan solas. `StatsStep` suma cada actividad procesada a los totales de `user_stats` que muestra `GET /me`. Cálculos a mano de MT-05, MT-15 y MT-21 en `docs/qa/04-CASOS/`. LLD v1.17 con el entregable regenerado.
- Evidencia: 198 pruebas en verde (24 más: 17 del motor y 7 de punta a punta en `MetricsStepTests`, incluida una hora a 1 punto/s procesada en menos de 10 s, RNF-04); las clases de actividades y trabajos repetidas 3 veces sin fallas; `dotnet format` limpio. Se ajustaron las pruebas que daban por hecho que una subida quedaba `pending`.
- Decisiones: D-37.
- A tener en cuenta (quedan fuera de CTZ-31b):
  - **Al fusionar, QA procesa todas las `pending`** (las de las pruebas de humo) en el arranque.
  - **CTZ-32:** los endpoints de lectura aplican `RouteTrimmer.TrimForOthers` con `privacy.route_trim_m` a cualquiera que no sea el dueño; el dueño ve `activity.route` completa. `GET /activities/{id}` tiene que exponer `status_reason` (`anticheat`, `too_short`, `processing_failed`) para que P-09 lo explique.
  - **CTZ-40 (territorio):** usar solo los tramos válidos (`context.Cleaning`) y respetar `context.IsEligibleForTerritory` (falso para `in_review` y `too_short`).
  - **Totales del corredor (`user_stats`)**: adelantados de CTZ-51 a pedido de la usuaria. `StatsStep` suma distancia, tiempo en movimiento, número de actividades y última actividad de cada actividad `processed` (las `in_review` no suman). **CTZ-32** tiene que restarlos al eliminar una actividad, y la moderación (#142), sumarlos al aprobar una revisión. XP, nivel, rachas, récords (MT-16) y kilómetros de la zapatilla siguen en CTZ-51 y en la progresión (§4.4).
  - Zonas de privacidad (P1): el recorte de §7.2 también tiene que ocultar los puntos dentro de ellas cuando existan.
  - Falta verificar en QA después del merge.
- Siguiente paso: PR #144 a `development` (revisa Jorge); después, CTZ-32.

## 2026-11-24 — Ashley — CTZ-31a Limpieza de GPS y antitrampas
- Hecho: motor puro `Terrun.Engine/Tracks` (`Geo.HaversineM`, `TrackCleaner` y `AntiCheatJudge`): descarta puntos por precisión, tiempo repetido o hacia atrás y saltos; mide los tramos entre puntos conservados del mismo segmento; marca inválidos los tramos sobre `anticheat.max_speed_kmh`; calcula la distancia válida e inválida y el tiempo en movimiento; y emite las violaciones `min_pace` e `invalid_distance`. Etapa `CleaningStep`: lee los límites de `system_setting` en una consulta, marca `gps_point.is_discarded` y `discard_reason`, y deja la actividad `in_review` (`status_reason = anticheat`) con su `activity_review`. Tabla `activity_review` y parámetros nuevos `anticheat.jump_window_s` y `anticheat.max_invalid_distance_pct`. Cálculos a mano de MT-01, MT-02, MT-03, MT-04 y MT-14 en `docs/qa/04-CASOS/`. LLD v1.16 con el entregable regenerado.
- Evidencia: 174 pruebas en verde (19 nuevas: 14 del motor con `[Trait("Case", "MT-NN")]` y 5 de la etapa contra PostGIS real); `dotnet format` limpio.
- Decisiones: D-36 (la etapa se activa junto con CTZ-31b y Ashley documenta los casos MT, ambas decididas por la usuaria).
- A tener en cuenta (quedan fuera de CTZ-31a):
  - **CTZ-31b:** registrar `CleaningStep` y su etapa de métricas en `ActivitiesModule` en el mismo PR. La prueba `Production_BeforeCtz31b_RegistersNoProcessingStage` va a fallar a propósito: hay que reemplazarla por una que compruebe las dos etapas. Las métricas usan `context.Cleaning` (solo tramos válidos); MT-05 (menos de `anticheat.min_duration_s`: `processed` sin territorio) es de CTZ-31b.
  - Al activarse, el procesador toma todas las actividades `pending` de QA, incluidas las de las pruebas de humo.
  - **MT-04 tal como está escrito** va a revisión por distancia inválida, no por ritmo: con 25 km/h de límite, la regla de ritmo mínimo solo salta sola entre 2:24 y 2:30 min/km. Está documentado en `docs/qa/04-CASOS/MT-04.md` y hay una prueba de ritmo solo.
  - **Rangelis (CTZ-38):** revisar los cálculos de `docs/qa/04-CASOS/`.
  - **Moderación en P2:** las actividades `in_review` solo se resuelven con CTZ-77 (cola de moderación), que es P2; en el MVP quedarían en revisión para siempre. Decisión pendiente de Diana (issue #142). P-09 (CTZ-34, Jorge) tiene que explicar en español que la actividad está en revisión.
  - Falta verificar en QA después del merge (migración de `activity_review` y de los 2 parámetros).
- Siguiente paso: PR #143 a `development` (revisa Jorge); después, CTZ-31b.

## 2026-11-24 — Ashley — CTZ-104 Programador de trabajos
- Hecho: tabla `job_run` (con `last_finished_at`); `JobScheduler` que ejecuta solo los trabajos vencidos según su cron (Cronos, hora AST) y los reserva con un `UPDATE` condicional y 30 min de reserva; `POST /api/v1/internal/jobs/run` con `X-Jobs-Key` (401 sin clave, con una clave incorrecta o si `Jobs__Key` no está configurada; fuera del OpenAPI); workflow `.github/workflows/jobs.yml` cada hora en el minuto 17, que espera hasta 3 min el arranque en frío. Cola en memoria (`ActivityQueue`) que `POST /activities` alimenta, `ActivityQueueWorker` que barre las `pending` al arrancar y procesa cada subida, y `ActivityProcessor` por etapas (SKIP LOCKED, una transacción, 3 intentos y luego `failed`), sin etapas registradas hasta CTZ-31a (D-35). Trabajos registrados: `activity_processor` y `token_cleanup`. LLD v1.15 con el entregable regenerado.
- Corrección de CTZ-30 (ya en QA): las subidas de un mismo corredor se serializan con `pg_advisory_xact_lock`. Al probar aparecieron dos carreras: subidas superpuestas simultáneas podían caer en un *deadlock* de la restricción `EXCLUDE` (500 en vez de 409), y un reintento simultáneo del mismo `clientId` podía recibir 409 en vez de 200. La prueba de concurrencia ahora hace 3 rondas de 8 subidas; 0 fallas en 8 corridas.
- Evidencia: 155 pruebas en verde (20 nuevas: `JobSchedulerTests`, `JobsEndpointTests`, `TokenCleanupJobTests`, `ActivityProcessingTests`), y las clases nuevas repetidas 3 veces sin fallas; `dotnet format` limpio; YAML del workflow validado.
- Decisiones: D-35 (tubería sin etapas decidida por la usuaria).
- A tener en cuenta (quedan fuera de CTZ-104):
  - **Configurado el 24-nov antes del merge:** `Jobs__Key` en Render (`terrun-api-qa`), el secreto `JOBS_KEY` (el mismo valor) y la variable `JOBS_API_URL` en el repositorio. `jobs.yml` corre cada hora apenas llega a `development` (rama por defecto); si alguna vez se cambia la clave, hay que cambiarla en los dos lados.
  - **CTZ-31a:** registrar su etapa en `ActivitiesModule` (`services.AddScoped<IActivityProcessingStep, ...>()`); con eso las actividades pasan a procesarse solas, incluidas todas las `pending` que haya en QA. La etapa usa `context.Db` (misma transacción) y fija `context.Activity.Status` si el veredicto no es `processed`.
  - **Jorge (CTZ-34):** hasta CTZ-31a, las subidas quedan en `pending`; P-09 tiene que tolerar ese estado.
  - Producción (S4): `jobs.yml` solo despierta QA; producción necesita su propia URL y clave.
  - GitHub desactiva los workflows programados tras 60 días sin actividad en el repositorio; después de la entrega hay que reactivarlo a mano si se sigue usando.
  - Falta verificar en QA después del merge (migración de `job_run` y una corrida manual del workflow).
- Siguiente paso: PR #141 a `development` (revisa Jorge); tras el merge, correr `jobs.yml` a mano para verificar.

## 2026-11-24 — Ashley — CTZ-30 Tablas M3/M4 y POST /activities
- Hecho: tablas `activity`, `gps_point`, `split`, `personal_record` y `shoe` con sus enums e índices; restricción `EXCLUDE` contra la superposición (extensión `btree_gist`); parámetro `activity.max_duration_h` = 24 (público). `POST /activities`: idempotente por `clientId` (200 con la existente), 413 si pasa `activity.max_points`, 409 `ACTIVITY_OVERLAP`, validación de tiempos y puntos, zapatilla propia, visibilidad tomada de las preferencias y puntos guardados con `COPY` binario en la misma transacción. Lector `SystemSettingsReader` (Platform) y `FieldValidationException` para errores por campo desde un servicio. Los `400` de valores no convertibles ahora salen por ruta de campo y sin nombres internos. LLD v1.14 con el entregable regenerado.
- Evidencia: 135 pruebas en verde (36 nuevas: `ActivityUploadTests`, `ActivityUploadSizeLimitTests` sobre Kestrel real, y 2 casos más en el OpenAPI), incluidas MT-09, subidas simultáneas con el mismo `clientId` y superpuestas, y 30.000 puntos guardados en pocos segundos; `dotnet format` limpio. Migración aplicada en una rama temporal de Neon copiada de `qa` (`btree_gist`, la restricción, las 5 tablas y 22 settings) y rama borrada.
- Decisiones: D-34 (duración máxima de 24 h y no exigir el correo verificado, decididos por la usuaria).
- A tener en cuenta (quedan fuera de CTZ-30):
  - **Para Jorge (CTZ-34, cola de subida):** `202` y `200` son éxito (el `200` es un reintento de una actividad ya guardada) y ambos traen `id` y `status`. Se reintenta con el mismo `clientId` solo ante error de red, `429` (respetar `Retry-After`) o `5xx`. `400`, `409 ACTIVITY_OVERLAP` y `413` son definitivos: sacarlos de la cola y avisar al corredor, porque reintentarlos nunca va a funcionar. Reglas que el tracker tiene que cumplir: `seq` creciente, `segment` desde 0 que sube en cada pausa, `recordedAt` entre `startedAt` y `endedAt`, máximo 24 h y 30.000 puntos (unos 4 MB; el límite del cuerpo es 8 MB).
  - **CTZ-104:** la subida deja la actividad `pending` pero todavía no la pone en la cola en memoria (`Channel`); eso y el arranque que procesa las `pending` rezagadas son parte de CTZ-104.
  - **CTZ-31a/31b:** los puntos llegan con `is_discarded = false`; los motivos de descarte son `accuracy`, `timestamp` y `jump`. Las métricas, la ruta, `elapsed_time_s` y los resultados quedan nulos hasta que los calcula el procesador.
  - **CTZ-32:** `GET /activities/{id}` todavía no existe; P-09 (CTZ-34) lo necesita para el sondeo.
  - **CTZ-17 (Rowlis):** puede usar `SystemSettingsReader` para `/settings/public`; `activity.max_duration_h` ya es público.
  - El 8 MB lo aplica Kestrel: si un cliente manda más sin `Expect: 100-continue`, ve un corte de conexión en vez del `413`. No le pasa a la app (30.000 puntos son unos 4 MB).
  - Falta verificar en QA después del merge (la migración se aplica al arrancar).
- Siguiente paso: PR #140 a `development` (revisa Jorge); después del merge, verificar en QA.

## 2026-11-24 — Ashley — CTZ-106 Respuestas de error en el OpenAPI
- Hecho: esquema `ApiProblem` (RFC 7807 + `code` como enum del catálogo §3.4 + `traceId` + `errors`) y transformador que declara en cada operación `400`, `429` y `500`; `413` y `415` si recibe cuerpo; `401` si está protegida. Atributo `[ApiError]` con los errores propios de `/auth/*` y `/me`. Regla agregada a los estándares §4, a la DoD y a la plantilla de PR; LLD v1.13 (§3.1) con el entregable regenerado.
- Evidencia: 99 pruebas en verde (13 nuevas en `OpenApiErrorResponsesTests`, incluidas las que comprueban que el 401 sin token y el 415 escriben de verdad el `ApiProblem` declarado); `dotnet format` limpio; tipos generados con `openapi-typescript` 7.13 desde el OpenAPI local compilan con `tsc --strict` y un `code` fuera del catálogo no compila.
- Decisiones: D-33.
- A tener en cuenta (quedan fuera de CTZ-106):
  - **Para Rowlis (CTZ-19 y CTZ-22): regenerar e integrar los tipos de error.**
    1. Después del merge, abrir `https://terrun-api-qa.onrender.com/health` y esperar `Healthy` (Render duerme tras 15 min), confirmar que `/openapi/v1.json` trae `ApiProblem` y correr en `mobile/`: `OPENAPI_URL=https://terrun-api-qa.onrender.com/openapi/v1.json npm run api:types`. Nunca editar `src/api/schema.d.ts` a mano.
    2. Exportar el tipo desde `src/api/index.ts`: `export type ApiProblem = components['schemas']['ApiProblem'];` y `export type ErrorCode = ApiProblem['code'];`.
    3. En el cliente de CTZ-22: toda respuesta no 2xx con `content-type: application/problem+json` se lee como `ApiProblem` y se lanza como un error propio (por ejemplo `ApiError` con `status`, `code`, `traceId` y `errors`). Las pantallas nunca leen el cuerpo crudo.
    4. Traducir por `code`, no por `status` ni por el texto: una clave `errors.<CODE>` en `src/i18n/es.json` por cada valor de `ErrorCode` (si se agrega un código al catálogo y falta su clave, que falle una prueba). `detail` es para desarrolladores y no se muestra.
    5. `VALIDATION_ERROR`: `errors` trae los mensajes por campo en `camelCase` (`handle`, `birthDate`…), con los mismos nombres de los campos del cuerpo; se usa para marcar el campo del formulario, con texto propio en español.
    6. `401 INVALID_TOKEN`: renovar una sola vez con `/auth/refresh` y repetir; si falla, cerrar sesión (criterio de CTZ-22). En `/auth/login` el 401 es `INVALID_CREDENTIALS` y no dispara el refresh.
    7. `429 RATE_LIMITED`: respetar el encabezado `Retry-After`. `500 INTERNAL_ERROR`: mensaje genérico y mostrar el `traceId` para que soporte encuentre el log.
    8. Los errores posibles de cada endpoint están en el OpenAPI (la descripción de cada respuesta lista los códigos); si el backend responde un código no declarado, es un defecto del backend: avisar a Ashley.
  - 405 (método no permitido) no se declara: la app genera sus llamadas desde el contrato y no usa métodos inexistentes.
  - `403 EMAIL_NOT_VERIFIED` aún no lo usa ningún endpoint; se declara con `[ApiError]` cuando alguno lo exija (regla de los estándares §4).
  - Todas las operaciones declaran 400, aunque sean GET sin parámetros (criterio del issue #136).
  - Falta verificar en QA que el OpenAPI desplegado trae `ApiProblem` (Ashley, tras el merge).
- Siguiente paso: PR #139 a `development` (revisa Rowlis); tras el merge, Rowlis genera los tipos en CTZ-19 desde QA siguiendo los pasos de arriba.

## 2026-11-24 — Ashley — CTZ-16 GET /me y PATCH /me/profile
- Hecho: módulo `Profiles/` con `GET /me` (usuario, perfil, preferencias y estadísticas en una consulta) y `PATCH /me/profile` con semántica de *JSON merge patch*; validaciones del perfil (edad mínima 18, peso, estatura, país ISO, longitudes); cambio de `@handle` con 409 `HANDLE_TAKEN` y auditoría `handle_changed`; la foto queda para `/me/photo/upload-url` (P1). LLD v1.12 (§1.2, §3.3, §7.3) y entregable LLD regenerado (docx + pdf).
- Evidencia: 86 pruebas en verde (23 nuevas en `MeTests`, incluido el criterio de CTZ-24: los cambios siguen tras un nuevo login); `dotnet format` sin cambios; OpenAPI revisado (bearer en ambos, `sex` como enum `snake_case`). Las pruebas hallaron un 500 con `"handle": null` (regla sin `Cascade(Stop)`), ya corregido.
- Decisiones: D-32 (merge patch, `@handle` libre con auditoría, foto fuera del PATCH, módulo `Profiles/`).
- Pendientes abiertos como issues (revisión de completitud): #135 CTZ-105 foto de perfil con R2 (CTZ-24 la pide y no tenía historia), #136 CTZ-106 respuestas de error en el OpenAPI (antes de CTZ-19), #137 pregunta a Diana sobre la prioridad de `PUT /me/preferences` y P-30 (LLD P0 vs CTZ-78 P1). Diana agrega CTZ-105 y CTZ-106 al backlog.
- Siguiente paso: PR #138 a `development` (revisa Rowlis); tras el merge, verificar en QA y avisar a Rowlis (CTZ-24) y arrancar CTZ-19 con él.

## 2026-11-21 — Ashley — Revisión y merge de CTZ-25 y CTZ-26
- Hecho: revisé y mergeé los PR de Diana. PR #130 (CTZ-25): verifiqué que cada pregunta sume 28 respuestas, los promedios y el ranking (suma 28,00); decisión renumerada a D-31. PR #133 (CTZ-26): verifiqué las 22 historias contra el LLD tras dos rondas (`densify_step_m` 10 m, `409`/`413` del catálogo, umbral de auto-pausa desde `/settings/public`, `MT-15` solo en CTZ-31b, máscara de 7 bits) y resolví los conflictos con `development` en `BITACORA.md` y `ESTADO.md`.
- Evidencia: PR #130 (`4c54d49`), PR #133 (`f9dd8de`) y este PR (CTZ-26 marcado como mergeado en `docs/ESTADO.md`, cierra la issue #34).
- Decisiones: ninguna nueva (D-31 la registró Diana en CTZ-25).
- Siguiente paso: arrancar S2 (21–27 nov) con los criterios de `docs/producto/criterios-S2-S3.md`.

## 2026-11-19 — Diana — CTZ-26 Criterios de aceptación detallados de S2 y S3
- Hecho: redactadas las 22 historias de los sprints S2 (12 historias) y S3 (10 historias) en `docs/producto/criterios-S2-S3.md` con descripción estructurada (*Como / Quiero / Para*) y criterios de aceptación verificables alineados con `docs/02-LLD.md` (incluyendo la aclaración de `CTZ-33` sobre métricas en pantalla y segundo plano, recorte de `200 m`, reversión de conquista `MT-13` y `CTZ-104`); enlazado en `docs/03-BACKLOG.md` y `docs/producto/README.md`, y actualizado `docs/ESTADO.md` a en revisión.
- Evidencia: PR #133 (`docs/CTZ-26-criterios-S2-S3` → `development`).
- Decisiones: ninguna nueva.
- Siguiente paso: revisión de Ashley para aprobar *Definition of Ready* de S2 y S3 antes de la weekly del viernes 20.

## 2026-11-19 — Diana — Actualización de ambos HLD y entregables
- Hecho: precisados ambos documentos de alto nivel (`docs/01-HLD.md` y `docs/01-HLD-v1.2-post-MVP.md`) y sus entregables (`HLD-Terrun.docx`, `HLD-Terrun.pdf` y `HLD-Terrun-v1.2-post-MVP.docx`) para reflejar el recorte automático de 200 m al inicio y al final de cada ruta frente a terceros (`RF-09`, `RF-20`, `RF-32`, `RNF-07`), la reversión de conquista al eliminar las actividades que la originaron (`§1.4`, `§1.5`, `RF-20`, `RF-49`, `RF-53`) y `Resend` por SMTP autenticado como proveedor definitivo de correo (`D-03`, `§3.2`).
- Evidencia: PR #132 (`docs/hld-correcciones` → `development`).
- Decisiones: ninguna nueva (aplica D-27 y D-29).
- Siguiente paso: revisión y merge de Ashley en PR #132 hacia `development`.

## 2026-11-17 — Diana — CTZ-25 Análisis de encuesta a corredores (n = 28) y orden de P1
- Hecho: tabuladas las 28 respuestas reales de `runner-survey` (meta de 15 superada en +87 %, 16 voluntarios beta sin correos en el repo) en `docs/producto/encuesta-corredores.md`, incluyendo limitaciones de la muestra y síntesis de respuestas abiertas; definido el orden tentativo de prioridad para P1 (Logros → Retos → Rankings → Clubes → Feed social, con avisos de voz como preferencia desactivable) y actualizado `docs/ESTADO.md`.
- Evidencia: PR #130 (`docs/CTZ-25-survey-analysis` → `development`), `docs/producto/encuesta-corredores.md` (`## Análisis (CTZ-25)`), `docs/DECISIONES.md` (`D-31`) y `docs/ESTADO.md`.
- Decisiones: D-31.
- Siguiente paso: revisar resultados tras la beta y completar CTZ-26 (criterios de aceptación de S2 y S3).

## 2026-11-17 — Rowlis — CTZ-08 Esqueleto de la app móvil
- Hecho: esqueleto en `mobile/` con Expo SDK 54 (`expo ~54.0.36`, `react 19.1.0`, `react-native 0.81.5`), TypeScript `strict` (`noUncheckedIndexedAccess`), Expo Router (`typedRoutes`) con las 5 pestañas vacías (`Mapa`, `Feed`, `Trackear`, `Clubes`, `Perfil`), `src/i18n/es.json` con helper `t()` tipado en compilación, tokens iniciales en `src/theme/`, script `npm run api:types` (`openapi-typescript` → `src/api/schema.d.ts`), ESLint 9 (`no-explicit-any: error`, `no-console: error`), Prettier y Jest (`jest-expo` + React Native Testing Library). Vinculado al proyecto EAS de la organización `terrun` (`9ca8c8c5-510a-468e-9dce-d6e360efac90`, esquema `terrun://`, paquete `com.terrun.app`).
- Evidencia: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` (2 suites, 4 pruebas en verde) y `npx expo export --platform android` exitosos en local.
- Decisiones: D-30.
- Siguiente paso: abrir el PR de `feat/CTZ-08-mobile-app-skeleton` contra `development` (cierra issue #15) y continuar con CTZ-09, CTZ-17 y CTZ-22.

## 2026-11-17 — Ashley — Revisión de CTZ-27, semilla legal y recorte de 200 m
- Hecho: revisé y mergeé el PR #128 de Diana tras dos rondas (versión 1.0 con los nombres de la semilla, conservación alineada con LLD §4.5, visibilidad por actividad, cookies, D-28). Migración `AlignLegalEffectiveDateAndAddRouteTrimSetting`: vigencia de los textos 1.0 al 17/11 y parámetro público `privacy.route_trim_m = 200`. Prueba nueva que comprueba que cada URL de `legal_document` corresponde a un archivo del repositorio. LLD v1.11 con el recorte en §2.4, §3, §4.1, §7.2 y el caso MT-21; backlog: CTZ-31b citaba MT-16 (récord de 5 km) en lugar del caso del recorte; README legal con las URLs de `main`, como la semilla.
- Evidencia: 63 pruebas en verde (1 nueva), `dotnet format` sin cambios, build sin advertencias; PR de `fix/CTZ-27-legal-seed-and-route-trim`.
- Decisiones: D-29.
- Siguiente paso: tras el merge, QA aplica la migración al desplegar `development`; Rowlis puede empezar CTZ-17 (lee `privacy.route_trim_m` en `/settings/public`). El recorte se implementa en CTZ-31b/CTZ-32 con MT-21.

## 2026-11-17 — Diana — CTZ-27 Términos y Condiciones y Política de Privacidad v1.0
- Hecho: redactados y publicados los documentos legales v1.0 (vigencia desde 17/11/2026) en `docs/producto/legal/terminos-v1.0.md` y `privacidad-v1.0.md` con lenguaje cercano para el usuario final, cuadro "Lo esencial", cumplimiento de la Ley 172-13 (no uso de cookies, visibilidad por actividad, recorte de 200 m, borrado en 24 h con anonimización de auditoría, correos oficiales `privacidad@terrun-info.com` y `soporte@terrun-info.com`, regiones verificadas y plazo de respuesta de 10 días hábiles); actualizados `legal/README.md` (con `LegalDocumentSeed.cs` y las dos casillas separadas de registro con declaración de 18 años), `CUMPLIMIENTO.md`, `NOTA-FASE-REAL.md` y `ESTADO.md`.
- Evidencia: PR #128 (`docs/CTZ-27-legal-documents-v1` → `development`).
- Decisiones: D-28 (edad mínima 18 años, exclusión temporal de *handbike*, plazo de 10 días hábiles, proveedores y regiones).
- Siguiente paso: tras el merge del PR #128, Ashley actualiza la vigencia en `LegalDocumentSeed.cs` y Rowlis consume `/legal/current` en `CTZ-17` y `CTZ-23`.

## 2026-11-17 — Ashley — Rama `development` antes de `main`
- Hecho: `development` pasa a ser la rama de integración y la rama por defecto; `main` solo recibe PR desde `development`. Los workflows `backend`, `mobile`, `politica` e `integridad` corren en PR y push a las dos ramas; `integridad` rechaza PR a `main` desde cualquier otra rama (y se repite si cambian la base); el hook `pre-commit` bloquea commits directos en `development`; guía, CONTRIBUTING, primer día, README del backend y ESTADO apuntan a `development`.
- Evidencia: PR de `chore/development-branch`.
- Decisiones: D-27.
- Siguiente paso: tras el merge, Ashley crea `development` desde `main`, le aplica la protección, la deja como rama por defecto y cambia en Render la rama de `terrun-api-qa` a `development`. Rowlis abre el PR de CTZ-08 contra `development`.

## 2026-11-16 — Ashley — CI de la app (`mobile.yml`) para CTZ-08
- Hecho: workflow `mobile.yml` (Node LTS con npm: `npm ci`, `lint`, `format:check`, `typecheck` y `test` dentro de `mobile/`). Corre en todos los PR como `backend.yml` y pasa sin revisar nada mientras no exista `mobile/package.json`, así entra a `main` antes que CTZ-08. Lo sube Ashley porque `integridad` solo deja cambiar `.github/` a la dueña del repo (D-20); con eso el PR de CTZ-08 puede cumplir "lint y pruebas en verde en la CI".
- Evidencia: PR de `chore/ci-mobile-workflow`.
- Decisiones: ninguna nueva (aplica D-20).
- Siguiente paso: Rowlis usa npm con `package-lock.json` y esos nombres de scripts en CTZ-08; cuando CTZ-08 esté en `main`, Ashley agrega `mobile` como check obligatorio.

## 2026-11-15 — Ashley — CTZ-14 Registro, verificación, login, refresh y logout
- Hecho: módulo `Identity` con `POST /api/v1/auth/register`, `verify-email`, `resend-verification`, `login`, `refresh` y `logout`. PBKDF2-SHA512 de 210.000 iteraciones, lista de 10.000 contraseñas comunes, JWT de 15 min con `sv` validado en cada solicitud, refresh de 30 días con rotación y revocación de la familia ante una reutilización, código de verificación de 6 dígitos (24 h, 5 intentos), evidencia del consentimiento (`method`, `app_version`), auditoría de cada inicio de sesión y correo por SMTP. Revisión de completitud: login sin pistas de tiempo, carrera de dos registros iguales resuelta por el índice único, límite de tasa por usuario (`sub`), logout que no dispara la alarma de robo, Bearer en OpenAPI y controladores con token por defecto.
- Evidencia: 62 pruebas en verde (26 nuevas de autenticación); mutaciones de los tres criterios verificadas; prueba de humo en `Staging` (registro 201, login, logout 204, refresh posterior 401, log de correo sin el código).
- Decisiones: D-26; LLD v1.10.
- Antes del merge: crear la variable `Jwt__Key` en Render (sin ella QA no arranca). Pendiente: comprar el dominio y configurar SMTP para que QA envíe correos.
- Siguiente paso: CTZ-16 (`GET /me` y `PATCH /me/profile`).

## 2026-11-15 — Ashley — Evaluación de cumplimiento legal
- Hecho: `docs/producto/legal/CUMPLIMIENTO.md` evalúa nueve puntos de cumplimiento contra lo que es Terrun (app gratuita con GPS en segundo plano que se publicará en Google Play): marco aplicable (Ley 172-13, Ley 136-03, eliminación de cuentas y ubicación en segundo plano de Google Play, licencia ODbL), estado de cada punto, responsable y contenido mínimo de la política de privacidad. No aplican, por ahora, la política de cookies (no se usan) ni la de reembolso (no se cobra).
- Evidencia: revisión de `survey/index.html` (sin cookies ni analítica, aviso de privacidad y atribución de OpenStreetMap presentes) y del modelo de datos (`consent` por documento).
- Decisiones pendientes: edad mínima (Diana); `DELETE /me` antes de publicar en Google Play; casilla de consentimiento en la encuesta o cerrarla.
- Siguiente paso: Diana redacta los textos en CTZ-27 con el contenido mínimo; Ashley suma el "cómo" del consentimiento en CTZ-14.

## 2026-11-15 — Ashley — Revisión de completitud de CTZ-03 y CTZ-04
- Hecho: revisión de lo ya mergeado contra el HLD y el LLD completos. En CTZ-03 faltaban las convenciones transversales de la API; quedaron en `src/Terrun.Api/Web/` (prefijo `/api/v1`, enums `snake_case`, errores con `code` y `traceId`, FluentValidation, límite de tasa, 2 MB, cabeceras de seguridad, HSTS y logs JSON). Guía del primer día: Rowlis también necesita .NET y Docker (D-16) y `dotnet tool restore`. Estándares §2.1: las constantes privadas usan `_camelCase`, como exige `.editorconfig`.
- Evidencia: 34 pruebas en verde (13 nuevas de convenciones, una sobre Kestrel real para el tope de 2 MB); mutaciones verificadas (sin prefijo ni convertidor de enums fallan 7 pruebas); API en `Staging` con logs JSON y `traceId` igual en la respuesta y en el log.
- Decisiones: D-24; LLD v1.8. Además, D-23: la revisión de completitud queda obligatoria antes de cada PR (guía §5 paso 7 y §8 regla 10, Definition of Done, plantilla de PR y guía del primer día; PR #120).
- Hallazgo en CTZ-04: con los planes gratis, Render se duerme a los 15 min sin tráfico y Neon da 100 horas de cómputo al mes; los trabajos en segundo plano del LLD §6 no eran viables. Decidido D-25: GitHub Actions como programador, procesamiento al subir y producción en un proyecto de Neon aparte; LLD v1.9 y nueva historia CTZ-104 (S2).
- Siguiente paso: CTZ-14; CTZ-104 entra en el S2 (Diana debe incluirla en la planificación).

## 2026-11-15 — Ashley — CTZ-13 Migración inicial
- Hecho: entidades y enums de M1 (6 tablas), M2 (4), M13 (1) y `audit_log` (M12, adelantada para CTZ-14) en `Terrun.Domain`; configuraciones de EF con los nombres del estándar (`pk_`, `fk_`, `uk_`, `ck_`), `citext`, `geography(point, 4326)`, `CHECK` de peso y radio, y defaults de preferencias activos; migración `AddIdentityProfileAndSettingsTables` con los 20 parámetros del LLD §2.4 y los documentos legales v1.0. La API aplica las migraciones al arrancar. Revisión de integridad contra el LLD completo: se agregaron `security_version` (claim `sv`), índice por `family_id`, interceptor de `created_at`/`updated_at` con `TimeProvider` y `audit_log` inmutable por trigger. 14 pruebas de integración nuevas (22 en total). Las fechas se redondean a microsegundos, la precisión de PostgreSQL (la CI en Linux lo detectó).
- Evidencia: `dotnet test` 22/22; `docker compose up` desde cero migra y responde Healthy (y al reiniciar: "No migrations were applied"); migración aplicada en una rama temporal de Neon copiada de `qa` (12 tablas, `audit_log` rechaza DELETE) y rama borrada. Mutaciones verificadas: un cambio de modelo sin migración y quitar el interceptor de fechas hacen fallar las pruebas.
- Decisiones: D-22; LLD v1.7.
- Siguiente paso: al mergear, Render migra la rama `qa` de Neon. Sigue CTZ-14 (registro y login). Diana debe nombrar los textos de CTZ-27 `terminos-v1.0.md` y `privacidad-v1.0.md`.

## 2026-11-15 — Ashley — Cierre del S0 y planificación del S1
- Hecho: S0 cerrado con 7 de 12 historias (CTZ-01 a CTZ-07); CTZ-08 a CTZ-12 pasan al S1 sin avance en el repo. `ESTADO.md` reescrito para el S1 (23 historias: 18 del backlog y 5 que vienen de S0), con el orden por persona según dependencias. CTZ-18 (despliegue de QA) queda hecha porque se adelantó en CTZ-04. `docs/sprints/S0.md` completado y `docs/sprints/S1.md` creado con el compromiso y los riesgos.
- Evidencia: `docs/ESTADO.md`, `docs/sprints/S0.md`, `docs/sprints/S1.md`; https://terrun-api-qa.onrender.com/health.
- Riesgos: carga de Rowlis (9 historias; CTZ-15 y CTZ-23b, ambas P1, son candidatas a S2 si Diana lo decide) y el hito del 20/11, que depende de que CTZ-08 esté en `main` a más tardar el martes 17.
- Siguiente paso: Rowlis arranca CTZ-08; Ashley, CTZ-13; Diana, CTZ-27.

## 2026-11-15 — Ashley — CTZ-04 Cuentas de servicios (cierre)
- Hecho: Render `terrun-api-qa` (Docker, Virginia, despliegue automático desde `main`) conectado a la rama `qa` de Neon; `/health` = Healthy, `/swagger` 200 y OpenAPI 3.1.1 con `servers` en `https` (gracias a `ASPNETCORE_FORWARDEDHEADERS_ENABLED`). Organización `terrun` en Expo con Diana (Admin) y Jorge, Rowlis, Rangelis y Jaime (Developer) invitados. LLD v1.6 (§8: variables y ambiente de QA).
- Evidencia: https://terrun-api-qa.onrender.com/health; `docs/DECISIONES.md` (D-21).
- Decisiones: D-21.
- Siguiente paso: invitar a Rowlis y Diana a la organización de Neon; pasar `ESTADO.md` al S1 en la planificación.

## 2026-11-15 — Ashley — Reglas de `main` (D-20) y CTZ-04 (Neon)
- Hecho: PR #115 (CTZ-03) mergeado. `main` ya no exige aprobación; quedan obligatorios los checks `autoria`, `integridad` y `backend`, la rama al día, las conversaciones resueltas y el bloqueo de push directo, push forzado y borrado, sin excepciones para administradores. Nuevo workflow `integridad` (`pull_request_target`): solo la dueña del repo cambia `.github/`. Etiquetas `v*` inmutables y alertas de Dependabot activas.
- Hecho: CTZ-04, parte Neon: organización y proyecto `terrun` (Postgres 16, AWS us-east-1), base `terrun`, ramas `main` y `qa` con PostGIS 3.3.10 (es la versión que ofrece Neon para Postgres 16; local usa 3.5). La API local conectada a la rama `qa` respondió `/health` = Healthy. Las credenciales no están en el repo.
- Evidencia: protección de `main` y ruleset de etiquetas consultados por la API de GitHub; `docs/DECISIONES.md` (D-20); LLD v1.5.
- Decisiones: D-20.
- Siguiente paso: Expo (organización e invitaciones) y Render (servicio `qa`) para cerrar CTZ-04; registrar la decisión de credenciales y PostGIS en D-21.

## 2026-11-14 — Ashley — CTZ-03 Esqueleto del backend
- Hecho: solución `backend/Terrun.slnx` (Api, Domain, Infrastructure, Engine + 2 proyectos de pruebas), `TerrunDbContext` con PostGIS y snake_case, `/health` (API + BD), Swagger y OpenAPI 3.1, `Dockerfile` y `docker-compose.yml` con `postgis/postgis:16-3.5`, y CI `backend.yml` (formato, build y pruebas). 8 pruebas en verde: integración con Testcontainers y reglas de dependencias del LLD §1.2. D-19 y LLD v1.4.
- Evidencia: PR #115; `dotnet test` 8/8 y `docker compose up` con `/health` = Healthy, verificados desde cero en local.
- Decisiones: D-19.
- Siguiente paso: aprobación del PR (Rowlis o Diana); luego agregar el check `backend` como obligatorio en la protección de `main` y seguir con CTZ-04 (cuentas de Neon, Render y Expo).

## 2026-11-14 — Ashley — Ajustes tras el HLD v2.0 (PR #6)
- Hecho: LLD v1.3 alineado con el HLD v2.0 ("trackear" en lugar de "grabar", referencia al HLD v2.0 y al v1.2 post-MVP) y entregables `LLD-Terrun.docx`/`.pdf` regenerados; plan de pruebas apuntando al Anexo B del HLD v1.2 post-MVP y a los módulos M1–M13 del LLD; corregida en D-18 la historia que pasa a P0 (CTZ-54, no CTZ-55); encabezado de `ESTADO.md` con el hito del 20/11.
- Evidencia: `docs/02-LLD.md`, `docs/entregables/LLD-Terrun.pdf`, `docs/qa/01-PLAN-PRUEBAS.md`, `docs/DECISIONES.md`, `docs/ESTADO.md`.
- Hecho: CTZ-02 cerrada; los 6 integrantes tienen acceso al repo y `main` quedó protegida (PR obligatorio con 1 aprobación, check `autoria`, sin excepciones para administradores). Un push directo a `main` fue rechazado por GitHub.
- Hecho: tablero del equipo movido a la cuenta AshFranco y ligado al repo (https://github.com/users/AshFranco/projects/4): 106 historias (4 en Hecha, 102 en Pendiente), público, con auto-add de issues nuevos. Enlazado desde el README, `ESTADO.md` y la guía (§2, §5 y §6); la plantilla de PR aclara que `Closes #` lleva el número del issue.
- Siguiente paso: CTZ-03 (esqueleto del backend).

## 2026-11-13 — Diana — Actualización de responsables S0, cierre de encuesta (23 respuestas), HLD v2.0 académico y HLD v1.2 post-MVP
- Hecho: actualizados los responsables de S0 en `docs/03-BACKLOG.md` y `docs/ESTADO.md` (`CTZ-08` y `CTZ-09` → Rowlis; `CTZ-10` → Jorge) y alineada la descripción de roles según `D-16`. Cerrado `CTZ-05` con 23 respuestas recolectadas (superando la meta de 15). Incorporado el **HLD v2.0** como entregable oficial para este período académico / MVP (`docs/01-HLD.md` y `docs/entregables/HLD-Terrun.docx`) aplicando las observaciones del profesor (*trackear*, descarte de P2 y de relojes inteligentes, síntesis en 29 RF —17 P0 y 12 P1— alineados con el backlog y versión concisa de ~10–11 páginas), y conservado el **HLD v1.2** completo con anexos como referencia para la evolución posterior al MVP (`docs/01-HLD-v1.2-post-MVP.md` y `docs/entregables/HLD-Terrun-v1.2-post-MVP.docx`, decisión `D-17`).
- Evidencia: `docs/03-BACKLOG.md`, `docs/ESTADO.md`, `docs/DECISIONES.md` (D-15, D-16 y D-17), `docs/01-HLD.md`, `docs/01-HLD-v1.2-post-MVP.md`, `docs/entregables/HLD-Terrun.docx`, `docs/entregables/HLD-Terrun-v1.2-post-MVP.docx`.
- Decisiones: D-15, D-16, D-17.
- Siguiente paso: cargar el backlog en GitHub Projects (`CTZ-06`) y documentar el análisis detallado de la encuesta en el S1 (`CTZ-25`).

## 2026-11-13 — Ashley — Ajuste de asignaciones del equipo (D-16)
- Hecho: Rowlis toma CTZ-08 y CTZ-09 y Jorge toma CTZ-10; Rowlis se suma al backend en funciones puntuales. Actualizados la guía §3, el LLD (v1.2), `docs/sprints/S0.md`, el README, `CONTRIBUTING.md` (revisores) y `scripts/configurar-entorno.sh`.
- Evidencia: `docs/DECISIONES.md` (D-16).
- Decisiones: D-16.
- Siguiente paso: Diana actualiza los responsables en `docs/03-BACKLOG.md` y `docs/ESTADO.md`; Ashley define qué funciones de backend toma Rowlis.

## 2026-11-13 — Ashley — HLD v1.2 de Diana incorporado al repo
- Hecho: el HLD v1.2 de Diana (estructura oficial de la asignatura, 90 RF por módulos, diseño visual de Terrun) pasa a ser el entregable `docs/entregables/HLD-Terrun.docx` y su PDF, con D-16 aplicado, asteriscos sobrantes quitados y una errata corregida. `docs/01-HLD.md` se regeneró desde el docx como versión de lectura; `scripts/generar_documentos.py` ya no genera el HLD. Referencias a secciones viejas del HLD corregidas en el backlog y el plan de pruebas.
- Evidencia: `docs/entregables/HLD-Terrun.pdf` (46 páginas).
- Siguiente paso: revisar con Diana las observaciones de la revisión (riesgos y hitos que se cayeron, prioridades inconsistentes, cifras de la encuesta).

## 2026-11-11 — Diana — CTZ-07 y CTZ-05 Confirmación del stack React y difusión de la encuesta
- Hecho: confirmado con Jorge y Rowlis que se sienten cómodos trabajando con React + TypeScript y React Native + Expo (queda validado el supuesto S-01 y resuelto el bloqueo de front). Enlace de la encuesta (`https://terrun-encuesta.netlify.app`) compartido con los corredores; ya está circulando y recibiendo respuestas.
- Evidencia: `docs/DECISIONES.md` (D-15), panel de Netlify Forms (`runner-survey`).
- Decisiones: D-15.
- Siguiente paso: alcanzar las 15 respuestas antes del 18/11 para analizarlas en el S1 (CTZ-25) y cargar el backlog en GitHub Projects (CTZ-06) al completarse CTZ-02.

## 2026-11-11 — Ashley — Guía del primer día (onboarding con Claude Code)
- Hecho: `docs/05-PRIMER-DIA.md`, con el texto que cada integrante pega en Claude Code para clonar, correr `configurar-entorno.sh`, leer los documentos en orden, revisar las herramientas de su rol y seguir la guía al pie de la letra. Enlazado desde el README y la guía §2; el README clona en la carpeta `terrun`.
- Evidencia: `docs/05-PRIMER-DIA.md`.
- Siguiente paso: Ashley invita al equipo (CTZ-02) y comparte el documento en el grupo.

## 2026-11-11 — Ashley — Cierre del día: estado del S0
- Hecho hoy: PR #2 (barrios, HLD y LLD v1.1, D-13) y PR #3 (encuesta a corredores, D-14) mergeados a `main`. Encuesta en línea en https://terrun-encuesta.netlify.app con 0 respuestas (la de prueba se borró).
- Estado por tarea:
  - CTZ-01 🔄 Entregar el HLD y el LLD **v1.0** hoy (están en Descargas; la v1.1 con barrios vive en `docs/entregables/`). Anotar aquí las observaciones del profesor.
  - CTZ-02 🔄 Repo creado; falta invitar al equipo como colaboradores y proteger `main` (en repo privado requiere GitHub Pro, gratis con el Student Developer Pack). Activar "Automatically delete head branches".
  - CTZ-03 ⬜ Esqueleto del backend .NET 10. Es la siguiente tarea de Ashley; depende de CTZ-02.
  - CTZ-04 ⬜ Cuentas en Neon, Render y Expo.
  - CTZ-05 🔄 Diana comparte el link por WhatsApp; meta: 15 respuestas antes del 18/11.
  - CTZ-07 ⬜ Diana confirma con Jorge y Rowlis que dominan React (supuesto S-01). Es lo más urgente del S0.
  - CTZ-06 y CTZ-08 a CTZ-12 ⬜ Sin empezar.
- Pendiente técnico: traducir al inglés los scripts `generar_diagramas.py`, `generar_documentos.py` y `configurar-entorno.sh` (D-11).
- Evidencia: `git log origin/main` (merge `469a558`); panel de Netlify → *Forms* → `runner-survey`.
- Siguiente paso: weekly del viernes 13/11. Antes, cerrar CTZ-01 y CTZ-02.

## 2026-11-11 — Ashley — CTZ-05 Página de la encuesta a corredores
- Hecho: página `survey/index.html` con las 12 preguntas, barra de avance, escalas en hexágonos, orden por toques en la pregunta 8 y una demo animada en un teléfono: la carrera 1 por la Churchill toca 10 zonas sin conquistar ninguna y la carrera 2 conquista la zona de la Churchill con Gustavo Mejía Ricart. Respuestas en Netlify Forms; `netlify.toml` y `scripts/build_survey_map.py`.
- Evidencia: vista previa https://claude.ai/artifact/LQkKUP9vBAPeFSR3CWamos; capturas en Chrome sin desborde horizontal; sintaxis del script verificada.
- Decisiones: D-14.
- Publicación: https://terrun-encuesta.netlify.app (Netlify CLI, cuenta personal). Detección de formularios activada y protección de acceso desactivada. Respuesta de prueba recibida con los 16 campos y borrada.
- Siguiente paso: Diana comparte el link por WhatsApp (meta: 15 respuestas antes del 18/11).

## 2026-11-11 — Ashley — Barrios y rey o reina del barrio (D-13)
- Hecho: mapa interactivo con calles reales de Piantini y Naco y la malla H3; simulación: la Churchill completa (2,47 km) toca 10 zonas y no conquista ninguna (máximo 4 de 7); explorar la zona de la Churchill con Gustavo Mejía Ricart la lleva de 3 a 6 sub-celdas. Se adopta el modelo híbrido: HLD y LLD v1.1 (41 tablas, 116 operaciones, MT-19 y MT-20, P-34) e historias CTZ-93 a CTZ-95.
- Evidencia: https://claude.ai/artifact/6V5ai7dURvwS2tfVbFrY1e (privado; compartir desde *Share*), `docs/02-LLD.md` §2.3, §4.3.
- Decisiones: D-13.
- Siguiente paso: Diana busca la fuente de límites de barrios (CTZ-93).

## 2026-11-10 — Ashley — Verificación del nombre Terrun y CTZ-92
- Hecho: push inicial a `AshFranco/Terrun`; verificación de dominios (RDAP), tiendas y marcas; historia CTZ-92 para Diana (decidir la marca comercial antes del 11/12); URL de clonado corregida en el README.
- Evidencia: `docs/producto/nombre-comercial.md`.
- Siguiente paso: Diana ejecuta CTZ-92 en el S4; mientras tanto se trabaja con el nombre Terrun.

## 2026-11-10 — Ashley — Nombre del producto: Terrun (D-12)
- Hecho: nombre aplicado en HLD, LLD, guía, README, backlog, estándares y scripts; carpeta del repo renombrada a `terrun`; HLD y LLD regenerados; commit inicial en `main`.
- Evidencia: `docs/entregables/HLD-Terrun.pdf`, `docs/entregables/LLD-Terrun.pdf`.
- Decisiones: D-12.
- Siguiente paso: verificar disponibilidad del nombre (tiendas, dominio, Instagram) y crear el repo `terrun` en GitHub (CTZ-02).

## 2026-11-10 — Ashley — Código en inglés (D-11)
- Hecho: estándares reescritos con la regla "todo lo técnico en inglés" y un glosario español → inglés; LLD rehecho con las 39 tablas, las 112 operaciones, los parámetros, los códigos de error, los trabajos y la estructura de carpetas en inglés; HLD, backlog, guía, CONTRIBUTING, diagramas y `.editorconfig` alineados; HLD y LLD regenerados.
- Evidencia: `docs/04-ESTANDARES-DESARROLLO.md`, `docs/02-LLD.md`, `docs/entregables/*.pdf`.
- Decisiones: D-11.
- Siguiente paso: el equipo revisa el glosario (§1.3) antes del S1.

## 2026-11-10 — Ashley — Estándares de desarrollo
- Hecho: `docs/04-ESTANDARES-DESARROLLO.md` (idioma, nombres por capa, glosario del dominio, reglas de backend/app/pruebas) y `.editorconfig` con reglas de nombres de C#. Enlazados desde la guía, CONTRIBUTING, la plantilla de PR y los criterios de CTZ-03/CTZ-08. Ejemplo JSON del LLD §3.3 alineado con la regla de unidades.
- Evidencia: `docs/04-ESTANDARES-DESARROLLO.md`, `.editorconfig`, LLD regenerado.
- Decisiones: D-10.
- Siguiente paso: el equipo revisa los estándares antes de empezar el S1.

## 2026-11-10 — Ashley — Organización del repositorio
- Hecho: estructura del repo con guía de trabajo, backlog S0–QA2 (CTZ-01 a CTZ-91), estado del sprint, bitácora, decisiones, plantillas de sprint, QA, issues y PR, hook contra la atribución de IA, CI de política de commits y script `configurar-entorno.sh`.
- Evidencia: `docs/00-GUIA-DE-TRABAJO.md`, `docs/03-BACKLOG.md`, `docs/ESTADO.md`, `CONTRIBUTING.md`, `.githooks/`, `.github/`.
- Siguiente paso: crear el repo en GitHub (CTZ-02) e invitar al equipo; cada integrante ejecuta `./scripts/configurar-entorno.sh`.

## 2026-11-10 — Ashley — CTZ-01 HLD y LLD
- Hecho: definición del proyecto con el equipo (roles, stack, reglas del juego), HLD (19 páginas) y LLD (26 páginas) en Word y PDF con 6 diagramas.
- Evidencia: `docs/01-HLD.md`, `docs/02-LLD.md`, `docs/entregables/*.pdf`; regenerables con `scripts/generar_diagramas.py` y `scripts/generar_documentos.py`.
- Decisiones: D-01 a D-09.
- Siguiente paso: entregar los PDFs al profesor el 11/11 y registrar sus observaciones.
