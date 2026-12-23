// Builds data/purchases.json from Oklahoma's public purchase card files.
// Usage: npx tsx scripts/extract.ts <folder of monthly CSV files named 2018-01.txt ...>
// Keeps one state agency's purchases from farm-type merchants. Cardholder names are never read into the output.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Raw = Record<string, string>;
export type Purchase = { id: string; date: string; vendor: string; item: string; amount: number; merchantType: string; card: string };

const hash = (s: string) => parseInt(createHash("sha256").update(s).digest("hex").slice(0, 8), 16) / 2 ** 32;

function parseCsv(text: string): Raw[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  const head = rows.shift()!;
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// [match on merchant name, clean name, most rows to keep, chance of each made-up card: herd, field, shop, house]
type Cards = [number, number, number, number];
const HERD: Cards = [1, 0, 0, 0], FIELD: Cards = [0, 1, 0, 0], SHOP: Cards = [0.1, 0.1, 0.8, 0], MIX: Cards = [0.35, 0.3, 0.3, 0.05], HOUSE: Cards = [0, 0, 0.1, 0.9];
const VENDORS: [RegExp, string, number, Cards][] = [
  [/^ATWOOD/, "Atwoods", 330, MIX],
  [/^TRACTOR.SUPPLY/, "Tractor Supply", 250, MIX],
  [/^LOWES/, "Lowe's", 330, SHOP],
  [/^NAPA AUTO/, "NAPA Auto Parts", 160, SHOP],
  [/^OREILLY AUTO/, "O'Reilly Auto Parts", 90, SHOP],
  [/^AUTOZONE/, "AutoZone", 40, SHOP],
  [/^STILLWATER BUILDING/, "Stillwater Building Center", 90, SHOP],
  [/^HUGHES LUMBER/, "Hughes Lumber", 25, SHOP],
  [/^P AND K EQUIP/, "P&K Equipment", 170, [0, 0.8, 0.2, 0]],
  [/^PAYNE COUNTY IMPL/, "Payne County Implement", 40, FIELD],
  [/^STANDRIDGE EQUIP/, "Standridge Equipment", 25, FIELD],
  [/^WESTERN EQUIPMENT/, "Western Equipment", 25, FIELD],
  [/^LIVINGSTON MACH/, "Livingston Machinery", 25, FIELD],
  [/^STEWART MARTIN EQ/, "Stewart Martin Equipment", 12, FIELD],
  [/^BECK'?S FARM EQ/, "Beck's Farm Equipment", 14, FIELD],
  [/^BOB LOWE FARM/, "Bob Lowe Farm Machinery", 6, FIELD],
  [/^VICTOR WELDING/, "Victor Welding Supply", 60, SHOP],
  [/^CIMARRON VALLEY COOP/, "Cimarron Valley Co-op", 73, [0.6, 0.4, 0, 0]],
  [/^APACHE FARMERS COOP/, "Apache Farmers Co-op", 28, FIELD],
  [/^FARMER'?S COOP/, "Farmers Co-op Association", 15, [0.5, 0.5, 0, 0]],
  [/^TILLMAN PRODUCERS/, "Tillman Producers Co-op", 10, FIELD],
  [/^CHICKASHA COUNTRY ST/, "Chickasha Country Store", 20, HERD],
  [/^WINFIELD SOLUTIONS/, "Winfield Solutions", 40, FIELD],
  [/^SERVI-TECH/, "Servi-Tech Labs", 15, FIELD],
  [/^JOHNSTON SEED/, "Johnston Seed", 8, FIELD],
  [/^JONES SEED/, "Jones Seed", 4, FIELD],
  [/^ECKROAT SEED/, "Eckroat Seed", 9, FIELD],
  [/^MWI VETERINARY/, "MWI Veterinary Supply", 82, HERD],
  [/^VALLEY VET/, "Valley Vet Supply", 40, HERD],
  [/^MIDWEST VETERINARY/, "Midwest Veterinary Supply", 30, HERD],
  [/^AMATHEON VET/, "Amatheon Veterinary", 12, HERD],
  [/^PREMIUM BLEND GEN/, "Premium Blend Genetics", 4, HERD],
  [/^TOP CUT GENETICS/, "Top Cut Genetics", 8, HERD],
  [/^ANGUS GENETICS/, "Angus Genetics", 14, HERD],
  [/^GENEX COOP/, "Genex Cooperative", 4, HERD],
  [/^UPPER HAND GEN/, "Upper Hand Genetics", 4, HERD],
  [/^JAILHOUSE FEED/, "Jailhouse Feed and Farm", 35, HERD],
  [/^TULSA FEED/, "Tulsa Feed", 4, HERD],
  [/^SOUTH EAST FEED/, "South East Feed", 5, HERD],
  [/^ATOKA FEED/, "Atoka Feed & Seed", 8, HERD],
  [/^OKLAHOMA CATTLEMEN/, "Oklahoma Cattlemen's Association", 7, HERD],
  [/^BURK OIL/, "Burk Oil", 40, MIX],
  [/^BINGER OIL/, "Binger Oil", 15, FIELD],
  [/^PHILLIPS 66/, "Phillips 66", 90, [0.3, 0.3, 0.3, 0.1]],
  [/^SHELL OIL/, "Shell", 25, [0.3, 0.3, 0.3, 0.1]],
  [/^CENTRAL PROPANE/, "Central Propane", 20, SHOP],
  [/^EARNHEART PROPANE/, "Earnheart Propane", 12, SHOP],
  [/^FROMAN PROPANE/, "Froman Propane", 4, SHOP],
  [/^(DIRECT DISCOUNT TIRE)/, "Direct Discount Tire", 40, SHOP],
  [/^T&W TIRE/, "T&W Tire", 23, SHOP],
  [/^QUALITY TIRE/, "Quality Tire", 15, SHOP],
  [/^GUYMON TIRE/, "Guymon Tire", 15, FIELD],
  [/^OG&E/, "OG&E Electric", 40, SHOP],
  [/^CENTRAL RURAL ELEC/, "Central Rural Electric", 29, SHOP],
  [/^TRI COUNTY ELECTRIC/, "Tri County Electric", 20, SHOP],
  [/^SW RURAL ELEC/, "Southwest Rural Electric", 20, SHOP],
  [/^OK NATURAL GAS/, "Oklahoma Natural Gas", 15, SHOP],
  [/^PIONEER TELEPHONE/, "Pioneer Telephone", 20, SHOP],
  [/^UNITED RENTALS/, "United Rentals", 20, FIELD],
  [/^IRRIGATION MART/, "Irrigation Mart", 8, FIELD],
  [/^EWING IRRIGATION/, "Ewing Irrigation", 12, FIELD],
  [/^FARMTEK/, "FarmTek", 4, MIX],
  [/^NORTHERN TOOL/, "Northern Tool", 9, SHOP],
  [/^OKLAHOMA CONTRACTORS SUP/, "Oklahoma Contractors Supply", 5, SHOP],
  [/^FEDEX FREIGHT/, "FedEx Freight", 12, SHOP],
  [/^(MOBILE MINI)/, "Mobile Mini", 15, SHOP],
  [/^HIDEAWAY|^THE HIDEAWAY/, "The Hideaway", 14, HOUSE],
  [/^MEXICO JOES/, "Mexico Joe's", 8, HOUSE],
  [/^MCALISTER/, "McAlister's Deli", 6, HOUSE],
  [/^HOBBY LOBBY/, "Hobby Lobby", 12, HOUSE],
  [/^STAPLES/, "Staples", 20, SHOP],
];

function cleanItem(s: string): string {
  if (/^GENERAL PURCHASE|^GENERIC|TEST ITEM|DEFAULT PRODUCT|payment|invoice|^\s*$|DESCRIPTION EACH|UTILITY SERVICES/i.test(s)) return "";
  return s.split("|").map((p) => p.replace(/\s+(EA|EACH|NMB|G|BOX|DS|UNIT|CTN|PCE|SET)\s*$/i, "").replace(/\b\d{5,}\b/g, "").replace(/[ (,-]+$/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean).slice(0, 3).join("; ").slice(0, 110);
}

const dir = process.argv[2];
const raw = readdirSync(dir).filter((f) => /^2018-\d\d\.txt$/.test(f)).sort()
  // The state's November file is a copy of its December file, so it is skipped.
  .filter((f) => f !== "2018-11.txt")
  .flatMap((f) => parseCsv(readFileSync(join(dir, f), "latin1")).filter((r) => r["Business Unit"] === "01000").map((r, i) => ({ ...r, key: `${f}:${i}` }) as Raw));

const kept: (Purchase & { sort: string })[] = [];
for (const [re, vendor, cap, cards] of VENDORS) {
  const rows = raw.filter((r) => re.test(r["Merchant Name"].trim()) && Number(r["Amount"]) !== 0)
    .sort((a, b) => hash(a.key) - hash(b.key)).slice(0, cap);
  for (const r of rows) {
    const [m, d, y] = r["Transaction Date"].split("/");
    let p = hash("card" + r.key), card = "Shop card";
    for (const [i, name] of ["Herd card", "Field card", "Shop card", "House card"].entries()) {
      if (p < cards[i]) { card = name; break; }
      p -= cards[i];
    }
    kept.push({ id: "", date: `${y}-${m}-${d}`, vendor, item: cleanItem(r["Item Description"]), amount: Number(r["Amount"]), merchantType: r["MCC Description"].trim(), card, sort: `${y}-${m}-${d}:${r.key}` });
  }
}
kept.sort((a, b) => (a.sort < b.sort ? -1 : 1));
const out = kept.filter((r) => r.date.startsWith("2018")).map(({ sort: _, ...r }, i) => ({ ...r, id: `P${String(i + 1).padStart(4, "0")}` }));
writeFileSync("data/purchases.json", "[\n" + out.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
console.log(out.length, "purchases,", new Set(out.map((r) => r.vendor)).size, "vendors, total", out.reduce((s, r) => s + r.amount, 0).toFixed(2));
