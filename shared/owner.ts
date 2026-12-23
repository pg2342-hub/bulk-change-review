// The made-up owner: their notes to Claude, and how they sorted January by hand.
import type { Category, Enterprise, Place, Purchase } from "./books";

export const OWNER_MONTH = "2018-01";
export const isOwnerSorted = (p: Purchase) => p.date.startsWith(OWNER_MONTH);

export const REQUEST = "Sort everything I bought after January into tax categories, and tag each purchase to cattle, hay, wheat or the whole farm. Follow the way I did January.";

export const NOTES = [
  "We run cows and calves, cut hay, and grow winter wheat near Stillwater, Oklahoma.",
  "The herd card is for the cattle.",
  "The field card is for hay from April through August and for wheat the rest of the year.",
  "The shop card is for the whole farm, unless the item clearly belongs to one part of it.",
  "The house card is mostly family spending, but we sometimes grab farm things with it.",
  "One item that costs more than $2,500 and lasts for years is equipment, not an expense. A big load of feed, seed, medicine or fuel is still an expense.",
];

export function cardEnterprise(p: Pick<Purchase, "card" | "date">): Enterprise | null {
  if (p.card === "Herd card") return "Cattle";
  if (p.card === "Shop card") return "Whole farm";
  if (p.card === "Field card") { const m = Number(p.date.slice(5, 7)); return m >= 4 && m <= 8 ? "Hay" : "Wheat"; }
  return null;
}

const JANUARY: [RegExp, Category][] = [
  [/Hideaway|Mexico Joe|McAlister|Hobby Lobby/, "Personal (not the farm)"],
  [/Veterinary|Valley Vet|Genetics|Genex/, "Vet, breeding and medicine"],
  [/Feed|Country Store|Cimarron Valley|Farmers Co-op Association/, "Feed"],
  [/Apache|Tillman|Winfield/, "Fertilizer and lime"],
  [/Seed$/, "Seeds and plants"],
  [/Oil$|Phillips|Shell|Propane/, "Fuel and oil"],
  [/Electric$|Natural Gas|Telephone/, "Utilities"],
  [/Tire|NAPA|Auto|P&K|Implement|Equipment|Machinery|Building Center|Lumber|Irrigation/, "Repairs and maintenance"],
  [/Rentals/, "Rent or lease, equipment"],
  [/Mobile Mini/, "Storage"],
  [/FedEx/, "Freight and trucking"],
  [/Labs|Cattlemen/, "Other farm expense"],
];

/** How the owner sorted one January purchase. */
export function ownerSort(p: Purchase): Place {
  const category = JANUARY.find(([re]) => re.test(p.vendor))?.[1] ?? "Supplies";
  if (p.card === "House card" && /Atwoods|Tractor Supply|Phillips|Shell|Burk/.test(p.vendor)) return { category: "Personal (not the farm)", enterprise: "Whole farm" };
  return { category, enterprise: cardEnterprise(p) ?? "Whole farm" };
}
