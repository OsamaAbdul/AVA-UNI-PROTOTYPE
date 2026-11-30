import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Landmark,
  Printer,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  InvoiceItem,
  PaymentChannel,
  PaymentTransaction,
  Receipt,
  StudentFinancialSummary,
} from '../../shared/types';
import { formatNgn } from '../utils/format';
import {
  initializeMockPaystack,
  verifyMockPaystack,
  type MockPaystackInitialization,
} from '../utils/mockPaystack';

interface CheckoutModalProps {
  summary: StudentFinancialSummary;
  payerUserId: string;
  selectedItems: InvoiceItem[];
  onClose: () => void;
  onSuccessRefresh: () => Promise<void>;
  onOpenReceipt: (receipt: Receipt, printOnOpen?: boolean) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  summary,
  payerUserId,
  selectedItems,
  onClose,
  onSuccessRefresh,
  onOpenReceipt,
}) => {
  const [channel, setChannel] = useState<PaymentChannel>('BANK_TRANSFER_VA');
  const [step, setStep] = useState<'REVIEW' | 'PAY' | 'DONE'>('REVIEW');
  const [loading, setLoading] = useState(false);
  const [transaction, setTransaction] = useState<PaymentTransaction | null>(null);
  const [paystackSession, setPaystackSession] = useState<MockPaystackInitialization | null>(null);
  const [issuedReceipt, setIssuedReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, loading]);

  const coreAmountNgn = selectedItems.reduce((sum, item) => {
    const paid = summary.itemPaidMap[item.id] ?? 0;
    return sum + Math.max(0, item.amountNgn - paid);
  }, 0);

  const estimateFee = (ch: PaymentChannel) => {
    if (ch === 'BANK_TRANSFER_VA') return Math.min(3500, Math.max(500, Math.round(coreAmountNgn * 0.005)));
    if (ch === 'USSD') return Math.min(2500, Math.max(350, Math.round(coreAmountNgn * 0.004)));
    return Math.min(5000, Math.max(750, Math.round(coreAmountNgn * 0.0075)));
  };

  const convenienceFeeNgn = estimateFee(channel);
  const totalChargedNgn = coreAmountNgn + convenienceFeeNgn;

  const handleInitiatePayment = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: summary.student.id,
          payerUserId,
          selectedItemIds: selectedItems.map((i) => i.id),
          channel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Payment could not be started');

      const pendingRes = await fetch(`/api/payments/${data.transaction.id}/pending`, {
        method: 'POST',
      });
      const pendingData = await pendingRes.json();
      const currentTransaction = pendingData.transaction ?? data.transaction;

      const session = await initializeMockPaystack({
        email: summary.student.email,
        amountNgn: currentTransaction.totalChargedNgn,
        reference: currentTransaction.transactionRef,
        channel,
      });

      setTransaction(currentTransaction);
      setPaystackSession(session);
      setStep('PAY');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be started');
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentResult = async (outcome: 'PAID' | 'FAILED') => {
    if (!transaction || !paystackSession) return;
    setLoading(true);
    setError(null);
    try {
      const verification = await verifyMockPaystack(
        transaction.transactionRef,
        transaction.totalChargedNgn,
        outcome
      );

      const res = await fetch('/api/payments/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionRef: transaction.transactionRef,
          eventId: `evt_mock_psk_${verification.reference}_${Date.now()}`,
          idempotencyKey: transaction.idempotencyKey,
          outcome: verification.status === 'success' ? 'PAID' : 'FAILED',
        }),
      });
      const data = await res.json();
      if (data.transaction) setTransaction(data.transaction);
      if (data.receipt) setIssuedReceipt(data.receipt);

      await onSuccessRefresh();

      if (verification.status === 'success' && data.accepted && !data.duplicate) {
        setStep('DONE');
      } else if (verification.status === 'failed') {
        setError('That payment did not go through. You can try again.');
      } else {
        setError('We could not confirm this payment. Please try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not check this payment');
    } finally {
      setLoading(false);
    }
  };

  const methods: { id: PaymentChannel; label: string; icon: React.ElementType }[] = [
    { id: 'BANK_TRANSFER_VA', label: 'Bank transfer', icon: Landmark },
    { id: 'CARD', label: 'Card', icon: CreditCard },
    { id: 'USSD', label: 'USSD', icon: Smartphone },
  ];

  const stepNumber = step === 'REVIEW' ? 1 : step === 'PAY' ? 2 : 3;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/60 backdrop-blur-sm"
      onClick={() => !loading && onClose()}
    >
      <div className="flex min-h-full items-start justify-center p-3 sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Make a payment"
          className="my-3 w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl shadow-navy-950/30 sm:my-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3 bg-navy-950 px-5 py-4 text-white">
            <div className="min-w-0">
              <h3 className="font-serif-display text-base font-bold">Make a payment</h3>
              <p className="mt-0.5 truncate text-xs text-white/60">{summary.student.fullName}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Close payment"
              className="shrink-0 cursor-pointer rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              {[1, 2, 3].map((n) => (
                <React.Fragment key={n}>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                      n <= stepNumber
                        ? 'bg-navy-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    {n}
                  </span>
                  {n < 3 && <span className={`h-0.5 flex-1 rounded-full ${n < stepNumber ? 'bg-gold-400' : 'bg-slate-200'}`} />}
                </React.Fragment>
              ))}
            </div>

            {error && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {step === 'REVIEW' && (
              <div className="space-y-5">
                <div>
                  <p className="field-label">Paying for</p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-canvas/60">
                    {selectedItems.map((item) => {
                      const remaining = Math.max(
                        0,
                        item.amountNgn - (summary.itemPaidMap[item.id] ?? 0)
                      );
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 text-xs sm:text-sm"
                        >
                          <span className="min-w-0 break-words text-navy-950">{item.feeHeadName}</span>
                          <span className="shrink-0 font-bold text-navy-900 tabular-nums">
                            {formatNgn(remaining)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="field-label">How would you like to pay?</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {methods.map((method) => {
                      const Icon = method.icon;
                      const active = channel === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setChannel(method.id)}
                          className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-3 text-left text-sm transition sm:min-h-0 sm:flex-col sm:items-start sm:gap-2 sm:text-xs ${
                            active
                              ? 'border-navy-900 bg-navy-50 text-navy-950 ring-1 ring-navy-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-navy-300 hover:bg-navy-50'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-navy-800' : 'text-slate-400'}`} />
                          <span className="font-semibold">{method.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-canvas/60 px-4 py-4 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>School fees</span>
                    <span className="tabular-nums">{formatNgn(coreAmountNgn)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Service charge</span>
                    <span className="tabular-nums">{formatNgn(convenienceFeeNgn)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-navy-950">
                    <span>Total</span>
                    <span className="tabular-nums">{formatNgn(totalChargedNgn)}</span>
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={loading || selectedItems.length === 0}
                    onClick={handleInitiatePayment}
                    className="btn-primary w-full px-6 disabled:opacity-40 sm:w-auto"
                  >
                    {loading ? 'Please wait…' : 'Continue'}
                  </button>
                </div>
              </div>
            )}

            {step === 'PAY' && transaction && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-gold-400 bg-gold-100 px-2.5 py-1 text-xs font-bold text-gold-600">
                    Mock Paystack · test mode
                  </span>
                  <span className="text-xs text-slate-500">Session ready</span>
                </div>

                <div className="rounded-xl border border-slate-200 bg-canvas/60 px-4 py-5 sm:px-5">
                  <p className="field-label">Amount to pay</p>
                  <p className="mt-1 text-2xl font-bold text-navy-950 tabular-nums">
                    {formatNgn(transaction.totalChargedNgn)}
                  </p>

                  {transaction.channel === 'BANK_TRANSFER_VA' && (
                    <div className="mt-5 border-t border-slate-200 pt-5">
                      <p className="field-label">Transfer to this account</p>
                      <p className="mt-1 break-all text-xl font-bold tracking-wide text-navy-900 tabular-nums">
                        {paystackSession?.accountNumber ?? transaction.virtualAccountNumber}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {paystackSession?.accountBank ?? transaction.virtualAccountBank}
                      </p>
                    </div>
                  )}

                  {transaction.channel === 'USSD' && (
                    <div className="mt-5 border-t border-slate-200 pt-5">
                      <p className="field-label">Dial this on your phone</p>
                      <p className="mt-1 text-lg font-bold tracking-wide text-navy-900">
                        {paystackSession?.ussdCode ??
                          `*737*2*000*${transaction.transactionRef.slice(-4)}#`}
                      </p>
                    </div>
                  )}

                  {transaction.channel === 'CARD' && (
                    <p className="mt-5 border-t border-slate-200 pt-5 text-sm text-slate-600">
                      Complete the mock card payment, then confirm below.
                    </p>
                  )}

                  <p className="mt-4 text-xs text-slate-400">Demo only — no real money moves.</p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handlePaymentResult('PAID')}
                    className="btn-primary w-full px-6 disabled:opacity-40 sm:w-auto"
                  >
                    {loading ? 'Checking…' : 'Pay now'}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handlePaymentResult('FAILED')}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-3 text-center text-xs text-slate-500 underline underline-offset-4 transition hover:text-navy-900 disabled:opacity-40 sm:min-h-0 sm:px-0"
                  >
                    Simulate failed payment
                  </button>
                </div>
              </div>
            )}

            {step === 'DONE' && transaction && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-navy-950 p-6 text-center text-white">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-gold-400" />
                  <h4 className="font-serif-display mt-3 text-xl font-bold">Payment received</h4>
                  <p className="mt-2 text-sm text-white/70">
                    {formatNgn(transaction.coreAmountNgn)} has been added to{' '}
                    {summary.student.fullName}’s account.
                  </p>
                  <p className="mt-2 text-xs text-white/50">
                    Confirmed instantly with Mock Paystack (test mode).
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  {issuedReceipt ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenReceipt(issuedReceipt);
                        }}
                        className="btn-secondary"
                      >
                        View receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenReceipt(issuedReceipt, true);
                        }}
                        className="btn-primary"
                      >
                        <Printer className="h-4 w-4" />
                        Print / save PDF
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="btn-primary"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
