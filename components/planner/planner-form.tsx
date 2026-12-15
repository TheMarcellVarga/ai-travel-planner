"use client";

import { Check, RotateCcw } from "lucide-react";

import { wishTags } from "@/lib/site";
import type { BudgetMode, RouteType, TripIntent, WishTag } from "@/lib/types";

export type PlannerPreferences = {
  origin?: string;
  routeType?: RouteType;
  tripLength?: string;
  maxStops?: number;
  departureDate?: string;
  wishTags?: WishTag[];
  budgetMode?: BudgetMode;
};

type PlannerFormProps = {
  defaults: TripIntent;
  preferences: PlannerPreferences;
  invalidLength: boolean;
  disabled: boolean;
  onChange: (values: PlannerPreferences) => void;
  onReset: () => void;
  onDone: () => void;
};

const maxStopOptions = [
  { value: 0, label: "Direct", hint: "0 hops" },
  { value: 1, label: "1 stop", hint: "1 hop" },
  { value: 2, label: "2 stops", hint: "2 hops" },
] as const;

const routeTypeOptions = [
  { value: "round_trip", label: "Round trip", hint: "return to origin" },
  { value: "one_way", label: "One-way", hint: "finish elsewhere" }
] as const satisfies ReadonlyArray<{ value: RouteType; label: string; hint: string }>;

const budgetModeOptions = [
  { value: "value", label: "Value", hint: "lean spend" },
  { value: "balanced", label: "Balanced", hint: "mixed play" },
  { value: "comfort", label: "Comfort", hint: "soft landings" },
] satisfies ReadonlyArray<{
  value: BudgetMode;
  label: string;
  hint: string;
}>;

function formatWishLabel(tag: WishTag) {
  return tag === "mtb" ? "MTB" : tag.charAt(0).toUpperCase() + tag.slice(1);
}

export function PlannerForm({ defaults, preferences, invalidLength, disabled, onChange, onReset, onDone }: PlannerFormProps) {
  const routeType = preferences.routeType ?? defaults.routeType;
  const maxStops = preferences.maxStops ?? defaults.maxStops;
  const budgetMode = preferences.budgetMode ?? defaults.budgetMode;
  const selectedTags = preferences.wishTags ?? [];
  const hasOverrides = Boolean(
    preferences.origin?.trim() || preferences.tripLength || preferences.departureDate ||
    preferences.routeType || preferences.budgetMode || preferences.maxStops !== undefined || selectedTags.length
  );

  function toggleTag(tag: WishTag) {
    onChange({ wishTags: selectedTags.includes(tag) ? selectedTags.filter((value) => value !== tag) : [...selectedTags, tag] });
  }

  return (
    <fieldset className="route-studio-form route-studio-form__fieldset" disabled={disabled} aria-label="Trip preferences">
      <p className="route-studio__notice">Use these controls to override the brief or add interests.</p>
      <div className="route-studio-form__grid">
        <label className="route-studio-form__field route-studio-form__field--wide" htmlFor="planner-origin">
          <span>Origin</span>
          <input
            id="planner-origin"
            value={preferences.origin ?? ""}
            placeholder={defaults.origin.label}
            maxLength={80}
            onChange={(event) => onChange({ origin: event.target.value })}
          />
        </label>

        <label className="route-studio-form__field" htmlFor="planner-trip-length">
          <span>Trip length</span>
          <div className="route-studio-form__number">
            <input
              id="planner-trip-length"
              min={4}
              max={30}
              type="number"
              value={preferences.tripLength ?? ""}
              placeholder={String(defaults.tripLengthDays)}
              aria-invalid={invalidLength || undefined}
              aria-describedby={invalidLength ? "planner-trip-length-error" : undefined}
              onChange={(event) => onChange({ tripLength: event.target.value })}
            />
            <small>days</small>
          </div>
        </label>

        <label className="route-studio-form__field" htmlFor="planner-departure-date">
          <span>Departure date <small>(optional)</small></span>
          <input
            id="planner-departure-date"
            type="date"
            value={preferences.departureDate ?? ""}
            onChange={(event) => onChange({ departureDate: event.target.value })}
          />
        </label>

        <fieldset className="route-studio-form__field route-studio-form__fieldset">
          <legend>Route shape</legend>
          <div className="route-studio-form__segments route-studio-form__segments--shape">
            {routeTypeOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={routeType === option.value}
                className={
                  routeType === option.value
                    ? "route-studio-form__segment route-studio-form__segment--active"
                    : "route-studio-form__segment"
                }
                onClick={() => onChange({ routeType: option.value })}
              >
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="route-studio-form__field route-studio-form__fieldset">
          <legend>Max stops</legend>
          <div className="route-studio-form__segments route-studio-form__segments--stops">
            {maxStopOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={maxStops === option.value}
                className={
                  maxStops === option.value
                    ? "route-studio-form__segment route-studio-form__segment--active"
                    : "route-studio-form__segment"
                }
                onClick={() => onChange({ maxStops: option.value })}
              >
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="route-studio-form__field route-studio-form__field--wide route-studio-form__fieldset">
          <legend>Budget</legend>
          <div className="route-studio-form__segments route-studio-form__segments--budget">
            {budgetModeOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={budgetMode === option.value}
                className={
                  budgetMode === option.value
                    ? "route-studio-form__segment route-studio-form__segment--active"
                    : "route-studio-form__segment"
                }
                onClick={() => onChange({ budgetMode: option.value })}
              >
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset className="route-studio-form__field route-studio-form__fieldset">
        <legend>Trip wishes</legend>
        <div className="route-studio-form__wishes">
          {wishTags.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={selectedTags.includes(tag)}
              className={
                selectedTags.includes(tag)
                  ? "route-studio-form__wish route-studio-form__wish--active"
                  : "route-studio-form__wish"
              }
              onClick={() => toggleTag(tag)}
            >
              {formatWishLabel(tag)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="trip-settings__actions">
        <button
          type="button"
          className="planner-action planner-preferences-reset"
          aria-disabled={!hasOverrides || undefined}
          onClick={() => { if (hasOverrides) onReset(); }}
        >
          <RotateCcw size={16} aria-hidden="true" />
          Reset to brief
        </button>
        <button type="button" className="planner-action trip-settings__done" onClick={onDone}>
          <Check size={17} aria-hidden="true" />
          Done
        </button>
      </div>
    </fieldset>
  );
}
