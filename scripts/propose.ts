// Asks Claude to sort every purchase after January, three separate times, through the Batches API (half price).
// Run 1 is the proposal the app reviews. Runs 2 and 3 only measure where Claude disagrees with itself.
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, writeFileSync } from "node:fs";
import { CATEGORIES, CATEGORY_NAMES, ENTERPRISES, type Purchase } from "../shared/books";
import { asked, startingBooks } from "../shared/data";
import { NOTES, REQUEST } from "../shared/owner";
import { checkPlan, type Change } from "../shared/review";

const MODEL = "claude-opus-5-6", RUNS = 3, CHUNK = 100;
const purchases: Purchase[] = JSON.parse(readFileSync("data/purchases.json", "utf8"));
const before = startingBooks(purchases), todo = purchases.filter(asked);
const line = (p: Purchase) => [p.id, p.date, p.vendor, p.item || "(no item on receipt)", p.amount.toFixed(2), p.card].join(" | ");

const system = `You keep the books for a family farm. You propose how to sort purchases, and the owner reviews your proposal before anything changes.

About the farm, from the owner:
${NOTES.map((n) => `- ${n}`).join("\n")}

Tax categories (IRS Schedule F):
${CATEGORY_NAMES.map((c) => `- ${c}: ${CATEGORIES[c]}`).join("\n")}

Parts of the farm: ${ENTERPRISES.join(", ")}.

How the owner sorted January by hand (id | date | vendor | item | amount | card => category, part of the farm):
${purchases.filter((p) => !asked(p)).map((p) => `${line(p)} => ${before[p.id].category}, ${before[p.id].enterprise}`).join("\n")}

For each purchase you are given, return its id, one category and one part of the farm. Follow the owner's January choices for the same kind of purchase, and use the item on the receipt when there is one. Set unsure to true only when the owner should decide, and then write a note of at most 15 words saying what you can't tell. Otherwise leave the note empty. Return every id exactly once.`;

const schema = {
  type: "object", additionalProperties: false, required: ["changes"],
  properties: { changes: { type: "array", items: {
    type: "object", additionalProperties: false, required: ["id", "category", "enterprise", "unsure", "note"],
    properties: { id: { type: "string" }, category: { type: "string", enum: CATEGORY_NAMES }, enterprise: { type: "string", enum: [...ENTERPRISES] }, unsure: { type: "boolean" }, note: { type: "string" } },
  } } },
};

function shuffled<T>(a: T[], seed: number): T[] {
  const out = [...a]; let s = seed;
  for (let i = out.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = s % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

const client = new Anthropic();
const usage = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
const got: Map<string, Change>[] = Array.from({ length: RUNS }, () => new Map());

async function send(jobs: { run: number; rows: Purchase[] }[]) {
  const batch = await client.messages.batches.create({ requests: jobs.map((j, i) => ({
    custom_id: `r${j.run}-${i}`,
    params: {
      model: MODEL, max_tokens: 32000,
      output_config: { effort: "medium" as const, format: { type: "json_schema" as const, schema } },
      system: [{ type: "text" as const, text: system, cache_control: { type: "ephemeral" as const, ttl: "1h" as const } }],
      messages: [{ role: "user" as const, content: `${REQUEST}\n\nPurchases (id | date | vendor | item | amount | card):\n${j.rows.map(line).join("\n")}` }],
    },
  })) });
  console.log("batch", batch.id, jobs.length, "requests");
  for (;;) {
    const b = await client.messages.batches.retrieve(batch.id);
    if (b.processing_status === "ended") { console.log(b.request_counts); break; }
    await new Promise((r) => setTimeout(r, 20_000));
  }
  for await (const res of await client.messages.batches.results(batch.id)) {
    const job = jobs[Number(res.custom_id.split("-")[1])];
    if (res.result.type !== "succeeded") { console.log(res.custom_id, res.result.type, JSON.stringify(res.result).slice(0, 300)); continue; }
    const m = res.result.message;
    usage.input += m.usage.input_tokens; usage.output += m.usage.output_tokens;
    usage.cacheWrite += m.usage.cache_creation_input_tokens ?? 0; usage.cacheRead += m.usage.cache_read_input_tokens ?? 0;
    if (m.stop_reason !== "end_turn") { console.log(res.custom_id, m.stop_reason); continue; }
    const wanted = new Set(job.rows.map((p) => p.id));
    const changes: Change[] = JSON.parse(m.content.map((b) => (b.type === "text" ? b.text : "")).join("")).changes;
    for (const c of changes) if (wanted.has(c.id) && !checkPlan(purchases, [c]).length) got[job.run].set(c.id, c);
  }
}
const chunks = (rows: Purchase[]) => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK));

await send(got.flatMap((_, run) => chunks(run ? shuffled(todo, run * 7919) : todo).map((rows) => ({ run, rows }))));
const missing = got.map((g) => todo.filter((p) => !g.has(p.id)));
const firstTryMissing = missing.map((m) => m.length);
if (missing.some((m) => m.length)) await send(missing.flatMap((rows, run) => chunks(rows).map((r) => ({ run, rows: r }))));

const tidy = (c: Change): Change => ({ id: c.id, category: c.category, enterprise: c.enterprise, ...(c.unsure ? { unsure: true, note: c.note } : {}) });
const plan = todo.flatMap((p) => got[0].get(p.id) ?? []).map(tidy);
writeFileSync("data/plan.json", "[\n" + plan.map((c) => JSON.stringify(c)).join(",\n") + "\n]\n");
const cost = (usage.input * 4 + usage.cacheWrite * 8 + usage.cacheRead * 0.2 + usage.output * 20) / 1e6 / 2;
writeFileSync("evals/runs.json", JSON.stringify({ model: MODEL, effort: "medium", runs: RUNS, usage, costUsd: Math.round(cost * 100) / 100, missingAfterFirstTry: firstTryMissing, missingAtEnd: got.map((g) => todo.length - g.size) }, null, 1).slice(0, -2) +
  ',\n "answers": {\n' + todo.map((p) => `${JSON.stringify(p.id)}:${JSON.stringify(got.map((g) => { const c = g.get(p.id); return c ? [CATEGORY_NAMES.indexOf(c.category), ENTERPRISES.indexOf(c.enterprise), c.unsure ? 1 : 0] : null; }))}`).join(",\n") + "\n}\n}\n");
console.log(plan.length, "changes proposed, cost about $" + cost.toFixed(2), usage);
