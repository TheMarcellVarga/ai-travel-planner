"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight,
  Bike, Dices, MapPin, Mountain, Waves
} from "lucide-react";

import { MediaCredit } from "@/components/media-credit";
import { ResilientImage } from "@/components/resilient-image";
import { landscapes, tripStarters } from "@/lib/data/trip-starters";
import { getDestinationMedia } from "@/lib/media";

function formatCoordinates({ lat, lng }: typeof landscapes[number]["coordinates"]) {
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? "S" : "N"}  ${Math.abs(lng).toFixed(4)}° ${lng < 0 ? "W" : "E"}`;
}

export function ExpeditionCover() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const place = landscapes[index];

  function move(direction: number) {
    setIndex((current) => (current + direction + landscapes.length) % landscapes.length);
  }

  return (
    <section className="cover" aria-label="Featured landscapes" aria-roledescription="carousel">
      <div className="cover__scenery" aria-hidden="true">
        {landscapes.map(({ id }, position) => (
          <ResilientImage
            key={id}
            className={index === position ? "is-current" : undefined}
            src={`/editorial/expedition-${id}.webp`}
            alt=""
            fill
            priority={position === 0}
            unoptimized
          />
        ))}
      </div>
      <div className="expedition-width cover__layout">
        <div className="cover__intro">
          <h1>Find your <span>wild route.</span></h1>
          <p>Tell us how you like to travel. Compare routes, explore stops, and save your next adventure.</p>
          <div className="cover__actions">
            <Link href="/planner" className="cover__plan">
              Plan a route <ArrowRight size={21} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => router.push(tripStarters[Math.floor(Math.random() * tripStarters.length)].href)}
            >
              <Dices size={20} aria-hidden="true" /> Surprise me
            </button>
          </div>
        </div>
        <div className="cover__bar">
          <div className="cover__controls">
            <button type="button" onClick={() => move(-1)} aria-label="Previous landscape"><ArrowLeft size={20} /></button>
            <button type="button" onClick={() => move(1)} aria-label="Next landscape"><ArrowRight size={20} /></button>
            <span className="cover__count" aria-hidden="true">
              0{index + 1}
              <span className="cover__track"><span style={{ transform: `translateX(${index * 100}%)` }} /></span>
              <span>0{landscapes.length}</span>
            </span>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <Link className="cover__location" href={place.href} aria-label={`Start a trip from ${place.name}, ${place.country}`}>
              <MapPin size={22} aria-hidden="true" />
              <span>{place.name}, {place.country}<small>{formatCoordinates(place.coordinates)}</small></span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

const activityIcons = { Surf: Waves, Hiking: Mountain, "Mountain biking": Bike };

export function TripStarters() {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="starters expedition-width" aria-labelledby="starters-title">
      <div className="starters__title">
        <h2 id="starters-title">Trip inspiration</h2>
        <button type="button" aria-expanded={expanded} aria-controls="trip-ideas" onClick={() => setExpanded(!expanded)}>
          {expanded ? <>Show less <ArrowUp size={18} /></> : <>View all <ArrowDown size={18} /></>}
        </button>
      </div>
      <div className="starters__grid" id="trip-ideas">
        {tripStarters.slice(0, expanded ? tripStarters.length : 3).map((trip) => {
          const media = getDestinationMedia(trip.id);
          const Activity = activityIcons[trip.activity];
          return (
            <article className="demo-destination" key={trip.id}>
              <Link className="starter" href={trip.href} aria-label={`Plan ${trip.days} days from ${trip.name} for ${trip.activity.toLowerCase()}`}>
                <div className="demo-destination__media">
                  <ResilientImage alt={media.alt} src={media.src} fill sizes="(max-width: 760px) 100vw, 33vw" />
                </div>
                <span className="starter__activity"><Activity size={16} aria-hidden="true" />{trip.activity}</span>
                <div className="starter__caption">
                  <h3>{trip.name}</h3>
                  <span>{trip.country} &nbsp;·&nbsp; {trip.days} days</span>
                </div>
                <ArrowUpRight className="starter__arrow" size={22} aria-hidden="true" />
              </Link>
              <MediaCredit asset={media} compact />
            </article>
          );
        })}
      </div>
      <p className="starters__note">Pick a starting point to edit a sample trip. This demo ranks routes using a curated destination catalog.</p>
    </section>
  );
}
