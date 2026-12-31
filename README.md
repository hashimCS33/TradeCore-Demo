# TradeCore Demo

An interactive demo of TradeCore, a wholesale and warehouse management app for Iraqi traders: Arabic, right-to-left,
with separate Iraqi dinar and US dollar ledgers.

Everything runs in the visitor's browser. There is no server, database or account, all the data is fictional, and
each visitor's changes stay in their own browser until they press «إعادة ضبط البيانات».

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
- `src/demo/storage.ts`: each visitor's copy, in `localStorage`
- `src/pages`, `src/components`: the interface

The three roles are for exploring the interface; they are not a security boundary.

The Cairo typeface is licensed under the SIL Open Font License (`public/fonts/OFL.txt`).
