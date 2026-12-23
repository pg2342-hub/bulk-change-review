import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { profit, UNSORTED, type Books, type Purchase } from "../shared/books";
import { asked, startingBooks } from "../shared/data";
import { apply, decided, type Entry } from "../shared/ledger";
import { checkPlan, review, type Change } from "../shared/review";

const purchases: Purchase[] = JSON.parse(readFileSync("data/purchases.json", "utf8"));
const plan: Change[] = JSON.parse(readFileSync("data/plan.json", "utf8"));
const before = startingBooks(purchases);
const r = review(purchases, before, plan, asked);

const row = (id: string, over: Partial<Purchase> = {}): Purchase => ({ id, date: "2018-05-02", vendor: "Feed Barn", item: "", amount: 50, merchantType: "", card: "Herd card", ...over });
const feed = (id: string, over: Partial<Change> = {}): Change => ({ id, category: "Feed", enterprise: "Cattle", ...over });
const ten = Array.from({ length: 10 }, (_, i) => row(`A${i}`, { amount: 50 + i }));
const checks = (rows: Purchase[], changes: Change[], books: Books = {}) => Object.fromEntries(review(rows, books, changes, asked).odd.map((o) => [o.id, o.reasons.map((x) => x.check)]));

test("no cardholder names or long account numbers are in the published data", () => {
  for (const p of purchases) {
    assert.deepEqual(Object.keys(p).sort(), ["amount", "card", "date", "id", "item", "merchantType", "vendor"]);
    assert.doesNotMatch(p.item + p.vendor, /\b\d{6,}\b/);
  }
});

test("the proposal is usable, and every proposed change is in exactly one place", () => {
  assert.deepEqual(checkPlan(purchases, plan), []);
  const placed = [...r.groups.flatMap((g) => g.ids), ...r.odd.map((o) => o.id)];
  assert.equal(new Set(placed).size, placed.length);
  assert.deepEqual([...placed].sort(), plan.map((c) => c.id).sort());
  assert.equal(plan.length + r.untouched.length, purchases.filter(asked).length);
});

test("a group only holds rows going to that one place, and its first looks come from it", () => {
  const byId = new Map(plan.map((c) => [c.id, c]));
  for (const g of r.groups) {
    for (const id of g.ids) assert.equal(`${byId.get(id)!.category}|${byId.get(id)!.enterprise}`, g.key);
    assert.equal(g.look.length, Math.min(3, g.ids.length));
    assert.ok(g.look.every((id) => g.ids.includes(id)));
  }
});

test("a consistent set of changes has no odd rows", () => assert.deepEqual(checks(ten, ten.map((p) => feed(p.id))), {}));

test("each check fires on the row it should, and only there", () => {
  const all = ten.map((p) => feed(p.id)), swap = (over: Partial<Change>) => all.map((c) => (c.id === "A3" ? { ...c, ...over } : c));
  assert.deepEqual(checks(ten, swap({ category: "Utilities" })), { A3: ["vendor"] });
  assert.deepEqual(checks(ten, swap({ enterprise: "Hay" })), { A3: ["card"] });
  assert.deepEqual(checks(ten, swap({ unsure: true, note: "could be seed" })), { A3: ["unsure"] });
  assert.deepEqual(checks(ten, swap({ amount: 500 })), { A3: ["touches"] });
  assert.deepEqual(checks(ten, swap({ date: "2018-05-03" })), { A3: ["touches"] });
  assert.deepEqual(checks([...ten, row("J1", { date: "2018-01-09" })], [...all, feed("J1")], { J1: { category: "Feed", enterprise: "Cattle" } }), { J1: ["touches"] });
  const rows = (over: Partial<Purchase>) => ten.map((p) => (p.id === "A3" ? { ...p, ...over } : p));
  assert.deepEqual(checks(rows({ merchantType: "EATING PLACES, RESTAURANTS" }), all), { A3: ["merchant"] });
  assert.deepEqual(checks(rows({ item: "Unleaded Regular" }), all), { A3: ["item"] });
  assert.deepEqual(checks(rows({ amount: 4000 }), all), { A3: ["size"] });
  assert.deepEqual(checks(rows({ card: "House card" }), all), { A3: ["card"] });
  const supplies = ten.map((p) => feed(p.id, { category: "Supplies" }));
  assert.deepEqual(checks(rows({ amount: 2500 }), supplies), { A3: ["size"] });
  assert.deepEqual(checks(rows({ amount: 2500.01 }), supplies), { A3: ["equipment", "size"] });
});

test("a whole vendor that contradicts January is pulled out", () => {
  const jan = [row("J1", { date: "2018-01-03" }), row("J2", { date: "2018-01-20" })];
  const odd = checks([...jan, ...ten], ten.map((p) => feed(p.id, { category: "Storage" })), { J1: { category: "Feed", enterprise: "Cattle" }, J2: { category: "Feed", enterprise: "Cattle" } });
  assert.equal(Object.keys(odd).length, 10);
});

test("a proposal with unknown rows, repeats or made-up categories is refused", () => {
  assert.equal(checkPlan(ten, [feed("A1"), feed("A1"), feed("ZZ"), { ...feed("A2"), category: "Snacks" as never }]).length, 3);
});

test("approving everything and undoing it, in any order, returns the exact starting books", () => {
  const proposed = new Map(plan.map((c) => [c.id, { category: c.category, enterprise: c.enterprise }]));
  let entries: Entry[] = [...r.groups.map((g) => g.ids), ...r.odd.map((o) => [o.id])].map((ids) => ({ label: "", done: ids, places: Object.fromEntries(ids.map((id) => [id, proposed.get(id)!])) }));
  const books = apply(before, entries);
  assert.equal(decided(entries).size, plan.length);
  for (const c of plan) assert.deepEqual(books[c.id], proposed.get(c.id));
  while (entries.length) entries = entries.filter((_, i) => i !== (entries.length * 7) % entries.length && i !== entries.length >> 1);
  assert.deepEqual(apply(before, entries), before);
});

test("profit adds up to the cent, and moving a purchase to personal raises it by the amount", () => {
  const a = profit(purchases, before), spent = Object.values(a.byEnterprise).reduce((s, e) => s + Math.round(e.spent * 100), 0) + Math.round(a.untagged * 100) + Math.round(a.personal * 100) + Math.round(a.equipment * 100);
  assert.equal(spent, purchases.reduce((s, p) => s + Math.round(p.amount * 100), 0));
  const p = purchases.find((x) => !before[x.id] && x.amount > 100)!;
  const b = profit(purchases, { ...before, [p.id]: { category: "Personal (not the farm)", enterprise: "Whole farm" } });
  assert.equal(Math.round((b.total - a.total) * 100), Math.round(p.amount * 100));
  assert.deepEqual(profit(purchases, { ...before, [p.id]: UNSORTED }), a);
});
