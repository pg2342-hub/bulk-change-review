// Every decision is an entry in a list. The books are always the starting books plus those entries, so undo is
// removing the last entry, and nothing is ever overwritten.
import type { Books, Place } from "./books";

export type Entry = { label: string; places: Record<string, Place>; done: string[] };

export function apply(start: Books, entries: Entry[]): Books {
  const books = { ...start };
  for (const e of entries) for (const [id, place] of Object.entries(e.places)) books[id] = place;
  return books;
}
export const decided = (entries: Entry[]) => new Set(entries.flatMap((e) => e.done));
