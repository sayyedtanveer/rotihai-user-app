import type {PaymentSettings} from '../../../core/api/models';
export async function reportManualOrder(
 routeId:string, canonicalId:string, post:(path:string,body:object)=>Promise<unknown>
){
 if(!canonicalId?.trim() || canonicalId!==routeId || /^\.{1,2}$/.test(canonicalId))
  throw new Error('Refresh the order before reporting payment.');
 const reply=await post('/api/orders/'+encodeURIComponent(canonicalId)+'/payment-initiated',{});
 if(!reply || typeof reply!=='object' || !('success' in reply) || reply.success!==true)
  throw new Error('Payment report not acknowledged. Check the order before retrying. Do not pay again.');
}

export type PendingPayment={id:string;kind:'order'|'subscription';amount:number;phase:'ready'|'launching'|'returned'|'launch_failed'|'reported'|'backend_recorded'|'closed';createdAt:string;reference?:string;paymentAccessToken?:string;referenceSubmitted?:boolean;cartKey?:string;cartSignature?:string;cartReleased?:boolean;deliveryAddress?:string;guestReceipt?:{phone:string}};
export function paymentStatusLabel(status:string,reported=false){if(status==='pending_verification'||reported)return 'Payment submitted — awaiting confirmation';if(['paid','confirmed','verified','completed'].includes(status))return 'Payment recorded by RotiHai';if(status==='failed')return 'Payment failed';if(status==='cancelled')return 'Payment cancelled';return 'Payment pending';}
export function validatePayableAmount(value:unknown){const amount=Number(value);if(!Number.isFinite(amount)||amount<=0)throw new Error('A current payable amount is required. Refresh this order before paying.');return Math.round(amount*100)/100;}
export function buildWebUpiUri(settings:PaymentSettings){
 const id=settings.upiId?.trim();if(!id||!/^[^\s@]+@[^\s@]+$/.test(id))throw new Error('Merchant UPI details are unavailable. Please contact RotiHai.');
 // Web upi-payment.ts deliberately omits amount, payee name and reference for
 // the configured personal-account flow. Do not invent another payment protocol.
 return 'upi://pay?pa='+encodeURIComponent(id)+'&cu=INR';
}
export function paymentAppUri(upi:string,platform:string,app:'gpay'|'upi'){
 if(app==='upi')return upi;
 // Retain Android tez:// parity; use Google's documented iOS gpay://upi/pay path.
 return platform==='ios'?upi.replace('upi://','gpay://upi/'):upi.replace('upi://','tez://');
}
export const backendPaymentRecorded=(status?:string)=>['paid','confirmed','verified','completed'].includes(status||'');
export function reconcileSavedOrderPayment(saved:PendingPayment|null,order:{id:string;status:string;paymentStatus:string}):PendingPayment|null {
 if(!saved||saved.kind!=='order'||saved.id!==order.id)return saved;
 const phase:PendingPayment['phase']=['delivered','completed','cancelled','rejected','expired','failed','refunded'].includes(order.status)
  ? 'closed' : backendPaymentRecorded(order.paymentStatus) ? 'backend_recorded' : saved.phase;
 return phase===saved.phase?saved:{...saved,phase};
}
export function cartSignature(items:Array<{id:string;variantId?:string;quantity:number;specialInstructions?:string|null}>){
 // Retain legacy references for ordinary baskets; include exact cooking text when present.
 if(!items.some(i=>typeof i.specialInstructions==='string'&&i.specialInstructions.length>0))return items.map(i=>i.id+':'+(i.variantId||'')+':'+i.quantity).sort().join('|');
 return 'notes-v1:'+JSON.stringify(items.map(i=>[i.id,i.variantId||'',i.quantity,i.specialInstructions??'']).sort((a,b)=>{const left=JSON.stringify(a),right=JSON.stringify(b);return left<right?-1:left>right?1:0;}));
}
export function canClearPaidBasket(pending:PendingPayment,current:Array<{id:string;variantId?:string;quantity:number;specialInstructions?:string|null}>){return !pending.cartReleased&&!!pending.cartSignature&&pending.cartSignature===cartSignature(current);}

// The subscription endpoint saves a transaction ID for admin review; the legacy order endpoint marks paid and must not be used as settlement proof.
export const manualReferenceEndpoint=(kind:'order'|'subscription',id:string)=>kind==='subscription'?'/api/subscriptions/'+encodeURIComponent(id)+'/payment-confirmed':null;

const receiptPhone=(value:string)=>value.replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
export function ownsGuestOrder(receipt:PendingPayment|null|undefined,id:string,kind:string='order'){
 return !!id&&kind==='order'&&receipt?.kind==='order'&&receipt.id===id&&/^[6-9]\d{9}$/.test(receiptPhone(receipt.guestReceipt?.phone||''));
}
export function guestReceiptMatches(order:import('../../../core/api/models').Order,receipt:PendingPayment|null|undefined){
 return ownsGuestOrder(receipt,order.id)&&receiptPhone(order.phone||'')===receiptPhone(receipt!.guestReceipt!.phone);
}
export function receiptForCreatedOrder(order:import('../../../core/api/models').Order,phone:string){
 const normalized=receiptPhone(phone);
 if(!order.id||!/^[6-9]\d{9}$/.test(normalized)||receiptPhone(order.phone||'')!==normalized)throw new Error('The order response does not match this checkout. Check the saved request before retrying.');
 return {phone:normalized};
}

export async function confirmDeclaredOrder(id:string,amount:number,accepted:boolean,dependencies:{read:()=>Promise<import('../../../core/api/models').Order>;submit:()=>Promise<unknown>}){
 if(!accepted)throw new Error('Confirm that you have paid before continuing.');
 const check=(order:import('../../../core/api/models').Order)=>{
  if(order.id!==id)throw new Error('The order response does not match this payment.');
  if(['cancelled','rejected','expired'].includes(order.status))throw new Error('This order can no longer accept payment confirmation.');
  if(validatePayableAmount(order.total)!==amount)throw new Error('The total changed. Review the amount before confirming.');
 };
 const latest=await dependencies.read();check(latest);
 if(backendPaymentRecorded(latest.paymentStatus))return latest;
 // Customer declaration only, matching the existing web contract. Ignore response credentials.
 await dependencies.submit();
 const confirmed=await dependencies.read();check(confirmed);
 if(!backendPaymentRecorded(confirmed.paymentStatus))throw new Error('Your confirmation is still being processed. Check payment status before trying again.');
 return confirmed;
}

export function confirmedOrderTracking(order:{id:string;status:string;paymentStatus:string},expectedId:string){return !!expectedId&&order.id===expectedId&&!['cancelled','rejected','expired','failed','refunded'].includes(order.status)&&backendPaymentRecorded(order.paymentStatus);}
