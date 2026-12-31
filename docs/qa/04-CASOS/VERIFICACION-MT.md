# Verificación independiente de los casos matemáticos (`MT`) del motor (`CTZ-48`)

**Historia:** CTZ-48 · **Responsable:** Rangelis (QA) · **Fecha:** 21/12/2026 · **Cierre:** 31/12/2026, con Ashley
**Referencias:** `docs/02-LLD.md` (§4 y §9), `docs/producto/criterios-S2-S3.md` (`CTZ-48`), `docs/qa/04-CASOS/MT-01.md` a `MT-21.md`, `backend/tests/Terrun.Engine.Tests/` y `backend/tests/Terrun.Api.Tests/`.

---

## 1. Alcance y metodología

Se auditaron de forma independiente los **20 casos del MVP** (`MT-01` a `MT-15` y `MT-17` a `MT-21`; `MT-16` pertenece a `CTZ-75` en P2) en tres niveles:

1. **Recálculo matemático independiente:** recomputación en Python (radio medio IUGG `R = 6.371.008,8 m`, Haversine, velocidades, ritmos, *splits*, interpolación MET, máscaras de bits, distancias entre sub-celdas de Zona Z y umbrales `ceil(100 × n^1.5)`).
2. **Cruce línea a línea con `xUnit`:** verificación de que cada caso en `docs/qa/04-CASOS/MT-*.md` coincide exactamente con los datos de entrada, aserciones y atributos `[Trait("Case", "MT-NN")]` en `Terrun.Engine.Tests` y `Terrun.Api.Tests` (ejecutados en la CI `backend` sobre `development`, en verde). *(Nota de máquina local: `backend/global.json` exige `.NET SDK 10.0.400` y esta máquina tiene `10.0.102`, por lo que la ejecución local de `dotnet test` queda sujeta a actualizar el SDK o repasarlo junto con Ashley).*
3. **Ejecución en vivo contra la API de QA (`https://terrun-api-qa.onrender.com`):** subida de recorridos sintéticos en Zona Z (`895f5e716bbffff`) y meridiano del mar Caribe (`lat 10.0, lon -60.0`) para comprobar de punta a punta `MT-04`, `MT-05`, `MT-06`, `MT-07`, `MT-08`, `MT-09`, `MT-13`, `MT-15` y `MT-21`.

---

## 2. Matriz de verificación (`MT-01` a `MT-21`)

| Caso | Criterio núcleo (`CTZ-48` / LLD §9) | Recálculo independiente | Prueba `xUnit` verificada (`[Trait]`) | Verificación en vivo en QA | Estado |
|---|---|---|---|---|---|
| **MT-01** | Haversine 1 km = `1000 m ± 0,5 m` | Meridiano: `1000,000000 m`; ecuador: `1000,000000 m` (`Δlat = 0,008993204°`, ver observación 2 del §3) | `TrackCleanerTests.Haversine_PointsOneKilometerApart_Returns1000Meters` (`[Trait("Case", "MT-01")]`) | Indirecta en distancias exactas de 3000,0 m y 350,0 m | ✅ Coincide |
| **MT-02** | Precisión 45 m > 30 m descartada | Tramo `0→2`: `50 m / 20 s = 2,5 m/s = 9,0 km/h ≤ 25` → válida `50 m` | `TrackCleanerTests.Clean_PointWithAccuracyOf45Meters_...` + `CleaningStepTests` (`MT-02`) | Cubierta por CI + revisión de aserciones | ✅ Coincide |
| **MT-03** | Tramo a 40 km/h inválido, sin distancia ni territorio | `100 m / 9 s = 11,111 m/s = 40,0 km/h` (inválido); `30 m / 10 s = 10,8 km/h` (válido); total válido `30 m`, mov. `10 s` | `TrackCleanerTests.Clean_LegAt40KmPerHour_...` + `TerritoryTracerTests.Trace_InvalidLegTooFast_...` (`MT-03`) | Cubierta por CI + revisión de aserciones | ✅ Coincide |
| **MT-04** | Ritmo 2:10 min/km → `in_review` (`invalid_distance`); 2:26 min/km → `min_pace` | `1000/130 = 7,6923 m/s = 27,69 km/h` → 100 % inválido (`9230,8 m`); `1000/146 = 24,66 km/h` → `146 < 150 s/km` | `AntiCheatJudgeTests.Judge_PaceOf2m10sPerKmFor20Minutes_...` + `Judge_PaceOf2m26sPerKm_...` + `CleaningStepTests` (`MT-04`) | **Probado en QA** (`2:26/km`): `status = in_review`, `statusReason = anticheat`, oculta `404` a terceros | ✅ Coincide |
| **MT-05** | Actividad < 180 s procesada sin territorio | `111 s < 180 s`; `11 × 30 = 330 m`, `status_reason = too_short` | `MetricsStepTests.Upload_ActivityOf2Minutes_...` + `TerritoryStepTests.Upload_ActivityTooShort_...` (`MT-05`) | **Probado en QA** (`119 s / 350 m`): `status = processed`, `statusReason = too_short`, `newZones = 0` | ✅ Coincide |
| **MT-06** *(núcleo)* | 4 sub-celdas (`1→0→2→0→3`) en Zona Z → `in_progress` 4/7, sin conquista | Distancias desde celda 0 exactas (`123,0 / 128,7 / 132,1 m`), ruta `512,6 m` (`256,3 s` a 2 m/s), máscara `0b0001111 = 15`, `4 < 5` | `TerritoryTracerTests.Trace_RouteThroughSubCells1023_...` + `TerritoryStepTests.Upload_Mt06ThenMt07ThenMt08_...` (`MT-06`) | **Probado en QA** (`GET /zones/895f5e716bbffff`): `cellMask = 15`, `visitedCells = 4`, `conqueredAt = null`, `newZones = 0` | ✅ Coincide |
| **MT-07** *(núcleo)* | Segunda carrera (`0→4→0→4`) suma sub-celda 4 → conquista 5/7, +50 XP, `newZones = 1` | Ruta `396,4 m` (`198,2 s`), `15 OR 17 = 31` (`0b0011111`), `5 ≥ 5` | `TerritoryTracerTests.Trace_SecondRouteAddingSubCell4_...` + `TerritoryStepTests` + `XpTests` (`MT-07`) | **Probado en QA**: `cellMask = 31`, `visitedCells = 5`, `conqueredAt` asignada, `newZones = 1`, `GET /me/xp` con `conquest: +50 XP` | ✅ Coincide |
| **MT-08** *(núcleo)* | Repetir MT-07 no cambia máscara ni crea conquista | `31 OR 17 = 31`, restricción única `uk_conquest_user_id_zone_h3` | `TerritoryTracerTests.Trace_RepeatingTheRouteOfMt07_...` + `TerritoryStepTests` (`MT-08`) | **Probado en QA**: `cellMask = 31` sin cambio, `newZones = 0` | ✅ Coincide |
| **MT-09** *(núcleo)* | Reenviar mismo `clientId` no duplica actividad ni efectos | Índice único `(user_id, client_id)` devuelve `200 OK` con el mismo `id` | `ActivityUploadTests` (secuencial y 8 concurrentes) + `TerritoryStepTests.Upload_SameClientIdTwice_...` (`MT-09`) | **Probado en QA**: `POST /activities` devuelve `202` y al reenviar mismo `clientId` responde `200` con idéntico `id` | ✅ Coincide |
| **MT-10** | B (14 pts) supera a A (7 pts) → `stolen`, dueño = B, aviso a A, +40 XP | `14 > 7 ≥ 3`, `zones_owned` A `1→0`, B `0→1`, `total_steals` +1, +40 XP (sin +30 de dominio) | `OwnershipJudgeTests` + `OwnershipTests` + `XpTests` + `NotificationTests` (`MT-10`) | Cubierta por CI + revisión de aserciones (campo en `CTZ-60`) | ✅ Coincide |
| **MT-11** | Empate 7 = 7 conserva al dueño A | Regla §4.3: dueño actual gana empate aunque retador llegara primero | `OwnershipJudgeTests.Judge_TieBetweenOwnerAndChallenger_...` + `OwnershipTests` (`MT-11`) | Cubierta por CI + revisión de aserciones | ✅ Coincide |
| **MT-12** | Puntos fuera de ventana de 30 días → `lost_inactivity` o `stolen` | `hoy − 30 > D`: A baja a 0; si nadie ≥ 3 → `lost_inactivity`; si B = 7 ≥ 3 → `stolen` | `OwnershipJudgeTests` (2 ramas) + `OwnershipTests.NightlyJob_*` (`MT-12`) | Cubierta por CI + revisión de aserciones (requiere reloj simulado) | ✅ Coincide |
| **MT-13** *(núcleo)* | Borrar actividad que conquistó revierte máscara, conquista, dominio y XP | Al borrar MT-07, máscara reconstruida `31 → 15` (4/7 < 5), conquista eliminada y ajuste `−50 XP` + distancia | `TerritoryStepTests.Delete_ActivityThatConquered_*` + `OwnershipTests` + `XpTests` (`MT-13`) | **Probado en QA**: `DELETE` de MT-07 y MT-08 (`204`, `204`) revierte `cellMask 31 → 15`, `visitedCells = 4` y `conqueredAt = null` | ✅ Coincide |
| **MT-14** | Pausa de 10 min entre segmentos 0 y 1 no suma distancia ni tiempo | `2 × 9 × 30 m = 540 m`; `2 × 9 × 10 s = 180 s`; brecha de 500 m y 600 s ignorada | `TrackCleanerTests.Clean_PauseOf10MinutesBetweenSegments_...` + `TerritoryTracerTests` (`MT-14`) | Cubierta por CI + revisión de aserciones | ✅ Coincide |
| **MT-15** | Splits de 5,4 km a 3 m/s + calorías MET | 5 splits de `1000 m / 333,33 s` + 1 de `400 m / 133,33 s`; `MET = 10,625`, `371,875 → 372 kcal` | `MetricsCalculatorTests.Calculate_RunOf5Point4Km_...` + `MetricsStepTests` + `ActivityEndpointsTests` (`MT-15`) | **Probado en QA** (splits 3 km exactos `3 × 1000 m / 300 s`) | ✅ Coincide |
| **MT-16** | Récord de 5 km dentro de 10 km | — | Diferido a P2 (`CTZ-75`) | Fuera del MVP | ⏸️ P2 |
| **MT-17** | Nivel en límites exactos de curva `100 × n^1.5` | `ceil(100 × n^1.5)`: N2=100, N3=283, N4=520, N5=800, N9=2263, N10=2700 | `LevelCurveTests.LevelFor_TotalXpAroundEachThreshold_...` (`MT-17`) | Indirecta en `GET /me/xp` en QA | ✅ Coincide |
| **MT-18** *(núcleo)* | Punto en borde geométrico de zona vecina se asigna por `cellToParent` | Punto `(10.002034040858778, -60.00067145489001)` → sub-celda `8a5f5e716b8ffff` (pos. 1), padre `895f5e716bbffff` (Z), vecino geométrico `895f5e716a3ffff` | `H3GridTests.Locate_PointWhoseGeometricZoneIsTheNeighbor_...` + `ZoneZ.cs` (`MT-18`) | Cubierta por referencia `h3-py 4.5.1` y CI `Terrun.Engine.Tests` | ✅ Coincide |
| **MT-19** | Rey A cae de 3 a 2 zonas (`< 3` mínimo) → `ruler_lost` | `min_zones_for_ruler = 3`; al robar B 1 zona, A=2, B=1 → corona vacante, `version=2`, aviso `neighborhood_ruler_lost` | `NeighborhoodTests.Steal_RulerFallsBelowTheMinimum_LosesTheCrown` (`MT-19`) | Verificado `minZonesForRuler = 3` en `GET /neighborhoods/{id}` en QA | ✅ Coincide |
| **MT-20** | Empate 3 = 3 conserva rey A; con 4 zonas B toma corona | Mismo juez `OwnershipJudge` sobre zonas dominadas; `ruler_gained` al llegar B a 4 | `NeighborhoodTests.Tie_WithTheRuler_KeepsTheCrownUntilTheChallengerHasMore` (`MT-20`) | Cubierta por CI + revisión de aserciones | ✅ Coincide |
| **MT-21** | Recorte de 200 m a terceros (3 km → 2600 m; 350 m → vacío; dueño completo) | `3000 − 400 = 2600 m`; `350 ≤ 400 → vacío`; corte dentro de tramo 1500 m (paso 300 m) interpola en 200 y 1300 m | `RouteTrimmerTests` + `ActivityEndpointsTests.GetRoute_*` (`MT-21`) | **Probado en QA**: 3 km dueño `3000,0 m` vs tercero `2600,0 m`; 350 m dueño `LineString` vs tercero `geometry: null` | ✅ Coincide |

---

## 3. Hallazgos y observaciones de la auditoría

1. **Sin discrepancias funcionales ni defectos:** los 20 casos del MVP (`MT-01` a `MT-15`, `MT-17` a `MT-21`) coinciden entre cálculo manual, aserciones `xUnit` y comportamiento observado en QA.
2. **Observación documental menor en `MT-01.md` (línea 12), corregida:** el ejemplo decimal escrito en prosa (`0,008993216…°`) correspondía a dividir por `6.371.000 m`, mientras que con el radio IUGG indicado en la misma fórmula (`6.371.008,8 m`) el resultado exacto es `0,008993204°`. La diferencia equivale a `0,0014 m` (muy por debajo de la tolerancia de `± 0,5 m`) y el código (`Geo.EarthRadiusM = 6_371_008.8`) usa el valor correcto.
3. **Índice de `docs/qa/04-CASOS/README.md`:** `MT-19.md` y `MT-20.md` existían en la carpeta desde `CTZ-94`, pero faltaban en la tabla índice de `README.md`; se agregaron en esta misma rama.
4. **Cierre conjunto con Ashley (31/12/2026):** repaso hecho por escrito. Rangelis envió los resultados de los seis casos núcleo a partir de este documento y de las hojas `MT`, y Ashley los comparó con su recálculo aparte (Python y `h3-js`). Todo coincide:

| Caso | Dato | Ashley | Rangelis | ¿Coincide? |
|---|---|---|---|---|
| `MT-06` | Distancia, tiempo, máscara y zonas nuevas | 512,6 m, 256,3 s, 15 (4 de 7), 0 | 512,6 m, 256,3 s, 15 (4 de 7), 0 | ✅ |
| `MT-07` | Distancia, tiempo, máscara, zonas nuevas y XP de conquista | 396,4 m, 198,2 s, 31 (5 de 7), 1, +50 | 396,4 m, 198,2 s, 31 (5 de 7), 1, +50 | ✅ |
| `MT-08` | Máscara y zonas nuevas | 31, 0 | 31, 0 | ✅ |
| `MT-09` | Primera subida y reenvío del mismo `clientId` | `202` y `200` con el mismo `id`, sin duplicar | `202` y `200` con el mismo `id`, sin duplicar | ✅ |
| `MT-13` | Máscara y conquista tras borrar la carrera de `MT-07` (caso 1) | 15 (4 de 7), sin conquista, −50 XP | 15 (4 de 7), sin conquista, −50 XP | ✅ |
| `MT-18` | Sub-celda y zona asignada | `8a5f5e716b8ffff`, `895f5e716bbffff` | `8a5f5e716b8ffff`, `895f5e716bbffff` | ✅ |
| `MT-01` | Δlat de 1 km | 0,008993204° | 0,008993204° | ✅ |

   - **Pruebas `xUnit` de los seis casos núcleo**, en local sobre `e26d4a4` (31/12): 12 de 12 en verde (4 de `Terrun.Engine.Tests` y 8 de `Terrun.Api.Tests`).
   - `MT-18` no se ejecutó en vivo en QA: es la asignación de una sub-celda a su zona, y la cubren `H3GridTests` y el recálculo.
