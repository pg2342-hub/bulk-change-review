// Measures the review: how much work it leaves the owner, and which mistakes slip through inside a clear group.
// No model calls. Same output on every machine.
import { readFileSync, writeFileSync } from "node:fs";
import type { Books, Purchase } from "../shared/books";
import { asked, startingBooks } from "../shared/data";
import { KINDS, plant, random, type Kind } from "../shared/plant";
import { review, type Change } from "../shared/review";

const TRIES = 200;
const purchases: Purchase[] = JSON.parse(readFileSync("data/purchases.json", "utf8"));
const plan: Change[] = JSON.parse(readFileSync("data/plan.json", "utf8"));
const before = startingBooks(purchases), byId = new Map(purchases.map((p) => [p.id, p]));
const base = review(purchases, before, plan, asked);
const clear = base.groups.flatMap((g) => g.ids);

type Count = { tries: number; caught: number; shown: number; slipped: number; wrongRows: number; wrongRowsLeftInGroups: number };
/** Plants mistakes one at a time in rows the review left in clear groups, and records where each one ends up. */
function measure(known: Books, cardRule: boolean, seed: number): Partial<Record<Kind, Count>> {
  const clear = review(purchases, known, plan, asked, cardRule).groups.flatMap((g) => g.ids), sorted = Object.keys(known);
  const out: Partial<Record<Kind, Count>> = {};
  for (const [k, kind] of (Object.keys(KINDS) as Kind[]).entries()) {
    if (kind === "january" && !sorted.length) continue;
    const rnd = random(seed + k), n = { tries: 0, caught: 0, shown: 0, slipped: 0, wrongRows: 0, wrongRowsLeftInGroups: 0 };
    while (n.tries < TRIES) {
      const t = plant(kind, byId, plan, clear, sorted, rnd);
      if (!t) continue;
      const r = review(purchases, known, t.plan, asked, cardRule), wrong = new Set(t.wrong);
      const pulled = r.odd.filter((o) => wrong.has(o.id)).length;
      n.tries++;
      n.wrongRows += wrong.size;
      n.wrongRowsLeftInGroups += wrong.size - pulled;
      if (pulled) n.caught++;
      else if (r.groups.some((g) => g.look.some((id) => wrong.has(id)))) n.shown++;
      else n.slipped++;
    }
    out[kind] = n;
  }
  return out;
}
const planted = measure(before, true, 1000);
// The same test for an owner who has sorted nothing by hand and hasn't said what each card is for.
const plantedNoHistory = measure({}, false, 2000);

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
  decisions: base.groups.length + base.odd.length, reasons, planted, plantedNoHistory, claudeDisagreedWithItself: split,
  model: runs.model, proposalRuns: runs.runs, costUsd: runs.costUsd,
};
writeFileSync("evals/results.json", JSON.stringify(results, null, 1) + "\n");
console.log(JSON.stringify(results, null, 1));
