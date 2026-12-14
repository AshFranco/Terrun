# 06 — Prueba de GPS en segundo plano (CTZ-20)

**Historia:** CTZ-20 (issue #27) · **Responsable:** Jorge · **Decisión:** D-53 · **Requisito:** RNF-02 del HLD (captura continua durante al menos 1 hora con la pantalla bloqueada, sin cierre del servicio GPS).

Este informe registra, por teléfono, si la app sigue recibiendo ubicaciones con la pantalla bloqueada. Es la base del veredicto del hito del 20/11 y de la prueba de campo de Jaime (CTZ-29).

## Build usado: perfil `preview`, no un *development build*

La prueba usa un APK hecho con el perfil **`preview`** de EAS Build (`mobile/eas.json`): distribución interna, con el código de la app **incluido** en el APK.

No se usa un *development build* (dev client) porque ese APK no trae el código: lo carga desde Metro, el servidor que corre en la computadora de desarrollo. Para una prueba de 1 hora corriendo por la calle, el teléfono tendría que seguir conectado a esa computadora todo el tiempo. Con `preview` cualquier persona instala el APK desde un link y hace la prueba sola. Tampoco sirve Expo Go: en Android no permite el servicio en primer plano que mantiene vivo el GPS.

La pantalla de prueba solo aparece en ese build (variable `EXPO_PUBLIC_ENABLE_GPS_PROBE`), en la pestaña **Trackear**.

## Qué se mide y por qué no hay "puntos esperados"

La app pide la ubicación como dice LLD §5.1: precisión máxima, **cada 2 s o cada 5 m**. En Android se aplican los dos filtros, así que con la persona quieta no llegan puntos, y eso es correcto. Por eso el informe no compara contra un número de "puntos esperados". La continuidad se mide con los **huecos**: el tiempo sin recibir ningún punto, contando también desde el inicio hasta el primer punto y desde el último punto hasta el final.

- **Hueco máximo:** el silencio más largo y la hora en que empezó (`summary.maxGapStartedAt` del archivo), para cruzarlo con lo que hacía quien probaba (un semáforo, una parada).
- **Huecos de más de 10 s:** cuántas veces el teléfono estuvo más de 10 s sin enviar ubicación.
- **Servicio activo al detener** (`session.serviceAliveAtStop`): `false` significa que Android detuvo el servicio antes de que se tocara Detener. Es la señal más directa de que la prueba falló.
- Un hueco largo **mientras se corría** indica que el sistema congeló o mató el servicio. Un hueco largo **parado** puede ser el filtro de 5 m.

## Cómo hacer la prueba

1. Instalar el APK desde el link de EAS (permitir la instalación de apps de origen desconocido).
2. Cargar el teléfono a más del 80 % y anotar si está en modo de ahorro de batería. **No** cambiar la optimización de batería de Android para la app: la pantalla la registra tal como está, y es la situación real de un corredor.
3. Abrir la app → pestaña **Trackear** → **Iniciar**. Aceptar el permiso de ubicación (**Mientras se usa la app** basta). Debe aparecer la notificación "Terrun · Prueba de GPS".
4. Bloquear la pantalla, guardar el teléfono y **correr o caminar 1 hora** sin abrir la app.
5. Desbloquear, tocar **Detener** y luego **Exportar puntos**. Si la pantalla dice **Interrumpida**, Android detuvo el servicio durante la prueba: tocar igualmente **Detener** y exportar, porque ese archivo es justo la evidencia del fallo. **No** tocar "Iniciar y borrar la prueba anterior" antes de exportar. Enviar el archivo `terrun-gps-probe-AAAAMMDDHHMM.json` a Jorge (WhatsApp o correo).
6. Jorge copia los datos del archivo en la tabla de abajo y guarda el archivo junto a la evidencia del sprint (no en el repositorio: contiene ubicaciones reales).

El archivo trae `session` (inicio, fin, batería, optimización, teléfono), `summary` (los valores de la tabla), `taskErrors` (errores del servicio) y `points` (todos los puntos con hora, coordenadas y precisión). `runtime` debe decir `bare` (build de EAS); si dice `storeClient`, la prueba se hizo en Expo Go y no vale.

## Resultados

Una fila por teléfono y prueba. **Real / emulador** dice si fue un teléfono físico o un emulador de Android Studio; un emulador sirve para comprobar que la pantalla funciona, no para el veredicto.

| Fecha | Quién la hizo | Real / emulador | Marca | Modelo | Android | Optimización de batería | Duración (min) | Puntos recibidos | Hueco máximo (s) | Huecos > 10 s | Batería inicial (%) | Batería final (%) | Errores del servicio | Servicio activo al detener | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 13/12/2026 | Rangelis | Real | Samsung | SM-A146U (Galaxy A14 5G) | 14 (API 34) | Activada | 65,3 | 778 | 31,9 | 8 | 95 | 90 | 0 | Sí | ✅ Cumple (caminando; ver observaciones) |

### Observaciones de la prueba del 13/12/2026 (Rangelis)

Analizado por Ashley el 14/12/2026 desde el archivo exportado (`runtime: bare`, build `preview`). El archivo no se sube al repositorio porque tiene ubicaciones reales.

- **Continuidad:** un punto cada 5,1 s en la mediana (el 95 % de los intervalos, por debajo de 6,3 s), y entre 112 y 125 puntos por cada tramo de 10 minutos. El servicio no se detuvo en ningún momento.
- **Huecos de más de 10 s:** seis de los ocho duran entre 10 y 12 s con unos 5 m recorridos; es el filtro de 5 m a paso lento, no una falla. Hay **una sola pérdida real en movimiento**: dos huecos seguidos (31,9 s y 24,5 s, desde las 19:42:45) en los que se avanzaron unos 126 m. Es compatible con una pérdida de señal o con el ahorro de energía de Samsung, y queda como dato para CTZ-29.
- **Batería:** 5 puntos en 65 minutos, con la optimización de batería de Android activada.
- **Distancia:** la pantalla de prueba marca 8,23 km, una suma simple entre puntos. La precisión fue floja (mediana de 22 m; 181 de 779 puntos por encima de 30 m) y el ruido infla la suma. El limpiador del servidor, con los parámetros sembrados (`anticheat.max_accuracy_m` = 30, `max_speed_kmh` = 25, `max_jump_m` = 200 en 5 s), descarta los 181 puntos imprecisos y deja **6,26 km válidos y 56 minutos en movimiento**. Confirma que la distancia oficial tiene que salir del servidor (LLD §4.1).
- **Ritmo:** la velocidad del teléfono (mediana de 1,1 m/s) indica que la prueba fue sobre todo **caminando**. No se repite corriendo (D-61).

## iOS

**No probado.** La prueba en iPhone es CTZ-20b (P1) y depende de una cuenta de Apple Developer (D-18); sin ella no se puede instalar el build en un iPhone real. Si no hay cuenta, CTZ-20b se cierra como "No aplica".

## Veredicto para el hito

**Cumple RNF-02 en Android (14/12/2026, D-61):** en un Samsung Galaxy A14 5G con Android 14 y la optimización de batería activada, el servicio entregó ubicaciones durante los 65 minutos con la pantalla bloqueada, sin errores y con una sola pérdida de unos 57 s. Se libera el camino del tracker (CTZ-33) y de la cola de subida (CTZ-34). La prueba en más teléfonos sigue en CTZ-29. Criterio: RNF-02: el servicio debe seguir entregando ubicaciones durante toda la hora con la pantalla bloqueada. Los defectos (por ejemplo, el servicio se detiene en una marca concreta) van a `02-REGISTRO-DEFECTOS.md`.

## Limitaciones conocidas

- Si alguien cierra la app desde la lista de recientes, Android puede detener el servicio; en algunas marcas, el ahorro de batería lo hace solo (ver https://dontkillmyapp.com). Se anota en la fila del teléfono.
- La notificación muestra un texto fijo; la distancia y el tiempo en vivo de LLD §5.1 llegan con el tracker (CTZ-33).
- La distancia del archivo es una suma simple entre puntos, sin la limpieza del servidor; sirve como referencia, no como distancia oficial.
