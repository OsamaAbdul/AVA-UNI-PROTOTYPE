import { NextResponse, type NextRequest } from 'next/server';
import type { CreateStudentFeeInput, PaymentChannel } from '../../../shared/types';
import { engine, enrichAllReceipts, persistState } from '../../../server/portal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function failure(message: string, status = 400) {
  return json({ error: message }, status);
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

function csvResponse(csv: string, filename: string) {
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const [root, second, third] = path;

  try {
    if (root === 'health') {
      return json({
        ok: true,
        service: 'Ave Maria University Tuition Transparency & E-Payment Portal',
        security: 'TLS 1.3 / AES-256 / NDPA Compliant',
      });
    }

    if (root === 'users') {
      return json({ users: engine.state.users, sessions: engine.state.sessions });
    }

    if (root === 'portal' && second === 'user' && third) {
      await enrichAllReceipts();
      const user = engine.state.users.find((u) => u.id === third);
      if (!user) return failure('User not found', 404);

      const linkedIds = user.linkedStudentIds ?? [];
      const guardianLinks = engine.state.guardianLinks.filter((gl) => gl.guardianUserId === user.id);
      const summaries = linkedIds
        .map((id) => engine.getStudentSummary(id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      return json({
        user,
        guardianLinks,
        summaries,
        sessions: engine.state.sessions,
        feeHeads: engine.state.feeHeads,
      });
    }

    if (root === 'students' && second && third === 'summary') {
      await enrichAllReceipts();
      const summary = engine.getStudentSummary(second);
      if (!summary) return failure('Student not found', 404);
      return json(summary);
    }

    if (root === 'receipts' && second === 'verify' && third) {
      await enrichAllReceipts();
      return json(engine.verifyReceipt(decodeURIComponent(third)));
    }

    if (root === 'bursary' && second === 'overview') {
      await enrichAllReceipts();
      return json(engine.getBursaryOverview());
    }

    if (root === 'bursary' && second === 'export' && third === 'settlement.csv') {
      return csvResponse(
        engine.generateSettlementCsv(),
        'AMU_Bursary_T1_Settlement_Schedule.csv'
      );
    }

    if (root === 'bursary' && second === 'export' && third === 'clearance.csv') {
      return csvResponse(
        engine.generateClearanceCsv(),
        'AMU_Registry_Clearance_Sync.csv'
      );
    }

    return failure('API route not found', 404);
  } catch (err) {
    return failure(errorMessage(err, 'Request failed'), 400);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const [root, second, third] = path;

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) ?? {};
  } catch {
    body = {};
  }

  try {
    if (root === 'payments' && second === 'initiate') {
      const result = engine.initiatePayment({
        studentId: body.studentId as string,
        payerUserId: body.payerUserId as string,
        selectedItemIds: (body.selectedItemIds ?? []) as string[],
        channel: body.channel as PaymentChannel,
      });
      persistState();
      return json(result);
    }

    if (root === 'payments' && second && third === 'pending') {
      const transaction = engine.advanceToPending(second);
      persistState();
      return json({ transaction });
    }

    if (root === 'payments' && second === 'webhook') {
      const result = await engine.processGatewayWebhook({
        transactionRef: body.transactionRef as string,
        eventId: body.eventId as string | undefined,
        idempotencyKey: body.idempotencyKey as string | undefined,
        outcome: (body.outcome ?? 'PAID') as 'PAID' | 'FAILED',
        hmacSignature: body.hmacSignature as string | undefined,
        simulateTamperedSignature: body.simulateTamperedSignature as boolean | undefined,
      });
      persistState();
      return json(result, result.hmacValid ? 200 : 401);
    }

    if (root === 'bursary' && second === 'fees') {
      const rawStudentId = body.studentId as string | undefined;
      const result = engine.createStudentFee({
        actorUserId: body.actorUserId as string,
        name: body.name as string,
        amountNgn: Number(body.amountNgn),
        dueDate: body.dueDate as string,
        bucket: body.bucket as CreateStudentFeeInput['bucket'],
        studentId: rawStudentId && rawStudentId !== 'ALL' ? rawStudentId : undefined,
      });
      persistState();
      return json(result, 201);
    }

    if (root === 'bursary' && second === 'ledger-adjustment') {
      const entry = engine.postBursaryLedgerAdjustment({
        studentId: body.studentId as string,
        actorUserId: body.actorUserId as string,
        type: body.type as 'SCHOLARSHIP_WAIVER' | 'REVERSAL',
        amountNgn: Number(body.amountNgn),
        description: body.description as string,
        transactionId: body.transactionId as string | undefined,
      });
      persistState();
      return json({ entry });
    }

    if (root === 'demo' && second === 'reset') {
      engine.resetDemo();
      await enrichAllReceipts();
      persistState();
      return json({ ok: true, message: 'Demo state restored to clean baseline.' });
    }

    return failure('API route not found', 404);
  } catch (err) {
    return failure(errorMessage(err, 'Request failed'), 400);
  }
}
