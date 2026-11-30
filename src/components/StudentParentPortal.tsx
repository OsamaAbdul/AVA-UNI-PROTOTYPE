import React, { useState, useMemo, useEffect } from 'react';
import { CheckCircle2, CreditCard, FileText, MessageSquareText } from 'lucide-react';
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
  { id: 'FEES' as const, label: 'Fees', icon: CreditCard },
  { id: 'RECEIPTS' as const, label: 'Receipts', icon: FileText },
  { id: 'MESSAGES' as const, label: 'Messages', icon: MessageSquareText },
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
      <div className="panel p-10 text-center text-sm text-slate-500">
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
        <section className="panel p-4 sm:p-5">
          <p className="text-sm font-bold text-navy-950">Who are you paying for?</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {summaries.map((s) => {
              const active = s.student.id === activeSummary.student.id;
              const link = guardianLinks.find((gl) => gl.studentId === s.student.id);
              return (
                <button
                  key={s.student.id}
                  type="button"
                  onClick={() => setSelectedStudentId(s.student.id)}
                  className={`min-w-0 cursor-pointer rounded-xl border px-3 py-3 text-left text-sm transition sm:px-4 ${
                    active
                      ? 'border-navy-900 bg-navy-900 text-white shadow-sm shadow-navy-950/20'
                      : 'border-slate-200 bg-white text-navy-900 hover:border-navy-300 hover:bg-navy-50'
                  }`}
                >
                  <span className="block truncate font-semibold">{s.student.fullName}</span>
                  {link && (
                    <span className={`mt-0.5 block text-[11px] ${active ? 'text-white/65' : 'text-slate-500'}`}>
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
      <section className="hero-panel p-5 sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-navy-700/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-16 h-48 w-48 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="relative z-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="hero-label">{activeSummary.invoice.sessionName}</p>
              <h1 className="font-serif-display mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                {activeSummary.student.fullName}
              </h1>
              <p className="mt-1.5 text-sm text-white/65">
                Level {activeSummary.student.level} · {activeSummary.student.faculty}
              </p>
            </div>
            <span className="inline-flex w-fit shrink-0 rounded-full border border-gold-400/50 bg-gold-400/10 px-3 py-1 text-xs font-semibold text-gold-400">
              {statusLabel}
            </span>
          </div>

          <div className="mt-6 grid gap-5 sm:mt-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-8">
            <div className="min-w-0">
              <p className="hero-label">Amount left to pay</p>
              <p className="mt-1.5 text-3xl font-bold text-gold-400 tabular-nums sm:text-4xl">
                {formatNgn(activeSummary.outstandingBalanceNgn)}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-white/5 p-4 text-sm sm:min-w-[280px] sm:gap-6 sm:bg-transparent sm:p-0">
              <div className="min-w-0">
                <p className="text-white/55">Total fees</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {formatNgn(activeSummary.totalBilledNgn)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-white/55">Paid so far</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {formatNgn(activeSummary.totalCreditedNgn + activeSummary.totalWaivedNgn)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:flex sm:gap-6 sm:overflow-x-auto sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-0">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium transition sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-0 sm:pb-3 sm:pt-0 ${
                active
                  ? 'bg-navy-900 text-white sm:border-navy-900 sm:bg-transparent sm:font-semibold sm:text-navy-950'
                  : 'text-slate-500 hover:bg-navy-50 hover:text-navy-900 sm:border-transparent sm:hover:bg-transparent'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'FEES' && (
        <div className="space-y-4">
          <div className="panel overflow-hidden">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-navy-950">
                  Fees for {activeSummary.invoice.sessionName}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">Tick the fees you want to pay.</p>
              </div>
              {unpaidItems.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      const first = unpaidItems
                        .filter((i) => i.installmentTranche === 1)
                        .map((i) => i.id);
                      setCheckedItemIds(first.length > 0 ? first : unpaidItems.map((i) => i.id));
                    }}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
                  >
                    First payment
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckedItemIds(unpaidItems.map((i) => i.id))}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
                  >
                    All fees
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {activeSummary.invoice.items.map((item) => {
                const paidAmount = activeSummary.itemPaidMap[item.id] ?? 0;
                const remaining = Math.max(0, item.amountNgn - paidAmount);
                const fullyPaid = remaining === 0;
                const checked = checkedItemIds.includes(item.id);
                const isNewFee = item.feeHeadId.startsWith('fh_custom_');

                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3 px-4 py-4 sm:items-center sm:gap-4 sm:px-5 ${
                      fullyPaid ? 'text-slate-400' : 'cursor-pointer hover:bg-navy-50/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={fullyPaid}
                      checked={!fullyPaid && checked}
                      onChange={() => toggleItem(item.id)}
                      className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-navy-900 disabled:cursor-not-allowed disabled:opacity-40 sm:mt-0 sm:h-4 sm:w-4"
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="break-words font-medium text-navy-950">
                          {item.feeHeadName}
                        </span>
                        {isNewFee && (
                          <span className="rounded-full border border-gold-400 bg-gold-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold-600">
                            New
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {fullyPaid
                          ? 'Paid'
                          : paidAmount > 0
                            ? `Partly paid · Due ${formatShortDate(item.dueDate)}`
                            : `Due ${formatShortDate(item.dueDate)}`}
                      </span>
                    </span>
                    <span className="shrink-0 pt-0.5 text-sm font-bold text-navy-900 tabular-nums sm:pt-0">
                      {formatNgn(remaining)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {unpaidItems.length === 0 ? (
            <div className="rounded-2xl border border-navy-200 bg-navy-50 p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-navy-800" />
              <p className="mt-3 text-base font-bold text-navy-950">Everything is paid.</p>
              <p className="mt-1 text-sm text-slate-600">You are all set for this session.</p>
            </div>
          ) : (
            <div className="panel p-4 sm:p-5 sm:sticky sm:bottom-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-end justify-between gap-4 sm:block">
                  <p className="text-xs text-slate-500">
                    {selectedItems.length} fee{selectedItems.length === 1 ? '' : 's'} selected
                  </p>
                  <p className="text-xl font-bold text-navy-950 tabular-nums sm:mt-1 sm:text-2xl">
                    {formatNgn(selectedTotalNgn)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={() => setCheckoutOpen(true)}
                  className="btn-primary w-full px-6 disabled:opacity-40 sm:w-auto"
                >
                  Pay now
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'RECEIPTS' && (
        <div className="panel overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold text-navy-950">Your receipts</h2>
          </div>

          {activeSummary.receipts.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-slate-500 sm:px-5">
              <p>No receipts yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('FEES')}
                className="btn-primary mt-4"
              >
                Go to fees
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeSummary.receipts.map((receipt) => (
                <div key={receipt.id} className="px-4 py-4 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold text-navy-950">{receipt.receiptNumber}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatShortDate(receipt.issuedAt)} · Paid by {receipt.payerName}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-navy-900 tabular-nums">
                      {formatNgn(receipt.totalChargedNgn)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:w-auto">
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(receipt)}
                      className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVerifier(receipt.verificationCode)}
                      className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-gold-400 hover:bg-gold-100"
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
        <div className="panel overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold text-navy-950">Messages</h2>
          </div>
          {activeSummary.notifications.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-slate-500 sm:px-5">No messages yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeSummary.notifications.map((notification) => (
                <div key={notification.id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <p className="min-w-0 text-sm font-bold text-navy-950">
                      {notification.subject}
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatDateTime(notification.sentAt)}
                    </p>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {notification.message}
                  </p>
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
