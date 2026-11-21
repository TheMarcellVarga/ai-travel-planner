import { buildBookingLinks } from "@/lib/planner/provider-links";
import { optimizeRoutes, type OptimizedRoute } from "@/lib/planner/route-optimizer";
import { createFixtureProviderPayload } from "@/lib/planner/providers/fixture-provider";
import { createFixtureCostBreakdown } from "@/lib/planner/providers/price-provider";
import type { RouteProviderSnapshot } from "@/lib/planner/providers/types";
import type { DestinationProfile, RouteOption, RouteStop, TripGeneration, TripIntent } from "@/lib/types";

const PLANNING_ESTIMATE_DISCLAIMER =
  "Estimated cost and confidence are Wild Route planning signals, not confirmed provider price, availability, safety, visa, legal, health, weather, or emergency advice.";

function createId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeOriginStop(intent: TripIntent): RouteStop {
  return {
    id: `origin-${intent.origin.code}`,
    name: intent.origin.label,
    code: intent.origin.code,
    country: intent.origin.country,
    kind: "origin",
    coordinates: intent.origin.coordinates,
    tags: []
  };
}

function makeReturnStop(intent: TripIntent): RouteStop {
  return {
    id: `return-${intent.origin.code}`,
    name: intent.origin.label,
    code: intent.origin.code,
    country: intent.origin.country,
    kind: "return",
    coordinates: intent.origin.coordinates,
    tags: []
  };
}

function makeDestinationStop(destination: DestinationProfile): RouteStop {
  return {
    id: destination.id,
    name: destination.name,
    code: destination.code,
    country: destination.country,
    kind: "destination",
    coordinates: destination.coordinates,
    tags: destination.tags,
    scene: destination.scene,
    imageHint: destination.imageHint
  };
}

function createReasons(route: OptimizedRoute, intent: TripIntent) {
  const { optimization, destinations: stops } = route;
  return [
    ...intent.exclusions,
    intent.wishTags.length
      ? `Matches ${optimization.matchedWishTags.length} of ${intent.wishTags.length} route wishes${optimization.matchedWishTags.length ? `: ${optimization.matchedWishTags.join(", ")}` : ""}.${optimization.unmatchedWishTags.length ? ` Missing: ${optimization.unmatchedWishTags.join(", ")}.` : ""}`
      : "No activity wishes specified; ranks by catalog activity, budget style, and travel burden.",
    optimization.paceStatus === "within_heuristic"
      ? `Reserves about ${optimization.travelHoursEstimate} travel hours, leaving ${optimization.destinationDays} destination days in your ${intent.tripLengthDays}-day window (planning heuristic).`
      : `Time compromise: about ${optimization.travelHoursEstimate} travel hours leave ${optimization.destinationDays} destination days; consider a longer trip or closer origin.`,
    `Compared ${optimization.candidatesEvaluated} sequences; this route spans about ${Math.round(optimization.distanceKm)} km by great-circle distance. Schedules and nonstop service are unverified.`,
    intent.routeType === "round_trip"
      ? `Returns to ${intent.origin.code} after the final stop.`
      : `Finishes at the final destination instead of returning to ${intent.origin.code}.`,
    `${stops[0]?.name} is the single highlighted discovery stop; this does not affect ranking.`,
    "Booking links are external provider searches; final price and availability must be confirmed there."
  ];
}

function createTitle(stops: DestinationProfile[], intent: TripIntent) {
  const first = stops[0];
  if (intent.vibe === "jungle") {
    return `${first.name} Jungle Signal`;
  }
  if (intent.vibe === "coastal") {
    return `${first.name} Breakline`;
  }
  if (intent.vibe === "alpine") {
    return `${first.name} Ridge Run`;
  }
  return `${first.name} Route Hunt`;
}

function describeFreshness(snapshot: RouteProviderSnapshot) {
  if (snapshot.status === "unavailable") {
    return "Selected provider unavailable; local destination fixtures were used and external inventory was not queried.";
  }

  if (snapshot.mode === "fixture") {
    return `Local destination fixture observed ${snapshot.freshness.observedAt}; external provider inventory was not queried.`;
  }

  const observedAt = snapshot.freshness.observedAt
    ? new Date(snapshot.freshness.observedAt).getTime()
    : null;
  const checkedAt = new Date(snapshot.checkedAt).getTime();
  const maxAgeMs =
    snapshot.freshness.maxAgeMinutes === null
      ? null
      : snapshot.freshness.maxAgeMinutes * 60_000;
  const isStale =
    observedAt !== null &&
    maxAgeMs !== null &&
    checkedAt - observedAt > maxAgeMs;

  if (isStale) {
    return `Provider data is stale (observed ${snapshot.freshness.observedAt}); treat this route as partial and confirm externally.`;
  }

  return snapshot.freshness.observedAt
    ? `Provider data observed ${snapshot.freshness.observedAt}; final price and availability still require provider confirmation.`
    : "Provider returned no observation timestamp; treat route data as partial and confirm externally.";
}

function buildRouteOptions(
  intent: TripIntent,
  providerSnapshot: RouteProviderSnapshot
): RouteOption[] {
  return optimizeRoutes(intent, providerSnapshot.destinations).map((optimized) => {
    const routeDestinations = optimized.destinations;
    const stops = [makeOriginStop(intent), ...routeDestinations.map(makeDestinationStop)];
    if (intent.routeType === "round_trip") {
      stops.push(makeReturnStop(intent));
    }
    const costBreakdown = createFixtureCostBreakdown(intent, routeDestinations);

    return {
      id: createId("route"),
      title: createTitle(routeDestinations, intent),
      tagline: stops.map((stop) => stop.code).join(" -> "),
      vibe: intent.vibe,
      promotedStopId: routeDestinations[0].id,
      score: optimized.score,
      confidence: routeFitConfidence(optimized, intent, providerSnapshot),
      optimization: optimized.optimization,
      estimatedCostUsd: costBreakdown.total,
      costBreakdown,
      estimateStatus: "planning_estimate",
      availabilityStatus: "external_search_required",
      dataFreshness: describeFreshness(providerSnapshot),
      dataSource: {
        providerId: providerSnapshot.providerId,
        fallbackProviderId: providerSnapshot.fallbackProviderId,
        mode: providerSnapshot.mode,
        status: providerSnapshot.status,
        checkedAt: providerSnapshot.checkedAt,
        latencyMs: providerSnapshot.latencyMs,
        freshness: providerSnapshot.freshness,
        assumptions: [...providerSnapshot.assumptions]
      },
      disclaimer: PLANNING_ESTIMATE_DISCLAIMER,
      reasons: createReasons(optimized, intent),
      wishTags: Array.from(new Set(routeDestinations.flatMap((stop) => stop.tags))).filter((tag) =>
        intent.wishTags.length ? intent.wishTags.includes(tag) : true
      ),
      stops,
      bookingLinks: buildBookingLinks(stops)
    };
  });
}

function routeFitConfidence(route: OptimizedRoute, intent: TripIntent, snapshot: RouteProviderSnapshot) {
  const coverage = intent.wishTags.length
    ? route.optimization.matchedWishTags.length / intent.wishTags.length
    : 0.5;
  const hasFreshObservation = snapshot.freshness.observedAt !== null &&
    snapshot.freshness.maxAgeMinutes !== null &&
    Date.parse(snapshot.checkedAt) - Date.parse(snapshot.freshness.observedAt) <= snapshot.freshness.maxAgeMinutes * 60_000;
  const sourcePenalty = snapshot.status === "unavailable" || snapshot.status === "partial"
    ? 0.2 : snapshot.mode === "fixture" || !hasFreshObservation ? 0.1 : 0;
  // App fit signal, not a calibrated probability of safety or bookability.
  return Number(Math.max(0.15, Math.min(0.85, 0.45 + coverage * 0.3 +
    (route.optimization.paceStatus === "within_heuristic" ? 0.1 : -0.2) - sourcePenalty)).toFixed(2));
}

export function createTripGeneration(
  intent: TripIntent,
  providerSnapshot: RouteProviderSnapshot = {
    ...createFixtureProviderPayload(),
    providerId: "wild-route-destination-fixtures",
    mode: "fixture",
    checkedAt: new Date().toISOString(),
    latencyMs: 0,
    fallbackProviderId: null
  }
): TripGeneration {
  return {
    id: createId("generation"),
    createdAt: new Date().toISOString(),
    tripIntent: intent,
    routes: buildRouteOptions(intent, providerSnapshot)
  };
}
