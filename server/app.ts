import express, { type Express } from 'express';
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
    // Ignore unreadable or stale state and fall back to the seeded demo data.
  }
}

function persistState(engine: TuitionPortalEngine): void {
  try {
    fs.mkdirSync(path.dirname(stateFilePath), { recursive: true });
    fs.writeFileSync(stateFilePath, JSON.stringify(engine.state));
  } catch {
    // On read-only filesystems, keep the in-memory state only.
  }
}

export const engine = new TuitionPortalEngine();
loadPersistedState(engine);

export const app: Express = express();
app.use(express.json());

export async function enrichAllReceipts(): Promise<void> {
  await Promise.all(engine.state.receipts.map((r) => engine.enrichReceiptWithQr(r)));
  persistState(engine);
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'Ave Maria University Tuition Transparency & E-Payment Portal',
    security: 'TLS 1.3 / AES-256 / NDPA Compliant',
  });
});

app.get('/api/users', (_req, res) => {
  res.json({
    users: engine.state.users,
    sessions: engine.state.sessions,
  });
});

app.get('/api/portal/user/:userId', async (req, res) => {
  await enrichAllReceipts();
  const user = engine.state.users.find((u) => u.id === req.params.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const linkedIds = user.linkedStudentIds ?? [];
  const linkedLinks = engine.state.guardianLinks.filter((gl) => gl.guardianUserId === user.id);
  const summaries = linkedIds
    .map((id) => engine.getStudentSummary(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  res.json({
    user,
    guardianLinks: linkedLinks,
    summaries,
    sessions: engine.state.sessions,
    feeHeads: engine.state.feeHeads,
  });
});

app.get('/api/students/:studentId/summary', async (req, res) => {
  await enrichAllReceipts();
  const summary = engine.getStudentSummary(req.params.studentId);
  if (!summary) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }
  res.json(summary);
});

app.post('/api/payments/initiate', (req, res) => {
  try {
    const { studentId, payerUserId, selectedItemIds, channel } = req.body ?? {};
    const result = engine.initiatePayment({
      studentId,
      payerUserId,
      selectedItemIds,
      channel,
    });
    persistState(engine);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to initiate payment' });
  }
});

app.post('/api/payments/:transactionId/pending', (req, res) => {
  try {
    const tx = engine.advanceToPending(req.params.transactionId);
    persistState(engine);
    res.json({ transaction: tx });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Transaction update failed' });
  }
});

app.post('/api/payments/webhook', async (req, res) => {
  try {
    const { transactionRef, eventId, idempotencyKey, outcome, hmacSignature, simulateTamperedSignature } =
      req.body ?? {};
    const result = await engine.processGatewayWebhook({
      transactionRef,
      eventId,
      idempotencyKey,
      outcome: outcome ?? 'PAID',
      hmacSignature,
      simulateTamperedSignature,
    });
    persistState(engine);
    res.status(result.hmacValid ? 200 : 401).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Webhook processing failed' });
  }
});

app.get('/api/receipts/verify/:code', async (req, res) => {
  await enrichAllReceipts();
  const result = engine.verifyReceipt(decodeURIComponent(req.params.code));
  res.json(result);
});

app.get('/api/bursary/overview', async (_req, res) => {
  await enrichAllReceipts();
  res.json(engine.getBursaryOverview());
});

app.post('/api/bursary/ledger-adjustment', (req, res) => {
  try {
    const { studentId, actorUserId, type, amountNgn, description, transactionId } = req.body ?? {};
    const entry = engine.postBursaryLedgerAdjustment({
      studentId,
      actorUserId,
      type,
      amountNgn: Number(amountNgn),
      description,
      transactionId,
    });
    persistState(engine);
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ledger adjustment failed' });
  }
});

app.get('/api/bursary/export/settlement.csv', (_req, res) => {
  const csv = engine.generateSettlementCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="AMU_Bursary_T1_Settlement_Schedule.csv"'
  );
  res.send(csv);
});

app.get('/api/bursary/export/clearance.csv', (_req, res) => {
  const csv = engine.generateClearanceCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="AMU_Registry_Clearance_Sync.csv"'
  );
  res.send(csv);
});

app.post('/api/demo/reset', async (_req, res) => {
  engine.resetDemo();
  await enrichAllReceipts();
  res.json({ ok: true, message: 'Demo state restored to clean baseline.' });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});
