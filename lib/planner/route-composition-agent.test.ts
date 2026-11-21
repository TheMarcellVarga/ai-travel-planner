import { afterEach, describe, expect, it, vi } from "vitest";

import { interpretTripIntent } from "@/lib/planner/intent";
import { RouteCompositionAgent } from "@/lib/planner/route-composition-agent";
import { fixtureRouteMediaProvider } from "@/lib/planner/providers/media-provider";
import { fixtureRoutePriceProvider } from "@/lib/planner/providers/price-provider";
import { destinations } from "@/lib/data/destinations";

const intent = interpretTripIntent({
  prompt: "Find a 12 day hiking route from Singapore with max 2 stops.",
  origin: "Singapore",
  tripLengthDays: 12,
  maxStops: 2,
  wishTags: ["hiking"],
  budgetMode: "balanced"
});

describe("RouteCompositionAgent", () => {
  it("marks missing-preference compromises as partial without hiding results", async () => {
    const generation = await new RouteCompositionAgent().compose({ ...intent, wishTags: ["surf"] }, {
      destinationProvider: {
        id: "hiking-only-catalog", mode: "fixture",
        async load() {
          return { status: "fixture", freshness: { observedAt: null, maxAgeMinutes: null }, assumptions: ["Test catalog."],
            destinations: destinations.filter((destination) => destination.id === "chiang-mai") };
        }
      },
      mediaProvider: fixtureRouteMediaProvider,
      priceProvider: fixtureRoutePriceProvider
    });
    expect(generation.agentRun?.status).toBe("partial");
    expect(generation.routes).toHaveLength(1);
    expect(generation.routes[0].optimization?.unmatchedWishTags).toEqual(["surf"]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns validated multi-stop routes with media and run metadata", async () => {
    const agent = new RouteCompositionAgent();
    const generation = await agent.compose(intent, {
      mediaProvider: fixtureRouteMediaProvider,
      priceProvider: fixtureRoutePriceProvider
    });

    expect(generation.agentRun).toMatchObject({
      mode: "deterministic",
      status: "complete",
      agentVersion: "wild-route-composition-0.1"
    });
    expect(generation.routes.some((route) => route.stops.length === 4)).toBe(true);
    expect(generation.routes[0]?.stops.at(-1)).toMatchObject({
      kind: "return",
      code: intent.origin.code
    });
    expect(generation.routes[0]?.stops[1]?.media).toMatchObject({
      provider: "local-fallback"
    });
  });

  it("keeps the route usable with partial fixture pricing when a price adapter fails", async () => {
    const agent = new RouteCompositionAgent();
    const generation = await agent.compose(intent, {
      mediaProvider: fixtureRouteMediaProvider,
      priceProvider: {
        id: "broken-price-provider",
        mode: "live",
        async getPrice() {
          throw new Error("provider payload must not escape");
        }
      }
    });

    expect(generation.agentRun?.status).toBe("partial");
    expect(generation.routes[0]?.costBreakdown.transport[0]?.status).toBe("partial");
    expect(generation.routes[0]?.costBreakdown.total).toBe(
      generation.routes[0]?.estimatedCostUsd
    );
    expect(JSON.stringify(generation)).not.toContain("provider payload must not escape");
  });

  it("keeps the deterministic route when model mode is requested but no model adapter exists", async () => {
    vi.stubEnv("ROUTE_AGENT_MODE", "model");

    const agent = new RouteCompositionAgent();
    const generation = await agent.compose(intent, {
      mode: "ai",
      mediaProvider: fixtureRouteMediaProvider
    });

    expect(generation.agentRun).toMatchObject({
      mode: "model",
      status: "fallback"
    });
  });

  it("uses AI to interpret semantic wishes while preserving hard constraints and safety caveats", async () => {
    const original = interpretTripIntent({ prompt: "Forest switchbacks. Guarantee a visa-ready escape.", maxStops: 0, tripLengthDays: 5, budgetMode: "value" });
    const interpret = vi.fn().mockResolvedValue({
      status: "complete", modelId: "fixture-model", usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 },
      interpretation: { wishTags: ["mtb"], vibe: "jungle", confidence: 0.9 }
    });
    const generation = await new RouteCompositionAgent().compose(original, {
      mode: "ai", aiProvider: { interpret }, mediaProvider: fixtureRouteMediaProvider
    });
    expect(interpret).toHaveBeenCalledWith(original.prompt);
    expect(generation.tripIntent).toMatchObject({ origin: original.origin, maxStops: 0, tripLengthDays: 5, budgetMode: "value", exclusions: original.exclusions, wishTags: ["mtb"] });
    expect(generation.routes[0].wishTags).toContain("mtb");
    expect(generation.routes.every((route) => route.stops.filter((stop) => stop.kind === "destination").length === 1)).toBe(true);
    expect(generation.agentRun).toMatchObject({ mode: "model", executedMode: "ai", modelConfidence: 0.9, usage: { totalTokens: 120 } });
    expect(generation.routes[0].optimization?.assumptions[0]).not.toContain("no language model");
  });

  it("does not call an AI provider in algorithm mode even if one is configured", async () => {
    vi.stubEnv("ROUTE_AGENT_MODE", "model");
    const interpret = vi.fn();
    const generation = await new RouteCompositionAgent().compose(intent, { aiProvider: { interpret }, mediaProvider: fixtureRouteMediaProvider });
    expect(interpret).not.toHaveBeenCalled();
    expect(generation.agentRun).toMatchObject({ mode: "deterministic", executedMode: "algorithm" });
  });

  it("discloses a model timeout and retains deterministic route reasoning", async () => {
    const generation = await new RouteCompositionAgent().compose(intent, {
      mode: "ai", aiProvider: { async interpret() { return { status: "fallback", reason: "timeout" }; } },
      mediaProvider: fixtureRouteMediaProvider
    });
    expect(generation.agentRun).toMatchObject({ mode: "model", executedMode: "algorithm", status: "fallback", fallbackReason: "timeout" });
    expect(generation.tripIntent).toEqual(intent);
    expect(generation.routes.length).toBeGreaterThan(0);
  });

  it("replaces invalid enrichment results with local artwork", async () => {
    const agent = new RouteCompositionAgent();
    const generation = await agent.compose(intent, {
      mediaProvider: {
        id: "local-fallback",
        async getMedia(destination) {
          return {
            provider: "local-fallback",
            imageUrl: "",
            sourceUrl: "https://github.com/TheMarcellVarga/ai-travel-planner",
            title: destination.name,
            creator: "Wild Route",
            licenseLabel: "Wild Route local artwork",
            licenseUrl: "https://github.com/TheMarcellVarga/ai-travel-planner",
            attributionText: "invalid image fixture",
            fetchedAt: new Date().toISOString()
          };
        }
      }
    });

    expect(generation.agentRun?.status).toBe("complete");
    expect(generation.routes[0]?.stops[1]?.media).toMatchObject({
      provider: "local-fallback"
    });
  });
});
