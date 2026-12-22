export type CartEstimate = {
  expiresAt: string;
  bill: {
    subtotalPaise: number;
    deliveryFeePaise: number;
    platformFeePaise: number;
    packagingFeePaise?: number;
    gstAdditionalPaise?: number;
    discountPaise: number;
    walletCreditPaise: number;
    bonusCreditPaise: number;
    payablePaise: number;
  };
  tax?: { includedPaise: number; additionalPaise: number };
  productSavingsPaise?: number;
  items?: Array<{ id: string; variantId?: string | null; price: number; quantity: number; lineTotalPaise: number }>;
};

export function currentCartEstimate(quote?: CartEstimate, now = Date.now()) {
  if (!quote?.bill || !(Date.parse(quote.expiresAt) > now)) return undefined;
  const { subtotalPaise, deliveryFeePaise, platformFeePaise, packagingFeePaise = 0, gstAdditionalPaise = 0,
    discountPaise, walletCreditPaise, bonusCreditPaise, payablePaise } = quote.bill;
  const amounts = [subtotalPaise, deliveryFeePaise, platformFeePaise, packagingFeePaise, gstAdditionalPaise,
    discountPaise, walletCreditPaise, bonusCreditPaise, payablePaise];
  if (quote.tax) amounts.push(quote.tax.includedPaise, quote.tax.additionalPaise);
  if (!amounts.every(value => Number.isSafeInteger(value) && value >= 0)) return undefined;
  if (quote.tax && quote.tax.additionalPaise !== gstAdditionalPaise) return undefined;
  return quote;
}

export function cartEstimateAdjustments({ bill, tax }: CartEstimate) {
  return [
    { label: 'Packaging fee', paise: bill.packagingFeePaise ?? 0 },
    { label: 'Platform fee', paise: bill.platformFeePaise },
    { label: 'Additional GST', paise: tax?.additionalPaise ?? bill.gstAdditionalPaise ?? 0 },
    { label: 'GST already included', paise: tax?.includedPaise ?? 0 },
    { label: 'Coupon discount', paise: -bill.discountPaise },
    { label: 'Checkout savings', paise: -bill.bonusCreditPaise },
    { label: 'Wallet credit', paise: -bill.walletCreditPaise },
  ].filter(({ paise }) => paise !== 0);
}

export function quotedCartLine(quote: CartEstimate | undefined, item: { id: string; variantId?: string | null; quantity: number }) {
  return quote?.items?.find(line => line.id === item.id && (line.variantId ?? '') === (item.variantId ?? '') &&
    line.quantity === item.quantity && Number.isSafeInteger(line.lineTotalPaise) && line.lineTotalPaise >= 0 &&
    Number.isFinite(line.price) && line.price >= 0);
}
