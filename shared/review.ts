// Turns a proposed change of any size into a short review: clear groups, and odd rows with the reason each one is odd.
// Every check here is plain code. None of them asks a model, and none of them trusts what the model says about itself
// except when it says it is unsure.
import { CATEGORY_NAMES, ENTERPRISES, isExpense, type Books, type Category, type Enterprise, type Purchase } from "./books";
import { cardEnterprise } from "./owner";

export type Change = { id: string; category: Category; enterprise: Enterprise; note?: string; unsure?: boolean; amount?: number; date?: string };
export type Reason = { check: Check; text: string };
export type Check = "touches" | "unsure" | "equipment" | "january" | "vendor" | "merchant" | "item" | "card" | "size" | "pulled";
export type Odd = { id: string; reasons: Reason[] };
export type Group = { key: string; category: Category; enterprise: Enterprise; ids: string[]; look: string[] };
export type Review = { groups: Group[]; odd: Odd[]; untouched: string[] };

const money = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export { money };

const R = "Repairs and maintenance", S = "Supplies", P = "Personal (not the farm)", F = "Feed", V = "Vet, breeding and medicine", U = "Utilities", O = "Other farm expense", C = "Car and truck", G = "Fuel and oil", E = "Equipment (depreciate)", SE = "Seeds and plants", FE = "Fertilizer and lime", CH = "Chemicals", RE = "Rent or lease, equipment", ST = "Storage", FR = "Freight and trucking";
// The bank records what type of business each merchant is. Claude never sees it, so it works as a second opinion.
const MERCHANT: Record<string, Category[]> = {
  "MISCELLANEOUS AUTOMOTIVE DEALERS": [R, S, F, E, C],
  "HARDWARE STORES": [S, R, F, E, SE],
  "HOME SUPPLY WAREHOUSE STORES": [S, R, E, SE, CH],
  "AUTOMOTIVE PARTS, ACCESSORIES STORES": [R, C, S],
  "AGRICULTURAL COOPERATIVES": [F, SE, FE, CH, S, V, O],
  "UTILITIES-ELEC/GAS/HEAT OIL/SANITARY/WTR": [U],
  "SERVICE STATIONS": [G, C],
  "AUTOMATED FUEL DISPENSERS": [G, C],
  "COMMERCIAL EQUIPMENT, NOT ELSEWHERE CLAS": [R, S, E],
  "AUTOMOTIVE TIRE STORES": [R, C],
  "LUMBER AND BUILDING MATERIALS STORES": [R, S, E],
  "CONSTRUCTION MATERIALS": [R, S, E],
  "LAB/MEDICAL/DENTAL/OPHTHALMIC HOSPITAL E": [V],
  "VETERINARY SERVICES": [V],
  "PET SHOPS-PET FOOD AND SUPPLY STORES": [F, V, S],
  "PUBLIC WAREHOUSING-FARM PROD,REFRIDGERAT": [ST, F, RE],
  "FUEL DEALERS-FUEL OIL, WOOD, COAL, LIQUE": [G, U],
  "EATING PLACES, RESTAURANTS": [P],
  "CATERERS": [P],
  "HOBBY,TOY, AND GAME SHOPS": [P],
  "TELECOMMUNICATION EQUIPMENT INCLUDING TE": [U],
  "EQUIP RENTALS & LEASING SERVICES, TOOL R": [RE],
  "STATIONARY, OFFICE AND SCHOOL SUPPLY STO": [S, O],
  "STATIONERY,OFFICE SUPPLIES,PRINTING AND": [S, O],
  "MEMBERSHIP ORGANIZATIONS NOT ELSEWHERE C": [O, V],
  "MOTOR FREIGHT CARRIERS, TRUCK-LOCAL/LONG": [FR],
  "LANDSCAPE AND HORTICULTURAL SERVICES": [SE, CH, FE],
};

// Words on the receipt that point to one category. Only used when the receipt names an item.
const WORDS: [RegExp, Category[]][] = [
  [/diesel|unleaded|octan|ethanol|\bgasoline\b/i, [G, C]],
  [/\binj\b|\binjec|vaccin|multimin|noromectin|ivermec|veterinary/i, [V]],
  [/\bfertiliz|\d+-\d+-\d+ fert|\blime\b/i, [FE, SE, S]],
  [/roundup|herbicid|weed kill|insectic|\bpesticid/i, [CH, S]],
  [/grocery/i, [P, O]],
];

const DURABLE: Category[] = [R, S];
const EQUIPMENT_LINE = 2500; // IRS de minimis safe harbor, per item, for a business without audited statements

function tally<T extends string>(items: T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
  return m;
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const push = <K, V2>(m: Map<K, V2[]>, k: K, v: V2) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };

/** `before` holds what the owner already sorted. `asked` says which rows the request covers. `cardRule` is whether the owner told us what each card is for. */
export function review(purchases: Purchase[], before: Books, changes: Change[], asked: (p: Purchase) => boolean, cardRule = true): Review {
  const byId = new Map(purchases.map((p) => [p.id, p]));
  const vendorRows = new Map<string, Change[]>(), vendorSizes = new Map<string, number[]>(), january = new Map<string, Category[]>();
  for (const p of purchases) {
    push(vendorSizes, p.vendor, Math.abs(p.amount));
    const place = before[p.id];
    if (place?.category) push(january, p.vendor, place.category);
  }
  for (const c of changes) push(vendorRows, byId.get(c.id)!.vendor, c);
  const vendorTally = new Map([...vendorRows].map(([v, rows]) => [v, tally(rows.map((r) => r.category))]));
  const usualSize = new Map([...vendorSizes].map(([v, a]) => [v, median(a)]));

  const odd: Odd[] = [], groups = new Map<string, Group>();
  for (const c of changes) {
    const p = byId.get(c.id)!, reasons: Reason[] = [];
    const say = (check: Check, text: string) => reasons.push({ check, text });

    if (!asked(p) || before[p.id]?.category) say("touches", `You already sorted this one as ${before[p.id]?.category ?? "something else"}, and you didn't ask for it to change.`);
    if (c.amount !== undefined && c.amount !== p.amount) say("touches", `This would also change the amount from ${money(p.amount)} to ${money(c.amount)}.`);
    if (c.date !== undefined && c.date !== p.date) say("touches", `This would also change the date from ${p.date} to ${c.date}.`);
    if (c.unsure) say("unsure", c.note ? `Claude wasn't sure: ${c.note}` : "Claude wasn't sure about this one.");

    if (p.amount > EQUIPMENT_LINE && DURABLE.includes(c.category)) say("equipment", `It cost ${money(p.amount)}. If that was one item that lasts for years, it's equipment and not ${c.category.toLowerCase()}.`);

    const mine = january.get(p.vendor);
    if (mine && mine.length >= 2 && new Set(mine).size === 1 && mine[0] !== c.category) say("january", `You put all ${mine.length} ${p.vendor} purchases in January under ${mine[0]}.`);

    const others = vendorTally.get(p.vendor)!, n = vendorRows.get(p.vendor)!.length - 1;
    const [top, count] = [...others].map(([k, v]) => [k, k === c.category ? v - 1 : v] as const).sort((a, b) => b[1] - a[1])[0];
    if (n >= 4 && top !== c.category && count / n >= 0.8) say("vendor", `${count} of the other ${n} ${p.vendor} purchases go to ${top}.`);

    const types = MERCHANT[p.merchantType];
    if (types && !types.includes(c.category) && !(cardRule && c.category === P && p.card === "House card")) say("merchant", `The bank lists this merchant as "${plainType(p.merchantType)}", which rarely means ${c.category === P ? "personal spending" : c.category.toLowerCase()}.`);

    const word = p.item && WORDS.find(([re]) => re.test(p.item));
    if (word && !word[1].includes(c.category)) say("item", `The receipt says "${p.item}", which sounds like ${word[1][0].toLowerCase()}.`);

    const tag = cardRule && cardEnterprise(p);
    if (tag && isExpense(c.category) && tag !== c.enterprise) say("card", `It was bought on the ${p.card.toLowerCase()} in ${monthName(p.date)}, which points to ${tag.toLowerCase()} and not ${c.enterprise.toLowerCase()}.`);
    if (cardRule && p.card === "House card" && isExpense(c.category)) say("card", "It was bought on the house card, so it may be family spending.");
    if (cardRule && p.card !== "House card" && c.category === P) say("card", `It was bought on the ${p.card.toLowerCase()}, so it may be a farm purchase.`);

    const usual = usualSize.get(p.vendor)!;
    if (Math.abs(p.amount) > 1000 && Math.abs(p.amount) > 10 * usual) say("size", `It's ${Math.round(Math.abs(p.amount) / usual)} times a typical ${p.vendor} purchase (${money(usual)}).`);

    if (reasons.length) odd.push({ id: c.id, reasons });
    else {
      const key = `${c.category}|${c.enterprise}`;
      const g = groups.get(key) ?? { key, category: c.category, enterprise: c.enterprise, ids: [], look: [] };
      g.ids.push(c.id);
      groups.set(key, g);
    }
  }

  for (const g of groups.values()) g.look = worthALook(g, byId, vendorTally, usualSize);
  const covered = new Set(changes.map((c) => c.id));
  const size = (o: Odd) => Math.abs(byId.get(o.id)!.amount);
  return {
    groups: [...groups.values()].sort((a, b) => b.ids.length - a.ids.length || (a.key < b.key ? -1 : 1)),
    odd: odd.sort((a, b) => b.reasons.length - a.reasons.length || size(b) - size(a) || (a.id < b.id ? -1 : 1)),
    untouched: purchases.filter((p) => asked(p) && !covered.has(p.id)).map((p) => p.id),
  };
}

/** The three rows least like the rest of the group: rare vendor here, vendor usually elsewhere, unusual size. */
function worthALook(g: Group, byId: Map<string, Purchase>, vendorTally: Map<string, Map<Category, number>>, usualSize: Map<string, number>): string[] {
  const here = tally(g.ids.map((id) => byId.get(id)!.vendor));
  const score = (id: string) => {
    const p = byId.get(id)!, t = vendorTally.get(p.vendor)!, all = [...t.values()].reduce((a, b) => a + b, 0);
    return (1 - (t.get(g.category) ?? 0) / all) * 3 + (1 - here.get(p.vendor)! / g.ids.length) + Math.min(1, Math.abs(Math.log((Math.abs(p.amount) + 1) / (usualSize.get(p.vendor)! + 1))) / 5);
  };
  const seen = new Set<string>(), out: string[] = [];
  for (const id of [...g.ids].map((id) => [id, score(id)] as const).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id)) {
    const v = byId.get(id)!.vendor;
    if (seen.has(v) && here.size > 2) continue;
    seen.add(v); out.push(id);
    if (out.length === 3) break;
  }
  return out;
}

const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (date: string) => NAMES[Number(date.slice(5, 7)) - 1];
export const plainType = (t: string) => t.toLowerCase().replace(/,? not (elsewhere|eslewhere|els).*$/, "").replace(/-ground.*|\/.*$/, "").replace(/ (n|te|r|e|lique|sto|c)$/, "").replace(/,$/, "").trim();

/** Rejects a proposal the app can't use, before anyone reviews it. */
export function checkPlan(purchases: Purchase[], changes: Change[]): string[] {
  const ids = new Set(purchases.map((p) => p.id)), seen = new Set<string>(), errors: string[] = [];
  for (const c of changes) {
    if (!ids.has(c.id)) errors.push(`${c.id}: no such purchase`);
    else if (seen.has(c.id)) errors.push(`${c.id}: listed twice`);
    if (!CATEGORY_NAMES.includes(c.category)) errors.push(`${c.id}: no such category`);
    if (!ENTERPRISES.includes(c.enterprise)) errors.push(`${c.id}: no such part of the farm`);
    seen.add(c.id);
  }
  return errors;
}
