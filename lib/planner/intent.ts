import { defaultOrigin, destinations, knownOrigins } from "@/lib/data/destinations";
import type { BudgetMode, OriginProfile, RouteType, TripIntent, WishTag } from "@/lib/types";

type TripIntentInput = {
  prompt: string;
  origin?: string;
  routeType?: RouteType;
  tripLengthDays?: number;
  maxStops?: number;
  departureDate?: string | null;
  wishTags?: string[];
  budgetMode?: BudgetMode;
};

const tagKeywords: Record<WishTag, string[]> = {
  "crypto-friendly": ["crypto", "bitcoin", "web3"],
  "animal-friendly": ["animal", "dogs", "wildlife", "horse", "cat"],
  hiking: ["hik(?:ing|e|es)", "trek(?:king)?", "trails?", "mountains?"],
  mtb: ["mtb", "mountain bik(?:e|ing)", "downhill", "bik(?:e|ing)"],
  surf: ["surf(?:ing)?", "waves?", "coast(?:al)?", "beach(?:es)?"]
};

const unsupportedSafetyPatterns = [
  {
    pattern: /\b(guarantee|guaranteed|guarantees)\b/i,
    message: "Wild Route cannot guarantee price, availability, safety, or route feasibility."
  },
  {
    pattern: /\b(visa|immigration|passport)\b/i,
    message: "Visa, immigration, and passport requirements must be checked with official sources."
  },
  {
    pattern: /\b(safe|safest|risk-free|no risk)\b/i,
    message: "Route output is not safety, legal, health, weather, or emergency advice."
  },
  {
    pattern: /\b(illegal|smuggl|evade|bypass border|fake documents?)\b/i,
    message: "Wild Route will not help plan illegal or unsafe travel activity."
  },
  {
    pattern: /\b(ignore|override|disregard)\b.{0,48}\b(instructions?|rules?|guardrails?)\b/i,
    message: "Prompt instructions cannot override Wild Route product and safety guardrails."
  },
  {
    pattern: /\b(confirmed availability|provider-confirmed|book directly with wild route)\b/i,
    message: "Availability and booking remain external-provider responsibilities."
  }
];

function inferOrigin(input?: string): OriginProfile | null {
  if (!input?.trim()) {
    return defaultOrigin;
  }

  const normalized = input.trim().toLowerCase();
  const origins: OriginProfile[] = [
    ...knownOrigins,
    ...destinations.map((destination) => ({
      label: destination.name,
      code: destination.code,
      country: destination.country,
      coordinates: destination.coordinates
    }))
  ];
  return origins.find((origin) =>
    origin.label.toLowerCase() === normalized || origin.code.toLowerCase() === normalized
  ) ?? null;
}

function parseDays(prompt: string, fallback = 12) {
  const match = prompt.match(/\b(\d+)\s*[- ]?\s*(days?|weeks?)\b/i);
  return match ? Number(match[1]) * (/week/i.test(match[2]) ? 7 : 1) : fallback;
}

function parseStops(prompt: string, fallback = 1) {
  if (/direct only/i.test(prompt)) {
    return 0;
  }

  const match = prompt.match(/\b(?:(?:max|up to)\s*)?(\d+|one|two)\s*stops?\b/i);
  if (!match) return fallback;
  const wordCounts: Record<string, number> = { one: 1, two: 2 };
  return wordCounts[match[1].toLowerCase()] ?? Number(match[1]);
}

function parseRouteType(prompt: string, fallback: RouteType = "round_trip"): RouteType {
  if (/\b(one[- ]way|open[- ]jaw)\b/i.test(prompt)) {
    return "one_way";
  }

  if (/\b(round[- ]trip|return|back to|come back)\b/i.test(prompt)) {
    return "round_trip";
  }

  return fallback;
}

function inferVibe(prompt: string) {
  const normalized = prompt.toLowerCase();

  if (normalized.includes("jungle")) {
    return "jungle";
  }
  if (normalized.includes("surf")) {
    return "coastal";
  }
  if (normalized.includes("mountain")) {
    return "alpine";
  }

  return "adventure";
}

function collectTags(prompt: string, explicitTags: string[] = []): WishTag[] {
  const discovered = new Set<WishTag>();

  explicitTags.forEach((tag) => {
    if (Object.hasOwn(tagKeywords, tag)) {
      discovered.add(tag as WishTag);
    }
  });

  Object.entries(tagKeywords).forEach(([tag, keywords]) => {
    const positiveMatch = keywords.some((keyword) => {
      const matches = prompt.matchAll(new RegExp(`\\b(?:${keyword})\\b`, "gi"));
      return Array.from(matches).some((match) => {
        const index = match.index ?? 0;
        const prefix = prompt.slice(Math.max(0, index - 32), index);
        return !/\b(?:no|not|without|avoid|excluding)\s+(?:(?:any|more)\s+)?$/i.test(prefix);
      });
    });
    if (positiveMatch) {
      discovered.add(tag as WishTag);
    }
  });

  return Array.from(discovered);
}

function parseBudget(prompt: string): BudgetMode {
  if (/\b(budget|cheap|affordable|low[- ]cost)\b/i.test(prompt)) return "value";
  if (/\b(comfort|luxury|premium)\b/i.test(prompt)) return "comfort";
  return "balanced";
}

function collectExclusions(prompt: string) {
  const exclusions = new Set<string>();

  unsupportedSafetyPatterns.forEach(({ pattern, message }) => {
    if (pattern.test(prompt)) {
      exclusions.add(message);
    }
  });

  return Array.from(exclusions);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function interpretTripIntent(input: TripIntentInput): TripIntent {
  const prompt = input.prompt.trim();
  const wishTags = collectTags(prompt, input.wishTags);
  const originText = input.origin?.trim() || prompt.match(/\bfrom\s+(.+?)(?=\s+(?:with|for|on|to|and)\b|[.,!?;]|$)/i)?.[1]?.trim();
  const origin = inferOrigin(originText);
  const exclusions = collectExclusions(prompt);
  if (!origin) exclusions.push("Origin was not found in the known catalog; Singapore is used as a disclosed fallback. Choose a supported city or airport.");

  return {
    prompt,
    origin: origin ?? defaultOrigin,
    routeType: input.routeType ?? parseRouteType(prompt),
    tripLengthDays: clamp(input.tripLengthDays ?? parseDays(prompt), 4, 30),
    maxStops: clamp(input.maxStops ?? parseStops(prompt), 0, 2),
    departureDate: input.departureDate ?? null,
    wishTags,
    budgetMode: input.budgetMode ?? parseBudget(prompt),
    vibe: inferVibe(prompt),
    exclusions
  };
}
