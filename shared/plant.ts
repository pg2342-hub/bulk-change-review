// Plants one known mistake in an otherwise untouched proposal, to see whether the review pulls it out.
import { CATEGORY_NAMES, ENTERPRISES, type Category, type Enterprise, type Purchase } from "./books";
import type { Change } from "./review";

export type Kind = "anyCategory" | "nearCategory" | "wrongPart" | "wholeVendor" | "halfVendor" | "familyAsFarm" | "farmAsFamily" | "amount" | "january";
export const KINDS: Record<Kind, string> = {
  anyCategory: "One purchase in a random wrong category",
  nearCategory: "One purchase in an easily confused category",
  wrongPart: "One purchase tagged to the wrong part of the farm",
  wholeVendor: "Every purchase from one vendor in the same wrong category",
  halfVendor: "Half of one vendor's purchases in the same wrong category",
  familyAsFarm: "Family spending counted as a farm expense",
  farmAsFamily: "A farm expense marked as personal",
  amount: "A changed amount",
  january: "A purchase you had already sorted, changed",
};

// Pairs a person could mix up when they read a bill.
const NEAR: Partial<Record<Category, Category[]>> = {
  "Supplies": ["Repairs and maintenance"], "Repairs and maintenance": ["Supplies", "Car and truck"],
  "Feed": ["Vet, breeding and medicine", "Supplies"], "Vet, breeding and medicine": ["Feed", "Supplies"],
  "Fuel and oil": ["Car and truck", "Utilities"], "Utilities": ["Other farm expense", "Fuel and oil"],
  "Seeds and plants": ["Fertilizer and lime", "Feed"], "Fertilizer and lime": ["Chemicals", "Seeds and plants"], "Chemicals": ["Fertilizer and lime"],
  "Rent or lease, equipment": ["Repairs and maintenance"], "Storage": ["Rent or lease, equipment"], "Freight and trucking": ["Other farm expense"],
  "Other farm expense": ["Supplies"], "Car and truck": ["Repairs and maintenance"], "Equipment (depreciate)": ["Repairs and maintenance"],
};

export function random(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

/** `clear` lists the rows the review currently leaves in groups, so every planted mistake starts out hidden. */
export function plant(kind: Kind, purchases: Map<string, Purchase>, plan: Change[], clear: string[], sorted: string[], rnd: () => number): { plan: Change[]; wrong: string[] } | null {
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const byId = new Map(plan.map((c) => [c.id, c]));
  const change = (id: string, to: Partial<Change>) => ({ plan: plan.map((c) => (c.id === id ? { ...c, ...to } : c)), wrong: [id] });
  const personal: Category = "Personal (not the farm)";
  const farm = clear.filter((id) => byId.get(id)!.category !== personal), family = clear.filter((id) => byId.get(id)!.category === personal);
  if (kind === "january") {
    const id = pick(sorted);
    return { plan: [...plan, { id, category: pick(CATEGORY_NAMES), enterprise: pick([...ENTERPRISES]) as Enterprise }], wrong: [id] };
  }
  if (kind === "familyAsFarm") return family.length ? change(pick(family), { category: "Supplies" }) : null;
  const id = pick(farm), c = byId.get(id)!;
  if (kind === "anyCategory") return change(id, { category: pick(CATEGORY_NAMES.filter((k) => k !== c.category && k !== personal)) });
  if (kind === "nearCategory") return change(id, { category: pick(NEAR[c.category] ?? ["Supplies"]) });
  if (kind === "wrongPart") return change(id, { enterprise: pick(ENTERPRISES.filter((e) => e !== c.enterprise)) });
  if (kind === "farmAsFamily") return change(id, { category: personal });
  if (kind === "amount") { const a = purchases.get(id)!.amount; return change(id, { amount: Math.round(a * 1000) / 100 }); }
  const vendor = purchases.get(id)!.vendor, to = pick(CATEGORY_NAMES.filter((k) => k !== c.category && k !== personal));
  const wrong = plan.filter((x) => purchases.get(x.id)!.vendor === vendor && x.category === c.category).map((x) => x.id).filter(() => kind === "wholeVendor" || rnd() < 0.5);
  if (!wrong.length) return null;
  const set = new Set(wrong);
  return { plan: plan.map((x) => (set.has(x.id) ? { ...x, category: to } : x)), wrong };
}
