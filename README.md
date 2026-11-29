# AMU Tuition Portal

Minimal monochrome tuition and e-payment portal built with **Next.js App Router** and a local Mock Paystack flow.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Production

```bash
npm run build
npm start
```

## Vercel deployment

This project is a standard Next.js app, so Vercel auto-detects it — no `vercel.json` is needed.

- Frontend: `app/layout.tsx`, `app/page.tsx`, and the existing UI under `src/`.
- API: `app/api/[...path]/route.ts` handles every `/api/*` endpoint natively.
- Build: `npm run build`
- Output: handled by Next.js/Vercel automatically.

No environment variables are required for the mock payment flow.

### State persistence

Demo state is saved to `./.data/portal-state.json` locally and `/tmp/amu-tuition-portal-state.json` on Vercel. This keeps the payment → receipt → verification flow working across warm serverless invocations.

Because `/tmp` is instance-local on Vercel, a deployment that scales to multiple concurrent instances may not share state between them. For a fully multi-instance production deployment, replace this file-based store with Vercel KV or another managed database.
