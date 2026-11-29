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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex min-h-full items-start justify-center p-3 sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Make a payment"
          className="my-3 w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl sm:my-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between bg-black px-4 py-3.5 text-white sm:px-5 sm:py-4">
            <div>
              <h3 className="text-sm font-semibold">Make a payment</h3>
              <p className="mt-0.5 text-xs text-white/60">{summary.student.fullName}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment"
              className="rounded-lg p-1.5 transition hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-4 sm:p-6">
            <p className="mb-4 text-xs text-black/45 sm:mb-5">
              Step {step === 'REVIEW' ? 1 : step === 'PAY' ? 2 : 3} of 3
            </p>

            {error && (
              <div className="mb-5 rounded-xl border border-black/20 bg-white px-4 py-3 text-sm">
                {error}
              </div>
            )}

            {step === 'REVIEW' && (
              <div className="space-y-6">
                <div>
                  <p className="mb-2 text-xs text-black/55">Paying for</p>
                  <div className="divide-y divide-black/10 rounded-xl border border-black/15">
                    {selectedItems.map((item) => {
                      const remaining = Math.max(
                        0,
                        item.amountNgn - (summary.itemPaidMap[item.id] ?? 0)
                      );
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs sm:gap-4 sm:px-4 sm:py-3 sm:text-sm"
                        >
                          <span className="min-w-0">{item.feeHeadName}</span>
                          <span className="shrink-0 font-medium tabular-nums">
                            {formatNgn(remaining)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs text-black/55">How would you like to pay?</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {methods.map((method) => {
                      const Icon = method.icon;
                      const active = channel === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setChannel(method.id)}
                          className={`flex flex-col items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition cursor-pointer sm:p-3 sm:text-sm ${
                            active
                              ? 'border-black bg-black text-white'
                              : 'border-black/20 bg-white hover:border-black'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span className="font-medium">{method.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-black/15 px-4 py-4 text-sm">
                  <div className="flex justify-between text-black/60">
                    <span>School fees</span>
                    <span className="tabular-nums">{formatNgn(coreAmountNgn)}</span>
                  </div>
                  <div className="flex justify-between text-black/60">
                    <span>Service charge</span>
                    <span className="tabular-nums">{formatNgn(convenienceFeeNgn)}</span>
                  </div>
                  <div className="flex justify-between border-t border-black/10 pt-2 font-bold">
                    <span>Total</span>
                    <span className="tabular-nums">{formatNgn(totalChargedNgn)}</span>
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-black/20 px-4 py-2.5 text-sm font-medium transition hover:bg-black/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={loading || selectedItems.length === 0}
                    onClick={handleInitiatePayment}
                    className="w-full rounded-xl bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer disabled:opacity-40 sm:w-auto sm:py-2.5"
                  >
                    {loading ? 'Please wait...' : 'Continue'}
                  </button>
                </div>
              </div>
            )}

            {step === 'PAY' && transaction && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-black/20 px-2.5 py-1 text-xs font-medium">
                    Mock Paystack · test mode
                  </span>
                  <span className="text-xs text-black/45">Session ready</span>
                </div>

                <div className="rounded-xl border border-black/15 px-4 py-4 sm:px-5 sm:py-5">
                  <p className="text-xs text-black/55">Amount to pay</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">
                    {formatNgn(transaction.totalChargedNgn)}
                  </p>

                  {transaction.channel === 'BANK_TRANSFER_VA' && (
                    <div className="mt-5 border-t border-black/10 pt-5">
                      <p className="text-xs text-black/55">Transfer to this account</p>
                      <p className="mt-1 break-all text-xl font-semibold tracking-wide tabular-nums">
                        {paystackSession?.accountNumber ?? transaction.virtualAccountNumber}
                      </p>
                      <p className="mt-1 text-xs text-black/55">
                        {paystackSession?.accountBank ?? transaction.virtualAccountBank}
                      </p>
                    </div>
                  )}

                  {transaction.channel === 'USSD' && (
                    <div className="mt-5 border-t border-black/10 pt-5">
                      <p className="text-xs text-black/55">Dial this on your phone</p>
                      <p className="mt-1 text-lg font-semibold tracking-wide">
                        {paystackSession?.ussdCode ??
                          `*737*2*000*${transaction.transactionRef.slice(-4)}#`}
                      </p>
                    </div>
                  )}

                  {transaction.channel === 'CARD' && (
                    <p className="mt-5 border-t border-black/10 pt-5 text-sm text-black/60">
                      Complete the mock card payment, then confirm below.
                    </p>
                  )}

                  <p className="mt-4 text-xs text-black/45">Demo only — no real money moves.</p>
                </div>

                <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handlePaymentResult('FAILED')}
                    className="text-center text-xs text-black/50 underline underline-offset-4 transition hover:text-black cursor-pointer disabled:opacity-40"
                  >
                    Simulate failed payment
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handlePaymentResult('PAID')}
                    className="w-full rounded-xl bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer disabled:opacity-40 sm:w-auto"
                  >
                    {loading ? 'Checking...' : 'Pay now'}
                  </button>
                </div>
              </div>
            )}

            {step === 'DONE' && transaction && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-black p-5 text-center text-white sm:p-7">
                  <CheckCircle2 className="mx-auto h-8 w-8" />
                  <h4 className="mt-3 text-lg font-bold">Payment received</h4>
                  <p className="mt-1 text-sm text-white/70">
                    {formatNgn(transaction.coreAmountNgn)} has been added to {summary.student.fullName}
                    ’s account.
                  </p>
                  <p className="mt-2 text-xs text-white/55">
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
                        className="rounded-xl border border-black/20 px-4 py-2.5 text-sm font-medium transition hover:bg-black/5 cursor-pointer"
                      >
                        View receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenReceipt(issuedReceipt, true);
                        }}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer sm:w-auto sm:py-2.5"
                      >
                        <Printer className="h-4 w-4" />
                        Print / save PDF
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full rounded-xl bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer sm:w-auto sm:py-2.5"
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
