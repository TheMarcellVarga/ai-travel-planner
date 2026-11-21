# Master Execution Roadmap

## Purpose
This roadmap turns Wild Route into an executable build plan. It is the control plane for future AI-assisted implementation: what to build, in what order, which repo-local skills to use, what artifacts each phase produces, and which gates must pass before work moves forward.

The goal is not to build every idea at once. The goal is a polished, production-style travel planner with honest route generation, managed backend services, durable user data, billing-ready entitlements, and a distinctive adventure brand.

## Operating Model
- Start each implementation task by naming the current roadmap phase.
- Do not skip phases unless the user explicitly updates the roadmap or confirms a deliberate exception.
- If a task belongs to a later phase, record it as queued instead of implementing it early.
- Work in phases, not scattered features.
- Each phase must produce visible artifacts: docs, code, tests, screenshots, deploys, eval results, or verified migrations.
- Use the repo-local skills in `ai-dev/skills` to route future AI work.
- Keep the product boundary fixed: route discovery and planning support, not direct booking, guaranteed pricing, visa/legal advice, or unsafe travel encouragement.
- Every implementation task should name phase, skill, target files, acceptance criteria, and verification command.
- For day-to-day execution, use `docs/PROJECT_ACCELERATOR.md` after this roadmap. It records the current build/test snapshot, real-vs-fallback audit, and concrete next task queue.

## Skill Routing
Use this routing table when assigning future AI tasks.

| Work Type | Primary Skill | Support Skill |
| --- | --- | --- |
| Product copy, free/pro limits, route claims, safety wording | `travel-product-guardrails` | `security-review-travel` |
| Landing page, planner UI, route cards, map/globe, mobile polish | `nextjs-travel-ui` | frontend taste skill when available |
| Supabase migrations, RLS, profile/entitlement tables | `supabase-travel-schema` | `security-review-travel` |
| Prompt interpretation, ranking, provider adapters, AI evals | `route-generation-ai` | `travel-product-guardrails` |
| Auth, privacy, billing, export/delete, webhook review | `security-review-travel` | relevant subsystem skill |

## Timeline Overview
Assume a focused solo/AI-assisted build. Compress or expand based on available time, but keep the order.

| Phase | Current Status | Outcome |
| --- | --- | --- |
| 0. Control Plane | Complete | Repo docs, agent rules, local skills, roadmap, and source-of-truth map are in place. |
| 1. Product And Brand Lock | Complete | Positioning, MVP user, golden path, entitlement rules, and visual direction are explicit. |
| 2. App Shell And Design System | Complete | Landing, planner, saved routes, account, shared route views, responsive navigation, and visual tokens are coherent. |
| 3. Backend And Data Foundation | Complete | Supabase migrations, auth/RLS, route-generation persistence, profile/entitlement flows, and health checks are reliable. |
| 4. Route Generation MVP | Complete | Prompt interpretation, destination matching, scoring, free-plan promoted-stop rule, booking handoff links, and tests are stable. |
| 5. Save, Share, Account, Billing | Partially implemented | Saved routes, public shares, account export/delete, Stripe checkout/portal/webhook, and entitlement enforcement are production-style. |
| 6. Real Data And AI Hardening | Partially implemented | Provider boundary, fixture adapter, normalized freshness/failure metadata, strict schemas, and eval fixtures exist; live providers and model usage remain. |
| 7. Security, Observability, QA | Partially implemented | Abuse controls, webhook validation, privacy review, logging plan, visual QA, and browser verification are complete. |
| 8. Polish And Launch Prep | Complete | No-placeholder pass, README/case study, screenshots, verified demo deployment, deployment checklist, and demo walkthrough are ready. |

## Current Completion Audit
Last audited: 2026-08-01.

Verification:

```bash
npm run test
npm run build
```

Current result:
- Tests pass: 16 files, 74 tests.
- Route evals pass: 7 fixtures.
- 15 Chromium accessibility, golden-path, and media-degradation tests pass.
- 5 Supabase migrations pass static schema, RLS, and service-role checks.
- Production build passes on Next.js 15.5.22.
- Production dependency audit reports zero known vulnerabilities.

| Phase | Done Now | Not Done Yet | Status |
| --- | --- | --- | --- |
| 0. Control Plane | `AGENTS.md`, `app/AGENTS.md`, `docs/*`, `ai-dev/*`, README map, and `docs/PROJECT_ACCELERATOR.md` exist. | Nothing blocking. | Complete |
| 1. Product And Brand Lock | Product spec, guardrails, target users, non-target users, exact demo script, MVP golden path, concrete Free/Pro limits, non-goals, copy boundaries, and visual direction are documented. Existing UI reflects the Wild Route brand. | Nothing blocking Phase 2 implementation. Future pricing/product changes should be explicit roadmap changes. | Complete |
| 2. App Shell And Design System | Public/app routes build: `/`, `/planner`, `/saved`, `/share/[slug]`, `/auth`, `/account`, `/privacy`, `/terms`. Header/footer/global styles and distinctive planner UI exist. `RouteMapFallback` is wired into `RouteGlobe`. Browser QA covers homepage, planner, saved, auth, account, planner interaction, and mobile planner viewport. | Broader accessibility and multi-browser QA remain in Phase 7. | Complete |
| 3. Backend And Data Foundation | Supabase migrations exist for entitlements, destinations, generation, saved routes, shared routes, booking handoffs, and profiles. RLS policies exist. Server/admin Supabase clients, health endpoint, export/delete flows, and demo fallback exist. `npm run verify:migrations` validates migration order, required tables, RLS enablement, owner policies, and revocation of direct public `shared_routes` table reads. Public shares use a server-only lookup and safe snapshot mapper. Generation/save/publish/handoff APIs disclose database vs memory persistence. Health tests verify boolean service status without secret exposure. | Live Supabase application remains environment-dependent. | Complete |
| 4. Route Generation MVP | Deterministic prompt interpretation, destination matching, scoring, 3-4 route options, confidence, reasons, promoted stop, booking links, planning-estimate metadata, external-search disclaimers, unsupported safety/visa/guarantee caveats, unit tests, and trip API tests exist. | Live provider adapters and provider-confirmed freshness remain Phase 6 hardening work. | Complete |
| 5. Save, Share, Account, Billing | Save, publish, handoff, account profile, export, delete, checkout, portal, and Stripe webhook routes exist. Save and generation limits are enforced. Webhook signature verification exists. Route ownership tests, public-share payload hardening, deterministic checkout, portal, and webhook tests, and a Stripe test-mode QA checklist exist. | Stripe checkout and portal flows are not live-verified here. | Partial |
| 6. Real Data And AI Hardening | Normalized provider contract, deterministic fixture adapter, explicit fixture/live mode, freshness, latency, assumptions, unavailable-provider fallback, strict provider/generation schemas, and seven route eval fixtures exist. | No live travel provider, optional model path, provider-confirmed freshness, or usage/cost tracking. | Partial |
| 7. Security, Observability, QA | Basic auth checks, RLS policies, server-only public-share sanitization, webhook signature verification and replay ledger, bounded abuse-rate controls, privacy-safe structured operational events, retention/alert guidance, production dependency audit, targeted desktop/mobile browser QA, automated Chromium golden path, axe checks on five critical routes, sequential keyboard verification including demo-authenticated account states, active reduced-motion emulation, and deterministic media degradation exist. | A formal threat model, distributed multi-instance rate-limit adapter, production observability sink/alerts, and broader multi-browser/screen-reader verification remain launch work. | Partial |
| 8. Polish And Launch Prep | Transparent Vercel demo, serverless-safe golden path, no-placeholder audit, current desktop/mobile screenshots, deployment checklist, environment/limitations record, demo walkthrough, trust-boundary diagram, and product-engineering case study exist. | Managed-service and production-launch conditions remain explicitly listed; they do not block the honest portfolio demo. | Complete |

## Phase 0: Control Plane
Status: complete.

Primary skills: none.

Deliverables:
- `AGENTS.md`
- `app/AGENTS.md`
- `docs/*` source-of-truth documents
- `ai-dev/README.md`
- `ai-dev/skills/*`
- `docs/PROJECT_ACCELERATOR.md`
- README documentation map

Acceptance gate:
- Future agents can identify the source of truth.
- Every high-risk surface has a doc: architecture, API, database, AI/route generation, security, testing, environment, and implementation process.
- No implementation task is blocked by missing process guidance.

## Phase 1: Product And Brand Lock
Status: complete.

Primary skills: `travel-product-guardrails`, `nextjs-travel-ui`.

Deliverables:
- `docs/PRODUCT_SPEC.md`
- target user and value proposition
- MVP golden path
- free/pro entitlement rules
- route claim boundaries
- brand and media direction
- exact demo script
- copy guardrails
- non-target users and non-goals

Acceptance gate:
- Wild Route can be explained in one sentence without implying it books travel.
- The free-plan promoted-stop limit is concrete enough to test.
- The MVP demo flow is exact.
- Visual direction is specific enough to preserve across implementation.
- Free and Pro limits are concrete and aligned with `lib/account/entitlements.ts`.
- Copy guardrails prevent guaranteed price, safety, visa/legal, and direct-booking claims.

## Phase 2: App Shell And Design System
Status: complete.

Primary skills: `nextjs-travel-ui`.

Deliverables:
- responsive landing page
- planner workspace
- saved routes page
- account page
- auth page
- public share page
- header/footer/navigation
- global theme tokens
- map/globe fallback behavior
- Phase 2 browser QA record in `docs/BROWSER_QA.md`

Acceptance gate:
- Public and authenticated routes render on desktop and mobile.
- The app has loading, empty, and error states for route generation.
- The globe/map does not block core route-card usability.
- Visual direction matches Wild Route: jungle/adventure/editorial, not generic SaaS.

## Phase 3: Backend And Data Foundation
Status: complete.

Primary skills: `supabase-travel-schema`, `security-review-travel`.

Deliverables:
- Supabase migrations for generations, saved routes, shared routes, booking handoffs, entitlements, profiles, newsletter
- RLS policies for user-owned data
- server/admin Supabase clients
- health endpoint
- account export and delete flows
- deterministic store fallback where explicitly intended
- `npm run verify:migrations`
- explicit API persistence metadata for database vs memory fallback

Acceptance gate:
- Migrations apply in order.
- Anonymous exploration works without granting private data access.
- Save/share/account APIs enforce ownership.
- Health endpoint reflects missing optional services without crashing builds.
- Static migration verification passes.
- Demo-memory fallback is explicit in API responses.

## Phase 4: Route Generation MVP
Status: complete.

Primary skills: `route-generation-ai`, `travel-product-guardrails`.

Deliverables:
- prompt interpretation
- structured `TripIntent`
- destination candidate selection
- route scoring
- 3-5 ranked route options
- promoted-stop entitlement enforcement
- confidence and reasons
- booking handoff links
- unit tests for intent and generation
- trip planning API tests
- planning-estimate and external-search metadata
- unsupported safety/visa/guarantee caveats

Acceptance gate:
- Routes respect origin, days, stop count, tags, and budget mode.
- Free users get exactly one promoted stop per generated route.
- Confidence values and reasons are plausible and clearly app-generated.
- Missing provider data does not fabricate confirmed prices or availability.
- Invalid trip planning input returns a controlled `400` response.
- Booking links disclose external provider search status.

## Phase 5: Save, Share, Account, Billing
Status: partially implemented.

Primary skills: `security-review-travel`, `supabase-travel-schema`.

Deliverables:
- Supabase Auth session behavior
- saved routes
- public share slugs
- booking handoff records
- account profile preferences
- account export
- account deletion guardrails
- Stripe checkout
- Stripe portal
- Stripe webhook entitlement sync

Acceptance gate:
- Signed-in users can retrieve only their own saved/private route data.
- Public share pages expose only intended public route snapshots.
- Stripe webhook signature failure is rejected.
- Entitlements are server-enforced, not UI-only.

## Phase 6: Real Data And AI Hardening
Status: in progress.

### Active task: Explainable route optimization (2026-11-13)
Status: implemented and verified; the remaining live-model/provider rollout
items keep Phase 6 in progress.
Primary skill: `route-generation-ai`; support: `travel-product-guardrails`.
Goal: replace adjacent-list composition with bounded deterministic search over
single destinations and ordered pairs. Rank whole routes using preference
coverage, catalog cost sensitivity, activity, geographic travel burden, and pace.
Keep the existing v1 convention: direct-only allows one destination; positive
`maxStops` allows up to two destination stops. This describes itinerary shape,
not confirmed nonstop flight service.
Files: `lib/planner/route-optimizer*`, intent/generation/schema/types, fixture
stay-night allocation, and public snapshot mapping.
Acceptance: origins and trip duration affect rankings; duplicate/origin stops
and reverse-route duplicates are excluded; short windows prefer fewer stops;
score components and heuristic assumptions are inspectable. Missing preferences
and time-infeasible catalogs produce disclosed compromises, never feasibility
guarantees. Prompt-only origin and budget interpretation use known metadata.
Verification: unit tests, route evals, lint, build, and planner browser journey.
No model or paid data calls are required or enabled by this task.

Primary skills: `route-generation-ai`, `security-review-travel`.

### Active task: Algorithm and AI modes (2026-11-13)
Status: implemented; mocked unit/API/UI tests, Chromium suite, lint, and build pass.
Live paid requests remain disabled and were not part of verification.
Primary skill: `route-generation-ai`; support: `security-review-travel`,
`nextjs-travel-ui`, and OpenAI Docs.
Goal: make algorithm mode the no-model default and add an explicitly selected,
server-gated OpenAI Responses adapter for semantic travel-brief interpretation.
AI may infer catalog wish tags and vibe. Deterministic code retains origin,
duration, stops, budget, coordinates, scores, safety caveats, and entitlements.
Files: planner AI adapter/config, composition agent, planning API, planner page/UI,
types/schema, tests, environment and AI/API docs.
Acceptance: no model calls in algorithm mode or tests/CI; strict structured
outputs; bounded timeout/output; usage metadata; explicit actual-mode/fallback
disclosure. Production AI requires a managed authenticated user; development may
use explicitly enabled server credentials. Public share reconstruction always
uses algorithm mode. Usage is returned with the run; durable usage billing is
deferred. No live paid call is part of verification.
Verification: mocked adapter/pipeline/API tests, evals, build/lint, browser checks.

Design-system refinement (2026-11-13): primary `nextjs-travel-ui`; support
`travel-product-guardrails` and Impeccable polish. Keep the brief first, reuse
segmented controls, expose readable availability/cost help, disclose actual
execution, and place AI telemetry inside route reasoning. Acceptance: matching
desktop/mobile styling, visible disabled/active/fallback states, keyboard access,
and no change to mode defaults or domain constraints. Verify UI tests, Chromium
layout/accessibility checks, typecheck/lint/build, and browser screenshots.

Planner usability follow-up (2026-11-20): use `nextjs-travel-ui` with
`travel-product-guardrails` for the planner form and browser journey. Untouched
controls follow the brief, explicit edits persist, and invalid duration inputs
are editable. The form remains visible during loading, results receive focus on
success, and retry keeps the brief available. Verify desktop and mobile in
Browser plus regression tests for brief precedence, slow loading, and retry.

Deliverables:
- provider adapter contracts for flights/stays/maps/weather/travel advisories where selected
- cache/freshness fields
- optional model-backed prompt interpretation
- structured AI output schema
- deterministic fixture mode for tests
- eval fixtures for unsafe travel, stale data, prompt injection, and schema validity
- cost/latency/usage tracking

Current progress:
- provider contract and deterministic fixture adapter implemented
- runtime Supabase destination provider with validated rows and disclosed fallback implemented
- planner route generation uses the normalized route data pipeline; the homepage now shows clearly labeled bundled destination examples
- the Open-Meteo adapter remains available, but current conditions are not shown in the interview homepage or planner
- unobserved fixture cost arithmetic is hidden from user-facing price labels
- provider mode, status, freshness, latency, fallback, and assumptions exposed
- malformed/unavailable providers degrade to disclosed fixture data
- provider payloads and trip generations use strict Zod schemas
- seven executable eval fixtures cover schema, constraints, unsafe/illegal prompts, prompt injection, and stale data

Acceptance gate:
- Live calls are disabled by default in local tests and CI.
- AI outputs include assumptions, confidence, and freshness.
- Unsafe or impossible travel prompts are reframed or refused.
- Provider failures degrade to partial route results with visible status.

## Phase 7: Security, Observability, QA
Status: partially implemented.

Primary skills: `security-review-travel`.

Deliverables:
- threat model
- privacy review
- rate-limit strategy
- analytics/event scrubbing plan
- error monitoring plan
- webhook replay/idempotency notes
- browser QA checklist
- accessibility pass

Acceptance gate:
- No secrets are exposed in client bundles.
- User-owned API paths enforce auth and ownership.
- Prompt and route data are not sent to analytics by default.
- Critical flows have tests or documented manual verification.

## Phase 8: Polish And Launch Prep
Status: complete.

Primary skills: `nextjs-travel-ui`, `travel-product-guardrails`.

Deliverables:
- no-placeholder audit
- production README
- demo walkthrough
- screenshots
- deployment checklist
- environment variable checklist
- known limitations
- portfolio/case-study narrative if needed

Acceptance gate:
- Visible scaffolds are finished, replaced, or removed.
- The golden path can be demoed end to end.
- Docs match the shipped product.
- Deployment risks are listed explicitly.

## Task Template
Use this for future implementation tasks:

```md
Phase:
Primary skill:
Support skill:
Goal:
Files:
Acceptance criteria:
Verification:
Risks / guardrails:
```

## Verification Commands
Current commands:

```bash
npm run test
npm run build
```

Notes:
- `npm run lint` uses the ESLint CLI and is part of the verified quality gate.
- Add dedicated migration, API contract, browser, and AI eval scripts as those surfaces mature.

## Portfolio Upgrade Overlay

The product phases above remain the implementation authority. Career-positioning
and case-study work is sequenced separately in
`docs/PORTFOLIO_UPGRADE_ROADMAP.md`.

Portfolio Upgrade Phase 1 completed on 2026-07-27 with:

- a recruiter-facing and portable README
- honest real-versus-fallback implementation claims
- server-only sanitized public-share reads
- modern lint tooling and removal of tracked generated build state
