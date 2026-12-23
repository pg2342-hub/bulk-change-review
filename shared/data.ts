import type { Books, Purchase } from "./books";
import { isOwnerSorted, ownerSort } from "./owner";

/** The books before Claude touches them: January sorted by the owner, everything else empty. */
export const startingBooks = (purchases: Purchase[]): Books => Object.fromEntries(purchases.filter(isOwnerSorted).map((p) => [p.id, ownerSort(p)]));
export const asked = (p: Purchase) => !isOwnerSorted(p);
