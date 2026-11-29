import React, { useState, useEffect, useCallback } from 'react';
import type {
  AuditLog,
  ClearanceSyncEvent,
  FeeHead,
  LedgerEntry,
  PaymentTransaction,
  Receipt,
  StudentFinancialSummary,
  User,
} from '../../shared/types';
import {
  channelLabel,
  clearanceBadgeClasses,
  formatDateTime,
  formatNgn,
  formatShortDate,
  txStatusClasses,
} from '../utils/format';

interface BursaryOverviewData {
  sessionName: string;
  kpis: {
    totalExpectedNgn: number;
    totalCollectedNgn: number;
    totalCashSettledNgn: number;
    totalWaiversNgn: number;
    totalOutstandingNgn: number;
    collectionRatePct: number;
    totalConvenienceFeesNgn: number;
    clearedCount: number;
    partialCount: number;
    notClearedCount: number;
    reconciliationSpeed: string;
  };
  byFaculty: {
    faculty: string;
    expectedNgn: number;
    collectedNgn: number;
    studentsCount: number;
  }[];
  byLevel: {
    level: number;
    expectedNgn: number;
    collectedNgn: number;
    studentsCount: number;
  }[];
  byFeeHead: {
    bucket: string;
    expectedNgn: number;
    collectedNgn: number;
    settlementSubAccount: string;
    settlementBank: string;
  }[];
  studentSummaries: StudentFinancialSummary[];
  feeHeads: FeeHead[];
  transactions: PaymentTransaction[];
  ledgerEntries: LedgerEntry[];
  receipts: Receipt[];
  auditLogs: AuditLog[];
  clearanceSyncEvents: ClearanceSyncEvent[];
  hmacSecretPreview: string;
}

interface BursaryCommandCenterProps {
  user: User;
  refreshSignal: number;
  onOpenReceipt: (receipt: Receipt, printOnOpen?: boolean) => void;
  onOpenVerifier: (code?: string) => void;
  onGlobalRefresh: () => Promise<void>;
}

export const BursaryCommandCenter: React.FC<BursaryCommandCenterProps> = ({
  user,
  refreshSignal,
  onOpenReceipt,
  onGlobalRefresh,
}) => {
  const [data, setData] = useState<BursaryOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'STUDENTS' | 'ACTIVITY'>('OVERVIEW');
  const [searchQuery, setSearchQuery] = useState('');
  const [adjustmentStudentId, setAdjustmentStudentId] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<'SCHOLARSHIP_WAIVER' | 'REVERSAL'>(
    'SCHOLARSHIP_WAIVER'
  );
  const [adjustmentAmount, setAdjustmentAmount] = useState('100000');
  const [adjustmentReason, setAdjustmentReason] = useState('Merit scholarship');
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/bursary/overview');
      const json = await res.json();
      setData(json);
      if (!adjustmentStudentId && json.studentSummaries?.length > 0) {
        setAdjustmentStudentId(json.studentSummaries[0].student.id);
      }
    } finally {
      setLoading(false);
    }
  }, [adjustmentStudentId]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshSignal]);

  const handlePostAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentStudentId) return;
    const res = await fetch('/api/bursary/ledger-adjustment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: adjustmentStudentId,
        actorUserId: user.id,
        type: adjustmentType,
        amountNgn: Number(adjustmentAmount),
        description: adjustmentReason,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setActionBanner(
        `${formatNgn(Number(adjustmentAmount))} has been recorded for ${
          data?.studentSummaries.find((s) => s.student.id === adjustmentStudentId)?.student.fullName ??
          'the student'
        }.`
      );
      await fetchOverview();
      await onGlobalRefresh();
    } else {
      setActionBanner(`Could not save: ${json.error}`);
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-black/15 bg-white p-12 text-center text-sm text-black/55">
        Loading portal...
      </div>
    );
  }

  if (!data) return null;

  const filteredSummaries = data.studentSummaries.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.student.fullName.toLowerCase().includes(q) ||
      s.student.matricNumber.toLowerCase().includes(q)
    );
  });

  const stillOwing = [...data.studentSummaries]
    .filter((s) => s.outstandingBalanceNgn > 0)
    .sort((a, b) => b.outstandingBalanceNgn - a.outstandingBalanceNgn)
    .slice(0, 5);

  const tabs = [
    { id: 'OVERVIEW' as const, label: 'Overview' },
    { id: 'STUDENTS' as const, label: 'Students' },
    { id: 'ACTIVITY' as const, label: 'Activity' },
  ];

  const staffName = user.fullName.split(' (')[0];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-black p-5 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-white/60">{data.sessionName}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Tuition overview</h1>
            <p className="mt-1 text-sm text-white/60">Signed in as {staffName}</p>
          </div>
          <a
            href="/api/bursary/export/settlement.csv"
            className="rounded-xl border border-white/30 px-3 py-2 text-xs font-medium transition hover:bg-white/10"
          >
            Download report
          </a>
        </div>

        <div className="mt-6 grid gap-4 sm:mt-7 sm:grid-cols-3 sm:gap-6">
          <div className="min-w-0">
            <p className="text-xs text-white/60">Collected</p>
            <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">
              {formatNgn(data.kpis.totalCollectedNgn)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-white/60">Still owed</p>
            <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">
              {formatNgn(data.kpis.totalOutstandingNgn)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-white/60">Students cleared</p>
            <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">
              {data.kpis.clearedCount} of {data.studentSummaries.length}
            </p>
          </div>
        </div>

        <div className="mt-7 h-1.5 w-full rounded-full bg-white/20">
          <div
            className="h-full rounded-full bg-white"
            style={{ width: `${data.kpis.collectionRatePct}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-white/60">
          {data.kpis.collectionRatePct}% of fees collected
        </p>
      </section>

      {actionBanner && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-black/15 bg-white px-4 py-3 text-sm">
          <span>{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="shrink-0 text-xs font-medium text-black/55 hover:text-black cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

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

      {activeTab === 'OVERVIEW' && (
        <div className="overflow-hidden rounded-2xl border border-black/15 bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-black/10 px-4 py-4 sm:px-5">
            <h2 className="min-w-0 text-sm font-bold">Students who still need to pay</h2>
            <button
              type="button"
              onClick={() => setActiveTab('STUDENTS')}
              className="text-xs font-medium text-black/55 hover:text-black cursor-pointer"
            >
              View all
            </button>
          </div>
          {stillOwing.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-black/55">
              Everyone has paid in full.
            </p>
          ) : (
            <div className="divide-y divide-black/10">
              {stillOwing.map((s) => (
                <div
                  key={s.student.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{s.student.fullName}</p>
                    <p className="mt-0.5 text-xs text-black/50">Level {s.student.level}</p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums">
                    {formatNgn(s.outstandingBalanceNgn)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'STUDENTS' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="overflow-hidden rounded-2xl border border-black/15 bg-white lg:col-span-2">
            <div className="border-b border-black/10 p-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or student number"
                className="w-full rounded-xl border border-black/20 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-black"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-black/10 text-xs text-black/55">
                  <tr>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 text-right font-medium">Balance</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Receipts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {filteredSummaries.map((s) => (
                    <tr key={s.student.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{s.student.fullName}</p>
                        <p className="mt-0.5 text-xs text-black/50">Level {s.student.level}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNgn(s.outstandingBalanceNgn)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${clearanceBadgeClasses(
                            s.clearanceStatus
                          )}`}
                        >
                          {s.clearanceStatus === 'TUITION_CLEARED'
                            ? 'Cleared'
                            : s.clearanceStatus === 'PARTIAL_INSTALLMENT_CLEARED'
                              ? 'First payment done'
                              : 'Payment needed'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {s.receipts.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => onOpenReceipt(r)}
                              className="rounded-lg border border-black/20 px-2 py-1 text-xs transition hover:bg-black/5 cursor-pointer"
                            >
                              {r.receiptNumber.replace('RCP-AMU-', '')}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="h-fit rounded-2xl border border-black/15 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-bold">Adjust a balance</h2>
            <p className="mt-1 text-xs text-black/55">
              Add a scholarship or record a refund.
            </p>
            <form onSubmit={handlePostAdjustment} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs text-black/55">Student</label>
                <select
                  value={adjustmentStudentId}
                  onChange={(e) => setAdjustmentStudentId(e.target.value)}
                  className="w-full rounded-xl border border-black/20 bg-white px-3 py-2 text-sm outline-none focus:border-black"
                >
                  {data.studentSummaries.map((s) => (
                    <option key={s.student.id} value={s.student.id}>
                      {s.student.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-black/55">Reason</label>
                <select
                  value={adjustmentType}
                  onChange={(e) =>
                    setAdjustmentType(e.target.value as 'SCHOLARSHIP_WAIVER' | 'REVERSAL')
                  }
                  className="w-full rounded-xl border border-black/20 bg-white px-3 py-2 text-sm outline-none focus:border-black"
                >
                  <option value="SCHOLARSHIP_WAIVER">Scholarship</option>
                  <option value="REVERSAL">Refund</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-black/55">Amount (₦)</label>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={adjustmentAmount}
                  onChange={(e) => setAdjustmentAmount(e.target.value)}
                  className="w-full rounded-xl border border-black/20 bg-white px-3 py-2 text-sm outline-none focus:border-black"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-black/55">Note</label>
                <input
                  type="text"
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  className="w-full rounded-xl border border-black/20 bg-white px-3 py-2 text-sm outline-none focus:border-black"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer"
              >
                Save change
              </button>
            </form>
          </div>
        </div>
      )}

      {activeTab === 'ACTIVITY' && (
        <div className="overflow-hidden rounded-2xl border border-black/15 bg-white">
          <div className="border-b border-black/10 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold">Recent payments</h2>
          </div>
          {data.transactions.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-black/55">No payments yet.</p>
          ) : (
            <div className="divide-y divide-black/10">
              {data.transactions.slice(0, 10).map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{tx.payerName}</p>
                    <p className="mt-0.5 text-xs text-black/50">
                      {formatShortDate(tx.updatedAt)} · {channelLabel(tx.channel)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatNgn(tx.coreAmountNgn)}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${txStatusClasses(
                        tx.status
                      )}`}
                    >
                      {tx.status === 'PAID'
                        ? 'Received'
                        : tx.status === 'FAILED'
                          ? 'Failed'
                          : 'Pending'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-black/10 px-5 py-4 text-xs text-black/50">
            Last updated {formatDateTime(data.transactions[0]?.updatedAt ?? new Date().toISOString())}
          </div>
        </div>
      )}
    </div>
  );
};
