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
      className="receipt-print-root fixed inset-0 z-50 overflow-y-auto bg-navy-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="receipt-print-frame flex min-h-full items-start justify-center p-3 sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment receipt"
          className="receipt-print-dialog my-3 w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl shadow-navy-950/30 sm:my-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="no-print flex items-center justify-between gap-3 bg-navy-950 px-4 py-4 text-white sm:px-5">
            <div className="min-w-0">
              <p className="font-serif-display text-base font-bold">Payment receipt</p>
              <p className="mt-0.5 truncate text-xs text-white/60">{receipt.receiptNumber}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => window.print()}
                title="Opens your browser print dialog — choose Save as PDF"
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
                aria-label="Print or save PDF"
              >
                <Printer className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Print / save PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt"
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div id="printable-receipt" className="p-4 sm:p-7">
            <div className="h-1 w-full rounded-full bg-gradient-to-r from-navy-950 via-navy-700 to-gold-400" />
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 pt-5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-navy-700">
                  Ave Maria University
                </p>
                <h2 className="font-serif-display mt-1 text-xl font-bold text-navy-950">
                  Official receipt
                </h2>
              </div>
              <div className="sm:text-right">
                <p className="break-words text-sm font-bold text-navy-950">{receipt.receiptNumber}</p>
                <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(receipt.issuedAt)}</p>
              </div>
            </div>

            <div className="mt-6">
              <p className="field-label">Amount paid</p>
              <p className="mt-1 text-3xl font-bold text-navy-950 tabular-nums">
                {formatNgn(receipt.totalChargedNgn)}
              </p>
            </div>

            <div className="mt-6 grid gap-4 border-y border-slate-200 py-5 text-sm sm:grid-cols-2">
              <div>
                <p className="field-label">Student</p>
                <p className="mt-0.5 font-semibold text-navy-950">{receipt.studentName}</p>
              </div>
              <div>
                <p className="field-label">Paid by</p>
                <p className="mt-0.5 font-semibold text-navy-950">{receipt.payerName}</p>
              </div>
              <div>
                <p className="field-label">Session</p>
                <p className="mt-0.5 font-semibold text-navy-950">{receipt.sessionName}</p>
              </div>
              <div>
                <p className="field-label">Status</p>
                <p className="mt-0.5 font-semibold text-navy-800">Paid</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col items-start gap-4 rounded-xl border border-slate-200 bg-canvas/60 p-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-2">
                {receipt.qrDataUrl ? (
                  <img
                    src={receipt.qrDataUrl}
                    alt={`Verification code for ${receipt.verificationCode}`}
                    className="h-24 w-24"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center bg-white">
                    <QrCode className="h-10 w-10 text-slate-300" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="field-label">Scan or enter this code to check this receipt</p>
                <p className="mt-1 break-all text-base font-bold tracking-wide text-navy-950">
                  {receipt.verificationCode}
                </p>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="no-print mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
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
                className="no-print btn-primary mt-5 w-full"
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
