import type { ClearanceStatus, PaymentChannel, PaymentLifecycleStatus } from '../../shared/types';

export function formatNgn(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatShortDate(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function channelLabel(channel: PaymentChannel): string {
  switch (channel) {
    case 'BANK_TRANSFER_VA':
      return 'Bank transfer';
    case 'CARD':
      return 'Card';
    case 'USSD':
      return 'USSD';
  }
}

export function clearanceBadgeClasses(status: ClearanceStatus): string {
  switch (status) {
    case 'TUITION_CLEARED':
      return 'bg-navy-900 text-white border-navy-900';
    case 'PARTIAL_INSTALLMENT_CLEARED':
      return 'bg-gold-100 text-navy-900 border-gold-400';
    case 'NOT_CLEARED':
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function txStatusClasses(status: PaymentLifecycleStatus): string {
  switch (status) {
    case 'PAID':
      return 'bg-navy-900 text-white border-navy-900';
    case 'PENDING':
    case 'INITIATED':
      return 'bg-gold-100 text-navy-900 border-gold-400';
    case 'FAILED':
    case 'REVERSED':
      return 'bg-slate-800 text-white border-slate-800';
  }
}
