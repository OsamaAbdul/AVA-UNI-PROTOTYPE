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
      return 'bg-black text-white border-black';
    case 'PARTIAL_INSTALLMENT_CLEARED':
      return 'bg-white text-black border-black/30';
    case 'NOT_CLEARED':
      return 'bg-white text-black/60 border-black/20';
  }
}

export function txStatusClasses(status: PaymentLifecycleStatus): string {
  switch (status) {
    case 'PAID':
      return 'bg-black text-white border-black';
    case 'PENDING':
    case 'INITIATED':
      return 'bg-white text-black border-black/30';
    case 'FAILED':
    case 'REVERSED':
      return 'bg-white text-black/60 border-black/20';
  }
}
