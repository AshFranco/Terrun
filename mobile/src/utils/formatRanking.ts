/**
 * Whole number in the es-DO format the app uses: comma for thousands (`12500` -> `"12,500"`),
 * the same output as `new Intl.NumberFormat('es-DO')`. Written by hand so Hermes and Jest agree.
 * Distances do not go through here: they use `formatDistanceKm` like the rest of the app.
 */
export function formatWholeNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const grouped = String(Math.abs(safe)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return safe < 0 ? `-${grouped}` : grouped;
}
