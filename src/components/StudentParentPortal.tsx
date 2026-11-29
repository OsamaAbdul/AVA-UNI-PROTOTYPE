import React, { useState, useMemo, useEffect } from 'react';
import type {
  GuardianLink,
  InvoiceItem,
  Receipt,
  StudentFinancialSummary,
  User,
} from '../../shared/types';
import { formatDateTime, formatNgn, formatShortDate } from '../utils/format';
import { CheckoutModal } from './CheckoutModal';

interface StudentParentPortalProps {
  user: User;
  guardianLinks: GuardianLink[];
  summaries: StudentFinancialSummary[];
  onRefresh: () => Promise<void>;
  onOpenReceipt: (receipt: Receipt, printOnOpen?: boolean) => void;
  onOpenVerifier: (code?: string) => void;
}

const tabs = [
  { id: 'FEES' as const, label: 'Fees' },
  { id: 'RECEIPTS' as const, label: 'Receipts' },
  { id: 'MESSAGES' as const, label: 'Messages' },
];

export const StudentParentPortal: React.FC<StudentParentPortalProps> = ({
  user,
  guardianLinks,
  summaries,
  onRefresh,
  onOpenReceipt,
  onOpenVerifier,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    summaries[0]?.student.id ?? ''
  );
  const [activeTab, setActiveTab] = useState<'FEES' | 'RECEIPTS' | 'MESSAGES'>('FEES');
  const [checkedItemIds, setCheckedItemIds] = useState<string[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    if (!summaries.some((s) => s.student.id === selectedStudentId)) {
      setSelectedStudentId(summaries[0]?.student.id ?? '');
    }
  }, [summaries, selectedStudentId]);

  const activeSummary = useMemo(
    () => summaries.find((s) => s.student.id === selectedStudentId) ?? summaries[0],
    [summaries, selectedStudentId]
  );

  useEffect(() => {
    if (!activeSummary) return;
    const unpaid = activeSummary.invoice.items.filter(
      (i) => (activeSummary.itemPaidMap[i.id] ?? 0) < i.amountNgn
    );
    const firstPayment = unpaid.filter((i) => i.installmentTranche === 1);
    setCheckedItemIds((firstPayment.length > 0 ? firstPayment : unpaid).map((i) => i.id));
  }, [activeSummary?.student.id, activeSummary?.outstandingBalanceNgn]);

  if (!activeSummary) {
    return (
      <div className="rounded-2xl border border-black/15 bg-white p-10 text-center text-sm text-black/55">
        No student records are linked to this account.
      </div>
    );
  }

  const unpaidItems = activeSummary.invoice.items.filter(
    (i) => (activeSummary.itemPaidMap[i.id] ?? 0) < i.amountNgn
  );

  const selectedItems: InvoiceItem[] = unpaidItems.filter((i) =>
    checkedItemIds.includes(i.id)
  );

  const selectedTotalNgn = selectedItems.reduce(
    (sum, i) => sum + Math.max(0, i.amountNgn - (activeSummary.itemPaidMap[i.id] ?? 0)),
    0
  );

  const toggleItem = (id: string) => {
    setCheckedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const statusLabel =
    activeSummary.clearanceStatus === 'TUITION_CLEARED'
      ? 'Fully cleared'
      : activeSummary.clearanceStatus === 'PARTIAL_INSTALLMENT_CLEARED'
        ? 'First payment done'
        : 'Payment needed';

  return (
    <div className="space-y-6">
      {summaries.length > 1 && (
        <section className="rounded-2xl border border-black/15 bg-white p-4 sm:p-5">
          <p className="text-sm font-semibold">Who are you paying for?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {summaries.map((s) => {
              const active = s.student.id === activeSummary.student.id;
              const link = guardianLinks.find((gl) => gl.studentId === s.student.id);
              return (
                <button
                  key={s.student.id}
                  type="button"
                  onClick={() => setSelectedStudentId(s.student.id)}
                  className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs transition cursor-pointer sm:px-4 sm:text-sm ${
                    active
                      ? 'border-black bg-black text-white'
                      : 'border-black/20 bg-white hover:border-black'
                  }`}
                >
                  <span className="block truncate">{s.student.fullName}</span>
                  {link && (
                    <span className={`block text-xs ${active ? 'text-white/60' : 'text-black/45'}`}>
                      {link.relationship}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Balance at a glance */}
      <section className="rounded-2xl bg-black p-5 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-white/60">{activeSummary.invoice.sessionName}</p>
            <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
              {activeSummary.student.fullName}
            </h1>
            <p className="mt-1 text-xs text-white/60 sm:text-sm">
              Level {activeSummary.student.level} · {activeSummary.student.faculty}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-white/25 px-3 py-1 text-xs">
            {statusLabel}
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-5 sm:mt-7">
          <div className="min-w-0">
            <p className="text-xs text-white/60">Amount left to pay</p>
            <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
              {formatNgn(activeSummary.outstandingBalanceNgn)}
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-4 text-xs sm:flex sm:w-auto sm:gap-8 sm:text-sm">
            <div className="min-w-0">
              <p className="text-white/60">Total fees</p>
              <p className="mt-0.5 font-medium tabular-nums">
                {formatNgn(activeSummary.totalBilledNgn)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-white/60">Paid so far</p>
              <p className="mt-0.5 font-medium tabular-nums">
                {formatNgn(activeSummary.totalCreditedNgn + activeSummary.totalWaivedNgn)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex gap-5 overflow-x-auto border-b border-black/10 sm:gap-7">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 whitespace-nowrap border-b-2 pb-3 text-sm transition cursor-pointer ${
                active
                  ? 'border-black font-semibold text-black'
                  : 'border-transparent text-black/50 hover:text-black'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'FEES' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-black/15 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-sm font-bold">Fees for {activeSummary.invoice.sessionName}</h2>
                <p className="mt-0.5 text-xs text-black/55">Tick the fees you want to pay.</p>
              </div>
              {unpaidItems.length > 0 && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const first = unpaidItems
                        .filter((i) => i.installmentTranche === 1)
                        .map((i) => i.id);
                      setCheckedItemIds(first.length > 0 ? first : unpaidItems.map((i) => i.id));
                    }}
                    className="rounded-lg border border-black/20 px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 cursor-pointer"
                  >
                    First payment
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckedItemIds(unpaidItems.map((i) => i.id))}
                    className="rounded-lg border border-black/20 px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 cursor-pointer"
                  >
                    All fees
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-black/10">
              {activeSummary.invoice.items.map((item) => {
                const paidAmount = activeSummary.itemPaidMap[item.id] ?? 0;
                const remaining = Math.max(0, item.amountNgn - paidAmount);
                const fullyPaid = remaining === 0;
                const checked = checkedItemIds.includes(item.id);

                return (
                  <label
                    key={item.id}
                    className={`flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5 sm:py-3.5 ${
                      fullyPaid ? 'text-black/45' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={fullyPaid}
                      checked={!fullyPaid && checked}
                      onChange={() => toggleItem(item.id)}
                      className="h-4 w-4 shrink-0 accent-black disabled:opacity-40"
                    />
                    <span className="min-w-0 flex-1 text-xs sm:text-sm">
                      <span className="block break-words">{item.feeHeadName}</span>
                      <span className="mt-0.5 block text-xs text-black/50">
                        {fullyPaid
                          ? 'Paid'
                          : paidAmount > 0
                            ? `Partly paid · Due ${formatShortDate(item.dueDate)}`
                            : `Due ${formatShortDate(item.dueDate)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-medium tabular-nums sm:text-sm">
                      {formatNgn(remaining)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {unpaidItems.length === 0 ? (
            <div className="rounded-2xl bg-black p-7 text-center text-white">
              <p className="text-base font-semibold">Everything is paid.</p>
              <p className="mt-1 text-sm text-white/65">You are all set for this session.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-black/15 bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-black/55">
                    {selectedItems.length} fee{selectedItems.length === 1 ? '' : 's'} selected
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">
                    {formatNgn(selectedTotalNgn)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={() => setCheckoutOpen(true)}
                  className="w-full rounded-xl bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer disabled:opacity-40 sm:w-auto"
                >
                  Pay now
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'RECEIPTS' && (
        <div className="overflow-hidden rounded-2xl border border-black/15 bg-white">
          <div className="border-b border-black/10 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold">Your receipts</h2>
          </div>

          {activeSummary.receipts.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-black/55">
              <p>No receipts yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('FEES')}
                className="mt-4 rounded-xl bg-black px-4 py-2.5 text-sm font-medium text-white cursor-pointer"
              >
                Go to fees
              </button>
            </div>
          ) : (
            <div className="divide-y divide-black/10">
              {activeSummary.receipts.map((receipt) => (
                <div
                  key={receipt.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{receipt.receiptNumber}</p>
                    <p className="mt-0.5 text-xs text-black/55">
                      {formatShortDate(receipt.issuedAt)} · Paid by {receipt.payerName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatNgn(receipt.totalChargedNgn)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(receipt)}
                      className="rounded-lg border border-black/20 px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 cursor-pointer"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVerifier(receipt.verificationCode)}
                      className="rounded-lg border border-black/20 px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 cursor-pointer"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'MESSAGES' && (
        <div className="overflow-hidden rounded-2xl border border-black/15 bg-white">
          <div className="border-b border-black/10 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold">Messages</h2>
          </div>
          {activeSummary.notifications.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-black/55">No messages yet.</p>
          ) : (
            <div className="divide-y divide-black/10">
              {activeSummary.notifications.map((notification) => (
                <div key={notification.id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 text-sm font-semibold">{notification.subject}</p>
                    <p className="text-xs text-black/45">
                      {formatDateTime(notification.sentAt)}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-black/60">{notification.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {checkoutOpen && (
        <CheckoutModal
          summary={activeSummary}
          payerUserId={user.id}
          selectedItems={selectedItems}
          onClose={() => setCheckoutOpen(false)}
          onSuccessRefresh={onRefresh}
          onOpenReceipt={onOpenReceipt}
        />
      )}
    </div>
  );
};
