import { useState } from "react";
import results from "../evals/results.json";
import { KINDS, type Kind } from "../shared/plant";

// The four ways to put a purchase in a wrong category come first: no fixed rule catches those.
const ORDER: Kind[] = ["anyCategory", "nearCategory", "halfVendor", "wholeVendor", "wrongPart", "familyAsFarm", "farmAsFamily", "amount", "january"];

type Count = { tries: number; caught: number; shown: number; slipped: number };

/** Every number here is read from evals/results.json. */
export function Measured() {
  const [history, setHistory] = useState(true);
  const set = (history ? results.planted : results.plantedNoHistory) as Partial<Record<Kind, Count>>;
  return <>
    <div className="seg wide" role="radiogroup" aria-label="What the app knows about the farm">
      <button role="radio" aria-checked={history} onClick={() => setHistory(true)}>Knows January and the cards</button>
      <button role="radio" aria-checked={!history} onClick={() => setHistory(false)}>Knows neither</button>
    </div>
    <div className="tries">{ORDER.filter((k) => set[k]).map((k) => { const n = set[k]!; return (
      <div key={k}><span>{KINDS[k]}</span>
        <span className="tbar" role="img" aria-label={`${n.caught} pulled out, ${n.shown} shown first, ${n.slipped} got through, of ${n.tries}`}><i className="t1" style={{ width: `${(100 * n.caught) / n.tries}%` }} /><i className="t2" style={{ width: `${(100 * n.shown) / n.tries}%` }} /><i className="t3" style={{ width: `${(100 * n.slipped) / n.tries}%` }} /></span>
        <span className="amt">{n.slipped} of {n.tries}</span></div>
    ); })}</div>
    <div className="key"><span><i className="t1" />Pulled out as an odd row</span><span><i className="t2" />One of the three to look at first</span><span><i className="t3" />Got through (count on the right)</span></div>
  </>;
}
