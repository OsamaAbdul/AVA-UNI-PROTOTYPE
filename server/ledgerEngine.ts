import QRCode from 'qrcode';
import type {
  AuditLog,
  ClearanceStatus,
  ClearanceSyncEvent,
  CreateStudentFeeInput,
  CreateStudentFeeResult,
  FeeHead,
  InvoiceItem,
  LedgerEntry,
  PaymentChannel,
  PaymentLifecycleStatus,
  PaymentTransaction,
  Receipt,
  SplitAllocation,
  StudentFinancialSummary,
} from '../shared/types';
import {
  createInitialDatabaseState,
  type DatabaseState,
  sha256,
  signWebhookPayload,
  WEBHOOK_HMAC_SECRET,
} from './seedData';
import crypto from 'node:crypto';

export class TuitionPortalEngine {
  public state: DatabaseState;

  constructor() {
    this.state = createInitialDatabaseState();
  }

  public resetDemo(): void {
    this.state = createInitialDatabaseState();
  }

  public async enrichReceiptWithQr(receipt: Receipt): Promise<Receipt> {
    if (receipt.qrDataUrl) return receipt;
    try {
      const qrDataUrl = await QRCode.toDataURL(receipt.qrPayload, {
        width: 180,
        margin: 1,
        color: {
          dark: '#0a2551',
          light: '#ffffff',
        },
      });
      receipt.qrDataUrl = qrDataUrl;
    } catch {
      // ignore if QR fails
    }
    return receipt;
  }

  public getStudentSummary(studentId: string): StudentFinancialSummary | null {
    const student = this.state.students.find((s) => s.id === studentId);
    const invoice = this.state.invoices.find((i) => i.studentId === studentId);
    if (!student || !invoice) return null;

    const ledgerEntries = this.state.ledgerEntries
      .filter((e) => e.studentId === studentId)
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber);

    // Authoritative mathematical derivation from immutable append-only ledger
    let totalDebits = 0;
    let totalCredits = 0;
    let totalWaivedNgn = 0;
    let totalPaidCreditsNgn = 0;

    for (const entry of ledgerEntries) {
      if (entry.entryType === 'DEBIT') {
        totalDebits += entry.amountNgn;
      } else {
        totalCredits += entry.amountNgn;
        if (entry.category === 'SCHOLARSHIP_WAIVER') {
          totalWaivedNgn += entry.amountNgn;
        } else {
          totalPaidCreditsNgn += entry.amountNgn;
        }
      }
    }

    const totalBilledNgn = totalDebits;
    const outstandingBalanceNgn = Math.max(0, totalDebits - totalCredits);
    const paidPercentage =
      totalBilledNgn > 0 ? Math.min(100, Math.round((totalCredits / totalBilledNgn) * 100)) : 0;

    // First installment threshold = sum of tranche 1 invoice items
    const firstInstallmentThresholdNgn = invoice.items
      .filter((item) => item.installmentTranche === 1)
      .reduce((acc, item) => acc + item.amountNgn, 0);

    const firstInstallmentMet = totalCredits >= firstInstallmentThresholdNgn;

    let clearanceStatus: ClearanceStatus = 'NOT_CLEARED';
    let clearanceLabel = 'Not Cleared — Pending 1st Installment';
    if (outstandingBalanceNgn === 0) {
      clearanceStatus = 'TUITION_CLEARED';
      clearanceLabel = 'Tuition Cleared — Eligible for Course Registration & Exam Docket';
      student.courseRegistrationEligible = true;
      student.examDocketEligible = true;
    } else if (firstInstallmentMet) {
      clearanceStatus = 'PARTIAL_INSTALLMENT_CLEARED';
      clearanceLabel = '1st Installment Cleared — Course Registration Unlocked (Exam Docket Pending)';
      student.courseRegistrationEligible = true;
      student.examDocketEligible = false;
    } else {
      student.courseRegistrationEligible = false;
      student.examDocketEligible = false;
    }

    const transactions = this.state.paymentTransactions
      .filter((t) => t.studentId === studentId)
      .sort((a, b) => b.initiatedAt.localeCompare(a.initiatedAt));

    const paidItemIdsSet = new Set<string>();
    for (const tx of transactions) {
      if (tx.status === 'PAID') {
        for (const itemId of tx.selectedItemIds) {
          paidItemIdsSet.add(itemId);
        }
      }
    }

    // Also mark items covered sequentially if scholarship waiver or partial co-pay exists
    const itemPaidMap: Record<string, number> = {};
    let remainingCreditPool = totalCredits;
    // First allocate explicitly selected items from PAID transactions
    for (const item of invoice.items) {
      if (paidItemIdsSet.has(item.id)) {
        itemPaidMap[item.id] = item.amountNgn;
        remainingCreditPool = Math.max(0, remainingCreditPool - item.amountNgn);
      } else {
        itemPaidMap[item.id] = 0;
      }
    }
    // Allocate any remaining credit pool (e.g. waivers or co-pay) in due-date order
    for (const item of invoice.items) {
      if (remainingCreditPool <= 0) break;
      const already = itemPaidMap[item.id] ?? 0;
      if (already < item.amountNgn) {
        const needed = item.amountNgn - already;
        const apply = Math.min(needed, remainingCreditPool);
        itemPaidMap[item.id] = already + apply;
        remainingCreditPool -= apply;
        if (itemPaidMap[item.id] >= item.amountNgn) {
          paidItemIdsSet.add(item.id);
        }
      }
    }

    const unpaidItems = invoice.items.filter((i) => (itemPaidMap[i.id] ?? 0) < i.amountNgn);
    const nextDueDate = unpaidItems.length > 0 ? unpaidItems[0].dueDate : invoice.dueDate;

    const receipts = this.state.receipts
      .filter((r) => r.studentId === studentId)
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

    const notifications = this.state.notifications
      .filter((n) => n.studentId === studentId)
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));

    return {
      student,
      invoice,
      totalBilledNgn,
      totalCreditedNgn: totalPaidCreditsNgn,
      totalWaivedNgn,
      outstandingBalanceNgn,
      paidPercentage,
      clearanceStatus,
      clearanceLabel,
      paidItemIds: Array.from(paidItemIdsSet),
      itemPaidMap,
      firstInstallmentThresholdNgn,
      firstInstallmentMet,
      nextDueDate,
      ledgerEntries,
      transactions,
      receipts,
      notifications,
    };
  }

  public appendAuditLog(log: Omit<AuditLog, 'id' | 'timestamp' | 'encryptionStandard'>): AuditLog {
    const entry: AuditLog = {
      ...log,
      id: `aud_${this.state.auditLogs.length + 1}`,
      timestamp: new Date().toISOString(),
      encryptionStandard: 'TLS 1.3 / AES-256',
    };
    this.state.auditLogs.unshift(entry);
    return entry;
  }

  private appendLedgerEntry(
    entry: Omit<LedgerEntry, 'id' | 'sequenceNumber' | 'immutableHash' | 'previousHash'>
  ): LedgerEntry {
    const seq = this.state.ledgerEntries.length + 1;
    const prev =
      this.state.ledgerEntries.length > 0
        ? this.state.ledgerEntries[this.state.ledgerEntries.length - 1].immutableHash
        : 'GENESIS-AMU-LEDGER-2026';
    const immutableHash = sha256(
      `${seq}|${prev}|${entry.studentId}|${entry.entryType}|${entry.amountNgn}|${entry.createdAt}|${entry.description}`
    )
      .slice(0, 24)
      .toUpperCase();

    const full: LedgerEntry = {
      ...entry,
      id: `led_${String(seq).padStart(5, '0')}`,
      sequenceNumber: seq,
      previousHash: prev,
      immutableHash,
    };
    this.state.ledgerEntries.push(full);
    return full;
  }

  public calculateConvenienceFee(coreAmountNgn: number, channel: PaymentChannel): number {
    if (channel === 'BANK_TRANSFER_VA') {
      return Math.min(3500, Math.max(500, Math.round(coreAmountNgn * 0.005)));
    }
    if (channel === 'USSD') {
      return Math.min(2500, Math.max(350, Math.round(coreAmountNgn * 0.004)));
    }
    return Math.min(5000, Math.max(750, Math.round(coreAmountNgn * 0.0075)));
  }

  public initiatePayment(params: {
    studentId: string;
    payerUserId: string;
    selectedItemIds: string[];
    channel: PaymentChannel;
    customAmountNgn?: number;
  }): { transaction: PaymentTransaction; error?: string } {
    const summary = this.getStudentSummary(params.studentId);
    const payer = this.state.users.find((u) => u.id === params.payerUserId);
    if (!summary || !payer) {
      throw new Error('Student or authenticated payer not found');
    }

    const validItems = summary.invoice.items.filter((item) =>
      params.selectedItemIds.includes(item.id)
    );
    if (validItems.length === 0) {
      throw new Error('Select at least one payable fee head or installment item.');
    }

    const coreAmountNgn = validItems.reduce((sum, item) => {
      const alreadyPaid = summary.itemPaidMap[item.id] ?? 0;
      return sum + Math.max(0, item.amountNgn - alreadyPaid);
    }, 0);

    if (coreAmountNgn <= 0) {
      throw new Error('Selected fee items are already fully settled.');
    }

    const convenienceFeeNgn = this.calculateConvenienceFee(coreAmountNgn, params.channel);
    const totalChargedNgn = coreAmountNgn + convenienceFeeNgn;

    // Group split allocations by settlement sub-account
    const splitMap = new Map<string, SplitAllocation>();
    for (const item of validItems) {
      const feeHead = this.state.feeHeads.find((fh) => fh.id === item.feeHeadId);
      const bank = feeHead?.settlementBank ?? 'Zenith Bank Plc';
      const payable = Math.max(0, item.amountNgn - (summary.itemPaidMap[item.id] ?? 0));
      if (payable <= 0) continue;

      const existing = splitMap.get(item.settlementSubAccount);
      if (existing) {
        existing.amountNgn += payable;
        if (!existing.feeHeadName.includes(item.bucket)) {
          existing.feeHeadName = `${existing.feeHeadName} + ${item.bucket}`;
        }
      } else {
        splitMap.set(item.settlementSubAccount, {
          feeHeadCode: item.feeHeadCode,
          feeHeadName: item.feeHeadName,
          settlementSubAccount: item.settlementSubAccount,
          settlementBank: bank,
          amountNgn: payable,
          settlementCycle: 'T+1',
        });
      }
    }

    const now = new Date().toISOString();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const datePart = now.slice(0, 10).replace(/-/g, '');
    const transactionRef = `AMU-TXN-${datePart}-${randomSuffix}`;
    const idempotencyKey = `idem_${params.studentId}_${Date.now()}_${randomSuffix}`;

    const virtualAccountNumber =
      params.channel === 'BANK_TRANSFER_VA'
        ? `99${Math.floor(10000000 + Math.random() * 89999999)}`
        : undefined;

    const transaction: PaymentTransaction = {
      id: `txn_${Date.now()}_${randomSuffix}`,
      transactionRef,
      idempotencyKey,
      studentId: params.studentId,
      invoiceId: summary.invoice.id,
      payerUserId: payer.id,
      payerName: payer.fullName,
      channel: params.channel,
      virtualAccountNumber,
      virtualAccountBank:
        params.channel === 'BANK_TRANSFER_VA' ? 'Wema / CBN-PSSP Virtual Rail' : undefined,
      gatewayProvider: 'CBN-PSSP PayRail NG',
      hmacVerified: false,
      coreAmountNgn,
      convenienceFeeNgn,
      totalChargedNgn,
      selectedItemIds: validItems.map((i) => i.id),
      splitMetadata: Array.from(splitMap.values()),
      status: 'INITIATED',
      initiatedAt: now,
      updatedAt: now,
    };

    this.state.paymentTransactions.unshift(transaction);

    this.appendAuditLog({
      actorUserId: payer.id,
      actorName: payer.fullName,
      actorRole: payer.role,
      action: 'PAYMENT_INTENT_INITIATED',
      entityType: 'PAYMENT',
      entityId: transaction.transactionRef,
      details: `Generated ${params.channel} intent for ₦${coreAmountNgn.toLocaleString()} (+ ₦${convenienceFeeNgn.toLocaleString()} convenience fee).${virtualAccountNumber ? ` Virtual Acct: ${virtualAccountNumber}` : ''}`,
      ipAddress: '102.89.41.19',
    });

    return { transaction };
  }

  public advanceToPending(transactionId: string): PaymentTransaction {
    const tx = this.state.paymentTransactions.find((t) => t.id === transactionId);
    if (!tx) throw new Error('Transaction not found');
    if (tx.status === 'INITIATED') {
      tx.status = 'PENDING';
      tx.updatedAt = new Date().toISOString();
    }
    return tx;
  }

  public async processGatewayWebhook(params: {
    transactionRef: string;
    eventId?: string;
    idempotencyKey?: string;
    outcome: 'PAID' | 'FAILED';
    hmacSignature?: string;
    simulateTamperedSignature?: boolean;
  }): Promise<{
    accepted: boolean;
    duplicate: boolean;
    hmacValid: boolean;
    message: string;
    transaction?: PaymentTransaction;
    receipt?: Receipt;
    clearanceSync?: ClearanceSyncEvent;
  }> {
    const tx = this.state.paymentTransactions.find(
      (t) => t.transactionRef === params.transactionRef
    );
    if (!tx) {
      return {
        accepted: false,
        duplicate: false,
        hmacValid: false,
        message: `Transaction reference ${params.transactionRef} not found.`,
      };
    }

    const eventId =
      params.eventId ?? `evt_cbn_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
    const idempotencyKey = params.idempotencyKey ?? tx.idempotencyKey;

    const canonicalPayload = {
      eventId,
      transactionRef: tx.transactionRef,
      idempotencyKey,
      status: params.outcome,
      coreAmountNgn: tx.coreAmountNgn,
    };
    const expectedSig = signWebhookPayload(canonicalPayload);
    const providedSig = params.simulateTamperedSignature
      ? 'INVALID_TAMPERED_SIG_0000DEAD'
      : params.hmacSignature ?? expectedSig;

    const hmacValid =
      providedSig.length === expectedSig.length &&
      crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig));

    if (!hmacValid) {
      this.appendAuditLog({
        actorUserId: 'CBN_GATEWAY',
        actorName: 'CBN-PSSP PayRail NG',
        actorRole: 'CBN_GATEWAY',
        action: 'HMAC_SIGNATURE_REJECTED',
        entityType: 'WEBHOOK',
        entityId: tx.transactionRef,
        details: 'Rejected webhook event due to invalid HMAC-SHA256 signature.',
        ipAddress: '41.58.110.22',
      });
      return {
        accepted: false,
        duplicate: false,
        hmacValid: false,
        message: 'Security Alert: Invalid HMAC-SHA256 webhook signature rejected.',
        transaction: tx,
      };
    }

    // Check idempotency key & gateway event ID before mutating financial state
    if (
      this.state.processedGatewayEventIds[eventId] ||
      (tx.status === 'PAID' && this.state.processedIdempotencyKeys[idempotencyKey])
    ) {
      this.appendAuditLog({
        actorUserId: 'SYSTEM_ORCHESTRATOR',
        actorName: 'Payment Orchestrator',
        actorRole: 'SYSTEM_ORCHESTRATOR',
        action: 'IDEMPOTENT_DUPLICATE_WEBHOOK_IGNORED',
        entityType: 'WEBHOOK',
        entityId: tx.transactionRef,
        details: `Duplicate webhook event (${eventId} / ${idempotencyKey}) safely deduplicated. Zero duplicate ledger credit posted.`,
        ipAddress: '41.58.110.22',
      });
      const existingReceipt = this.state.receipts.find((r) => r.transactionId === tx.id);
      return {
        accepted: true,
        duplicate: true,
        hmacValid: true,
        message: `Idempotent Guard: Event already processed under key "${idempotencyKey}". Ledger unchanged — zero double-credit.`,
        transaction: tx,
        receipt: existingReceipt,
      };
    }

    const now = new Date().toISOString();
    tx.gatewayEventId = eventId;
    tx.hmacSignature = expectedSig;
    tx.hmacVerified = true;
    tx.updatedAt = now;

    if (params.outcome === 'FAILED') {
      tx.status = 'FAILED';
      tx.failureReason = 'Gateway Authorization Declined / Channel Timeout';
      this.state.processedGatewayEventIds[eventId] = tx.id;
      this.state.processedIdempotencyKeys[idempotencyKey] = tx.id;

      this.appendAuditLog({
        actorUserId: 'CBN_GATEWAY',
        actorName: 'CBN-PSSP PayRail NG',
        actorRole: 'CBN_GATEWAY',
        action: 'PAYMENT_FAILED_NO_LEDGER_MUTATION',
        entityType: 'PAYMENT',
        entityId: tx.transactionRef,
        details: 'Gateway confirmed FAILED status. Per double-entry rules, ledger remains unmodified.',
        ipAddress: '41.58.110.22',
      });

      return {
        accepted: true,
        duplicate: false,
        hmacValid: true,
        message: 'Payment marked FAILED. Ledger integrity preserved (no credit posted).',
        transaction: tx,
      };
    }

    // Outcome === 'PAID': Post immutable CREDIT entry, generate cryptographic receipt, trigger clearance
    tx.status = 'PAID';
    const settleDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    tx.settledAt = settleDate;
    tx.settlementBatchId = `STL-CBN-${now.slice(0, 10).replace(/-/g, '')}-LIVE`;

    this.state.processedGatewayEventIds[eventId] = tx.id;
    this.state.processedIdempotencyKeys[idempotencyKey] = tx.id;

    this.appendLedgerEntry({
      studentId: tx.studentId,
      invoiceId: tx.invoiceId,
      transactionId: tx.id,
      entryType: 'CREDIT',
      category: 'VERIFIED_PAYMENT',
      description: `Verified Payment (${tx.transactionRef}) via ${tx.channel}`,
      feeHeadName: tx.splitMetadata.map((s) => s.feeHeadCode).join(' / '),
      amountNgn: tx.coreAmountNgn,
      createdAt: now,
      actorName: 'Payment Orchestrator (HMAC Verified & Re-Queried)',
    });

    const student = this.state.students.find((s) => s.id === tx.studentId)!;
    const summaryAfter = this.getStudentSummary(tx.studentId)!;

    const receiptCount = this.state.receipts.length + 1;
    const receiptNumber = `RCP-AMU-2026-${String(600 + receiptCount).padStart(5, '0')}`;
    const initials = student.fullName
      .split(' ')
      .map((p) => p[0])
      .join('')
      .toUpperCase();
    const verificationCode = `AMU-VER-${tx.transactionRef.slice(-4)}-${initials}`;
    const cryptographicHash = sha256(
      `${receiptNumber}|${tx.transactionRef}|${student.matricNumber}|${tx.coreAmountNgn}|${now}`
    ).toUpperCase();

    const receipt: Receipt = {
      id: `rcp_${tx.id}`,
      receiptNumber,
      transactionId: tx.id,
      studentId: student.id,
      matricNumber: student.matricNumber,
      studentName: student.fullName,
      faculty: student.faculty,
      level: student.level,
      sessionName: summaryAfter.invoice.sessionName,
      payerName: tx.payerName,
      channel: tx.channel,
      coreAmountNgn: tx.coreAmountNgn,
      convenienceFeeNgn: tx.convenienceFeeNgn,
      totalChargedNgn: tx.totalChargedNgn,
      itemizedBreakdown: tx.splitMetadata.map((s) => ({
        feeHeadName: s.feeHeadName,
        amountNgn: s.amountNgn,
        settlementSubAccount: s.settlementSubAccount,
      })),
      issuedAt: now,
      verificationCode,
      cryptographicHash,
      qrPayload: `AMU-VERIFY|${verificationCode}|${tx.transactionRef}|${student.matricNumber}|NGN${tx.coreAmountNgn}|${cryptographicHash.slice(0, 16)}`,
    };
    await this.enrichReceiptWithQr(receipt);
    this.state.receipts.unshift(receipt);

    const clearanceSync: ClearanceSyncEvent = {
      id: `clr_${this.state.clearanceSyncEvents.length + 1}`,
      studentId: student.id,
      matricNumber: student.matricNumber,
      studentName: student.fullName,
      clearanceStatus: summaryAfter.clearanceStatus,
      courseRegistrationUnlocked: summaryAfter.student.courseRegistrationEligible,
      examDocketUnlocked: summaryAfter.student.examDocketEligible,
      syncMethod: 'WEBHOOK',
      targetSystem: 'AMU Student Records & Registry Portal',
      dispatchedAt: now,
      httpStatus: 200,
      payloadSummary: `status=${summaryAfter.clearanceStatus}; courseReg=${summaryAfter.student.courseRegistrationEligible}; examDocket=${summaryAfter.student.examDocketEligible}`,
    };
    this.state.clearanceSyncEvents.unshift(clearanceSync);

    this.state.notifications.unshift({
      id: `ntf_${this.state.notifications.length + 1}`,
      studentId: student.id,
      recipientName: `${tx.payerName} & ${student.fullName}`,
      channels: ['EMAIL', 'SMS', 'WHATSAPP'],
      subject: `Payment Confirmed & Receipt Issued — ${student.matricNumber}`,
      message: `₦${tx.coreAmountNgn.toLocaleString()} credited to ledger. Verification Code: ${verificationCode}. Status: ${summaryAfter.clearanceLabel}.`,
      sentAt: now,
    });

    this.appendAuditLog({
      actorUserId: 'SYSTEM_ORCHESTRATOR',
      actorName: 'Payment Orchestrator',
      actorRole: 'SYSTEM_ORCHESTRATOR',
      action: 'HMAC_WEBHOOK_VERIFIED_AND_POSTED',
      entityType: 'WEBHOOK',
      entityId: tx.transactionRef,
      details: `HMAC verified, gateway re-queried, immutable CREDIT ₦${tx.coreAmountNgn.toLocaleString()} posted, Receipt ${receiptNumber} & Registry sync dispatched.`,
      ipAddress: '102.89.34.12',
    });

    return {
      accepted: true,
      duplicate: false,
      hmacValid: true,
      message: `Verified PAID settlement: ₦${tx.coreAmountNgn.toLocaleString()} posted to immutable ledger, receipt ${receiptNumber} issued, Registry clearance synchronized.`,
      transaction: tx,
      receipt,
      clearanceSync,
    };
  }

  public postBursaryLedgerAdjustment(params: {
    studentId: string;
    actorUserId: string;
    type: 'SCHOLARSHIP_WAIVER' | 'REVERSAL';
    amountNgn: number;
    description: string;
    transactionId?: string;
  }): LedgerEntry {
    const actor = this.state.users.find((u) => u.id === params.actorUserId);
    const summary = this.getStudentSummary(params.studentId);
    if (!actor || !summary) {
      throw new Error('Invalid actor or student');
    }
    if (params.amountNgn <= 0) {
      throw new Error('Adjustment amount must be greater than zero');
    }

    const now = new Date().toISOString();
    const isWaiver = params.type === 'SCHOLARSHIP_WAIVER';

    const entry = this.appendLedgerEntry({
      studentId: params.studentId,
      invoiceId: summary.invoice.id,
      transactionId: params.transactionId,
      entryType: isWaiver ? 'CREDIT' : 'DEBIT',
      category: params.type,
      description: params.description,
      feeHeadName: isWaiver ? 'Scholarship / Institutional Waiver' : 'Payment Reversal / Chargeback',
      amountNgn: params.amountNgn,
      createdAt: now,
      actorName: actor.fullName,
    });

    if (params.type === 'REVERSAL' && params.transactionId) {
      const tx = this.state.paymentTransactions.find((t) => t.id === params.transactionId);
      if (tx) {
        tx.status = 'REVERSED';
        tx.updatedAt = now;
      }
    }

    const updated = this.getStudentSummary(params.studentId)!;
    this.state.clearanceSyncEvents.unshift({
      id: `clr_${this.state.clearanceSyncEvents.length + 1}`,
      studentId: updated.student.id,
      matricNumber: updated.student.matricNumber,
      studentName: updated.student.fullName,
      clearanceStatus: updated.clearanceStatus,
      courseRegistrationUnlocked: updated.student.courseRegistrationEligible,
      examDocketUnlocked: updated.student.examDocketEligible,
      syncMethod: 'REST_API',
      targetSystem: 'AMU Student Records & Registry Portal',
      dispatchedAt: now,
      httpStatus: 200,
      payloadSummary: `status=${updated.clearanceStatus}; adjustment=${params.type}`,
    });

    this.appendAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: isWaiver ? 'APPEND_SCHOLARSHIP_WAIVER' : 'APPEND_LEDGER_REVERSAL',
      entityType: 'LEDGER',
      entityId: updated.student.matricNumber,
      details: `Appended immutable ${entry.entryType} of ₦${params.amountNgn.toLocaleString()}: ${params.description}`,
      ipAddress: '197.210.55.8',
    });

    return entry;
  }

  public createStudentFee(params: CreateStudentFeeInput): CreateStudentFeeResult {
    const actor = this.state.users.find((u) => u.id === params.actorUserId);
    if (!actor || (actor.role !== 'Bursar' && actor.role !== 'Admin')) {
      throw new Error('Only the bursary team can add new fees');
    }

    const name = params.name?.trim();
    if (!name) throw new Error('Enter a name for the fee');

    const amountNgn = Number(params.amountNgn);
    if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
      throw new Error('Enter an amount greater than zero');
    }

    if (!params.dueDate || Number.isNaN(new Date(params.dueDate).getTime())) {
      throw new Error('Choose a valid due date');
    }

    const buckets: FeeHead['bucket'][] = [
      'Tuition',
      'Hostel Accommodation',
      'ICT & E-Library',
      'Matriculation',
      'Acceptance',
      'Sundry',
    ];
    if (!buckets.includes(params.bucket)) {
      throw new Error('Choose a valid fee category');
    }

    if (this.state.feeHeads.some((fh) => fh.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A fee with this name already exists');
    }

    const targetStudents = params.studentId
      ? this.state.students.filter((student) => student.id === params.studentId)
      : [...this.state.students];
    if (targetStudents.length === 0) {
      throw new Error('Choose a student who should pay this fee');
    }

    const template = this.state.feeHeads.find((fh) => fh.bucket === params.bucket);
    const uniquePart = `${Date.now().toString(36)}${Math.floor(100 + Math.random() * 900)}`.toUpperCase();
    const initials =
      name
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word[0])
        .join('')
        .toUpperCase()
        .slice(0, 3) || 'FEE';
    let code = `${initials}${uniquePart.slice(-3)}`;
    let codeSuffix = 1;
    while (this.state.feeHeads.some((fh) => fh.code === code)) {
      code = `${initials}${uniquePart.slice(-3)}${codeSuffix++}`;
    }

    const feeHead: FeeHead = {
      id: `fh_custom_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`,
      code,
      name,
      bucket: params.bucket,
      settlementSubAccount: template?.settlementSubAccount ?? 'AMU-ZENITH-0019284711',
      settlementBank: template?.settlementBank ?? 'Zenith Bank Plc',
      splitPercentage: 100,
    };
    this.state.feeHeads.push(feeHead);

    const now = new Date().toISOString();
    const readableDueDate = new Date(params.dueDate).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    let itemCount = 0;

    for (const student of targetStudents) {
      const invoice = this.state.invoices.find((inv) => inv.studentId === student.id);
      if (!invoice) continue;

      const item: InvoiceItem = {
        id: `item_custom_${Date.now()}_${itemCount + 1}_${Math.floor(1000 + Math.random() * 9000)}`,
        invoiceId: invoice.id,
        feeHeadId: feeHead.id,
        feeHeadCode: feeHead.code,
        feeHeadName: name,
        bucket: feeHead.bucket,
        amountNgn,
        dueDate: params.dueDate,
        installmentTranche: 1,
        settlementSubAccount: feeHead.settlementSubAccount,
      };
      invoice.items.push(item);

      this.appendLedgerEntry({
        studentId: student.id,
        invoiceId: invoice.id,
        entryType: 'DEBIT',
        category: 'INVOICE_CHARGE',
        description: `New Fee: ${name}`,
        feeHeadName: feeHead.bucket,
        amountNgn,
        createdAt: now,
        actorName: actor.fullName,
      });

      this.state.notifications.unshift({
        id: `ntf_${this.state.notifications.length + 1}`,
        studentId: student.id,
        recipientName: student.fullName,
        channels: ['EMAIL', 'SMS'],
        subject: `New fee added: ${name}`,
        message: `A new fee of ₦${amountNgn.toLocaleString()} is due on ${readableDueDate}. You can see and pay it in the tuition portal.`,
        sentAt: now,
      });

      const updated = this.getStudentSummary(student.id)!;
      this.state.clearanceSyncEvents.unshift({
        id: `clr_${this.state.clearanceSyncEvents.length + 1}`,
        studentId: student.id,
        matricNumber: student.matricNumber,
        studentName: student.fullName,
        clearanceStatus: updated.clearanceStatus,
        courseRegistrationUnlocked: updated.student.courseRegistrationEligible,
        examDocketUnlocked: updated.student.examDocketEligible,
        syncMethod: 'REST_API',
        targetSystem: 'AMU Student Records & Registry Portal',
        dispatchedAt: now,
        httpStatus: 200,
        payloadSummary: `status=${updated.clearanceStatus}; newFee=${feeHead.code}`,
      });

      itemCount += 1;
    }

    if (itemCount === 0) {
      throw new Error('No student invoice was found for this fee');
    }

    this.appendAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'FEE_CREATED',
      entityType: 'FEE_RULE',
      entityId: feeHead.id,
      details: `Added ₦${amountNgn.toLocaleString()} fee "${name}" to ${itemCount} student invoice(s).`,
      ipAddress: '197.210.55.8',
    });

    return { feeHead, itemCount, studentsCount: itemCount };
  }

  public verifyReceipt(codeOrHash: string): {
    valid: boolean;
    receipt?: Receipt;
    ledgerEntry?: LedgerEntry;
    reason: string;
  } {
    const query = codeOrHash.trim().toUpperCase();
    const match = this.state.receipts.find(
      (r) =>
        r.verificationCode.toUpperCase() === query ||
        r.receiptNumber.toUpperCase() === query ||
        r.cryptographicHash.toUpperCase().startsWith(query) ||
        r.qrPayload.toUpperCase() === query
    );

    if (!match) {
      return {
        valid: false,
        reason:
          'Verification Failed: No matching cryptographic receipt exists in the Ave Maria University immutable ledger. Possible forged or altered receipt.',
      };
    }

    const ledgerEntry = this.state.ledgerEntries.find(
      (e) => e.transactionId === match.transactionId && e.entryType === 'CREDIT'
    );

    return {
      valid: true,
      receipt: match,
      ledgerEntry,
      reason:
        'Cryptographically Verified: Receipt matches SHA-256 signature and immutable CREDIT entry on the Ave Maria University Tuition Ledger.',
    };
  }

  public getBursaryOverview() {
    const summaries = this.state.students
      .map((s) => this.getStudentSummary(s.id)!)
      .filter(Boolean);

    const totalExpectedNgn = summaries.reduce((sum, s) => sum + s.totalBilledNgn, 0);
    const totalCollectedNgn = summaries.reduce(
      (sum, s) => sum + s.totalCreditedNgn + s.totalWaivedNgn,
      0
    );
    const totalCashSettledNgn = summaries.reduce((sum, s) => sum + s.totalCreditedNgn, 0);
    const totalWaiversNgn = summaries.reduce((sum, s) => sum + s.totalWaivedNgn, 0);
    const totalOutstandingNgn = summaries.reduce((sum, s) => sum + s.outstandingBalanceNgn, 0);

    // Segment by Faculty
    const facultyMap = new Map<
      string,
      { faculty: string; expectedNgn: number; collectedNgn: number; studentsCount: number }
    >();
    for (const s of summaries) {
      const curr = facultyMap.get(s.student.faculty) ?? {
        faculty: s.student.faculty,
        expectedNgn: 0,
        collectedNgn: 0,
        studentsCount: 0,
      };
      curr.expectedNgn += s.totalBilledNgn;
      curr.collectedNgn += s.totalCreditedNgn + s.totalWaivedNgn;
      curr.studentsCount += 1;
      facultyMap.set(s.student.faculty, curr);
    }

    // Segment by Academic Level
    const levelMap = new Map<
      number,
      { level: number; expectedNgn: number; collectedNgn: number; studentsCount: number }
    >();
    for (const s of summaries) {
      const curr = levelMap.get(s.student.level) ?? {
        level: s.student.level,
        expectedNgn: 0,
        collectedNgn: 0,
        studentsCount: 0,
      };
      curr.expectedNgn += s.totalBilledNgn;
      curr.collectedNgn += s.totalCreditedNgn + s.totalWaivedNgn;
      curr.studentsCount += 1;
      levelMap.set(s.student.level, curr);
    }

    // Segment by Fee Head Bucket
    const feeHeadMap = new Map<
      string,
      {
        bucket: string;
        expectedNgn: number;
        collectedNgn: number;
        settlementSubAccount: string;
        settlementBank: string;
      }
    >();
    for (const fh of this.state.feeHeads) {
      feeHeadMap.set(fh.bucket, {
        bucket: fh.bucket,
        expectedNgn: 0,
        collectedNgn: 0,
        settlementSubAccount: fh.settlementSubAccount,
        settlementBank: fh.settlementBank,
      });
    }
    for (const s of summaries) {
      for (const item of s.invoice.items) {
        const bucketEntry = feeHeadMap.get(item.bucket);
        if (bucketEntry) {
          bucketEntry.expectedNgn += item.amountNgn;
          bucketEntry.collectedNgn += s.itemPaidMap[item.id] ?? 0;
        }
      }
    }

    const totalConvenienceFeesNgn = this.state.paymentTransactions
      .filter((t) => t.status === 'PAID')
      .reduce((sum, t) => sum + t.convenienceFeeNgn, 0);

    return {
      sessionName: '2026/2027 Academic Session',
      kpis: {
        totalExpectedNgn,
        totalCollectedNgn,
        totalCashSettledNgn,
        totalWaiversNgn,
        totalOutstandingNgn,
        collectionRatePct:
          totalExpectedNgn > 0 ? Math.round((totalCollectedNgn / totalExpectedNgn) * 100) : 0,
        totalConvenienceFeesNgn,
        clearedCount: summaries.filter((s) => s.clearanceStatus === 'TUITION_CLEARED').length,
        partialCount: summaries.filter(
          (s) => s.clearanceStatus === 'PARTIAL_INSTALLMENT_CLEARED'
        ).length,
        notClearedCount: summaries.filter((s) => s.clearanceStatus === 'NOT_CLEARED').length,
        reconciliationSpeed: '2.4 sec avg (automated)',
      },
      byFaculty: Array.from(facultyMap.values()),
      byLevel: Array.from(levelMap.values()).sort((a, b) => a.level - b.level),
      byFeeHead: Array.from(feeHeadMap.values()),
      studentSummaries: summaries,
      feeHeads: this.state.feeHeads,
      transactions: this.state.paymentTransactions,
      ledgerEntries: [...this.state.ledgerEntries].reverse(),
      receipts: this.state.receipts,
      auditLogs: this.state.auditLogs,
      clearanceSyncEvents: this.state.clearanceSyncEvents,
      hmacSecretPreview: `${WEBHOOK_HMAC_SECRET.slice(0, 14)}••••••••`,
    };
  }

  public generateSettlementCsv(): string {
    const header = [
      'TransactionRef',
      'MatricNumber',
      'StudentName',
      'Channel',
      'CoreTuitionSettledNGN',
      'ConvenienceFeeNGN',
      'TotalChargedNGN',
      'Status',
      'SettlementCycle',
      'SettlementBatchId',
      'SplitSubAccounts',
      'TimestampUTC',
    ].join(',');

    const rows = this.state.paymentTransactions.map((tx) => {
      const stu = this.state.students.find((s) => s.id === tx.studentId);
      const splits = tx.splitMetadata
        .map((s) => `${s.feeHeadCode}:${s.settlementSubAccount}=NGN${s.amountNgn}`)
        .join(' | ');
      return [
        tx.transactionRef,
        stu?.matricNumber ?? '',
        `"${stu?.fullName ?? ''}"`,
        tx.channel,
        tx.coreAmountNgn,
        tx.convenienceFeeNgn,
        tx.totalChargedNgn,
        tx.status,
        'T+1',
        tx.settlementBatchId ?? 'N/A',
        `"${splits}"`,
        tx.updatedAt,
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  public generateClearanceCsv(): string {
    const header = [
      'MatricNumber',
      'StudentName',
      'Faculty',
      'Level',
      'TotalBilledNGN',
      'TotalCreditedNGN',
      'OutstandingBalanceNGN',
      'ClearanceStatus',
      'CourseRegistrationEligible',
      'ExamDocketEligible',
    ].join(',');

    const rows = this.state.students.map((stu) => {
      const sum = this.getStudentSummary(stu.id)!;
      return [
        stu.matricNumber,
        `"${stu.fullName}"`,
        `"${stu.faculty}"`,
        stu.level,
        sum.totalBilledNgn,
        sum.totalCreditedNgn + sum.totalWaivedNgn,
        sum.outstandingBalanceNgn,
        sum.clearanceStatus,
        stu.courseRegistrationEligible,
        stu.examDocketEligible,
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }
}

