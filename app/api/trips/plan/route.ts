import { NextResponse } from "next/server";
import { z } from "zod";

import { FREE_ENTITLEMENT, getGenerationLimitStatus } from "@/lib/account/entitlements";
import { getCurrentUser } from "@/lib/auth";
import { interpretTripIntent } from "@/lib/planner/intent";
import { planTrip } from "@/lib/planner/plan-trip";
import { getAIAvailability } from "@/lib/planner/ai/intent-provider.server";
import {
  consumeRateLimit,
  createRateLimitResponse,
  RATE_LIMIT_POLICIES
} from "@/lib/security/rate-limit";
import {
  ANONYMOUS_GENERATION_USER_ID,
  getGenerationCountForUser,
  saveGeneration
} from "@/lib/store/demo-store";
import { DATABASE_PERSISTENCE, MEMORY_PERSISTENCE } from "@/lib/store/persistence";
import {
  getGenerationCountForUserFromDatabase,
  getDestinationMediaFromDatabase,
  saveRouteAgentRunToDatabase,
  saveDestinationMediaToDatabase,
  saveGenerationToDatabase
} from "@/lib/store/persistent-store";

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(1200),
  mode: z.enum(["algorithm", "ai"]).default("algorithm"),
  origin: z.string().trim().max(80).optional(),
  routeType: z.enum(["round_trip", "one_way"]).optional(),
  tripLengthDays: z.coerce.number().int().min(4).max(30).optional(),
  maxStops: z.coerce.number().int().min(0).max(2).optional(),
  departureDate: z.union([z.string().date(), z.string().datetime()]).nullable().optional(),
  wishTags: z.array(z.enum(["crypto-friendly", "animal-friendly", "hiking", "mtb", "surf"])).max(5).optional(),
  budgetMode: z.enum(["value", "balanced", "comfort"]).optional()
});

async function getUsedGenerationCount(user: Awaited<ReturnType<typeof getCurrentUser>>) {
  const memoryUserId = user?.id ?? ANONYMOUS_GENERATION_USER_ID;
  const memoryCount = getGenerationCountForUser(memoryUserId);

  if (user?.authMode !== "supabase") {
    return memoryCount;
  }

  const persistedCount = await getGenerationCountForUserFromDatabase(user.id);
  return (persistedCount ?? 0) + memoryCount;
}

export async function POST(request: Request) {
  const rateLimit = consumeRateLimit(request, RATE_LIMIT_POLICIES.tripPlanning);
  if (!rateLimit.allowed) {
    return createRateLimitResponse(rateLimit, { route: "/api/trips/plan" });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid trip planning request." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid trip planning request.",
        details: parsed.error.flatten()
      },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const tripIntent = interpretTripIntent(payload);
  const user = await getCurrentUser();
  if (payload.mode === "ai" && getAIAvailability(user?.authMode).available) {
    const aiLimit = consumeRateLimit(request, RATE_LIMIT_POLICIES.tripAI);
    if (!aiLimit.allowed) return createRateLimitResponse(aiLimit, { route: "/api/trips/plan" });
  }
  const entitlement = user?.entitlement ?? FREE_ENTITLEMENT;
  const currentUsage = getGenerationLimitStatus(
    entitlement,
    await getUsedGenerationCount(user)
  );

  if (!currentUsage.allowed) {
    return NextResponse.json(
      {
        error: user
          ? "Your route generation limit is reached for this cycle."
          : "Anonymous planning has reached the free route generation limit for this session.",
        code: "GENERATION_LIMIT_REACHED",
        entitlement: {
          plan: entitlement.plan,
          generationLimit: entitlement.generationLimit
        },
        usage: currentUsage
      },
      { status: 403 }
    );
  }

  const candidateGeneration = await planTrip(tripIntent, undefined, {
    mode: payload.mode,
    authMode: user?.authMode,
    mediaCache: {
      get: getDestinationMediaFromDatabase,
      set: saveDestinationMediaToDatabase
    }
  });
  const persistedGeneration = await saveGenerationToDatabase(candidateGeneration, user?.id);
  const persistedAgentRun = persistedGeneration
    ? await saveRouteAgentRunToDatabase(candidateGeneration, user?.id, persistedGeneration.id)
    : null;
  const agentRun = { ...candidateGeneration.agentRun, ...persistedAgentRun };
  const generation = persistedGeneration
    ? { ...persistedGeneration, agentRun: candidateGeneration.agentRun }
    : saveGeneration(candidateGeneration, user?.id ?? ANONYMOUS_GENERATION_USER_ID);
  const persistence = persistedGeneration ? DATABASE_PERSISTENCE : MEMORY_PERSISTENCE;
  const usage = getGenerationLimitStatus(entitlement, currentUsage.used + 1);

  return NextResponse.json({
    generationId: generation.id,
    tripIntent: generation.tripIntent,
    routes: generation.routes,
    agentRun,
    entitlement: {
      plan: entitlement.plan,
      generationLimit: entitlement.generationLimit
    },
    usage,
    persistence
  });
}
