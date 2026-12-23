// The farm's books: what a purchase looks like, where it can go, and what it does to profit.
export type Purchase = { id: string; date: string; vendor: string; item: string; amount: number; merchantType: string; card: string };

// Expense lines follow the IRS farm schedule (Schedule F, Part II). "Equipment" and "Personal" are not expenses.
export const CATEGORIES = {
  "Feed": "line 16",
  "Seeds and plants": "line 26",
  "Fertilizer and lime": "line 17",
  "Chemicals": "line 11",
  "Vet, breeding and medicine": "line 31",
  "Fuel and oil": "line 19",
  "Repairs and maintenance": "line 25",
  "Supplies": "line 28",
  "Utilities": "line 30",
  "Car and truck": "line 10",
  "Rent or lease, equipment": "line 24a",
  "Freight and trucking": "line 18",
  "Storage": "line 27",
  "Other farm expense": "line 32",
  "Equipment (depreciate)": "line 14, over several years",
  "Personal (not the farm)": "not deductible",
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_NAMES = Object.keys(CATEGORIES) as Category[];

export const ENTERPRISES = ["Cattle", "Hay", "Wheat", "Whole farm"] as const;
export type Enterprise = (typeof ENTERPRISES)[number];

export type Place = { category: Category | null; enterprise: Enterprise | null };
export type Books = Record<string, Place>;

export const UNSORTED: Place = { category: null, enterprise: null };

// Made-up sales for the year, so profit has something to move against.
export const INCOME: Record<Exclude<Enterprise, "Whole farm">, number> = { Cattle: 536_000, Hay: 148_500, Wheat: 231_000 };

export const isExpense = (c: Category | null) => c !== "Personal (not the farm)" && c !== "Equipment (depreciate)";

const cents = (n: number) => Math.round(n * 100);

export type Profit = { total: number; byEnterprise: Record<Enterprise, { income: number; spent: number }>; untagged: number; equipment: number; personal: number };

/** Works in whole cents, so the parts always add up to the total. */
export function profit(purchases: Purchase[], books: Books): Profit {
  const spent: Record<Enterprise, number> = { Cattle: 0, Hay: 0, Wheat: 0, "Whole farm": 0 };
  let untagged = 0, equipment = 0, personal = 0;
  for (const p of purchases) {
    const place = books[p.id] ?? UNSORTED, c = cents(p.amount);
    if (place.category === "Personal (not the farm)") personal += c;
    else if (place.category === "Equipment (depreciate)") equipment += c;
    else if (place.enterprise) spent[place.enterprise] += c;
    else untagged += c;
  }
  const income = Object.values(INCOME).reduce((a, b) => a + cents(b), 0);
  const expenses = Object.values(spent).reduce((a, b) => a + b, 0) + untagged;
  return {
    total: (income - expenses) / 100, untagged: untagged / 100, equipment: equipment / 100, personal: personal / 100,
    byEnterprise: Object.fromEntries(ENTERPRISES.map((e) => [e, { income: e === "Whole farm" ? 0 : INCOME[e], spent: spent[e] / 100 }])) as Profit["byEnterprise"],
  };
}
