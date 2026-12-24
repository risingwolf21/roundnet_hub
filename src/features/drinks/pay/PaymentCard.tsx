import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useCurrency } from '@/hooks/useCurrency';
import { Copy, Info, QrCode, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import QRCode from 'react-qr-code';
import { toast } from 'sonner';
import { type BankTransfer, giroCode, PAYMENT_INFO, type PayPalPayment, payPalUrl } from './payment';

/** How to pay the open amount: by bank transfer or PayPal, whichever the community uses. */
export const PaymentCard = ({ amount }: { amount: number }) => {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="font-semibold">{t('drinks.pay.paymentInfo')}</div>
      {!PAYMENT_INFO && (
        <Alert variant="warning">
          <Info />
          <AlertDescription>{t('drinks.pay.noPaymentInfo')}</AlertDescription>
        </Alert>
      )}
      {PAYMENT_INFO?.type === 'bank_transfer' && <BankTransferInfo bank={PAYMENT_INFO} amount={amount} />}
      {PAYMENT_INFO?.type === 'paypal' && <PayPalButton payPal={PAYMENT_INFO} amount={amount} />}
      <p className="text-xs text-muted-foreground">{t('drinks.pay.confirmationHint')}</p>
    </section>
  );
};

const BankTransferInfo = ({ bank, amount }: { bank: BankTransfer; amount: number }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const showQr = () =>
    dialogs.alert(
      <div>
        <Alert variant="info">
          <Info className="!size-5" />
          <AlertDescription>{t('drinks.pay.qrHint')}</AlertDescription>
        </Alert>
        <div className="mt-4 flex flex-row justify-center">
          <QRCode value={giroCode(bank, amount, t)} />
        </div>
      </div>
    );

  return (
    <>
      <div className="flex flex-col divide-y">
        <CopyRow
          label={t('drinks.pay.recipient')}
          value={bank.recipient}
          copiedMessage={t('drinks.pay.recipientCopied')}
        />
        <CopyRow label={t('drinks.pay.iban')} value={bank.iban} copiedMessage={t('drinks.pay.ibanCopied')} />
        <CopyRow label={t('drinks.pay.bic')} value={bank.bic} copiedMessage={t('drinks.pay.bicCopied')} />
      </div>
      <Button className="w-full" onClick={showQr}>
        <QrCode className="size-4" />
        {t('drinks.pay.showQr')}
      </Button>
    </>
  );
};

const CopyRow = ({ label, value, copiedMessage }: { label: string; value: string; copiedMessage: string }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.info(copiedMessage);
    } catch {
      toast.error(value);
    }
  };
  return (
    <Item className="p-0">
      <ItemContent>
        <ItemTitle className="break-all font-mono text-sm">{value}</ItemTitle>
        <ItemDescription>{label}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant="ghost" size="icon-lg" aria-label={label} onClick={copy}>
          <Copy className="size-4" />
        </Button>
      </ItemActions>
    </Item>
  );
};

const PayPalButton = ({ payPal, amount }: { payPal: PayPalPayment; amount: number }) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrency();

  const openPayPal = () => {
    const newWindow = window.open(payPalUrl(payPal, amount), '_blank', 'noopener,noreferrer');
    if (newWindow) newWindow.opener = null;
  };

  return (
    <Button className="w-full" onClick={openPayPal}>
      <Send className="size-4" />
      {t('drinks.pay.payWithPayPal', { amount: formatCurrency(amount) })}
    </Button>
  );
};
