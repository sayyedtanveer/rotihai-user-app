import type { CheckoutTaxes, CheckoutTaxLine } from './checkoutTaxContract';

const supplyLabels: Record<CheckoutTaxLine['charge'], string> = {
  food: 'Food GST',
  delivery: 'Delivery GST',
  platform: 'Platform fee GST',
};

export function customerTaxDisclosure(tax?: CheckoutTaxes) {
  if (tax?.version !== 1 || tax.gstPaise <= 0) return undefined;
  const lines = tax.lines.filter(line => line.gstPaise > 0).map(line => ({
    id: line.id,
    label: supplyLabels[line.charge] ?? 'Other GST',
    paise: line.gstPaise,
    included: line.inclusive,
  }));
  return {
    totalPaise: tax.gstPaise,
    includedPaise: tax.includedPaise,
    additionalPaise: tax.additionalPaise,
    included: lines.filter(line => line.included),
    additional: lines.filter(line => !line.included),
  };
}
