import { createTripGeneration } from "@/lib/planner/generate-routes";
import {
  aiInterpretationSchema,
  getAIAvailability,
  getRuntimeAIProvider,
  type AIIntentProvider,
  type AIResult
} from "@/lib/planner/ai/intent-provider.server";
import {
  enrichRoutesWithMedia,
  getRouteMediaProvider,
  type RouteMediaCache
} from "@/lib/planner/providers/media-provider";
import {
  fixtureRoutePriceProvider,
  getRoutePriceProvider,
  normalizeRouteCostBreakdown,
  type RoutePriceResult,
  type RoutePriceProvider
} from "@/lib/planner/providers/price-provider";
import { getRouteDataProvider } from "@/lib/planner/providers/supabase-provider";
import { resolveRouteProvider } from "@/lib/planner/providers/resolve-provider";
import type { RouteDataProvider } from "@/lib/planner/providers/types";
import type { RouteMediaProvider } from "@/lib/planner/providers/media-provider";
import { tripGenerationSchema } from "@/lib/planner/schema";
import type { AgentRunMetadata, AppUser, PlannerMode, TripGeneration, TripIntent } from "@/lib/types";

const AGENT_VERSION = "wild-route-composition-0.1";

export type RouteCompositionAgentOptions = {
  mode?: PlannerMode;
  authMode?: AppUser["authMode"];
  aiProvider?: AIIntentProvider;
  destinationProvider?: RouteDataProvider;
  priceProvider?: RoutePriceProvider;
  mediaProvider?: RouteMediaProvider;
  mediaCache?: RouteMediaCache;
};

export class RouteCompositionAgent {
  async compose(
    intent: TripIntent,
    options: RouteCompositionAgentOptions = {}
  ): Promise<TripGeneration> {
    const startedAt = Date.now();
    const destinationProvider = options.destinationProvider ?? getRouteDataProvider();
    const priceProvider = options.priceProvider ?? getRoutePriceProvider();
    const mediaProvider = options.mediaProvider ?? getRouteMediaProvider();
    const requestedMode = options.mode === "ai" ? "model" : "deterministic";
    const aiMetadata: Partial<AgentRunMetadata> = { executedMode: "algorithm" };
    let activeIntent = intent;

    try {
      if (requestedMode === "model") {
        const provider = options.aiProvider ?? getRuntimeAIProvider(options.authMode);
        let result: AIResult;
        try {
          result = provider
            ? await provider.interpret(intent.prompt)
            : { status: "fallback", reason: getAIAvailability(options.authMode).reason ?? "disabled" };
        } catch {
          result = { status: "fallback", reason: "provider_error" };
        }
        aiMetadata.modelId = result.modelId;
        aiMetadata.usage = result.usage;
        if (result.status === "complete") {
          const interpreted = aiInterpretationSchema.safeParse(result.interpretation);
          if (interpreted.success && interpreted.data.confidence >= 0.55) {
            activeIntent = {
              ...intent,
              wishTags: Array.from(new Set([...intent.wishTags, ...interpreted.data.wishTags])),
              vibe: interpreted.data.vibe
            };
            aiMetadata.executedMode = "ai";
            aiMetadata.modelConfidence = interpreted.data.confidence;
            aiMetadata.assumptions = [
              "AI interpreted the brief into supported interests; explicit controls and safety caveats remain unchanged.",
              "Coordinates, route order, scores, costs, and highlighted-stop limits are computed by deterministic code.",
              "Model confidence describes interpretation certainty, not safety, availability, or route feasibility."
            ];
          } else {
            aiMetadata.fallbackReason = interpreted.success ? "low_confidence" : "invalid_output";
          }
        } else {
          aiMetadata.fallbackReason = result.reason;
        }
      }
      const providerSnapshot = await resolveRouteProvider(destinationProvider, activeIntent);
      const generation = createTripGeneration(activeIntent, providerSnapshot);
      if (aiMetadata.executedMode === "ai") {
        for (const route of generation.routes) {
          if (route.optimization) route.optimization.assumptions[0] =
            "AI interpreted interests; deterministic search ranks and orders catalog destinations.";
        }
      }
      const pricedRouteResults = await Promise.all(
        generation.routes.map(async (route) => {
          const destinations = route.stops
            .filter((stop) => stop.kind === "destination")
            .map((stop) => providerSnapshot.destinations.find((candidate) => candidate.id === stop.id))
            .filter((destination): destination is NonNullable<typeof destination> => Boolean(destination));
          let price: RoutePriceResult;
          try {
            price = await priceProvider.getPrice({ intent: activeIntent, destinations });
          } catch {
            const fallbackPrice = await fixtureRoutePriceProvider.getPrice({ intent: activeIntent, destinations });
            price = {
              ...fallbackPrice,
              status: "partial" as const,
              assumptions: [
                ...fallbackPrice.assumptions,
                "The selected price provider failed; Wild Route used partial fixture arithmetic."
              ],
              breakdown: {
                ...fallbackPrice.breakdown,
                transport: fallbackPrice.breakdown.transport.map((leg) => ({
                  ...leg,
                  status: "partial" as const
                })),
                stays: fallbackPrice.breakdown.stays.map((stay) => ({
                  ...stay,
                  status: "partial" as const
                }))
              }
            };
          }
          const costBreakdown = normalizeRouteCostBreakdown(price.breakdown);

          return {
            route: {
              ...route,
              estimatedCostUsd: costBreakdown.total,
              costBreakdown: {
                ...costBreakdown,
                assumptions: Array.from(
                  new Set([...costBreakdown.assumptions, ...price.assumptions])
                )
              }
            },
            status: price.status
          };
        })
      );
      const routes = await enrichRoutesWithMedia(
        pricedRouteResults.map(({ route }) => route),
        mediaProvider,
        options.mediaCache
      );
      const pricePartial = pricedRouteResults.some(
        ({ status }) => status === "partial" || status === "unavailable"
      );
      const constraintCompromise = routes.some((route) =>
        route.optimization?.paceStatus === "insufficient_time" ||
        Boolean(route.optimization?.unmatchedWishTags.length)
      );

      return tripGenerationSchema.parse({
        ...generation,
        routes,
        agentRun: {
          mode: requestedMode,
          agentVersion: AGENT_VERSION,
          status:
            requestedMode === "model" && aiMetadata.executedMode !== "ai"
              ? "fallback"
              : providerSnapshot.status === "unavailable" ||
                  providerSnapshot.status === "partial" ||
                  pricePartial || constraintCompromise
                ? "partial"
                : "complete",
          latencyMs: Date.now() - startedAt,
          ...aiMetadata
        }
      });
    } catch {
      const fallback = createTripGeneration(
        intent,
        undefined
      );

      return tripGenerationSchema.parse({
        ...fallback,
        agentRun: {
          mode: requestedMode,
          agentVersion: AGENT_VERSION,
          status: "fallback",
          latencyMs: Date.now() - startedAt,
          ...aiMetadata,
          executedMode: "algorithm",
          ...(requestedMode === "model" ? { fallbackReason: aiMetadata.fallbackReason ?? "provider_error" } : {})
        }
      });
    }
  }
}

export const routeCompositionAgent = new RouteCompositionAgent();
