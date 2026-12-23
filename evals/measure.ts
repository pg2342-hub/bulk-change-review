// Measures the review: how much work it leaves the owner, and which mistakes slip through inside a clear group.
// No model calls. Same output on every machine.
import { readFileSync, writeFileSync } from "node:fs";
import type { Purchase } from "../shared/books";
import { asked, startingBooks } from "../shared/data";
import { KINDS, plant, random, type Kind } from "../shared/plant";
import { review, type Change } from "../shared/review";

const TRIES = 400;
const purchases: Purchase[] = JSON.parse(readFileSync("data/purchases.json", "utf8"));
const plan: Change[] = JSON.parse(readFileSync("data/plan.json", "utf8"));
const before = startingBooks(purchases), byId = new Map(purchases.map((p) => [p.id, p]));
const base = review(purchases, before, plan, asked);
const clear = base.groups.flatMap((g) => g.ids), sorted = Object.keys(before);

const planted = Object.fromEntries((Object.keys(KINDS) as Kind[]).map((kind, k) => {
  const rnd = random(1000 + k);
  const n = { tries: 0, caught: 0, shown: 0, slipped: 0 };
  for (let i = 0; i < TRIES; i++) {
    const t = plant(kind, byId, plan, clear, sorted, rnd);
    if (!t) continue;
    const r = review(purchases, before, t.plan, asked), wrong = new Set(t.wrong);
    n.tries++;
    if (r.odd.some((o) => wrong.has(o.id))) n.caught++;
    else if (r.groups.some((g) => g.look.some((id) => wrong.has(id)))) n.shown++;
    else n.slipped++;
  }
  return [kind, n];
}));

const reasons: Record<string, number> = {};
for (const o of base.odd) for (const r of o.reasons) reasons[r.check] = (reasons[r.check] ?? 0) + 1;

const runs = JSON.parse(readFileSync("evals/runs.json", "utf8"));
const odd = new Set(base.odd.map((o) => o.id));
const split = { rows: 0, pulledOut: 0, leftInGroups: 0, categoryRows: 0, categoryPulledOut: 0 };
for (const [id, a] of Object.entries(runs.answers as Record<string, ([number, number, number] | null)[]>)) {
  const got = a.filter((x) => x !== null);
  if (new Set(got.map((x) => `${x[0]}|${x[1]}`)).size > 1) { split.rows++; if (odd.has(id)) split.pulledOut++; else split.leftInGroups++; }
  if (new Set(got.map((x) => x[0])).size > 1) { split.categoryRows++; if (odd.has(id)) split.categoryPulledOut++; }
}

const results = {
  proposed: plan.length, groups: base.groups.length, inGroups: clear.length, odd: base.odd.length, notAnswered: base.untouched.length,
  decisions: base.groups.length + base.odd.length, reasons, planted, claudeDisagreedWithItself: split,
  model: runs.model, proposalRuns: runs.runs, costUsd: runs.costUsd,
};
writeFileSync("evals/results.json", JSON.stringify(results, null, 1) + "\n");
console.log(JSON.stringify(results, null, 1));
