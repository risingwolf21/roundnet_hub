import { BRANDING } from '@/utils';
import type { TFunction } from 'i18next';

export type PayPalPayment = { type: 'paypal'; paypalMeLink: string };
export type BankTransfer = { type: 'bank_transfer'; recipient: string; iban: string; bic: string };

/** Where this community gets its money; undefined when nothing is set up. */
export const PAYMENT_INFO: PayPalPayment | BankTransfer | undefined = import.meta.env.VITE_PAYMENT_INFO
  ? JSON.parse(import.meta.env.VITE_PAYMENT_INFO)
  : undefined;

/** The text of a "GiroCode" (EPC QR code). Banking apps read it line by line, so empty lines must stay. */
export const giroCode = (bank: BankTransfer, amount: number, t: TFunction) =>
  [
    'BCD', // fixed start
    '002', // version
    '1', // UTF-8
    'INST', // instant transfer
    bank.bic,
    bank.recipient,
    bank.iban,
    `EUR${amount.toFixed(2)}`,
    '', // purpose code
    '', // structured reference
    t('drinks.pay.reference', { title: BRANDING.title }),
  ].join('\n');

export const payPalUrl = ({ paypalMeLink }: PayPalPayment, amount: number) =>
  `https://www.paypal.me/${paypalMeLink}/${amount.toFixed(2)}EUR`;
