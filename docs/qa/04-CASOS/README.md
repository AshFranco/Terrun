# Casos del motor calculados a mano (LLD §9)

Cada caso MT del LLD §9 tiene aquí su entrada, el cálculo paso a paso y el resultado esperado. La prueba automatizada que lo comprueba lleva el atributo `[Trait("Case", "MT-NN")]` y se indica en cada archivo. Si una prueba y un cálculo no coinciden, manda el cálculo: se corrige el código o se abre un defecto.

## Convenciones

- **Coordenadas inventadas** (estándares §6): origen en `lat 10.0, lon -60.0`, en medio del mar Caribe. Los puntos avanzan hacia el norte por el meridiano, porque ahí la distancia de Haversine es exactamente `R × Δφ` y el cálculo a mano es directo.
- **Radio de la Tierra:** `R = 6.371.008,8 m` (radio medio de la IUGG). Para avanzar `d` metros al norte: `Δlat = d / R × 180 / π` grados.
- **Parámetros:** los de la semilla de `system_setting` (LLD §2.4): `anticheat.max_accuracy_m = 30`, `anticheat.max_jump_m = 200`, `anticheat.jump_window_s = 5`, `anticheat.max_speed_kmh = 25`, `anticheat.min_pace_s_per_km = 150`, `anticheat.max_invalid_distance_pct = 20` `activity.auto_pause_speed_mps = 0,5` (umbral de "en movimiento"), `anticheat.min_duration_s = 180`, `privacy.route_trim_m = 200` y `calories.default_weight_kg = 70`.
- **Celdas H3 (MT-06 a MT-08, MT-18):** no se calculan a mano; la referencia es la librería oficial `h3-py` 4.5.1, independiente del motor (D-40).
- **Velocidad de un tramo:** `v = d / Δt` en m/s; en km/h, `v × 3,6`.

## Casos

| Caso | Historia | Archivo | Prueba |
|---|---|---|---|
| MT-01 | CTZ-31a | [MT-01.md](MT-01.md) | `TrackCleanerTests.Haversine_PointsOneKilometerApart_Returns1000Meters` |
| MT-02 | CTZ-31a | [MT-02.md](MT-02.md) | `TrackCleanerTests.Clean_PointWithAccuracyOf45Meters_IsDiscardedAndAddsNoDistance` |
| MT-03 | CTZ-31a | [MT-03.md](MT-03.md) | `TrackCleanerTests.Clean_LegAt40KmPerHour_IsInvalidAndAddsNoDistance` |
| MT-04 | CTZ-31a | [MT-04.md](MT-04.md) | `AntiCheatJudgeTests.Judge_PaceOf2m10sPerKmFor20Minutes_SendsTheActivityToReview` |
| MT-09 | CTZ-30 | — (no es un cálculo) | `ActivityUploadTests` con `[Trait("Case", "MT-09")]` |
| MT-14 | CTZ-31a | [MT-14.md](MT-14.md) | `TrackCleanerTests.Clean_PauseOf10MinutesBetweenSegments_AddsNoDistanceAndNoMovingTime` |
| MT-05 | CTZ-31b | [MT-05.md](MT-05.md) | `MetricsStepTests.Upload_ActivityOf2Minutes_IsProcessedWithoutTerritory` |
| MT-15 | CTZ-31b | [MT-15.md](MT-15.md) | `MetricsCalculatorTests.Calculate_RunOf5Point4Km_HasFiveFullSplitsAndAPartialOf400Meters` |
| MT-21 | CTZ-31b (motor) y CTZ-32 (lectura) | [MT-21.md](MT-21.md) | `RouteTrimmerTests` |
| MT-22 | CTZ-39 (#220) | [MT-22.md](MT-22.md) | `DistanceSmootherTests.Smooth_ZigzagWithAlmostConstantSpeed_MeasuresTheStraightLine` |
| MT-06 | CTZ-40 | [MT-06.md](MT-06.md) | `TerritoryTracerTests.Trace_RouteThroughSubCells1023_TouchesFourSubCellsOfZoneZ` |
| MT-07 | CTZ-40 y CTZ-51 | [MT-07.md](MT-07.md) | `TerritoryTracerTests.Trace_SecondRouteAddingSubCell4_CompletesFiveOfSevenWithMt06` |
| MT-08 | CTZ-40 | [MT-08.md](MT-08.md) | `TerritoryTracerTests.Trace_RepeatingTheRouteOfMt07_LeavesTheMaskUnchanged` |
| MT-10 | CTZ-50, CTZ-51 y CTZ-62 | [MT-10.md](MT-10.md) | `OwnershipTests.Run_ChallengerOvertakesTheOwner_StealsTheZone` |
| MT-11 | CTZ-50 | [MT-11.md](MT-11.md) | `OwnershipTests.Run_ChallengerTiesTheOwner_OwnerKeepsTheZone` |
| MT-12 | CTZ-50 | [MT-12.md](MT-12.md) | `OwnershipTests.NightlyJob_OwnerPointsLeftTheWindow_LosesTheZoneForInactivity` |
| MT-13 | CTZ-40, CTZ-50 y CTZ-51 | [MT-13.md](MT-13.md) | `TerritoryStepTests.Delete_ActivityThatConquered_RebuildsTheMaskAndUndoesTheConquest` |
| MT-17 | CTZ-51 | [MT-17.md](MT-17.md) | `LevelCurveTests.LevelFor_TotalXpAroundEachThreshold_IsTheRightLevel` |
| MT-18 | CTZ-40 | [MT-18.md](MT-18.md) | `H3GridTests.Locate_PointWhoseGeometricZoneIsTheNeighbor_BelongsToTheParentOfItsSubCell` |
| MT-19 | CTZ-94 | [MT-19.md](MT-19.md) | `NeighborhoodTests.Steal_RulerFallsBelowTheMinimum_LosesTheCrown` |
| MT-20 | CTZ-94 | [MT-20.md](MT-20.md) | `NeighborhoodTests.Tie_WithTheRuler_KeepsTheCrownUntilTheChallengerHasMore` |

Registro de la auditoría independiente de QA (`CTZ-48`): [VERIFICACION-MT.md](VERIFICACION-MT.md).
