"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown, SlidersHorizontal } from "lucide-react";

import { PlannerForm, type PlannerPreferences } from "@/components/planner/planner-form";
import { AIInterpretationDetails, PlanningMethodNote, PlanningModeControl } from "@/components/planner/planning-mode";
import { MediaCredit } from "@/components/media-credit";
import { ResilientImage } from "@/components/resilient-image";
import { RouteActions } from "@/components/planner/route-actions";
import { RouteGlobe } from "@/components/planner/route-globe";
import { RouteLoadingMark } from "@/components/planner/route-loading-mark";
import { landscapes } from "@/lib/data/trip-starters";
import { interpretTripIntent } from "@/lib/planner/intent";
import { buildGoogleFlightsUrl } from "@/lib/planner/provider-links";
import { getRouteStopMedia } from "@/lib/media";
import {
  formatRouteTagline,
  hasProviderObservedPrice,
  routePriceLabel
} from "@/lib/planner/display";
import type { PersistenceStatus } from "@/lib/store/persistence";
import type { AIFallbackReason, PlannerMode, RouteOption, TripGeneration } from "@/lib/types";

type PlannerWorkspaceProps = {
  initialGeneration: TripGeneration | null;
  initialBrief?: string;
  aiAvailable?: boolean;
  aiUnavailableReason?: AIFallbackReason;
};

type PlannerApiResponse = {
  generationId: string;
  tripIntent: TripGeneration["tripIntent"];
  routes: RouteOption[];
  agentRun?: TripGeneration["agentRun"];
  persistence?: PersistenceStatus;
};

export function PlannerWorkspace({ initialGeneration, initialBrief, aiAvailable = false, aiUnavailableReason }: PlannerWorkspaceProps) {
  const [isPending, setIsPending] = useState(false);
  const inFlight = useRef(false);
  const briefInput = useRef<HTMLTextAreaElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const focusResults = useRef(false);
  const [generation, setGeneration] = useState<TripGeneration | null>(initialGeneration);
  const [activeRouteId, setActiveRouteId] = useState<string | null>(
    initialGeneration?.routes[0]?.id ?? null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [persistenceStatus, setPersistenceStatus] = useState<PersistenceStatus | null>(null);
  const [controlsOverride, setControlsOverride] = useState<boolean | null>(null);
  const [desktop, setDesktop] = useState(false);
  const isMissionPanelOpen = controlsOverride ?? (!generation || desktop);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const preferencesToggle = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<PlannerMode>("algorithm");

  const [prompt, setPrompt] = useState(initialGeneration?.tripIntent.prompt ?? initialBrief ?? "");
  const [preferences, setPreferences] = useState<PlannerPreferences>(() => {
    const previous = initialGeneration?.tripIntent;
    if (!previous) return {};
    const fromBrief = interpretTripIntent({ prompt: previous.prompt });
    return {
      origin: previous.origin.code === fromBrief.origin.code ? undefined : previous.origin.label,
      routeType: previous.routeType === fromBrief.routeType ? undefined : previous.routeType,
      tripLength: previous.tripLengthDays === fromBrief.tripLengthDays ? undefined : String(previous.tripLengthDays),
      maxStops: previous.maxStops === fromBrief.maxStops ? undefined : previous.maxStops,
      departureDate: previous.departureDate ?? undefined,
      budgetMode: previous.budgetMode === fromBrief.budgetMode ? undefined : previous.budgetMode,
      // Active edits are separate from generated interests, which lets users
      // change modes without carrying AI suggestions into the next request.
      wishTags: initialGeneration?.agentRun?.executedMode === "ai"
        ? undefined : previous.wishTags.filter((tag) => !fromBrief.wishTags.includes(tag))
    };
  });
  const defaults = useMemo(() => interpretTripIntent({ prompt }), [prompt]);
  const tripLengthDays = preferences.tripLength ? Number(preferences.tripLength) : undefined;
  const invalidLength = tripLengthDays !== undefined &&
    (!Number.isInteger(tripLengthDays) || tripLengthDays < 4 || tripLengthDays > 30);
  const canSubmit = Boolean(prompt.trim()) && !invalidLength;

  useEffect(() => {
    const dashboard = window.matchMedia("(min-width: 921px)");
    const syncLayout = () => setDesktop(dashboard.matches);
    syncLayout();
    dashboard.addEventListener("change", syncLayout);
    return () => dashboard.removeEventListener("change", syncLayout);
  }, []);

  useEffect(() => {
    if (!focusResults.current) return;
    focusResults.current = false;
    resultsHeading.current?.focus();
  }, [generation]);

  const activeRoute =
    generation?.routes.find((route) => route.id === activeRouteId) ?? null;
  const promotedStop = activeRoute?.stops.find(
    (stop) => stop.id === activeRoute.promotedStopId,
  );
  const promotedMedia = getRouteStopMedia(promotedStop);
  const destinationStops = useMemo(
    () =>
      activeRoute?.stops.filter((stop) => stop.kind === "destination") ?? [],
    [activeRoute],
  );
  const inspectorWishTags = activeRoute?.wishTags.slice(0, 3) ?? [];
  const inspectorWishOverflow = Math.max(
    0,
    (activeRoute?.wishTags.length ?? 0) - inspectorWishTags.length,
  );
  const routes = generation?.routes ?? [];
  const compareFit = new Set(routes.map((route) => Math.round(route.confidence * 100))).size > 1;
  const flightSearchUrl = activeRoute ? buildGoogleFlightsUrl(activeRoute.stops) : null;

  async function handlePlan() {
    if (inFlight.current || !canSubmit) return;
    inFlight.current = true;
    setIsPending(true);
    setErrorMessage(null);
    setStatusMessage("Composing routes…");

    try {
      const response = await fetch("/api/trips/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          mode,
          origin: preferences.origin?.trim() || undefined,
          routeType: preferences.routeType,
          tripLengthDays,
          maxStops: preferences.maxStops,
          departureDate: preferences.departureDate || undefined,
          wishTags: preferences.wishTags,
          budgetMode: preferences.budgetMode
        }),
      });

      if (!response.ok) {
        setErrorMessage(
          response.status === 429
            ? "You have reached the planning limit for this preview. Try again later or sign in for a larger allowance."
            : "Route generation failed. Check the route brief and try again.",
        );
        setStatusMessage(null);
        return;
      }

      const payload = (await response.json()) as PlannerApiResponse;
      focusResults.current = true;
      setGeneration({
        id: payload.generationId,
        createdAt: new Date().toISOString(),
        tripIntent: payload.tripIntent,
        routes: payload.routes,
        agentRun: payload.agentRun
      });
      setPersistenceStatus(payload.persistence ?? null);
      setActiveRouteId(payload.routes[0]?.id ?? null);
      setPreferencesOpen(false);
      setControlsOverride(null);
      setStatusMessage(
        `${payload.routes.length} ${payload.routes.length === 1 ? "route" : "routes"} ready to inspect.`,
      );
    } catch {
      setErrorMessage(
        "We could not reach the route planner. Check your connection and try again.",
      );
      setStatusMessage(null);
    } finally {
      inFlight.current = false;
      setIsPending(false);
    }
  }

  return (
    <main className={`planner-command-shell route-studio${activeRoute ? "" : " route-studio--empty"}`}>
      <section className="route-studio__layout">
        <header className="route-studio__summary">
          <h1 ref={resultsHeading} tabIndex={-1}>{activeRoute ? activeRoute.title : <>Where to <span>next?</span></>}</h1>
          <p className="route-studio__summary-copy">
            {activeRoute
              ? formatRouteTagline(activeRoute.tagline)
              : "Describe your trip to compare routes."}
          </p>
          {activeRoute ? (
            <div className="route-studio__metrics">
              <span>{Math.round(activeRoute.confidence * 100)}% route fit</span>
            </div>
          ) : null}
          <PlanningMethodNote run={generation?.agentRun} />
          <p className="route-studio__data-note">
            {activeRoute?.dataSource.mode === "live" && !activeRoute.dataSource.fallbackProviderId
              ? "Routes use destination catalog data. Check prices and availability with providers."
              : "Routes use sample destination data. Check prices and availability with providers."}
          </p>
          <p className="route-studio__live-status" role="status">{statusMessage}</p>
        </header>

        <aside
          className={
            isMissionPanelOpen
              ? "route-studio__controls route-studio__controls--open"
              : "route-studio__controls"
          }
        >
          <button
            className="route-studio__controls-toggle"
            aria-expanded={isMissionPanelOpen}
            onClick={() => setControlsOverride(!isMissionPanelOpen)}
            type="button"
          >
            <SlidersHorizontal aria-hidden="true" />
            <span>Route controls</span>
            <ChevronDown aria-hidden="true" />
          </button>

          <div className="route-studio__controls-reveal" inert={!isMissionPanelOpen}>
            <div className="route-studio__controls-clip">
              <div className="route-studio__controls-body">
                <div className="route-studio__section-heading">
                  <label htmlFor="route-prompt">What kind of trip?</label>
                </div>
                <div className="route-studio__brief">
                  <textarea
                    ref={briefInput}
                    id="route-prompt"
                    className="route-studio__prompt"
                    placeholder="12 days from Singapore with one stop for hiking and surfing…"
                    value={prompt}
                    readOnly={isPending}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      if (!e.repeat) void handlePlan();
                    }}
                    maxLength={1200}
                    rows={3}
                  />
                  <PlanningModeControl
                    mode={mode}
                    aiAvailable={aiAvailable}
                    aiUnavailableReason={aiUnavailableReason}
                    disabled={isPending}
                    onChange={setMode}
                  />
                  <button
                    className="route-studio__primary-action planner-action"
                    onClick={handlePlan}
                    disabled={!canSubmit}
                    aria-disabled={isPending || undefined}
                    aria-busy={isPending}
                  >
                    {isPending ? "Composing routes…" : "Compose new routes"}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>

                  {errorMessage ? (
                    <p className="route-studio__error" role="alert">{errorMessage}</p>
                  ) : null}

                </div>

                <button
                  ref={preferencesToggle}
                  className="route-studio__preferences"
                  type="button"
                  aria-expanded={preferencesOpen}
                  aria-controls="trip-preferences"
                  onClick={() => setPreferencesOpen(!preferencesOpen)}
                >
                  Trip preferences
                </button>
                {invalidLength ? (
                  <p id="planner-trip-length-error" className="route-studio__error" role="alert">
                    Enter a whole number from 4 to 30 for trip length, or clear it to use the brief.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </aside>

        <section
          id="trip-preferences"
          className="trip-settings"
          hidden={!preferencesOpen || !isMissionPanelOpen}
          aria-label="Edit trip preferences"
        >
          <PlannerForm
            defaults={defaults}
            preferences={preferences}
            invalidLength={invalidLength}
            disabled={isPending}
            onChange={(update) => setPreferences((current) => ({ ...current, ...update }))}
            onReset={() => setPreferences({})}
            onDone={() => {
              setPreferencesOpen(false);
              preferencesToggle.current?.focus();
            }}
          />
        </section>

        <div className="route-studio__comparison">
          <section hidden={!routes.length} className="route-studio__dock" aria-labelledby="route-options-heading">
            <h2 id="route-options-heading">Ranked route options <span aria-hidden="true">{routes.length}</span></h2>
            {routes.map((route, index) => (
              <button
                key={route.id}
                type="button"
                className={
                  route.id === activeRoute?.id
                    ? "route-studio__route route-studio__route--active"
                    : "route-studio__route"
                }
                onClick={() => setActiveRouteId(route.id)}
                aria-pressed={route.id === activeRoute?.id}
              >
                <span className="route-studio__route-index">{index + 1}</span>
                <span className="route-studio__route-label">
                  <strong>{route.stops.filter((stop) => stop.kind === "destination").map((stop) => stop.name).join(" + ") || route.title}</strong>
                  <small className="route-studio__route-path">{formatRouteTagline(route.tagline)}</small>
                </span>
                {compareFit ? <small className="route-studio__route-fit">{Math.round(route.confidence * 100)}% fit</small> : null}
              </button>
            ))}
          </section>

          <div className="route-studio__globe">
            <RouteGlobe
              routes={routes}
              activeRouteId={activeRouteId}
              isComposing={isPending && !activeRoute}
              onSelectRoute={setActiveRouteId}
              fallback={
                <>
                  <ResilientImage
                    src={activeRoute ? "/editorial/route-ribbon-hero.png" : "/editorial/expedition-madeira.webp"}
                    alt=""
                    fill
                    priority
                    sizes="(max-width: 1180px) 100vw, 55vw"
                    className="route-journey__art"
                  />
                  <div className="route-journey">
                    {isPending && !activeRoute ? (
                      <div className="route-composition-loading" aria-hidden="true">
                        <RouteLoadingMark />
                        <strong>Plotting route options</strong>
                      </div>
                    ) : activeRoute ? (
                      <>
                        <h2>Your journey</h2>
                        <ol className="route-journey__stops" aria-label="Journey in travel order">
                          {activeRoute.stops.map((stop, index) => (
                            <li key={`${stop.kind}-${stop.id}-${index}`}>
                              <span className="route-journey__code">{stop.code}</span>
                              <div><strong>{stop.name}</strong><span>{stop.kind === "origin" ? "Start" : stop.kind === "return" ? "Return" : stop.country}</span></div>
                            </li>
                          ))}
                        </ol>
                        <p>Suggested route · transport and availability need confirmation.</p>
                      </>
                    ) : (
                      <div className="route-journey__empty">
                        <h2>A good trip starts with an idea.</h2>
                        <p>Describe yours to see a suggested journey here.</p>
                      </div>
                    )}
                  </div>
                </>
              }
            />
          </div>
          {!activeRoute && (
            <section className="example-trips" aria-label="Example trips">
              <h2>Try a sample brief</h2>
              <div>
                {landscapes.map((trip) => (
                  <button
                    key={trip.id}
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setPrompt(trip.brief);
                      setControlsOverride(true);
                      requestAnimationFrame(() => briefInput.current?.focus());
                    }}
                  >
                    <ResilientImage src={`/editorial/expedition-${trip.id}.webp`} alt="" fill sizes="(max-width: 760px) 90vw, 20vw" />
                    <span>{trip.days} days from</span>
                    <strong>{trip.name}</strong>
                    <ArrowUpRight size={18} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="route-studio__inspector" hidden={!activeRoute}>
          {activeRoute ? (
            <>
              <div className="route-studio__inspector-media">
                <ResilientImage
                  alt={promotedMedia.alt}
                  className="route-studio__inspector-image"
                  src={promotedMedia.src}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 400px"
                />
                <div className="route-studio__inspector-overlay" />
                {promotedStop && <span className="promoted-label">Promoted</span>}
                <div className="route-studio__inspector-copy">
                  <strong>{promotedStop?.name}</strong>
                  <span>{promotedMedia.punchline}</span>
                </div>
              </div>
              <MediaCredit asset={promotedMedia} compact />

              {inspectorWishTags.length ? <div className="route-studio__inspector-section route-studio__route-overview">
                <div className="route-studio__tags">
                  {inspectorWishTags.map((tag) => (
                    <span key={tag}>
                      {tag}
                    </span>
                  ))}
                  {inspectorWishOverflow > 0 ? (
                    <span>+{inspectorWishOverflow}</span>
                  ) : null}
                </div>
              </div> : null}

              <details className="route-studio__inspector-details">
                <summary>
                  <span>Why this route</span>
                </summary>
                <div className="route-studio__inspector-details-body">
                  <div className="route-studio__reasons">
                    {activeRoute.reasons.map((reason) => (
                      <p key={reason}>{reason}</p>
                    ))}
                  </div>
                  <AIInterpretationDetails run={generation?.agentRun} />
                </div>
              </details>

              <details className="route-studio__inspector-details">
                <summary>
                  <span>Stops &amp; sources</span>
                  <small>{destinationStops.length} {destinationStops.length === 1 ? "stop" : "stops"}</small>
                </summary>
                <div className="route-studio__inspector-details-body">
                  <div className="route-studio__stops">
                    {destinationStops.map((stop) => (
                      <article key={stop.id}>
                        <ResilientImage
                          alt={getRouteStopMedia(stop).alt}
                          className="route-studio__stop-image"
                          src={getRouteStopMedia(stop).src}
                          width={52}
                          height={52}
                          unoptimized
                        />
                        <strong>
                          {stop.name} ({stop.code})
                        </strong>
                        <span>{stop.scene}</span>
                        <MediaCredit asset={getRouteStopMedia(stop)} compact />
                      </article>
                    ))}
                  </div>
                </div>
              </details>

              <section className="route-studio__inspector-section route-studio__cost-breakdown">
                <div className="route-studio__cost-header">
                  <h2>Prices &amp; flights</h2>
                  {hasProviderObservedPrice(activeRoute) ? <strong>{routePriceLabel(activeRoute)}</strong> : null}
                </div>
                <p className="route-studio__cost-status">
                  {hasProviderObservedPrice(activeRoute)
                    ? "Provider-observed snapshot · confirm current availability"
                    : "No live fare or stay inventory was queried"}
                </p>
                {flightSearchUrl ? (
                  <a className="route-studio__flight-link" href={flightSearchUrl} target="_blank" rel="noopener noreferrer">
                    Search this route on Google Flights <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                ) : null}
                <details className="route-studio__cost-details">
                  <summary>
                    {hasProviderObservedPrice(activeRoute)
                      ? "View observed cost breakdown"
                      : "View data status"}
                  </summary>
                  <div className="route-studio__cost-details-body">
                    {persistenceStatus && !persistenceStatus.durable ? (
                      <p className="route-studio__notice">
                        Demo persistence: this route set is kept only for the current app instance and is not durable.
                      </p>
                    ) : null}
                    <p className="route-studio__cost-note">{activeRoute.dataFreshness}</p>
                    {hasProviderObservedPrice(activeRoute) ? (
                      <div className="route-studio__cost-rows">
                        {activeRoute.costBreakdown.transport.map((leg) => (
                          <div key={`${leg.fromCode}-${leg.toCode}`}>
                            <span>{leg.fromCode} → {leg.toCode}</span>
                            <strong>${leg.amount}</strong>
                          </div>
                        ))}
                        {activeRoute.costBreakdown.stays.map((stay) => (
                          <div key={stay.stopId}>
                            <span>{stay.nights} nights · {stay.stopId}</span>
                            <strong>${stay.amount}</strong>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <p className="route-studio__cost-note">
                      Price status · {Array.from(new Set(activeRoute.costBreakdown.transport.map((leg) => leg.status))).join(", ")}.
                      {activeRoute.costBreakdown.transport.some((leg) => leg.observedAt)
                        ? ` Observed ${activeRoute.costBreakdown.transport.find((leg) => leg.observedAt)?.observedAt}.`
                        : " No provider observation; live inventory was not queried."}
                    </p>
                    <ul className="route-studio__cost-assumptions">
                      {activeRoute.costBreakdown.assumptions.map((assumption) => (
                        <li key={assumption}>{assumption}</li>
                      ))}
                    </ul>
                    <div className="route-studio__estimate-note">
                      <p>
                        Wild Route shows planning estimates and app-side route confidence. External
                        providers own final price and availability.
                      </p>
                      {generation?.agentRun?.status === "fallback" ? (
                        <p role="status">
                          {generation.agentRun.mode === "model"
                            ? "Model composition was unavailable, so Wild Route used its deterministic route planner."
                            : "Route composition encountered an issue, so Wild Route used its deterministic fallback."}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </details>
              </section>

              <RouteActions
                key={activeRoute.id}
                routeId={activeRoute.id}
                route={activeRoute}
                tripIntent={generation?.tripIntent}
              />
            </>
          ) : (
            <div className="route-studio__inspector-empty">
              <p className="route-studio__kicker">Route detail</p>
              <strong>Select a route</strong>
              <span>Route legs, travel wishes, and decision tools appear here.</span>
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}
