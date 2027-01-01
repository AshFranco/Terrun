# 07 — Lista para aceptar el Hito P0 (CTZ-58)

**Decide:** Diana, el 5/1 (reserva: 6/1 por la mañana), probando la app. Si no puede, acepta Jorge, y Ashley las partes que hizo él (D-103, guía §3). · **Preparada por:** Ashley, el 1/1/2027. · **Estado: lista revisada por Diana el 1/1 (#317); nada está aceptado todavía.**

Reúne los requisitos P0 del HLD (`01-HLD.md`) y los criterios ya escritos en `03-BACKLOG.md` y `criterios-S2-S3.md`. No agrega requisitos. El resultado final se copia al acta de `docs/sprints/S4.md`.

## Cómo se usa
1. Instalar el APK `prod` que sale de la segunda liberación (4/1 por la noche o 5/1 por la mañana). Los APK `qa` y `prod` comparten paquete: **antes de cambiar de uno a otro, subir las carreras pendientes**.
2. Seguir el recorrido de «Prueba con el teléfono», en orden.
3. Revisar «Lo que se acepta con evidencia»: no se puede repetir en una sesión.
4. En cada fila, escribir ✅ o ❌ y quién lo decidió. Un ❌ en un criterio escrito se corrige antes de la entrega (guía §3).

**Evidencia hoy:** 🟢 comprobado por alguien distinto del autor · 🟡 hecho o comprobado en parte · 🔴 falta hacerlo o probarlo.

## Por resolver antes del 5/1

| # | Qué falta | Requisito | Quién |
|---|---|---|---|
| 1 | El tracker no está integrado. El arreglo de los puntos perdidos va en el build 17: #313 entra en #247 si pasa en el Galaxy A14 y Jorge revisa el código. Falta además repetirlo en el A21s, a más tardar el 4/1, antes del APK `prod` y de la aceptación | RF-13, RF-14 | Rangelis (A14) y Jorge (A21s y código); fusiona Ashley |
| 2 | La conexión de la subida con «Grabar» está en una rama local; el PR espera a #247 | RF-16 | Ashley; revisa Jorge |
| 3 | El mapa del recorrido en P-11 y P-09 está en #309, sin fusionar | RF-18 | Ashley; revisa Rowlis |
| 4 | Robos en P-13, leyenda y colores de zona propia y ajena (CTZ-54), sin PR | RF-19, RF-22 | Rowlis; revisa Jorge |
| 5 | El avance de sub-celdas de la carrera en P-09 (CTZ-44) está en #318, sin fusionar | RF-18, RF-21 | Ashley; revisa Rowlis |
| 6 | **Tres pruebas de campo:** conquistar 3 zonas (CTZ-49) y recorrido mixto (CTZ-82), el 2/1; robo entre 2 usuarios (CTZ-60), el 3/1 o el 4/1, con Rangelis (por confirmar; Rowlis, de reserva) | RF-20, RF-22, RF-28 | Jaime; la carrera rápida en vehículo, Jorge |
| 7 | **Falta 1 hora con la pantalla bloqueada usando «Grabar»** (CTZ-39). La del 13/12 se hizo con la pantalla de prueba, no con P-08 | RNF-02 | Jaime, 2/1 |
| 8 | Precisión menor al 3 %: faltan medir las rutas (2/1) y recorrerlas (3/1) | RNF-01 | Rangelis y Jaime |
| 9 | Probar en Android 10 y 11 con el APK `qa` completo, que incluye la subida | RNF-09 | Por asignar, desde el 4/1 |
| 10 | La regresión del P0 (CTZ-59) no tiene fecha; necesita el APK completo | Todos | Rangelis; fecha por acordar |

**Decidido por Diana el 1/1 (D-104)**
- **RF-08:** en esta entrega, el resumen del corredor puede estar en «Perfil». Falta presentarlo al profesor como ajuste del HLD.
- **RNF-09:** Android 10 y 11 se prueban en un emulador con el APK `qa`, o en un teléfono si se consigue.

## Prueba con el teléfono

### 1. Cuenta y perfil

| Requisito | Qué hacer | Debe pasar | Evidencia hoy | Resultado | Quién |
|---|---|---|---|---|---|
| RF-05 | Abrir la app sin sesión | Bienvenida con acceso a registrarse o entrar | 🟢 Build 4 (CTZ-23) | | |
| RF-01, RF-12 | Crear una cuenta con correo | Exige aceptar Términos y Política vigentes; llega el correo y el código verifica la cuenta | 🟢 Build 4 y API | | |
| RF-02 | Cerrar sesión y volver a entrar | Entra de nuevo; con la contraseña equivocada avisa en español | 🟢 Build 4 y API | | |
| RF-06 | Entrar por primera vez y llegar a los permisos | El aviso en español sale antes del diálogo del teléfono; si se niega, la app sigue funcionando | 🟢 Build 4 (CTZ-46) | | |
| RF-07 | Editar nombre, `@handle`, foto, ciudad y datos físicos; cerrar y reabrir | Los cambios siguen ahí y se ven las estadísticas propias | 🟢 Build 4 (CTZ-24, CTZ-36) | | |

Usar una sola cuenta de aceptación: en producción no se crean cuentas de prueba, y esta se borra después con el procedimiento de `06-PRODUCCION.md` §6.

### 2. Grabar una carrera

| Requisito | Qué hacer | Debe pasar | Evidencia hoy | Resultado | Quién |
|---|---|---|---|---|---|
| RF-08, RNF-10 | Desde el mapa, tocar «Grabar» e «Iniciar carrera» | Empieza en 2 toques; todo en español | 🟡 Pestañas en el build 12; «Grabar», en los builds 13 a 16. El resumen del corredor está en «Perfil» (D-104) | | |
| RF-13 | Caminar 5 minutos, 2 con la pantalla bloqueada | Tiempo, distancia y ritmo avanzan; con el permiso dado, se ve la notificación «Grabando carrera» | 🟡 Probado con APK `qa`; sin integrar | | |
| RF-14 | Pausar y reanudar; después, quedarse quieto con la Auto-pausa encendida | En pausa no suma; la automática entra a los 10 s y se reanuda al moverse | 🟡 Igual que RF-13 | | |
| CTZ-33 | **3 veces:** forzar la detención, esperar más de 60 s, reabrir, «Reanudar» y caminar | Las 3 veces abre en «Grabar» (D-93), conserva lo grabado, avisa, no suma el hueco y **sigue sumando después de «Reanudar»** | 🔴 En el A21s falló con los builds 15 y 16; arreglo en el build 17, comprobado en emulador y por probar en el A14 y el A21s. Abrir en «Grabar» todavía no está (condición 1 de D-93, Jorge, 3/1) | | |
| RF-16 | Terminar en modo avión, **cerrar la app**, reabrirla y después volver a conectar | La carrera sigue en cola al reabrir, se sube sola y aparece una sola vez | 🟡 Bien en el emulador el 1/1; sin PR | | |

### 3. Resultado de la carrera

| Requisito | Qué hacer | Debe pasar | Evidencia hoy | Resultado | Quién |
|---|---|---|---|---|---|
| RF-17 | Abrir la carrera terminada | Distancia, tiempo, ritmo, elevación, calorías y parciales por kilómetro | 🟢 API (18 de 18) y parciales en el build 4 | | |
| RF-18 | Ver el resumen y el historial | Mapa del recorrido, métricas oficiales y zonas; la carrera sale en el historial | 🔴 Mapa en #309; falta el avance de sub-celdas | | |
| RF-18 | Editar el título y borrar una carrera | Cambia en el historial; borrar pide confirmación | 🟢 Build 4 (CTZ-35) | | |

**No es un defecto:** la distancia y el tiempo oficiales pueden ser menores que los que mostró «Grabar». El servidor descarta los saltos del GPS, y la app cuenta también la espera hasta el primer punto.

### 4. Territorio

| Requisito | Qué hacer | Debe pasar | Evidencia hoy | Resultado | Quién |
|---|---|---|---|---|---|
| RF-19, RNF-05 | Mover y acercar el mapa, y abrir la leyenda | Hexágonos en menos de 1 s, con un color o patrón por estado. La leyenda muestra los cinco estados con los mismos colores del mapa | 🟡 Velocidad bien en el build 12; faltan la leyenda (CTZ-54) y ver los estados propios | | |
| RF-20 | Recorrer al menos 5 de las 7 partes de una zona | La zona queda conquistada | 🟡 Cálculo y API bien (MT-06 a MT-08, MT-13); falta en la calle (CTZ-49) | | |
| RF-21 | Tocar una zona, y después abrir «Perfil» | Avance de las 7 partes y dueño; el total de zonas está en «Perfil» | 🟢 Build 12 (CTZ-44) y build 4 (CTZ-36) | | |
| RF-22 | Abrir una zona robada | Muestra al nuevo dueño y el robo | 🔴 El servidor cumple (MT-10 a MT-12); faltan CTZ-54 y la prueba de campo (CTZ-60) | | |

## Lo que se acepta con evidencia

| Requisito | Criterio | Evidencia hoy | Falta | Resultado | Quién |
|---|---|---|---|---|---|
| RF-28 | Filtra saltos del GPS y tramos en vehículo de más de 25 km/h (D-106) | 🟡 MT-02, MT-03, MT-04 y MT-14 | Prueba en bicicleta o vehículo (CTZ-82) | | |
| RNF-01 | Error de distancia menor al 3 % | 🔴 Sin medición | R-1 y R-5 (CTZ-12, CTZ-39, #220) | | |
| RNF-02 | 1 hora con la pantalla bloqueada | 🟡 65 min el 13/12 en un Galaxy A14 (D-61), con la pantalla de prueba | 1 hora con «Grabar» (CTZ-39) | | |
| RNF-04 | Mapa y perfil en menos de 500 ms (p95); carrera procesada en menos de 10 s | 🟡 Prueba automática del p95 en territorio; en QA hay mediciones sueltas (393 ms en zonas, 395 ms en territorio) | Medir el p95 en QA (CTZ-59) | | |
| RNF-06 | HTTPS, contraseñas con hash y sesiones cortas | 🟢 API verificada el 21/12 (CTZ-14) | — | | |
| RNF-07 | Consentimiento, sin ubicación en vivo y recorte de 200 m para terceros | 🟢 MT-21 y muro con 2.600 m de 3.000 m | — | | |
| RNF-09 | Android 10 o superior; iOS fuera (D-63) | 🟡 Android 12, 13 y 14 | Android 10 y 11, en emulador o teléfono (D-104): instalar, crear la cuenta, dar el permiso, grabar con la pantalla bloqueada, forzar la detención y subir la carrera | | |
| RNF-11 | 80 % de las reglas del motor con pruebas | 🟢 98,8 % de líneas y 89,8 % de ramas al entregar CTZ-40; 20 casos MT repasados (#310, sin fusionar) | Repetir la medición con el código final | | |

## Fuera de esta aceptación
Los P1 (muro, logros, retos, rankings, barrios, recuperar la contraseña y Google) se deciden aparte el 5/1, igual que cambiar la contraseña desde la cuenta (`RF-03`). Las 8 pantallas P2 y la capa de barrios (CTZ-95) quedan para después de la entrega (D-101 y #305).
