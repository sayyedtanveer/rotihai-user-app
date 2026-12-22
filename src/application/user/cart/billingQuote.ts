import type { CheckoutTaxes } from "../../../core/api/checkoutTaxContract";
import type { Address, CartItem } from '../../../core/api/models';
import { addressText } from './cartRules';

export function checkoutQuoteInput(chefId: string | undefined, items: CartItem[] | undefined, address: Address | null,
  couponCode?: string, useWallet = false, useBonus = false) {
  return { chefId, items: items?.map(({id, variantId, quantity, specialInstructions}) => ({id, variantId, quantity, specialInstructions})),
    customerLatitude: address?.latitude, customerLongitude: address?.longitude,
    address: address ? addressText(address) : '', addressPincode: address?.pincode, couponCode, useWallet, useBonus };
}

export function checkoutQuoteQuery(owner: string, request: (path: string, body: unknown) => Promise<unknown>,
  input: ReturnType<typeof checkoutQuoteInput>) {
  return {
    queryKey: ['customer', owner, 'billing-quote', JSON.stringify(input)],
    staleTime: 20_000,
    queryFn: async () => {
      const q = validateBillingQuote(await request('/api/checkout/quote', input));
      return {...q, deliveryFee: q.bill.deliveryFeePaise / 100, freeDeliveryEligible: q.delivery.freeDeliveryEligible,
        deliveryRangeName: q.delivery.slab, amountForFreeDelivery: q.delivery.amountForFreeDeliveryPaise / 100};
    },
  };
}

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
 const additional=b.gstAdditionalPaise ?? 0;
 const tax = q.tax;
 if (q.estimate || !moneyField(additional) || (tax ? !validTax(tax) || tax.additionalPaise !== additional : additional !== 0)) {
  throw new Error('The service returned an incomplete GST breakdown.');
 }
 if(Math.max(0,b.subtotalPaise+b.deliveryFeePaise+b.platformFeePaise+additional-b.discountPaise-b.walletCreditPaise-b.bonusCreditPaise)!==b.payablePaise)throw new Error('Your bill does not reconcile. Please retry.');
 if(q.distance.method!=='haversine_multiplier'||!Number.isFinite(q.distance.billingDistanceKm)||q.distance.billingDistanceKm<0)throw new Error('Delivery pricing distance is unavailable.');
 return {...q,bill:b,tax:q.tax as CheckoutTaxes|undefined};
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
 if(!reviewed||comparable(reviewed.bill)!==comparable(current.bill)||comparable(reviewed.tax)!==comparable(current.tax)||comparable(reviewed.distance)!==comparable(current.distance)||comparable(reviewed.items)!==comparable(current.items))throw new Error('Your bill changed. Review the updated charges and continue.');
}
