/**
 * Safe distance comparator for sorting chefs by geographic distance.
 *
 * Handles edge cases: null, undefined, NaN, Infinity, negative distances.
 * Zero distance IS VALID (0 km is a possible distance).
 * Invalid distances are sorted last.
 * Uses Chef ID for deterministic tie-breaking when distances are equal.
 *
 * CORRECTION 1: Uses 'id' field (verified from models.ts)
 * CORRECTION 3: Validates distances as finite, nonnegative numbers (zero allowed)
 */

export interface ChefWithDistance {
  id: string;
  distanceFromUser?: number;
}

export function compareDistances(
  a: ChefWithDistance,
  b: ChefWithDistance
): number {
  // Extract distances
  const distA = a.distanceFromUser;
  const distB = b.distanceFromUser;

  // CORRECTION 3: Handle invalid values: null, undefined, NaN, Infinity, negative
  // Zero IS valid (distA >= 0 allows zero)
  const isValidA = typeof distA === 'number' && Number.isFinite(distA) && distA >= 0;
  const isValidB = typeof distB === 'number' && Number.isFinite(distB) && distB >= 0;

  // Both invalid: sort by Chef ID (stable sort)
  if (!isValidA && !isValidB) {
    return (a.id || '').localeCompare(b.id || '');
  }

  // A invalid, B valid: B comes first
  if (!isValidA) return 1;

  // A valid, B invalid: A comes first
  if (!isValidB) return -1;

  // Both valid: sort by distance ascending (zero is valid)
  const diff = distA! - distB!;

  // If distances equal, use Chef ID tie-breaker for stable sort
  // CORRECTION 1: Use 'id' field (verified from models.ts)
  if (diff === 0) {
    return (a.id || '').localeCompare(b.id || '');
  }

  return diff;
}
