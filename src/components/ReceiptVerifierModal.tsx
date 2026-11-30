import React, { useState, useEffect } from 'react';
import { Search, ShieldCheck, ShieldX, X } from 'lucide-react';
import type { LedgerEntry, Receipt } from '../../shared/types';
import { formatDateTime, formatNgn } from '../utils/format';

interface ReceiptVerifierModalProps {
  initialCode?: string;
  onClose: () => void;
}

interface VerificationResult {
  valid: boolean;
  receipt?: Receipt;
  ledgerEntry?: LedgerEntry;
  reason: string;
}

export const ReceiptVerifierModal: React.FC<ReceiptVerifierModalProps> = ({
  initialCode = '',
  onClose,
}) => {
  const [query, setQuery] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);

  const runVerify = async (codeToVerify: string) => {
    if (!codeToVerify.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/receipts/verify/${encodeURIComponent(codeToVerify.trim())}`);
      const data = await res.json();
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      runVerify(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, loading]);

  const samples = [
    { label: 'A valid receipt', code: 'AMU-VER-8841-CO' },
    { label: 'A fake receipt', code: 'AMU-FORGED-9999-FAKE' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/60 backdrop-blur-sm"
      onClick={() => !loading && onClose()}
    >
      <div className="flex min-h-full items-start justify-center p-3 sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Check a receipt"
          className="my-3 w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl shadow-navy-950/30 sm:my-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3 bg-navy-950 px-5 py-4 text-white">
            <div>
              <h3 className="font-serif-display text-base font-bold">Check a receipt</h3>
              <p className="mt-0.5 text-xs text-white/60">Make sure a payment is real</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Close verifier"
              className="cursor-pointer rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runVerify(query);
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter the code on the receipt"
                  className="field pl-9"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full px-5 disabled:opacity-40 sm:w-auto"
              >
                {loading ? 'Checking…' : 'Check'}
              </button>
            </form>

            <div>
              <p className="field-label">Try these examples</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {samples.map((sample) => (
                  <button
                    key={sample.code}
                    type="button"
                    onClick={() => {
                      setQuery(sample.code);
                      runVerify(sample.code);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {result && (
              <div
                className={
                  result.valid
                    ? 'rounded-2xl border border-navy-200 bg-navy-50 p-5'
                    : 'rounded-2xl border border-red-200 bg-red-50 p-5'
                }
              >
                <div className="flex items-start gap-3">
                  {result.valid ? (
                    <ShieldCheck className="h-5 w-5 shrink-0 text-navy-800" />
                  ) : (
                    <ShieldX className="h-5 w-5 shrink-0 text-red-600" />
                  )}
                  <div className="min-w-0">
                    <p className="text-base font-bold text-navy-950">
                      {result.valid ? 'This receipt is genuine' : 'We could not verify this receipt'}
                    </p>
                    <p className={`mt-1 text-sm leading-relaxed ${result.valid ? 'text-slate-600' : 'text-red-700'}`}>
                      {result.reason}
                    </p>
                  </div>
                </div>

                {result.valid && result.receipt && (
                  <div className="mt-4 space-y-2 border-t border-navy-200 pt-4 text-xs sm:text-sm">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
                      <span className="text-slate-500">Student</span>
                      <span className="font-semibold text-navy-950">
                        {result.receipt.studentName} ({result.receipt.matricNumber})
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">Amount paid</span>
                      <span className="font-bold text-navy-950 tabular-nums">
                        {formatNgn(result.receipt.coreAmountNgn)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">Date</span>
                      <span className="text-right text-navy-950">
                        {formatDateTime(result.receipt.issuedAt)}
                      </span>
                    </div>
                    {result.ledgerEntry && (
                      <p className="pt-2 text-xs text-slate-500">
                        Matched to payment record #{result.ledgerEntry.sequenceNumber}.
                      </p>
                    )}
                  </div>
                )}

                {!result.valid && (
                  <p className="mt-4 border-t border-red-200 pt-4 text-sm leading-relaxed text-red-700">
                    Do not use a paper teller or a screenshot as proof of payment. Ask for a receipt
                    you can check here.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
