import { describe, expect, it } from "vitest";

import { destinations } from "@/lib/data/destinations";
import { interpretTripIntent } from "@/lib/planner/intent";
import { optimizeRoutes } from "@/lib/planner/route-optimizer";
import type { DestinationProfile } from "@/lib/types";

function place(id: string, lng: number, overrides: Partial<DestinationProfile> = {}): DestinationProfile {
  return { ...destinations[0], id, code: id.toUpperCase(), name: id, coordinates: { lat: 0, lng },
    tags: ["hiking"], activityScore: 8, baseCostUsd: 400, comfortCostUsd: 800, ...overrides };
}

const origin = { label: "Test origin", code: "ORG", country: "Test", coordinates: { lat: 0, lng: 0 } };
const intent = { ...interpretTripIntent({ prompt: "Hiking", maxStops: 2, tripLengthDays: 12 }), origin };

describe("whole-route optimization", () => {
  it("changes the preferred region when the origin changes", () => {
    const catalog = [place("AAA", 10), place("BBB", 100)];
    expect(optimizeRoutes({ ...intent, maxStops: 0 }, catalog)[0].destinations[0].id).toBe("AAA");
    expect(optimizeRoutes({ ...intent, maxStops: 0, origin: { ...origin, coordinates: { lat: 0, lng: 110 } } }, catalog)[0].destinations[0].id).toBe("BBB");
  });

  it("searches non-adjacent combinations and selects the shorter one-way order", () => {
    const catalog = [place("AAA", 40), place("BBB", 150), place("CCC", 10, { tags: ["surf"] })];
    const routes = optimizeRoutes({ ...intent, routeType: "one_way", wishTags: ["hiking", "surf"] }, catalog);
    expect(routes[0].destinations.map((stop) => stop.id)).toEqual(["CCC", "AAA"]);
    expect(routes[0].optimization.matchedWishTags).toEqual(["hiking", "surf"]);
    expect(routes[0].optimization.candidatesEvaluated).toBe(9);
  });

  it("does not force two destinations into a short window", () => {
    const routes = optimizeRoutes({ ...intent, tripLengthDays: 4 }, [place("AAA", 10), place("BBB", 20)]);
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.every((route) => route.destinations.length === 1)).toBe(true);
    expect(routes.every((route) => route.optimization.destinationDays >= 2)).toBe(true);
  });

  it("prefers lower catalog costs in value mode while reducing that influence in comfort mode", () => {
    const catalog = [place("AAA", 10, { baseCostUsd: 200, activityScore: 7 }), place("BBB", 10, { baseCostUsd: 900, activityScore: 10 })];
    expect(optimizeRoutes({ ...intent, maxStops: 0, budgetMode: "value" }, catalog)[0].destinations[0].id).toBe("AAA");
    expect(optimizeRoutes({ ...intent, maxStops: 0, budgetMode: "comfort" }, catalog)[0].destinations[0].id).toBe("BBB");
  });

  it("excludes origin, repeated airports, and reverse duplicates, and is stable across catalog order", () => {
    const catalog = [place("ORG", 0), place("AAA", 10), place("BBB", 20), place("CCC", 30), place("DUP", 10, { code: "AAA" })];
    const routes = optimizeRoutes(intent, catalog);
    const keys = routes.map((route) => route.destinations.map((stop) => stop.code).sort().join(","));
    expect(new Set(keys).size).toBe(keys.length);
    for (const route of routes) {
      expect(route.destinations.some((stop) => stop.code === "ORG")).toBe(false);
      expect(new Set(route.destinations.map((stop) => stop.code)).size).toBe(route.destinations.length);
      const { components } = route.optimization;
      expect(route.score).toBeCloseTo(Object.values(components).reduce((sum, value) => sum + value, 0), 2);
    }
    expect(routes).toEqual(optimizeRoutes(intent, [...catalog].reverse()));
  });

  it("reports missing wishes and insufficient time instead of claiming a match or feasible schedule", () => {
    const [route] = optimizeRoutes({ ...intent, tripLengthDays: 4, wishTags: ["surf"] }, [place("AAA", 170)]);
    expect(route.optimization.unmatchedWishTags).toEqual(["surf"]);
    expect(route.optimization.matchedWishTags).toEqual([]);
    expect(route.optimization.paceStatus).toBe("insufficient_time");
  });

  it("returns fewer results when the catalog has fewer distinct alternatives", () => {
    expect(optimizeRoutes(intent, [place("AAA", 10)])).toHaveLength(1);
    expect(optimizeRoutes(intent, [place("ORG", 0)])).toHaveLength(0);
  });

  it("bounds work for a large catalog and discloses shortlisting", () => {
    const catalog = Array.from({ length: 80 }, (_, index) => place(`D${index.toString().padStart(2, "0")}`, index + 1));
    const routes = optimizeRoutes(intent, catalog);
    expect(routes[0].optimization.candidatesEvaluated).toBe(1024);
    expect(routes[0].optimization.assumptions.join(" ")).toContain("32 shortlisted");
    expect(routes).toHaveLength(4);
  });
});
