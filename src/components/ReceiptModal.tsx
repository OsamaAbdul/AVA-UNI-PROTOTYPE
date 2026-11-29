import React, { useEffect } from 'react';
import { Check, Copy, Printer, QrCode, X } from 'lucide-react';
import type { Receipt } from '../../shared/types';
import { formatDateTime, formatNgn } from '../utils/format';

interface ReceiptModalProps {
  receipt: Receipt;
  autoPrint?: boolean;
  onClose: () => void;
  onOpenVerifier?: (code: string) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  receipt,
  autoPrint = false,
  onClose,
  onOpenVerifier,
}) => {
  const [copied, setCopied] = React.useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!autoPrint) return;
    const timer = window.setTimeout(() => window.print(), 250);
    return () => window.clearTimeout(timer);
  }, [autoPrint, receipt.id]);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(receipt.verificationCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="receipt-print-root fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="receipt-print-frame flex min-h-full items-start justify-center p-3 sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment receipt"
          className="receipt-print-dialog my-3 w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl sm:my-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="no-print flex items-center justify-between gap-2 bg-black px-4 py-3.5 text-white sm:px-5">
            <p className="text-sm font-semibold">Payment receipt</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                title="Opens your browser print dialog — choose Save as PDF"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition hover:bg-white/10 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / save PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt"
                className="rounded-lg p-1.5 transition hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div id="printable-receipt" className="p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/15 pb-5">
              <div>
                <p className="text-xs text-black/55">Ave Maria University</p>
                <h2 className="mt-1 text-xl font-bold">Official receipt</h2>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold">{receipt.receiptNumber}</p>
                <p className="mt-0.5 text-xs text-black/50">{formatDateTime(receipt.issuedAt)}</p>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-xs text-black/55">Amount paid</p>
              <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                {formatNgn(receipt.totalChargedNgn)}
              </p>
            </div>

            <div className="mt-6 grid gap-4 border-y border-black/10 py-5 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-black/55">Student</p>
                <p className="mt-0.5 font-medium">{receipt.studentName}</p>
              </div>
              <div>
                <p className="text-xs text-black/55">Paid by</p>
                <p className="mt-0.5 font-medium">{receipt.payerName}</p>
              </div>
              <div>
                <p className="text-xs text-black/55">Session</p>
                <p className="mt-0.5 font-medium">{receipt.sessionName}</p>
              </div>
              <div>
                <p className="text-xs text-black/55">Status</p>
                <p className="mt-0.5 font-medium">Paid</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col items-start gap-4 rounded-xl border border-black/15 p-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="shrink-0 rounded-lg border border-black/15 bg-white p-2">
                {receipt.qrDataUrl ? (
                  <img
                    src={receipt.qrDataUrl}
                    alt={`Verification code for ${receipt.verificationCode}`}
                    className="h-24 w-24"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center bg-white">
                    <QrCode className="h-10 w-10 text-black/40" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-black/55">Scan or enter this code to check this receipt</p>
                <p className="mt-1 break-all text-base font-bold tracking-wide">
                  {receipt.verificationCode}
                </p>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="no-print mt-2 inline-flex items-center gap-1.5 rounded-lg border border-black/20 px-2.5 py-1 text-xs font-medium transition hover:bg-black/5 cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy code'}
                </button>
              </div>
            </div>

            {onOpenVerifier && (
              <button
                type="button"
                onClick={() => onOpenVerifier(receipt.verificationCode)}
                className="no-print mt-5 w-full rounded-xl bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-black/85 cursor-pointer"
              >
                Check this receipt is genuine
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
