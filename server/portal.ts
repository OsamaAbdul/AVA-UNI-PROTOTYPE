import fs from 'node:fs';
import path from 'node:path';
import { TuitionPortalEngine } from './ledgerEngine';
import type { DatabaseState } from './seedData';

const stateFilePath = process.env.VERCEL
  ? '/tmp/amu-tuition-portal-state.json'
  : path.join(process.cwd(), '.data', 'portal-state.json');

function loadPersistedState(engine: TuitionPortalEngine): void {
  try {
    if (!fs.existsSync(stateFilePath)) return;
    const parsed = JSON.parse(fs.readFileSync(stateFilePath, 'utf8')) as DatabaseState;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.receipts)) return;
    engine.state = parsed;
  } catch {
    // Ignore unreadable or stale state and fall back to seeded demo data.
  }
}

export function persistState(): void {
  try {
    fs.mkdirSync(path.dirname(stateFilePath), { recursive: true });
    fs.writeFileSync(stateFilePath, JSON.stringify(engine.state));
  } catch {
    // On read-only filesystems, keep the in-memory state only.
  }
}

export const engine = new TuitionPortalEngine();
loadPersistedState(engine);

export async function enrichAllReceipts(): Promise<void> {
  await Promise.all(engine.state.receipts.map((receipt) => engine.enrichReceiptWithQr(receipt)));
  persistState();
}
