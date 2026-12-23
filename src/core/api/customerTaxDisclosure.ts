import type { CheckoutTaxes, CheckoutTaxLine } from './checkoutTaxContract';

const supplyLabels: Record<CheckoutTaxLine['charge'], string> = {
  food: 'Food GST',
  delivery: 'Delivery GST',
  platform: 'Platform fee GST',
};

export function customerTaxDisclosure(tax?: CheckoutTaxes) {
  if (tax?.version !== 1 || !(tax.additionalPaise > 0)) return undefined;
  const lines = tax.lines.filter(line => line.gstPaise > 0).map(line => ({
    id: line.id,
    label: supplyLabels[line.charge] ?? 'Other GST',
    paise: line.gstPaise,
    included: line.inclusive,
  }));
  const components = gstComponents(tax);
  return {
    additionalPaise: tax.additionalPaise,
    additional: components.length
      ? components.map(({label, amount}) => ({id: label, label, paise: amount}))
      : lines.filter(line => !line.included),
  };
}

// Keep checkout and saved receipts aligned with the web bill.
function gstComponents(tax:CheckoutTaxes){
  const lines=tax.lines.filter(line=>line.inclusive===false&&line.gstPaise>0);
  const rates=new Set(lines.map(line=>line.rateBps));
  const rate=lines[0]?.rateBps;
  const keys=["cgstPaise","sgstPaise","utgstPaise","igstPaise"] as const;
  const totals={cgstPaise:0,sgstPaise:0,utgstPaise:0,igstPaise:0};
  for(const line of lines){
    if(!keys.every(key=>Number.isSafeInteger(line[key])&&line[key]>=0)||
       keys.reduce((sum,key)=>sum+line[key],0)!==line.gstPaise)return [];
    for(const key of keys)totals[key]+=line[key];
  }
  if(Object.values(totals).reduce((sum,value)=>sum+value,0)!==tax.additionalPaise)return [];
  const split=totals.cgstPaise>0&&(totals.sgstPaise>0||totals.utgstPaise>0)&&!totals.igstPaise;
  const singleRate=!(totals.sgstPaise&&totals.utgstPaise)&&!(totals.igstPaise&&totals.cgstPaise)&&rates.size===1&&Number.isSafeInteger(rate)&&rate>0;
  return keys.filter(key=>totals[key]>0).map(key=>{
    const percent=singleRate&&(split||key==="igstPaise")?" ("+rate/(split?200:100)+"%)":"";
    return {label:key.replace("Paise","").toUpperCase()+percent,amount:totals[key]};
  });
}
