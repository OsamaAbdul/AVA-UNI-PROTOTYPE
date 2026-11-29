import React, { useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';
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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const samples = [
    { label: 'A valid receipt', code: 'AMU-VER-8841-CO' },
    { label: 'A fake receipt', code: 'AMU-FORGED-9999-FAKE' },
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
          aria-label="Check a receipt"
          className="my-3 w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl sm:my-6"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-center justify-between bg-black px-4 py-3.5 text-white sm:px-5 sm:py-4">
          <div>
            <h3 className="text-sm font-semibold">Check a receipt</h3>
            <p className="mt-0.5 text-xs text-white/60">Make sure a payment is real</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verifier"
            className="rounded-lg p-1.5 transition hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-4 sm:space-y-6 sm:p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runVerify(query);
            }}
            className="flex gap-2"
          >
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/40" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter the code on the receipt"
                className="w-full rounded-xl border border-black/20 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-black"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer disabled:opacity-40"
            >
              {loading ? 'Checking...' : 'Check'}
            </button>
          </form>

          <div>
            <p className="text-xs text-black/50">Try these examples</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {samples.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => {
                    setQuery(sample.code);
                    runVerify(sample.code);
                  }}
                  className="rounded-lg border border-black/20 px-3 py-1.5 text-xs transition hover:bg-black/5 cursor-pointer"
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
                  ? 'rounded-2xl bg-black p-4 text-white sm:p-5'
                  : 'rounded-2xl border border-black/20 bg-white p-4 sm:p-5'
              }
            >
              <p className="text-base font-semibold">
                {result.valid ? 'This receipt is genuine' : 'We could not verify this receipt'}
              </p>
              <p
                className={`mt-1 text-sm ${
                  result.valid ? 'text-white/70' : 'text-black/60'
                }`}
              >
                {result.reason}
              </p>

              {result.valid && result.receipt && (
                <div className="mt-4 space-y-2 border-t border-white/20 pt-4 text-xs sm:text-sm">
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
                    <span className="text-white/60">Student</span>
                    <span className="font-medium">
                      {result.receipt.studentName} ({result.receipt.matricNumber})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-white/60">Amount paid</span>
                    <span className="font-semibold tabular-nums">
                      {formatNgn(result.receipt.coreAmountNgn)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-white/60">Date</span>
                    <span className="text-right">{formatDateTime(result.receipt.issuedAt)}</span>
                  </div>
                  {result.ledgerEntry && (
                    <p className="pt-2 text-xs text-white/55">
                      Matched to payment record #{result.ledgerEntry.sequenceNumber}.
                    </p>
                  )}
                </div>
              )}

              {!result.valid && (
                <p className="mt-4 border-t border-black/10 pt-4 text-sm text-black/60">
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
