import { ENTERPRISES, type Profit as P } from "../shared/books";

const whole = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");
const MAX = 660_000; // dollars across the full width of a bar

/** One bar per part of the farm, to scale: green outline is sales, dark is spending, hatched is what the selected change would add. */
export function Profit({ now, next }: { now: P; next?: P }) {
  const rows = [...ENTERPRISES.map((e) => ({ name: e as string, ...now.byEnterprise[e], after: next?.byEnterprise[e].spent })), { name: "Not tagged yet", income: 0, spent: now.untagged, after: next?.untagged }];
  const move = next ? next.total - now.total : 0;
  return <section className="profit" aria-label="Profit by part of the farm">
    <div className="ptotal"><h3>Profit for the year</h3><b>{whole(now.total)}</b>
      <p className="sub">{Math.abs(move) >= 0.5 ? `The selected change would make it ${whole(next!.total)}.` : next ? "The selected change moves money between parts of the farm and leaves this total alone." : "Personal purchases and equipment don't count as this year's expenses."}</p></div>
    <div className="bars">{rows.map((r) => { const profit = r.income - r.spent, after = r.after ?? r.spent, lo = Math.max(0, Math.min(r.spent, after)), hi = Math.max(r.spent, after); return (
      <div className="bar" key={r.name}><span>{r.name}</span>
        <div className="track">{r.income > 0 && <i className="income" style={{ width: `${(100 * r.income) / MAX}%` }} />}<i className="spent" style={{ width: `${(100 * lo) / MAX}%` }} /><i className="ghost" style={{ left: `${(100 * lo) / MAX}%`, width: `${(100 * (hi - lo)) / MAX}%` }} /></div>
        <span className="amt">{r.income ? <>{whole(profit)} <small>profit</small></> : <>{whole(r.spent)} <small>spent</small></>}</span></div>
    ); })}
      <div className="key"><span><i className="income" />Sales</span><span><i className="spent" />Spending</span><span><i className="ghost" />Selected change</span></div>
    </div>
  </section>;
}
