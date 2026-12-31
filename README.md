# TradeCore Demo

An interactive demo of TradeCore, a wholesale and warehouse management app for Iraqi traders, with separate Iraqi dinar
and US dollar ledgers. The interface is in Arabic (right-to-left) and English (left-to-right).

Everything runs in the visitor's browser. There is no server, database or account.

## Two ways to start

A welcome screen asks each visitor how to begin:

- **Seeded demo**: a fictional wholesale company with realistic data.
- **Start from scratch**: an empty business. Every balance is zero and nothing is listed; the visitor adds warehouses,
  products, suppliers and customers, then trades in dinars and dollars.

The choice and every change stay in the visitor's own browser. «إعادة ضبط التجربة», in the bar above every screen,
deletes them after a confirmation and returns to the welcome screen.

## Two languages

The button in the bar above every screen switches between Arabic, the default, and English. The switch is immediate and
keeps half-typed forms; the choice stays in the browser, even after a reset. The sample records are translated too, while
names the visitor types are shown as typed.

In code, `t('النص العربي')` looks up the English text in `src/i18n/en.ts`. A string without a translation fails
`npm run typecheck`.

## Run it

Requires Node.js 24.

```bash
npm ci
npm run dev        # development server
npm run build      # static site in dist/
npm run preview    # serve that build
```

## Deploy to Vercel

Import the repository and keep the defaults: `vercel.json` sets the build, routing and security headers. No environment
variables are needed.

## Code

- `src/demo/engine.ts`: a mock API that applies the business rules (stock, average cost, credit limits, roles, returns)
- `src/demo/seed.ts`: the fictional data, dated relative to today
- `src/demo/storage.ts`: each visitor's chosen mode and copy of the data, in `localStorage`
- `src/demo/ModeSelectView.tsx`: the welcome screen
- `src/lib/i18n.ts`, `src/i18n/en.ts`: language switching and the English text
- `src/pages`, `src/components`: the interface

The three roles are for exploring the interface; they are not a security boundary.

The Cairo typeface is licensed under the SIL Open Font License (`public/fonts/OFL.txt`).
