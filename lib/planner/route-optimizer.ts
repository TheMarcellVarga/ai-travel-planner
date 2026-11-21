import type { Coordinates, DestinationProfile, RouteOptimization, TripIntent } from "@/lib/types";

// At most 32 singles + 32*31 ordered pairs. No network calls or random ranking.
const CANDIDATE_LIMIT = 32;
const MIN_DAYS_PER_DESTINATION = 2;

export type OptimizedRoute = {
  destinations: DestinationProfile[];
  score: number;
  optimization: RouteOptimization;
};

const round = (value: number) => Math.round(value * 100) / 100;
const sequenceKey = (stops: DestinationProfile[]) => stops.map((stop) => stop.id).join(",");

export function greatCircleKm(from: Coordinates, to: Coordinates) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latDelta = radians(to.lat - from.lat);
  const lngDelta = radians(to.lng - from.lng);
  const a = Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(lngDelta / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

function travelMetrics(stops: DestinationProfile[], intent: TripIntent) {
  const points = [intent.origin.coordinates, ...stops.map((stop) => stop.coordinates)];
  if (intent.routeType === "round_trip") points.push(intent.origin.coordinates);
  const distanceKm = points.slice(1).reduce(
    (total, point, index) => total + greatCircleKm(points[index], point), 0
  );
  // Planning heuristic only: nominal 700 km/h plus 3 hours per leg. Reserve
  // an eight-hour travel day per block; no timetable or nonstop claim follows.
  const travelHoursEstimate = distanceKm / 700 + (points.length - 1) * 3;
  const destinationDays = Math.max(0, intent.tripLengthDays - Math.ceil(travelHoursEstimate / 8));
  return {
    distanceKm: round(distanceKm),
    travelHoursEstimate: round(travelHoursEstimate),
    destinationDays
  };
}

function catalogCost(stops: DestinationProfile[], intent: TripIntent) {
  return stops.reduce((total, stop) => {
    if (intent.budgetMode === "value") return total + stop.baseCostUsd;
    if (intent.budgetMode === "comfort") return total + stop.comfortCostUsd;
    return total + (stop.baseCostUsd + stop.comfortCostUsd) / 2;
  }, 0);
}

function compareRoutes(a: OptimizedRoute, b: OptimizedRoute) {
  return b.score - a.score ||
    a.optimization.distanceKm - b.optimization.distanceKm ||
    sequenceKey(a.destinations).localeCompare(sequenceKey(b.destinations));
}

export function optimizeRoutes(intent: TripIntent, catalog: DestinationProfile[]): OptimizedRoute[] {
  const wishes = [...new Set(intent.wishTags)];
  const matchCount = (stop: DestinationProfile) => stop.tags.filter((tag) => wishes.includes(tag)).length;
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const distinct = [...catalog].sort((a, b) => a.id.localeCompare(b.id)).filter((stop) => {
    if (stop.code === intent.origin.code ||
      greatCircleKm(intent.origin.coordinates, stop.coordinates) < 25 ||
      seenIds.has(stop.id) || seenCodes.has(stop.code)) return false;
    seenIds.add(stop.id);
    seenCodes.add(stop.code);
    return true;
  });
  // Prefer relevant catalog rows, but keep a disclosed compromise if none match.
  const matching = distinct.filter((stop) => matchCount(stop) > 0);
  const pool = wishes.length && matching.length ? matching : distinct;
  const candidates = [...pool].sort((a, b) => {
    const merit = (stop: DestinationProfile) => matchCount(stop) * 45 +
      stop.activityScore * 2 - travelMetrics([stop], intent).travelHoursEstimate -
      catalogCost([stop], intent) * (intent.budgetMode === "value" ? 0.02 : 0.002);
    return merit(b) - merit(a) || a.id.localeCompare(b.id);
  }).slice(0, CANDIDATE_LIMIT);
  const sequences = candidates.map((stop) => [stop]);
  if (intent.maxStops > 0) {
    for (const first of candidates) {
      for (const second of candidates) {
        if (first.id !== second.id && greatCircleKm(first.coordinates, second.coordinates) >= 25) {
          sequences.push([first, second]);
        }
      }
    }
  }
  if (!sequences.length) return [];
  const costs = sequences.map((stops) => catalogCost(stops, intent));
  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);
  const budgetWeight = intent.budgetMode === "value" ? 20 : intent.budgetMode === "balanced" ? 10 : 3;
  const routes = sequences.map((stops): OptimizedRoute => {
    const metrics = travelMetrics(stops, intent);
    const matchedWishTags = wishes.filter((tag) => stops.some((stop) => stop.tags.includes(tag)));
    const unmatchedWishTags = wishes.filter((tag) => !matchedWishTags.includes(tag));
    const missingDays = Math.max(0, MIN_DAYS_PER_DESTINATION * stops.length - metrics.destinationDays);
    const relativeAffordability = maxCost === minCost
      ? 0.5 : 1 - (catalogCost(stops, intent) - minCost) / (maxCost - minCost);
    const components = {
      wishes: round(wishes.length ? 45 * matchedWishTags.length / wishes.length : 22.5),
      activity: round(stops.reduce((total, stop) => total + stop.activityScore, 0) / stops.length * 2),
      budget: round(budgetWeight * relativeAffordability),
      variety: stops.length > 1 ? 6 : 0,
      travel: -round(Math.min(35, metrics.travelHoursEstimate / (intent.tripLengthDays * 8) * 45)),
      pace: -round(missingDays * 15)
    };
    return {
      destinations: stops,
      score: round(Object.values(components).reduce((sum, value) => sum + value, 0)),
      optimization: {
        algorithmVersion: "wild-route-search-1",
        candidatesEvaluated: sequences.length,
        ...metrics,
        paceStatus: missingDays ? "insufficient_time" : "within_heuristic",
        matchedWishTags,
        unmatchedWishTags,
        components,
        assumptions: [
          "Deterministic search over catalog destinations; no language model was called.",
          "Great-circle distance and 700 km/h plus 3 hours per leg estimate travel burden, not flight schedules or nonstop availability.",
          "Each 8 hours of estimated travel reserves one trip day; aim for at least 2 remaining days per destination.",
          "Budget scores compare catalog cost estimates, not live fares, a spending cap, or verified accommodation quality.",
          ...(pool.length > CANDIDATE_LIMIT ? [`Search is bounded to ${CANDIDATE_LIMIT} shortlisted destinations.`] : []),
          ...(unmatchedWishTags.length ? [`No match for these wishes in this route: ${unmatchedWishTags.join(", ")}.`] : [])
        ]
      }
    };
  });
  const feasible = routes.filter((route) => route.optimization.paceStatus === "within_heuristic");
  // If the entire catalog is too distant, return clearly marked single-stop
  // compromises rather than silently relaxing the time constraint.
  const ranked = (feasible.length ? feasible : routes.filter((route) => route.destinations.length === 1))
    .sort(compareRoutes);
  const selected: OptimizedRoute[] = [];
  const sets = new Set<string>();
  for (const route of ranked) {
    const key = route.destinations.map((stop) => stop.id).sort().join(",");
    if (sets.has(key)) continue;
    sets.add(key);
    selected.push(route);
    if (selected.length === 4) break;
  }
  return selected;
}
