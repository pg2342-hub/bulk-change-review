# Bulk change review

Review thousands of AI-proposed bookkeeping changes at once: clear groups in one tap, odd rows one at a time, with undo.

**Try it:** https://pranavgudise.dev/bulk-change-review/

An AI model can sort a year of purchases in one go. Someone still has to approve the result, and nobody reads 2,410 rows with care. This app turns one large proposal into a short review. Plain code checks every row, groups the ones that pass, and pulls out the ones that look odd with the reason in plain words. The owner sees what each choice does to profit and can undo any of them.

## What it found

Claude Opus 5.6 sorted 2,410 real purchases into tax categories and parts of a made-up farm.

| | |
|---|---|
| Proposed changes | 2,410 |
| Clear groups, approved in one tap | 34 (2,234 rows) |
| Odd rows, decided one at a time | 176 |
| Rows where three runs of Claude disagreed | 10, all already pulled out |
| Cost of the three runs | $4.93 |

`npm run measure` plants nine kinds of mistakes inside the clear groups, 200 times each, and counts where they end up.

| The app knows how January was sorted and what each card is for | Pulled out | Shown first in its group | Got through |
|---|---|---|---|
| Yes (9 kinds, 1,800 tries) | 1,778 | 21 | 1 |
| No (8 kinds, 1,600 tries) | 1,350 | 94 | 156 |

Five of the nine kinds break a fixed rule when the app knows the farm, so they are always pulled out: a changed amount, a changed January row, a wrong part of the farm, and family and farm spending swapped either way. The other four put purchases in a wrong category, and they are the harder test: 1 of 800 got through.

The "No" row takes January and the cards away from the checks only. Claude's proposal is the same in both.

150 of those 156 are purchases tagged to the wrong part of the farm. Nothing in a bank record can catch that unless the owner has said what each card is for.

A mistake across a whole vendor counts as pulled out once any of its rows is, and some of its rows can stay in groups. `evals/results.json` has the row counts.

## How it works

- `shared/review.ts` holds the checks, the groups and the three rows to look at first.
- `shared/ledger.ts` keeps the decisions as a list. The books are always the starting books plus that list, so undo removes one decision and nothing is overwritten.
- `shared/plant.ts` plants the mistakes. The page uses the same code in "Try to slip a mistake past it".
- `scripts/propose.ts` asks Claude for the proposal through the Batches API with a cached prompt.
- `evals/measure.ts` writes `evals/results.json`. CI fails if the file or the built page is out of date.

## Run it

```
npm ci
npm test
npm run measure
npm run dev
```

The proposal is saved in `data/plan.json`, so none of this needs a key. To ask Claude again, set `ANTHROPIC_API_KEY` and run `npx tsx scripts/propose.ts`.

## Data

`data/purchases.json` has 2,660 purchases from one Oklahoma state agency in 2018, taken from the state's purchase card records for fiscal years [2018](https://catalog.data.gov/dataset/purchase-card-pcard-fiscal-year-2018) and [2019](https://catalog.data.gov/dataset/purchase-card-pcard-fiscal-year-2019). It is a sample: `scripts/extract.ts` keeps 71 vendors a farm might use, caps how many purchases each one adds, and tidies vendor names and receipt text. Dates and amounts are unchanged. Cardholder names were removed. Almost all of November is missing because the state's November file repeats December.

The farm, its owner, the four cards, the January choices and the income are made up.

## Limits

- No farm owner has used it, and the made-up owner is more consistent than a real one.
- The same person wrote the checks and the planted mistakes.
- There is no answer key, so nothing here says how often Claude was right.
- Decisions stay in the browser tab. Nothing is written to an accounting system.
- The merchant and receipt-word lists fit the vendors in this data only.
- This is not tax advice.
