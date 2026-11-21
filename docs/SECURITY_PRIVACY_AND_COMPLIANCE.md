# Security, Privacy, And Compliance

## Data Classification
Sensitive:
- user ID and email
- OAuth identities
- account profile
- prompts and generated travel plans
- saved routes
- non-public shared route management data
- billing customer/subscription identifiers
- account export/delete payloads

Secrets:
- Supabase service role key
- Stripe secret key
- Stripe webhook secret
- OAuth provider secrets
- Resend API key
- future travel provider API keys
- future AI provider API keys

Public:
- marketing page copy
- public shared route snapshots by slug
- normalized destination image metadata and attribution
- static brand assets
- non-sensitive destination metadata

## Auth Rules
- Use Supabase session helpers on server paths.
- Anonymous users may explore only where the product explicitly permits it.
- Save, publish, account, billing, export, and delete flows require auth.
- Never trust a user ID from the client body when session ownership is available.

## Authorization Rules
- Every user-owned row must have an owner check.
- RLS must be enabled on protected Supabase tables.
- Anonymous Supabase clients must not receive direct `shared_routes` table access.
- Public share reads must use the server-only lookup and return only safe public snapshots.
- Service-role code must be isolated to server-only modules.
- Route agent runs are user-owned operational rows; destination media is public
  only because its schema contains allowlisted image and attribution fields.

## Billing Rules
- Client never submits trusted Stripe price/customer/subscription IDs.
- Checkout uses server-configured price IDs.
- Webhooks require signature verification.
- Verified Stripe events require a durable claim before entitlement writes;
  completed event IDs are not processed twice, and failed/expired claims are
  retryable without storing webhook payloads.
- Entitlements must update from verified webhook events or trusted admin paths only.
- Account deletion must handle active subscriptions deliberately.

## Privacy Rules
- Do not send prompts, route details, emails, billing IDs, or raw provider payloads to analytics by default.
- Scrub logs and error reports.
- Account export should be complete enough to satisfy user expectations.
- Account deletion should delete or anonymize user-owned data according to documented product policy.

The implemented operational event boundary and retention/alerting rules are
documented in `docs/OBSERVABILITY.md`. Application code must use that allowlist
instead of logging request bodies, raw errors, or provider payloads.

## Travel Safety Rules
- Do not present route generation as safety, legal, visa, health, or emergency advice.
- Avoid encouraging illegal, unsafe, or environmentally harmful travel behavior.
- Where future provider/advisory data is added, show source and freshness.
- If data is missing, say so.

## Guarded Agent Rules
- AI requires an explicit request mode plus `ROUTE_AI_ENABLED=true` and a
  private `OPENAI_API_KEY`. Production additionally requires managed sign-in;
  demo cookies do not authorize paid production calls. Local development can
  opt in without managed sign-in. Tests and CI disable runtime calls.
- Only the travel brief is sent to OpenAI. The UI discloses this before AI
  selection. Requests use `store: false`; no claim is made about all provider
  retention policies. Profiles, auth/session data, database credentials, and
  billing identifiers never enter the adapter.
- Strict structured outputs accept only catalog interests, a vibe enum, and
  bounded interpretation confidence. Raw model text and provider errors are not
  rendered or logged. Deterministic caveats and explicit controls survive.
- A 10-second timeout, output-token cap, no automatic retries, existing
  entitlements, and a stricter process-local AI rate policy bound this slice.
  Shared quotas and durable spend accounting remain prerequisites for scaling.
- Public share reads and demo preview reconstruction always use algorithm mode;
  browsing a share cannot trigger paid model use.
- The composition agent is an orchestration boundary, not an autonomous
  chatbot. It may interpret preferences and explain a route, but deterministic
  code owns coordinates, stop limits, ordering, budget arithmetic, licensing,
  entitlement rules, and final schema validation.
- Live price and model adapters are server-only and feature-flagged. Browser
  bundles never receive provider credentials, raw responses, or model traces.
- A missing date, stale price result, unavailable media provider, malformed
  model response, or timeout must produce a disclosed estimate/partial/fallback
  state rather than a fabricated claim.
- Open media is filtered to public domain, CC0, CC BY, and CC BY-SA. Every
  displayed asset retains source, creator, license, and attribution links.

## Security Review Checklist
- No secret in client bundle.
- No service-role import in client components.
- API input validation exists.
- Auth required where expected.
- Ownership enforced.
- RLS migration reviewed.
- Webhook signatures verified.
- Entitlement checks server-side.
- Error logs scrub sensitive fields.
- Public share response excludes private fields.
- Tests cover owner isolation for high-risk paths.

## Dependency Audit

The runtime dependency gate is:

```bash
npm audit --omit=dev
```

Next.js is pinned to a patched 15.5 release line. `postcss` and `sharp` are
overridden to patched compatible releases because the framework's transitive
ranges still resolve vulnerable versions without the overrides.

The full development-tree audit can report transitive `minimatch` advisory
paths through ESLint plugins even when the vulnerable `brace-expansion`
versions are not installed. Treat production and development reports
separately, and do not use `npm audit fix --force` when it proposes a framework
downgrade.
