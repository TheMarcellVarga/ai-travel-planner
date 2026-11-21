# AI And Route Generation

## Current Model
Wild Route uses a guarded `RouteCompositionAgent` around deterministic TypeScript
route generation. Algorithm mode is the free default. Optional AI mode uses a
real server-side OpenAI Responses adapter to interpret semantic interests and
vibe before the deterministic optimizer runs. It cannot invent coordinates,
prices, availability, licenses, or safety claims.

## Pipeline
1. Validate request input.
2. Interpret prompt into `TripIntent`; in explicitly selected AI mode, validated
   model output may add supported interests and choose a supported vibe.
3. Normalize origin.
4. Collect explicit and inferred wish tags.
5. Resolve a normalized route-data provider snapshot.
6. Select and score destination candidates.
7. Compose direct, one-stop, and two-stop destination sequences, returning to the origin by default unless the normalized intent is one-way.
8. Read a fixture or server-only live price provider snapshot.
9. Calculate exact cost breakdowns deterministically.
10. Enrich destination stops with allowlisted openly licensed media.
11. Validate the complete generation schema and attach agent-run metadata.
12. Enforce entitlement limits, including promoted stops.
13. Attach booking handoff links.
14. Persist generation, agent-run, and media-cache metadata when durability is required.
15. Render route cards, cost details, map/globe, save/share/handoff actions.

## Core Domain Types
- `TripIntent`
- `DestinationProfile`
- `RouteStop`
- `BookingLink`
- `RouteOption`
- `RouteDataSource`
- `RouteCostBreakdown`
- `RouteMediaAsset`
- `AgentRunMetadata`
- `TripGeneration`
- `Entitlement`

`TripIntent.routeType` is `round_trip` by default and may be explicitly set to
`one_way`. Round-trip routes include a distinct return leg to the origin in the
route stops, pricing estimate, map path, and external handoff links.

The canonical definitions currently live in `lib/types.ts`.

## AI Rules
- Live model calls are optional and must be disabled by default in tests and CI.
- Model output must be schema-validated before use.
- Model calls must not directly access raw database credentials.
- Route safety, entitlement limits, and provider-data boundaries are deterministic rules, not prompt suggestions.
- AI output must include assumptions and confidence/freshness fields where it affects user decisions.
- Prompt injection must not override product guardrails.
- The model, when enabled, receives only the travel prompt and normalized
  preferences through an allowlisted adapter. Deterministic code owns stop
  count, budget arithmetic, route order, entitlement limits, and final schema
  validation.
- A model timeout, malformed output, or provider failure returns the validated
  deterministic fixture result and marks the run as `fallback` or `partial`.

## Provider Data Rules
- Provider adapters must return normalized data plus freshness metadata.
- Provider snapshots include provider ID, fixture/live mode, status, observation time, latency, fallback provider, and assumptions.
- Do not claim confirmed availability or final price unless a provider confirms it.
- If provider data is stale or unavailable, return partial route output with status.
- Keep provider-specific payloads out of UI and analytics unless explicitly reviewed.
- Current MVP route output uses `planning_estimate` and `external_search_required` metadata because no live provider inventory is queried.
- The default `wild-route-destination-fixtures` adapter is deterministic and requires no API key.
- Runtime route generation now prefers the configured Supabase destination catalog through
  `wild-route-supabase-destinations`; an empty, unreachable, or invalid catalog degrades to the
  disclosed local fixture adapter.
- Failed adapters degrade to that fixture through `resolveRouteProvider`; raw provider errors are not exposed in route output.
- Current booking links use `external_search` status and disclaimers to keep the provider-confirmation boundary explicit.

## Price And Media Contracts
- `RoutePriceProvider` normalizes fixture or live transport/stay observations
  into USD, source, observation time, freshness, assumptions, and partial
  failure status. No departure date means no live fare query and a visible
  planning-estimate label.
- `RouteCostBreakdown.total` is calculated from normalized leg and stay rows;
  it is never accepted from model output.
- Wikimedia Commons is queried before Openverse. Only public domain, CC0,
  CC BY, and CC BY-SA assets pass the license filter. NC and ND assets are
  rejected. Each accepted asset retains title, creator, source, license, and
  attribution text.
- Media cache rows contain normalized metadata only. Provider payloads,
  prompts, secrets, and private route details are not persisted.
- MapLibre is an optional renderer selected by a public style URL. The SVG
  route map remains the accessible and no-WebGL fallback; map tile usage and
  attribution remain the responsibility of the configured tile provider.
- An Open-Meteo adapter and `/api/weather/current` endpoint remain available,
  but the interview homepage and planner do not request or display current
  conditions. Weather does not influence route scoring or safety claims.

## Feature Flags
- `ROUTE_AI_ENABLED=true|false` (default false), `OPENAI_API_KEY`, and optional
  `OPENAI_ROUTE_MODEL` (default `gpt-4o-mini`). Configuration enables availability;
  requests must still explicitly select `mode: "ai"`. Legacy `ROUTE_AGENT_MODE`
  does not trigger calls. Algorithm mode never calls a model.
- `ROUTE_DESTINATION_MODE=supabase|fixture` (Supabase is the runtime default;
  tests use deterministic fixtures, and provider failure is disclosed).
- `ROUTE_PRICE_MODE=fixture|live` (live currently returns a disclosed partial
  result until a commercial provider is approved and configured).
- `ROUTE_MEDIA_MODE=fixture|commons|openverse|hybrid` (hybrid is the default
  Commons-first/Openverse-fallback path).
- `NEXT_PUBLIC_MAP_RENDERER=svg|maplibre` plus
  `NEXT_PUBLIC_MAP_STYLE_URL` and `NEXT_PUBLIC_MAP_ATTRIBUTION` for an
  explicitly configured MapLibre style and tile attribution.

## Executable Optimizer (2026-11-13)

`lib/planner/route-optimizer.ts` implements `wild-route-search-1`. This is
algorithmic planning, with no LLM required. It consumes the normalized catalog
from the actual planning API rather than selecting prewritten routes.

1. Remove the origin, duplicate IDs, and duplicate airports. Reject stops within
   25 km of the origin and pairs with less than 25 km between destinations.
2. Prefer destinations matching at least one requested wish. If none match,
   retain a disclosed compromise instead of claiming a match.
3. Shortlist at most 32 destinations by interests, activity, geographic travel
   burden, and budget sensitivity. Evaluate singles and all ordered pairs
   (at most 1,024 sequences). Direct-only evaluates singles. The existing v1
   convention allows up to two destination stops for positive `maxStops`.
4. Score whole routes: wish coverage contributes up to 45 points; average
   catalog activity up to 20; relative catalog affordability up to 20 for value,
   10 for balanced, or 3 for comfort. A second destination contributes 6 variety
   points. Travel burden subtracts up to 35; insufficient destination time
   subtracts 15 per missing day. The score is the sum of these parts.
5. Calculate great-circle distance, including the return leg when requested.
   A simple travel heuristic assumes 700 km/h plus 3 hours per leg, reserving
   one trip day per eight estimated travel hours. Aim for two remaining days
   per destination. These are app heuristics, never checked schedules, nonstop
   service, or feasibility proof.
6. Exclude time-infeasible sequences when any compatible result exists.
   Otherwise return labeled single-destination time compromises with partial
   agent status. Collapse reverse-route duplicates and return up to four ranked
   alternatives with deterministic tie-breaking. Small catalogs may yield fewer.

`RouteOption.optimization` carries the algorithm version, evaluated sequence
count, score components, matched/missing wishes, distance, time estimate,
remaining destination days, pace status, and assumptions. It is optional when
reading older saved snapshots. Route reasons explain wish coverage, estimated
pace, and search/distance; safety/origin caveats take priority. Safe public
snapshots retain the normalized explanation. Demo preview recipes identify the
selected sequence rather than just its highlighted stop; older recipes still
accept the highlighted-stop lookup. These previews remain regenerated recipes,
not immutable snapshots across future catalog/algorithm changes.

App confidence is a bounded fit heuristic derived from actual preference
coverage, pace, and data quality. Asking for unmatched wishes lowers it; rank
position does not determine it. It is not a calibrated probability of bookability
or safety. Catalog costs are estimates; comfort mode reduces cost sensitivity
without claiming higher fixture prices buy quality. Fixture stay-night allocation
totals exactly `tripLengthDays - 1`, without asserting a dated schedule or
identifying nights in transit.

Prompt-only interpretation recognizes known origin labels/codes (including
bundled destinations), day/week counts, numeric or one/two stop wording, and
budget/comfort wording. Structured controls override parsed origin, days, stops,
route type, and budget. Tag matching uses word boundaries and simple immediately
negated phrases; it is not general natural-language understanding. Unknown
origins use a disclosed Singapore fallback rather than invented airport codes
and coordinates. Arbitrary geocoding, destination-name requirements, regional
exclusions, numeric budget ceilings, and live schedule constraints remain
unsupported.

## Scoring Principles
Route scoring should consider:
- user wish tags
- origin and feasible travel window
- stop count
- budget mode
- activity score
- destination uniqueness
- provider confidence when available
- free/pro entitlement limits

Scoring should not:
- optimize for unsafe travel behavior
- hide important constraints
- pretend a paid placement is organic unless clearly labeled
- fabricate provider confirmation

## Evals And Fixtures
The executable fixture set lives in `lib/planner/evals` and runs with:

```bash
npm run test:evals
```

Current fixture groups:
- schema validity
- unsafe travel reframe/refusal
- stale data disclosure
- prompt injection resistance
- entitlement enforcement
- no guaranteed price/availability claims
- no hidden direct-booking claims
- ownership isolation for saved/private route data

Provider payloads and completed trip generations are validated with Zod before
they cross the orchestration boundary. Invalid provider output degrades to the
disclosed local fixture rather than reaching scoring or persistence.

## Acceptance Rule
No AI-backed route feature is complete until deterministic tests still pass and eval fixtures catch at least schema, unsafe-travel, and stale-data failures.

## Current Deterministic MVP Status
Phase 6 guarded composition slice:
- prompt interpretation is deterministic
- route scoring is deterministic
- direct, one-stop, and two-stop route sequences are generated and bounded
- round-trip routes return to the origin by default; explicit one-way requests remain one-way
- fixture costs expose exact transport/stay totals and assumptions
- optional server-only price and media provider seams exist
- selected stops carry media attribution or local artwork fallback
- agent-run metadata records deterministic, partial, or fallback execution
- route output includes planning-estimate metadata
- booking links disclose external-search status
- unsupported safety, visa, guarantee, and illegal-travel claims are captured as caveats
- trip API tests cover invalid input, successful planning, persistence metadata, and memory-backed retrieval
- provider adapter tests cover deterministic fixture metadata and disclosed failure fallback
- route evals cover schema validity, activity/direct constraints, unsafe and illegal requests, prompt injection, and stale-provider disclosure

Live model calls require explicit server configuration and user selection. Live
travel-provider credentials, map tiles, and confirmed inventory remain separate
rollout work; enabling AI never enables live travel inventory.

## Algorithm / AI Mode Contract

`POST /api/trips/plan` accepts `mode: "algorithm" | "ai"`, defaulting to
`algorithm`. The UI starts in algorithm mode even when credentials exist. AI is
disabled in tests and CI and unavailable without an explicit server flag/key.
Production AI also requires a managed authenticated account; local development
permits explicitly configured AI without managed authentication.

The server-only adapter uses OpenAI Responses Structured Outputs with a strict
JSON schema and validates the result again with Zod. The only accepted model
fields are supported wish tags, one of four vibes, and interpretation confidence.
Only the submitted travel brief (at most 1,200 characters) goes to OpenAI. The
adapter has no tools, database access, profile/email data, or provider secrets.
`store: false` disables response storage for this API request; it is not a claim
about all provider retention policies. Model-generated free text and claims are
never rendered. Assumptions are generated from deterministic application copy.

There is one model request, no automatic retry, a 10-second timeout, and a
512-output-token cap. AI calls have a stricter three-request/minute process-local
limit, in addition to the existing planning and entitlement limits. Shared,
atomic quotas and spend controls are still needed before a multi-instance
production rollout. Input/output/total token usage is reported when returned by
the provider, including rejected parsed output; it is not converted to a dollar
estimate or persisted as a billing ledger in this slice.

An unavailable adapter, refusal, invalid output, provider error, timeout, or
confidence below 0.55 falls back to algorithm mode. The API reports requested
legacy `agentRun.mode` (`deterministic`/`model`), actual `executedMode`
(`algorithm`/`ai`), normalized fallback reason, model ID, optional token usage,
model confidence, and deterministic assumptions. These additional run fields are
returned for the current result and retained in the demo-memory generation;
the existing database agent-run table persists its original summary fields only.
The UI labels actual AI assistance or fallback rather than implying that a model
ran. Restored older/database snapshots can omit the extra run metadata.

AI-derived wishes are merged with the deterministic/explicit wishes; all hard
controls and safety caveats survive unchanged. Public demo previews reconstruct
the final normalized intent in algorithm mode and cannot trigger paid calls.
Mocked adapter, pipeline, API, and UI tests cover success and degradation; no
paid model request has been made for verification.

API contract reference:
[OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).

## Skyscanner flight-only search (in progress)

The opt-in `/api/flights/search` is separate from route scoring and cost
snapshots and is not connected to the planner UI. It requires a managed
authenticated session and validates explicitly submitted, contiguous dated
airport/city codes. When configured, the server calls
Skyscanner Live Prices create/poll and returns sanitized flight-only itinerary
prices, partial/complete status, observation time, transfer type, and booking
links. It does not store provider payloads or blend flight offers with fixture
stay amounts. Full multi-ticket options are retained only when every booking link
passes the HTTPS Skyscanner gateway allowlist.

This is an unverified partner integration, disabled by default. Activation needs
approved partner access, private credentials, managed authentication, and
production-grade distributed quotas; current in-memory limits are not sufficient
for multi-instance cost control. The test suite mocks all provider traffic.
