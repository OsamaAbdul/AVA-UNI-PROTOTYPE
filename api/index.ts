import type { VercelRequest, VercelResponse } from '@vercel/node';
import { app, enrichAllReceipts } from '../server/app';

// Pre-warm on cold start (Vercel runs this at module load time)
let warmed = false;
const warmup = enrichAllReceipts().then(() => { warmed = true; }).catch(() => { warmed = true; });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!warmed) await warmup;
  return app(req as any, res as any);
}
