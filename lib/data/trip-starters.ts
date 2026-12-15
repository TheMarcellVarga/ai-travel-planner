import { destinations } from "./destinations";

const ideas = [
  ["bali", 10, "Surf", "surf breaks and a few days of hiking"],
  ["queenstown", 12, "Hiking", "alpine trails and mountain biking across two stops"],
  ["chiang-mai", 8, "Mountain biking", "mountain biking and forest trails"],
  ["madeira", 7, "Hiking", "hiking and a day on the coast"],
  ["cape-town", 14, "Surf", "surf breaks and a mountain hike"],
  ["tbilisi", 9, "Hiking", "mountain trails and small towns"],
  ["da-nang", 6, "Surf", "beaches and time to surf"],
  ["medellin", 11, "Mountain biking", "mountain biking and a few easy hikes"],
  ["tulum", 8, "Surf", "sunrise surf sessions and wildlife watching"]
] as const;

export const tripStarters = ideas.map(([id, days, activity, interests]) => {
  const destination = destinations.find((place) => place.id === id)!;
  return {
    id,
    name: destination.name,
    country: destination.country,
    coordinates: destination.coordinates,
    activity,
    days,
    brief: `Plan a ${days}-day trip from ${destination.name} with ${interests}.`,
    href: `/planner?start=${id}` as const
  };
});

export const landscapes = ["madeira", "bali", "queenstown"].map(
  (id) => tripStarters.find((trip) => trip.id === id)!
);
