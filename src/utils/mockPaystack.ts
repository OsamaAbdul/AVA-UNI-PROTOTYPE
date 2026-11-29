import type { PaymentChannel } from '../../shared/types';

/**
 * Local demo-only Paystack simulator.
 * It never contacts Paystack or any external payment provider.
 */

export interface MockPaystackInitialization {
  status: 'success';
  message: string;
  mode: 'test';
  provider: 'Mock Paystack';
  reference: string;
  accessCode: string;
  amountNgn: number;
  channel: PaymentChannel;
  expiresAt: string;
  accountNumber?: string;
  accountBank?: string;
  ussdCode?: string;
}

export interface MockPaystackVerification {
  status: 'success' | 'failed';
  message: string;
  provider: 'Mock Paystack';
  reference: string;
  amountNgn: number;
  paidAt?: string;
  gatewayResponse: 'successful' | 'failed';
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function numericSuffix(reference: string): string {
  const digits = reference.replace(/\D/g, '').slice(-9);
  return (digits || '000000000').padStart(9, '0');
}

export async function initializeMockPaystack(params: {
  email: string;
  amountNgn: number;
  reference: string;
  channel: PaymentChannel;
}): Promise<MockPaystackInitialization> {
  await wait(120);

  const suffix = numericSuffix(params.reference);
  const accountNumber = `9${suffix}`;
  const ussdLast4 = suffix.slice(-4);

  return {
    status: 'success',
    message: 'Mock payment session ready',
    mode: 'test',
    provider: 'Mock Paystack',
    reference: params.reference,
    accessCode: `mock_psk_${suffix}_${Date.now().toString(36)}`,
    amountNgn: params.amountNgn,
    channel: params.channel,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    accountNumber: params.channel === 'BANK_TRANSFER_VA' ? accountNumber : undefined,
    accountBank: params.channel === 'BANK_TRANSFER_VA' ? 'Paystack Test Bank' : undefined,
    ussdCode: params.channel === 'USSD' ? `*737*2*000*${ussdLast4}#` : undefined,
  };
}

export async function verifyMockPaystack(
  reference: string,
  amountNgn: number,
  outcome: 'PAID' | 'FAILED' = 'PAID'
): Promise<MockPaystackVerification> {
  await wait(180);

  const successful = outcome === 'PAID';
  return {
    status: successful ? 'success' : 'failed',
    message: successful
      ? 'Mock payment confirmed successfully'
      : 'Mock payment was not completed',
    provider: 'Mock Paystack',
    reference,
    amountNgn,
    paidAt: successful ? new Date().toISOString() : undefined,
    gatewayResponse: successful ? 'successful' : 'failed',
  };
}
