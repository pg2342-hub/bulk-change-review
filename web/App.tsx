import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import purchasesJson from "../data/purchases.json";
import planJson from "../data/plan.json";
import { CATEGORIES, CATEGORY_NAMES, ENTERPRISES, profit, type Category, type Enterprise, type Place, type Purchase } from "../shared/books";
import { asked, startingBooks } from "../shared/data";
import { apply, decided, type Entry } from "../shared/ledger";
import { REQUEST } from "../shared/owner";
import { money, review, type Change, type Group, type Odd } from "../shared/review";
import { Profit } from "./Profit";
import { Fool } from "./Fool";

const purchases = purchasesJson as Purchase[];
const byId = new Map(purchases.map((p) => [p.id, p]));
const before = startingBooks(purchases);
const plan = planJson as Change[];
const count = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const placeName = (p: { category: Category | null; enterprise: Enterprise | null }) =>
  p.category === "Personal (not the farm)" ? "Personal" : `${p.category}, ${p.enterprise?.toLowerCase()}`;
export const niceDate = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const sum = (ids: string[]) => ids.reduce((s, id) => s + byId.get(id)!.amount, 0);

type Tab = "clear" | "odd" | "done";
const TABS: Tab[] = ["clear", "odd", "done"];
type Pick = { ids: string[]; place: Place };

export function App() {
  const [changes, setChanges] = useState(plan);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [tab, setTab] = useState<Tab>("clear");
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const [oddId, setOddId] = useState<string | null>(null);
  const [pulled, setPulled] = useState<string[]>([]);
  const [fooling, setFooling] = useState(false);
  const [pick, setPick] = useState<Pick | null>(null);
  const detail = useRef<HTMLDivElement>(null), moved = useRef(false);

  const base = useMemo(() => review(purchases, before, changes, asked), [changes]);
  const done = useMemo(() => decided(entries), [entries]);
  const books = useMemo(() => apply(before, entries), [entries]);
  const changeOf = useMemo(() => new Map(changes.map((c) => [c.id, c])), [changes]);
  const out = new Set(pulled);

  const groups = base.groups.map((g) => ({ ...g, ids: g.ids.filter((id) => !done.has(id) && !out.has(id)), look: g.look.filter((id) => !out.has(id)) })).filter((g) => g.ids.length);
  const odd: Odd[] = [...pulled.filter((id) => !done.has(id) && !base.odd.some((o) => o.id === id)).map((id) => ({ id, reasons: [{ check: "pulled" as const, text: "You pulled this one out of its group." }] })), ...base.odd.filter((o) => !done.has(o.id))];
  const group = groups.find((g) => g.key === groupKey) ?? groups[0];
  const one = odd.find((o) => o.id === oddId) ?? odd[0];
  const left = groups.length + odd.length, reviewed = changes.filter((c) => done.has(c.id)).length;

  const add = (e: Entry) => { moved.current = true; setEntries((x) => [...x, e]); };
  // The button that was pressed is gone after a decision, so keyboard focus moves to the next thing to review.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    detail.current?.scrollTo(0, 0);
    detail.current?.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  }, [entries]);
  const proposed = (id: string): Place => { const c = changeOf.get(id)!; return { category: c.category, enterprise: c.enterprise }; };
  const approve = (g: Group) => {
    add({ label: `${count(g.ids.length, "purchase")} to ${placeName(g)}`, places: Object.fromEntries(g.ids.map((id) => [id, proposed(id)])), done: g.ids });
    const i = groups.findIndex((x) => x.key === g.key);
    setGroupKey((groups[i + 1] ?? groups[i - 1])?.key ?? null);
    if (groups.length === 1 && odd.length) setTab("odd");
  };
  const decide = (ids: string[], place: Place | null) => {
    const vendor = byId.get(ids[0])!.vendor, what = ids.length > 1 ? `${ids.length} ${vendor} purchases` : `${vendor}, ${money(byId.get(ids[0])!.amount)}`;
    add({ label: place ? `${what} to ${placeName(place)}` : `${what} left as before`, places: place ? Object.fromEntries(ids.map((id) => [id, place])) : {}, done: ids });
    const i = odd.findIndex((o) => o.id === ids[0]);
    setOddId(odd.slice(i + 1).concat(odd.slice(0, i)).find((o) => !ids.includes(o.id))?.id ?? null);
    if (odd.length <= ids.length && groups.length) setTab("clear");
  };
  const remove = (i: number) => setEntries((x) => x.filter((_, j) => j !== i));
  const startOver = () => { setEntries([]); setPulled([]); setChanges(plan); setFooling(false); setTab("clear"); setGroupKey(null); setOddId(null); };

  const ghost = useMemo(() => {
    const places = tab === "clear" ? group?.ids.map((id) => [id, proposed(id)] as const)
      : tab === "odd" && one && pick?.ids[0] === one.id ? pick.ids.map((id) => [id, pick.place] as const) : undefined;
    return places && profit(purchases, { ...books, ...Object.fromEntries(places) });
  }, [tab, group?.key, group?.ids.length, one?.id, pick, books, changes]);
  const arrows = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (TABS.indexOf(tab) + step + 3) % 3;
    setTab(TABS[i]); setFooling(false);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };

  return (
    <div className="desk">
      <div className="top">
        <div><b>You asked:</b> {REQUEST}</div>
        <div className="actions">
          <button className="btn" disabled={!entries.length} onClick={() => remove(entries.length - 1)}>Undo last</button>
          <button className="btn" disabled={!entries.length && !pulled.length && changes === plan} onClick={startOver}>Start over</button>
        </div>
      </div>
      <div className="meter" role="img" aria-label={`${reviewed} of ${changes.length} changes reviewed`}><i style={{ width: `${(100 * reviewed) / changes.length}%` }} /></div>
      <p className="where">
        {left ? <><b>{reviewed.toLocaleString("en-US")}</b> of {count(changes.length, "proposed change")} reviewed, <b>{count(left, "decision")}</b> left</> : <><b>All {changes.length.toLocaleString("en-US")} changes reviewed</b> in {count(entries.length, "decision")}. You can still undo any of them.</>}
      </p>
      <div className="work">
        <div className="list">
          <div className="seg" role="radiogroup" aria-label="Show" onKeyDown={arrows}>
            {([["clear", `Clear groups ${groups.length}`], ["odd", `Odd rows ${odd.length}`], ["done", `Done ${entries.length}`]] as const).map(([k, label]) => (
              <button key={k} role="radio" aria-checked={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => { setTab(k); setFooling(false); }}>{label}</button>
            ))}
          </div>
          <ul className="rows">
            {tab === "clear" && groups.map((g) => (
              <li key={g.key}><button aria-pressed={!fooling && g.key === group?.key} onClick={() => { setGroupKey(g.key); setFooling(false); }}><span><b>{g.category === "Personal (not the farm)" ? "Personal" : g.category}</b><small>{g.category === "Personal (not the farm)" ? "not a farm expense" : g.enterprise}</small></span><span className="amt">{g.ids.length.toLocaleString("en-US")}</span></button></li>
            ))}
            {tab === "odd" && odd.map((o) => { const p = byId.get(o.id)!; return (
              <li key={o.id}><button aria-pressed={!fooling && o.id === one?.id} onClick={() => { setOddId(o.id); setFooling(false); }}><span><b>{p.vendor}</b><small>{SHORT[o.reasons[0].check]}</small></span><span className="amt">{money(p.amount)}</span></button></li>
            ); })}
            {tab === "done" && entries.map((e, i) => (
              <li key={i} className="did"><span>{e.label}</span><button className="btn" onClick={() => remove(i)}>Undo</button></li>
            )).reverse()}
            {tab === "clear" && !groups.length && <li className="none">Every clear group is approved.</li>}
            {tab === "odd" && !odd.length && <li className="none">No odd rows left.</li>}
            {tab === "done" && !entries.length && <li className="none">Nothing approved yet. Your books haven't changed.</li>}
          </ul>
          <button className="btn try" aria-pressed={fooling} onClick={() => setFooling(!fooling)}>Try to slip a mistake past it</button>
        </div>
        <div className="detail" ref={detail}>
          {fooling ? <Fool purchases={purchases} byId={byId} before={before} changes={changes} done={done} base={base} onClose={() => setFooling(false)} />
            : tab === "odd" && one ? <OddRow key={one.id} row={one} change={changeOf.get(one.id)!} odd={odd} changeOf={changeOf} decide={decide} onPick={setPick} putBack={() => setPulled((x) => x.filter((id) => id !== one.id))} />
            : tab === "clear" && group ? <GroupView key={group.key} group={group} approve={approve} pull={(id) => { setPulled((x) => [...x, id]); }} />
            : <Finished left={left} unsorted={entries.filter((e) => !Object.keys(e.places).length).reduce((n, e) => n + e.done.length, 0)} go={() => setTab(groups.length ? "clear" : "odd")} />}
        </div>
      </div>
      <Profit now={profit(purchases, books)} next={fooling ? undefined : ghost} />
    </div>
  );
}

const SHORT = { touches: "Already sorted by you", unsure: "Claude isn't sure", equipment: "May be equipment", january: "Differs from your January", vendor: "Unusual for this vendor", merchant: "Doesn't fit this merchant", item: "Doesn't match the receipt", card: "Doesn't match the card", size: "Much bigger than usual", pulled: "You pulled this out" } as const;

function GroupView({ group, approve, pull }: { group: Group; approve: (g: Group) => void; pull: (id: string) => void }) {
  const [shown, setShown] = useState(0);
  const vendors = new Map<string, number>();
  for (const id of group.ids) { const v = byId.get(id)!.vendor; vendors.set(v, (vendors.get(v) ?? 0) + 1); }
  const top = [...vendors].sort((a, b) => b[1] - a[1]);
  const look = group.look.filter((id) => group.ids.includes(id));
  const personal = group.category === "Personal (not the farm)";
  return <>
    <h3 tabIndex={-1}>{placeName(group)}</h3>
    <p className="sub">{count(group.ids.length, "purchase")}, {money(sum(group.ids))}. {personal ? "These stop counting as farm expenses." : `Tax form ${CATEGORIES[group.category]}.`}</p>
    <p className="vendors">{top.slice(0, 5).map(([v, n]) => `${v} (${n})`).join(", ")}{top.length > 5 ? `, and ${count(top.length - 5, "other vendor")}` : ""}</p>
    {look.length > 0 && <>
      <h4>{look.length === 1 ? "Look at this one first" : `Look at these ${look.length} first`}</h4>
      {group.ids.length > look.length && <p className="sub">{look.length === 1 ? "It's" : "They're"} the least like the rest of the group.</p>}
      <Table ids={look} pull={pull} />
    </>}
    <div className="go"><button className="pill pill--green" onClick={() => approve(group)}>{group.ids.length === 1 ? "Approve it" : `Approve all ${group.ids.length.toLocaleString("en-US")}`}</button>
      {group.ids.length > look.length && <button className="btn" onClick={() => setShown(shown ? 0 : 50)}>{shown ? "Hide the full list" : "Show every purchase"}</button>}</div>
    {shown > 0 && <><Table ids={group.ids.slice(0, shown)} pull={pull} />{shown < group.ids.length && <button className="btn" onClick={() => setShown(shown + 200)}>Show more ({(group.ids.length - shown).toLocaleString("en-US")} left)</button>}</>}
  </>;
}

function Table({ ids, pull }: { ids: string[]; pull: (id: string) => void }) {
  return <div className="scroll"><table><tbody>{ids.map((id) => { const p = byId.get(id)!; return (
    <tr key={id}><td className="d">{niceDate(p.date)}</td><td><b>{p.vendor}</b>{p.item && <small>{p.item}</small>}</td><td className="c">{p.card}</td><td className="num">{money(p.amount)}</td><td className="x"><button className="btn" onClick={() => pull(id)} aria-label={`Pull out ${p.vendor} ${money(p.amount)}`}>Pull out</button></td></tr>
  ); })}</tbody></table></div>;
}

function OddRow({ row, change, odd, changeOf, decide, onPick, putBack }: { row: Odd; change: Change; odd: Odd[]; changeOf: Map<string, Change>; decide: (ids: string[], place: Place | null) => void; onPick: (p: Pick) => void; putBack: () => void }) {
  const p = byId.get(row.id)!;
  const [category, setCategory] = useState<Category>(change.category);
  const [enterprise, setEnterprise] = useState<Enterprise>(change.enterprise);
  const same = odd.filter((o) => { const c = changeOf.get(o.id)!; return o.id !== row.id && byId.get(o.id)!.vendor === p.vendor && c.category === change.category && c.enterprise === change.enterprise && o.reasons[0].check === row.reasons[0].check; }).map((o) => o.id);
  const [all, setAll] = useState(false);
  const ids = all ? [row.id, ...same] : [row.id];
  useEffect(() => onPick({ ids: all ? [row.id, ...same] : [row.id], place: { category, enterprise } }), [all, category, enterprise, same.length]);
  const changed = category !== change.category || enterprise !== change.enterprise;
  return <>
    <h3 tabIndex={-1}>{p.vendor}, {money(p.amount)}</h3>
    <p className="sub">{niceDate(p.date)}, {p.card.toLowerCase()}. {p.item ? `Receipt: ${p.item}` : "The receipt doesn't name an item."}</p>
    <h4>Why it was pulled out</h4>
    <ul className="why">{row.reasons.map((r, i) => <li key={i}>{r.text}</li>)}</ul>
    <h4>Where it should go</h4>
    <p className="sub">Claude proposed {placeName(change)}.</p>
    <div className="pick">
      <label>Category<select value={category} onChange={(e) => setCategory(e.target.value as Category)}>{CATEGORY_NAMES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label>Part of the farm<select value={enterprise} onChange={(e) => setEnterprise(e.target.value as Enterprise)}>{ENTERPRISES.map((c) => <option key={c}>{c}</option>)}</select></label>
    </div>
    {same.length > 0 && <label className="also"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Do the same for {count(same.length, `other ${p.vendor} purchase`)} pulled out for this reason</label>}
    <div className="go"><button className="pill pill--green" onClick={() => decide(ids, { category, enterprise })}>{changed ? "Use my choice" : "Accept Claude's choice"}</button><button className="btn" onClick={() => decide(ids, null)}>Leave it as it was</button>{row.reasons[0].check === "pulled" && <button className="btn" onClick={putBack}>Put it back</button>}</div>
  </>;
}

function Finished({ left, unsorted, go }: { left: number; unsorted: number; go: () => void }) {
  return left ? <><h3 tabIndex={-1}>What you've approved</h3><p className="sub">Each line on the left is one decision. Undo any of them, in any order, and those purchases go back to review.</p><div className="go"><button className="btn" onClick={go}>Back to review</button></div></>
    : <><h3 tabIndex={-1}>{unsorted ? "The review is finished" : "The year is sorted"}</h3><p className="sub">{unsorted ? `You left ${count(unsorted, "purchase")} unsorted. Everything else was approved or decided by you.` : "Every change was approved or decided by you."} The list on the left can still undo any of them.</p></>;
}
