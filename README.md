# AMU Tuition Portal

A polished navy, gold, and black tuition and e-payment portal built with **Next.js App Router** and a local Mock Paystack flow.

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

This project is a standard Next.js app. `vercel.json` pins the framework preset to `nextjs`, uses `next build`, and explicitly clears the old Vite `dist` output directory override with `"outputDirectory": null`.

If an existing Vercel project still fails with `STATIC_BUILD_NO_OUT_DIR`, open **Project Settings → Build and Deployment → Output Directory** and disable the override / clear the field. A Next.js app should not use the old `dist` output directory.

- Frontend: `app/layout.tsx`, `app/page.tsx`, and the existing UI under `src/`.
- API: `app/api/[...path]/route.ts` handles every `/api/*` endpoint natively.
- Bursary fees: `POST /api/bursary/fees` publishes a new payable fee to all students or one selected student.
- Build: `npm run build`
- Output: handled by Next.js/Vercel automatically.

No environment variables are required for the mock payment flow.

### State persistence

Demo state is saved to `./.data/portal-state.json` locally and `/tmp/amu-tuition-portal-state.json` on Vercel. This keeps the payment → receipt → verification flow working across warm serverless invocations.

Because `/tmp` is instance-local on Vercel, a deployment that scales to multiple concurrent instances may not share state between them. For a fully multi-instance production deployment, replace this file-based store with Vercel KV or another managed database.
