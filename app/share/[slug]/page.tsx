import { notFound } from "next/navigation";

import { MediaCredit } from "@/components/media-credit";
import { RouteActions } from "@/components/planner/route-actions";
import { ResilientImage } from "@/components/resilient-image";
import { getRouteStopMedia } from "@/lib/media";
import {
  formatRouteTagline,
  hasProviderObservedPrice,
  routePriceLabel
} from "@/lib/planner/display";
import { resolveDemoShare } from "@/lib/store/demo-preview";
import { getPublicSharedRoute } from "@/lib/store/demo-store";
import { getPublicSharedRouteFromDatabase } from "@/lib/store/persistent-store";

type SharePageProps = {
  params: Promise<{ slug: string }>;
};

export default async function SharePage({ params }: SharePageProps) {
  const { slug } = await params;
  const persistedSharedRoute =
    (await getPublicSharedRouteFromDatabase(slug)) ?? getPublicSharedRoute(slug);
  const demoShare = persistedSharedRoute ? null : await resolveDemoShare(slug);
  const sharedRoute = persistedSharedRoute ?? demoShare?.publicRoute;

  if (!sharedRoute) {
    notFound();
  }

  const { route, publishedAt } = sharedRoute;
  const shareMedia = getRouteStopMedia(route.stops.find((stop) => stop.id === route.promotedStopId));
  const hasObservedPrice = hasProviderObservedPrice(route);
  const { transport, stays, assumptions } = route.costBreakdown;

  return (
    <main className="itinerary">
      <header className="itinerary__cover">
        <ResilientImage alt={shareMedia.alt} fill priority sizes="100vw" src={shareMedia.src} />
        <div className="expedition-width">
          <p>Shared route · {new Date(publishedAt).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" })}</p>
          <h1>{route.title}</h1>
          <strong>{formatRouteTagline(route.tagline)}</strong>
          <MediaCredit asset={shareMedia} compact />
        </div>
      </header>

      <div className="itinerary__body expedition-width">
        <section aria-labelledby="journey-title">
          <h2 id="journey-title">Your journey</h2>
          <ol className="itinerary__stops">
            {route.stops.map((stop) => {
              const media = stop.kind === "destination" ? getRouteStopMedia(stop) : null;
              return (
                <li key={stop.id} className="itinerary__stop">
                  <div>
                    <small>{stop.kind}{stop.id === route.promotedStopId ? " · Promoted" : ""}</small>
                    <h3>{stop.name} <span>{stop.code}</span></h3>
                    {stop.country !== stop.name && <p>{stop.country}</p>}
                    {stop.scene && <p>{stop.scene}</p>}
                  </div>
                  {media && (
                    <div>
                      <ResilientImage alt={media.alt} src={media.src} width={150} height={108} />
                      <MediaCredit asset={media} compact />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
        <aside className="itinerary__notes">
          <h2>Route details</h2>
          <div className="itinerary__tags">
            <strong>{Math.round(route.confidence * 100)}% app confidence</strong>
            {route.wishTags.map((tag) => <span key={tag}>{tag}</span>)}
          </div>
          <p>{route.disclaimer}</p>
          <p>{route.dataFreshness}</p>
          <h3>{hasObservedPrice ? routePriceLabel(route) : "Check prices with providers"}</h3>
          <p>Confirm availability and final prices with external providers.</p>
          <details className="itinerary__pricing">
            <summary>Prices and assumptions</summary>
            {hasObservedPrice && transport.map((leg) => (
              <p key={leg.fromCode + leg.toCode}>{leg.fromCode} → {leg.toCode} · ${leg.amount}</p>
            ))}
            {hasObservedPrice && stays.map((stay) => (
              <p key={stay.stopId}>{stay.nights} nights · {stay.stopId} · ${stay.amount}</p>
            ))}
            <p>{hasObservedPrice
              ? `Observed ${transport.find((leg) => leg.observedAt)?.observedAt}.`
              : "A complete provider-observed fare and stay quote is unavailable."}</p>
            <ul>{assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>
          </details>
          <RouteActions routeId={route.id} route={demoShare?.route} publicView />
        </aside>
      </div>
    </main>
  );
}
