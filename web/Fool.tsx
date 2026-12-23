import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_NAMES, ENTERPRISES, type Books, type Category, type Enterprise, type Purchase } from "../shared/books";
import { asked } from "../shared/data";
import { money, review, type Change, type Review } from "../shared/review";
import { niceDate, placeName } from "./App";

type Result = { caught: string[] | null; shown: boolean; size: number; place: string };

/** The visitor plants a mistake in a copy of the proposal and sees whether the review finds it. */
export function Fool({ purchases, byId, before, changes, done, base, onClose }: { purchases: Purchase[]; byId: Map<string, Purchase>; before: Books; changes: Change[]; done: Set<string>; base: Review; onClose: () => void }) {
  const pool = useMemo(() => base.groups.flatMap((g) => g.ids).filter((id) => !done.has(id)), [base, done]);
  const all = pool.length ? pool : base.groups.flatMap((g) => g.ids);
  const [n, setN] = useState(() => Math.floor(all.length / 3));
  const id = all[n % all.length], p = byId.get(id)!, was = changes.find((c) => c.id === id)!;
  const [category, setCategory] = useState<Category>(was.category);
  const [enterprise, setEnterprise] = useState<Enterprise>(was.enterprise);
  const [result, setResult] = useState<Result | null>(null);
  const [score, setScore] = useState({ caught: 0, shown: 0, slipped: 0 });
  const answer = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) answer.current?.scrollIntoView({ block: "nearest" }); }, [result]);
  const same = category === was.category && enterprise === was.enterprise;

  const next = () => {
    const i = Math.floor(Math.random() * all.length), c = changes.find((x) => x.id === all[i])!;
    setN(i); setCategory(c.category); setEnterprise(c.enterprise); setResult(null);
  };
  const plant = () => {
    const r = review(purchases, before, changes.map((c) => (c.id === id ? { ...c, category, enterprise } : c)), asked);
    const o = r.odd.find((x) => x.id === id), g = r.groups.find((x) => x.ids.includes(id));
    const shown = !!g?.look.includes(id);
    setResult({ caught: o ? o.reasons.map((x) => x.text) : null, shown, size: (g?.ids.length ?? 1) - 1, place: placeName({ category, enterprise }) });
    setScore((s) => (o ? { ...s, caught: s.caught + 1 } : shown ? { ...s, shown: s.shown + 1 } : { ...s, slipped: s.slipped + 1 }));
  };
  const tries = score.caught + score.shown + score.slipped;
  return <>
    <h3>Try to slip a mistake past it</h3>
    <p className="sub">Give this purchase the wrong category or the wrong part of the farm, and see if the app pulls it out. This uses a copy, so your review doesn't change.</p>
    <div className="card"><b>{p.vendor}, {money(p.amount)}</b><small>{niceDate(p.date)}, {p.card.toLowerCase()}. {p.item ? `Receipt: ${p.item}` : "The receipt doesn't name an item."}</small><small>Claude proposed {placeName(was)}.</small></div>
    <div className="pick">
      <label>Category<select value={category} onChange={(e) => { setCategory(e.target.value as Category); setResult(null); }}>{CATEGORY_NAMES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label>Part of the farm<select value={enterprise} onChange={(e) => { setEnterprise(e.target.value as Enterprise); setResult(null); }}>{ENTERPRISES.map((c) => <option key={c}>{c}</option>)}</select></label>
    </div>
    <div className="go"><button className="pill pill--green" disabled={same || !!result} onClick={plant}>Slip it in</button><button className="btn" onClick={next}>Different purchase</button><button className="btn" onClick={onClose}>Back to review</button></div>
    <div aria-live="polite" ref={answer}>
      {result && (result.caught
        ? <div className="verdict-box"><b>Caught.</b> It would be an odd row, because:<ul className="why">{result.caught.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
        : <div className="verdict-box miss"><b>{result.shown ? "Not pulled out, but shown." : "It got through."}</b> {result.shown ? `It's one of the three to look at first in ${result.place}.` : `It would sit in ${result.place} with ${result.size.toLocaleString("en-US")} others, and one tap would approve it.`}</div>)}
      {tries > 0 && <p className="sub">Your tries: {score.caught} caught, {score.shown} shown first, {score.slipped} got through.</p>}
    </div>
  </>;
}
