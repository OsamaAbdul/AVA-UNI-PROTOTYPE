import type { VercelRequest, VercelResponse } from '@vercel/node';
import { app, enrichAllReceipts } from '../server/app';

let warmup: Promise<void> | null = null;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  warmup ??= enrichAllReceipts().catch(() => undefined);
  await warmup;
  return app(req as any, res as any);
}
