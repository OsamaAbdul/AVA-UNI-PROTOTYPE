import React, { useState, useEffect, useCallback } from 'react';
import { Download, Plus, X } from 'lucide-react';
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

type FeeBucket = FeeHead['bucket'];

const buckets: FeeBucket[] = [
  'Tuition',
  'Hostel Accommodation',
  'ICT & E-Library',
  'Matriculation',
  'Acceptance',
  'Sundry',
];

const emptyFeeForm = () => ({
  name: '',
  bucket: 'Sundry' as FeeBucket,
  amountNgn: '',
  dueDate: '',
  studentId: 'ALL',
});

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

  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [feeForm, setFeeForm] = useState(emptyFeeForm);
  const [feeSaving, setFeeSaving] = useState(false);
  const [feeError, setFeeError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!feeModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !feeSaving) setFeeModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feeModalOpen, feeSaving]);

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

  const handleCreateFee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeeError(null);

    if (!feeForm.name.trim() || !feeForm.amountNgn || !feeForm.dueDate) {
      setFeeError('Fill in the fee name, amount, and due date.');
      return;
    }

    setFeeSaving(true);
    try {
      const res = await fetch('/api/bursary/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorUserId: user.id,
          name: feeForm.name.trim(),
          bucket: feeForm.bucket,
          amountNgn: Number(feeForm.amountNgn),
          dueDate: feeForm.dueDate,
          studentId: feeForm.studentId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'The fee could not be added');

      const audience =
        feeForm.studentId === 'ALL'
          ? `all ${json.studentsCount} students`
          : data?.studentSummaries.find((s) => s.student.id === feeForm.studentId)?.student.fullName ??
            'the selected student';
      setActionBanner(`${feeForm.name.trim()} was added for ${audience}. Students can see and pay it now.`);
      setFeeModalOpen(false);
      setFeeForm(emptyFeeForm());
      await fetchOverview();
      await onGlobalRefresh();
    } catch (err) {
      setFeeError(err instanceof Error ? err.message : 'The fee could not be added');
    } finally {
      setFeeSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="panel p-12 text-center text-sm text-slate-500">
        Loading the bursary portal…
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

  const customFees = data.feeHeads.filter((fh) => fh.id.startsWith('fh_custom_')).slice(-3).reverse();

  const tabs = [
    { id: 'OVERVIEW' as const, label: 'Overview' },
    { id: 'STUDENTS' as const, label: 'Students' },
    { id: 'ACTIVITY' as const, label: 'Activity' },
  ];

  const staffName = user.fullName.split(' (')[0];

  return (
    <div className="space-y-6">
      <section className="hero-panel p-5 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-navy-700/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="relative z-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
            <div className="min-w-0">
              <p className="hero-label">{data.sessionName}</p>
              <h1 className="font-serif-display mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                Tuition overview
              </h1>
              <p className="mt-2 text-sm text-white/65">Signed in as {staffName}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setFeeError(null);
                  setFeeModalOpen(true);
                }}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-bold text-navy-950 shadow-sm shadow-navy-950/20 transition hover:bg-gold-500 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950"
              >
                <Plus className="h-4 w-4" /> Add fee
              </button>
              <a
                href="/api/bursary/export/settlement.csv"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/25 px-4 py-2.5 text-sm font-medium text-white transition hover:border-gold-400/70 hover:bg-white/10"
              >
                <Download className="h-4 w-4" /> Report
              </a>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:mt-7 sm:grid-cols-3 sm:gap-6">
            <div className="rounded-xl bg-white/5 p-4 sm:bg-transparent sm:p-0">
              <p className="hero-label">Collected</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums sm:text-2xl">
                {formatNgn(data.kpis.totalCollectedNgn)}
              </p>
            </div>
            <div className="rounded-xl bg-white/5 p-4 sm:bg-transparent sm:p-0">
              <p className="hero-label">Still owed</p>
              <p className="mt-1.5 text-xl font-bold text-gold-400 tabular-nums sm:text-2xl">
                {formatNgn(data.kpis.totalOutstandingNgn)}
              </p>
            </div>
            <div className="rounded-xl bg-white/5 p-4 sm:bg-transparent sm:p-0">
              <p className="hero-label">Students cleared</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums sm:text-2xl">
                {data.kpis.clearedCount}{' '}
                <span className="text-sm font-medium text-white/55">of {data.studentSummaries.length}</span>
              </p>
            </div>
          </div>

          <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-white/15 sm:mt-7">
            <div
              className="h-full rounded-full bg-gradient-to-r from-gold-400 to-gold-500"
              style={{ width: `${data.kpis.collectionRatePct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-white/60">
            {data.kpis.collectionRatePct}% of fees collected
          </p>
        </div>
      </section>

      {actionBanner && (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-navy-200 bg-navy-50 px-4 py-3 text-sm text-navy-900">
          <span>{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="shrink-0 cursor-pointer text-xs font-semibold text-navy-700 hover:text-navy-950"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:flex sm:gap-6 sm:overflow-x-auto sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-0">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-11 cursor-pointer rounded-lg px-2 py-2 text-sm font-medium transition sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-0 sm:pb-3 sm:pt-0 ${
                active
                  ? 'bg-navy-900 text-white sm:border-navy-900 sm:bg-transparent sm:font-semibold sm:text-navy-950'
                  : 'text-slate-500 hover:bg-navy-50 hover:text-navy-900 sm:border-transparent sm:hover:bg-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'OVERVIEW' && (
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
          <div className="panel overflow-hidden lg:col-span-2">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-navy-950">Students who still need to pay</h2>
                <p className="mt-0.5 text-xs text-slate-500">Highest balances first</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('STUDENTS')}
                className="inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-navy-700 hover:bg-navy-50 hover:text-gold-600"
              >
                View all
              </button>
            </div>
            {stillOwing.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-slate-500 sm:px-5">
                Everyone has paid in full.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {stillOwing.map((s) => (
                  <div
                    key={s.student.id}
                    className="flex items-start justify-between gap-3 px-4 py-4 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-navy-950">{s.student.fullName}</p>
                      <p className="mt-0.5 text-xs text-slate-500">Level {s.student.level}</p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-navy-900 tabular-nums">
                      {formatNgn(s.outstandingBalanceNgn)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-navy-950">Fees on the portal</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {data.feeHeads.length} fee heads available
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeeModalOpen(true)}
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg bg-navy-50 text-navy-800 transition hover:bg-navy-100 hover:text-navy-950"
                aria-label="Add new fee"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {customFees.length === 0 ? (
                <p className="rounded-xl bg-canvas px-3 py-4 text-xs leading-relaxed text-slate-500">
                  No extra fees have been added yet. Use <span className="font-semibold text-navy-800">Add fee</span> to publish one for students.
                </p>
              ) : (
                customFees.map((fee) => (
                  <div key={fee.id} className="rounded-xl border border-slate-100 bg-canvas px-3 py-3">
                    <p className="text-sm font-medium text-navy-950">{fee.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {fee.code} · {fee.bucket}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'STUDENTS' && (
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
          <div className="panel overflow-hidden lg:col-span-2">
            <div className="border-b border-slate-100 p-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or student number"
                className="field focus:border-navy-700"
              />
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {filteredSummaries.map((s) => (
                <div key={s.student.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-navy-950">{s.student.fullName}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Level {s.student.level} · {s.student.matricNumber}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-navy-900 tabular-nums">
                      {formatNgn(s.outstandingBalanceNgn)}
                    </p>
                  </div>
                  <div>
                    <span className={`badge ${clearanceBadgeClasses(s.clearanceStatus)}`}>
                      {s.clearanceStatus === 'TUITION_CLEARED'
                        ? 'Cleared'
                        : s.clearanceStatus === 'PARTIAL_INSTALLMENT_CLEARED'
                          ? 'First payment done'
                          : 'Payment needed'}
                    </span>
                  </div>
                  {s.receipts.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {s.receipts.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onOpenReceipt(r)}
                          className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
                        >
                          {r.receiptNumber.replace('RCP-AMU-', '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-canvas/70 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 text-right font-semibold">Balance</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Receipts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSummaries.map((s) => (
                    <tr key={s.student.id} className="transition hover:bg-navy-50/50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-navy-950">{s.student.fullName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">Level {s.student.level}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-navy-900 tabular-nums">
                        {formatNgn(s.outstandingBalanceNgn)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${clearanceBadgeClasses(s.clearanceStatus)}`}>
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
                              className="cursor-pointer rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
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

          <div className="panel h-fit p-4 sm:p-5">
            <h2 className="text-sm font-bold text-navy-950">Adjust a balance</h2>
            <p className="mt-1 text-xs text-slate-500">Add a scholarship or record a refund.</p>
            <form onSubmit={handlePostAdjustment} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="field-label">Student</label>
                <select
                  value={adjustmentStudentId}
                  onChange={(e) => setAdjustmentStudentId(e.target.value)}
                  className="field"
                >
                  {data.studentSummaries.map((s) => (
                    <option key={s.student.id} value={s.student.id}>
                      {s.student.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div>
                  <label className="field-label">Reason</label>
                  <select
                    value={adjustmentType}
                    onChange={(e) =>
                      setAdjustmentType(e.target.value as 'SCHOLARSHIP_WAIVER' | 'REVERSAL')
                    }
                    className="field"
                  >
                    <option value="SCHOLARSHIP_WAIVER">Scholarship</option>
                    <option value="REVERSAL">Refund</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Amount (₦)</label>
                  <input
                    type="number"
                    min={1000}
                    step={500}
                    value={adjustmentAmount}
                    onChange={(e) => setAdjustmentAmount(e.target.value)}
                    className="field"
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Note</label>
                <input
                  type="text"
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  className="field"
                />
              </div>
              <button type="submit" className="btn-primary w-full">
                Save change
              </button>
            </form>
          </div>
        </div>
      )}

      {activeTab === 'ACTIVITY' && (
        <div className="panel overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold text-navy-950">Recent payments</h2>
          </div>
          {data.transactions.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-slate-500 sm:px-5">No payments yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.transactions.slice(0, 10).map((tx) => (
                <div key={tx.id} className="px-4 py-4 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-navy-950">{tx.payerName}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatShortDate(tx.updatedAt)} · {channelLabel(tx.channel)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-sm font-bold text-navy-900 tabular-nums">
                        {formatNgn(tx.coreAmountNgn)}
                      </span>
                      <span className={`badge ${txStatusClasses(tx.status)}`}>
                        {tx.status === 'PAID'
                          ? 'Received'
                          : tx.status === 'FAILED'
                            ? 'Failed'
                            : 'Pending'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-slate-100 bg-canvas/60 px-4 py-4 text-xs text-slate-500 sm:px-5">
            Last updated {formatDateTime(data.transactions[0]?.updatedAt ?? new Date().toISOString())}
          </div>
        </div>
      )}

      {feeModalOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/60 backdrop-blur-sm"
          onClick={() => !feeSaving && setFeeModalOpen(false)}
        >
          <div className="flex min-h-full items-start justify-center p-3 sm:items-center sm:p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Add a new fee"
              className="my-3 w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl shadow-navy-950/30 sm:my-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-navy-950 px-5 py-4 text-white">
                <div>
                  <h3 className="font-serif-display text-base font-bold">Add a new fee</h3>
                  <p className="mt-0.5 text-xs text-white/60">
                    Students will see it right away and can pay it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFeeModalOpen(false)}
                  disabled={feeSaving}
                  aria-label="Close add fee"
                  className="cursor-pointer rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateFee} className="space-y-4 p-5 sm:p-6">
                {feeError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                    {feeError}
                  </div>
                )}

                <div>
                  <label className="field-label" htmlFor="fee-name">Fee name</label>
                  <input
                    id="fee-name"
                    type="text"
                    required
                    value={feeForm.name}
                    onChange={(e) => setFeeForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Laboratory Practical Fee"
                    className="field"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="field-label" htmlFor="fee-bucket">Category</label>
                    <select
                      id="fee-bucket"
                      value={feeForm.bucket}
                      onChange={(e) => setFeeForm((f) => ({ ...f, bucket: e.target.value as FeeBucket }))}
                      className="field"
                    >
                      {buckets.map((bucket) => (
                        <option key={bucket} value={bucket}>{bucket}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="fee-amount">Amount (₦)</label>
                    <input
                      id="fee-amount"
                      type="number"
                      required
                      min={1}
                      step={100}
                      value={feeForm.amountNgn}
                      onChange={(e) => setFeeForm((f) => ({ ...f, amountNgn: e.target.value }))}
                      placeholder="15000"
                      className="field"
                    />
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="fee-due-date">Due date</label>
                  <input
                    id="fee-due-date"
                    type="date"
                    required
                    value={feeForm.dueDate}
                    onChange={(e) => setFeeForm((f) => ({ ...f, dueDate: e.target.value }))}
                    className="field"
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="fee-audience">Who should pay?</label>
                  <select
                    id="fee-audience"
                    value={feeForm.studentId}
                    onChange={(e) => setFeeForm((f) => ({ ...f, studentId: e.target.value }))}
                    className="field"
                  >
                    <option value="ALL">All students</option>
                    {data.studentSummaries.map((s) => (
                      <option key={s.student.id} value={s.student.id}>
                        {s.student.fullName} · {s.student.matricNumber}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Pick one student if this fee applies to them only.
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setFeeModalOpen(false)}
                    disabled={feeSaving}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={feeSaving} className="btn-primary">
                    {feeSaving ? 'Adding fee…' : 'Add fee'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
