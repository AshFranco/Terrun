namespace Terrun.Engine.Territory;

// LLD §2.4: territory.zone_resolution (9), territory.densify_step_m (10) and territory.conquest_threshold (5 of 7)
public sealed record TerritoryRules(int ZoneResolution, double DensifyStepM, int ConquestThreshold);
