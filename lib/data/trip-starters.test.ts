import { expect, it } from "vitest";
import { interpretTripIntent } from "@/lib/planner/intent";
import { tripStarters } from "./trip-starters";

it.each(tripStarters)("opens the advertised trip from $name", (trip) => {
  const intent = interpretTripIntent({ prompt: trip.brief });
  expect(intent.origin.label).toBe(trip.name);
  expect(intent.tripLengthDays).toBe(trip.days);
  expect(intent.wishTags).toContain(trip.activity === "Mountain biking" ? "mtb" : trip.activity.toLowerCase());
  expect(intent.exclusions).toEqual([]);
});
