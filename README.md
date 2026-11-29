# AMU Tuition Portal

Minimal monochrome tuition and e-payment portal with a local Mock Paystack flow.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Production build

```bash
npm run build
npm start
```

`npm start` serves the built `dist/` folder and the API from the same Express app.

## Vercel deployment

The project includes:

- `vercel.json` with `npm run build`, `dist` output, and rewrites.
- `api/index.ts` as the serverless entry point for every `/api/*` request.
- `server/app.ts` as the shared Express API app used by both local and serverless runtimes.

Deploy by importing the repository into Vercel. No environment variables are required for the mock payment flow.

### State persistence

Demo state is saved to `./.data/portal-state.json` locally and `/tmp/amu-tuition-portal-state.json` on Vercel. This keeps the payment → receipt → verification flow working across warm serverless invocations.

Because `/tmp` is instance-local on Vercel, a deployment that scales to multiple concurrent instances may not share state between them. For a fully multi-instance production deployment, replace this file-based store with a shared store such as Vercel KV or another managed database.
