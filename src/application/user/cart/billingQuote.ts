export type QuoteBill={gstAdditionalPaise?:number;subtotalPaise:number;deliveryFeePaise:number;platformFeePaise:number;discountPaise:number;walletCreditPaise:number;bonusCreditPaise:number;payablePaise:number};
function moneyField(n:unknown){return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0}
function validTax(t:any){
 if(t?.version!==1||!Array.isArray(t.lines)||!t.lines.length||![t.gstPaise,t.includedPaise,t.additionalPaise].every(moneyField))return false;
 let included=0,added=0;
 for(const line of t.lines){
  if(!line||!['food','platform','delivery'].includes(line.charge)||typeof line.inclusive!=='boolean'||!moneyField(line.gstPaise)||
   ![line.cgstPaise,line.sgstPaise,line.igstPaise,line.utgstPaise].every(moneyField)||
   line.gstPaise!==line.cgstPaise+line.sgstPaise+line.igstPaise+line.utgstPaise)return false;
  if(line.inclusive)included+=line.gstPaise;else added+=line.gstPaise;
 }
 return included===t.includedPaise&&added===t.additionalPaise&&included+added===t.gstPaise;
}
export function feeEstimate(error:any){
 const e=error?.estimate;
 return error?.status===409&&error.code==='GST_CONFIGURATION_REQUIRED'&&e&&validTax(e.foodTax)&&
 [e.subtotalPaise,e.deliveryFeePaise,e.platformFeePaise,e.discountPaise].every(moneyField)?e:undefined;
}
export function validateBillingQuote(q:any){
 const keys=['subtotalPaise','deliveryFeePaise','platformFeePaise','discountPaise','walletCreditPaise','bonusCreditPaise','payablePaise'] as const;
 if(!q?.quoteId||!q.bill||!q.distance||!q.delivery||!Number.isFinite(Date.parse(q.expiresAt)))throw new Error('The service returned an incomplete bill. Please retry.');
 for(const key of keys)if(!Number.isSafeInteger(q.bill[key])||q.bill[key]<0)throw new Error('The service returned an invalid bill.');
 const b=q.bill as QuoteBill;
 const gst=b.gstAdditionalPaise??0;
 if(!Number.isSafeInteger(gst)||gst<0||gst!==(q.tax?.additionalPaise??0)||q.estimate||q.tax&&!validTax(q.tax))throw new Error('Check the updated tax breakdown before paying.');
 if(Math.max(0,b.subtotalPaise+b.deliveryFeePaise+b.platformFeePaise+gst-b.discountPaise-b.walletCreditPaise-b.bonusCreditPaise)!==b.payablePaise)throw new Error('Your bill does not reconcile. Please retry.');
 if(q.distance.method!=='haversine_multiplier'||!Number.isFinite(q.distance.billingDistanceKm)||q.distance.billingDistanceKm<0)throw new Error('Delivery pricing distance is unavailable.');
 return q;
}
function comparable(value: unknown): string | undefined {
 return JSON.stringify(value, (_key, entry) => {
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
   return Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]));
  }
  return entry;
 });
}
export function assertReviewedBill(reviewed:any,current:any){
 if(!reviewed||comparable(reviewed.tax)!==comparable(current?.tax)||comparable(reviewed.bill)!==comparable(current.bill)||comparable(reviewed.distance)!==comparable(current.distance))throw new Error('Your bill changed. Review the updated charges and continue.');
}
