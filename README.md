# FinanceOS

A personal financial operating system — not a budgeting app.

Upload bank statements and the app understands your financial life: it merges and
deduplicates years of history, detects transfers between your own accounts, learns
how you categorise merchants, turns every savings pot into an intelligent goal,
finds spending leaks, predicts where the month is heading, and writes your monthly
review for you.

## Running it

```bash
npm install
npm run dev        # development server
npm run build      # production build (tsc + vite)
npm test           # core engine test suite (vitest)
```

The app ships with a year of realistic demo data so every screen works
immediately. Your first real statement import replaces it. **All data stays in
the browser (localStorage)** — nothing is ever uploaded to a server.

## What it does

| Area | Feature |
|---|---|
| **Import** | Drop PDFs (Revolut current/credit, Bank of Ireland) or any CSV export. Duplicate-safe re-uploads, wrapped-line handling, in/out disambiguation from balance deltas, internal-transfer pairing across accounts. |
| **Categorisation** | Seeded Irish merchant rules (Tesco → Groceries, Circle K → Fuel, …). Correct one transaction and the app learns the merchant mapping and re-applies it everywhere, forever. |
| **Goals** | Every pot (Mortgage Saver, Emergency Fund, Rolex, Japan…) is a goal with target, deadline, priority, inflation, contributions. The engine computes required €/month·week·day, forecast completion, and re-plans automatically when you miss a month or drop in a bonus. Emergency funds are sized from your *actual* essential spending — no manual maths. |
| **Goal funding intelligence** | Creating a goal analyses your real discretionary spending and proposes the smallest uniform cut (capped at 30%) that funds it without touching existing savings goals. |
| **Coach** | Quantified advice, not charts: spend vs normal, category movers, payday-splurge detection, subscription audit with price-creep flags, "your eating out would have funded Japan". |
| **Leak detection** | Micro-taps, coffee/takeaway habits, repeated Amazon orders, cash withdrawals, P2P transfers, impulse-cluster days — each with an annualised cost. |
| **Predictions** | Month-end projection (spent-so-far + what historically lands after today's date), discretionary runway in days, per-goal hit/miss forecasts. |
| **Cash flow** | 60-day projected balance from detected recurring income/bills/subscriptions plus planned goal contributions; lowest/highest points and upcoming large expenses. |
| **Monthly review** | Auto-written report: income, spending, savings rate, largest purchase, wins, watch-outs, recommendations, goal progress, forecast. Print-styled for PDF export. |

## Architecture

All financial logic lives in `src/core/` — pure TypeScript, zero UI or browser
dependencies (except the isolated pdf.js text extractor), fully unit-tested.
The React app in `src/app/` is a thin shell over it.

```
src/core/
  model/        types, money (integer cents), dates
  import/       statement format registry (parse), pdf text extraction, merge/dedupe/transfers
  categorize/   seed rules + learned-rule engine
  analytics/    aggregations (monthly totals, category spend, merchant stats)
  recurring/    subscription & salary detection (cadence + amount stability)
  goals/        goal maths (engine) + spending-cut funding planner (funding)
  insights/     coach, leak detection, predictions
  timeline/     cash-flow projection
  review/       monthly report builder
  demo/         deterministic demo-data generator
src/app/
  state/        store (persistence) + one memoised derivation of every engine
  components/   UI kit + hand-rolled SVG charts
  views/        the screens
```

Design decisions that keep it extensible:

- **Money is integer cents**; dates are ISO strings. No floating-point drift, no timezone bugs.
- **New banks are one entry** in the `FORMATS` registry in `core/import/parse.ts` (detect + parse). Nothing else changes.
- **Every engine is a pure function** of `(transactions, categories, goals, today)` — trivially testable, and ready to be re-hosted behind an API, Open Banking feed, or an LLM tool interface without touching the UI.
- **Categories are data, not code**: add/rename/archive freely; the discretionary/essential flags drive the funding planner and emergency-fund sizing.
- The derived layer (`app/state/derived.ts`) recomputes all intelligence in one
  memoised pass, so the UI stays instant with years of history.

## Roadmap hooks

The architecture leaves clean seams for: Open Banking sync (replace the import
pipeline's source), investment/pension accounts (new `AccountKind`s), shared
households (scope `AppData` per member), receipt OCR (feeds `RawTransaction`),
an AI chat coach (the insight engines already produce structured, quantified
facts an LLM can narrate), and native widgets/notifications (predictions are
plain serialisable objects).
