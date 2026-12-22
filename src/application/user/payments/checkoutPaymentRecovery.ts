import {backendPaymentRecorded,cartSignature,type PendingPayment} from './paymentRules';
export type SavedPaymentRecord={id:string;status:string;paymentStatus:string};
export type CheckoutPaymentRecovery={action:'continue'|'resume';payment:PendingPayment|null;sameBasket:boolean};
/** Reconcile only the existing reference. Never create orders or declare payment. */
export async function recoverCheckoutPayment(saved:PendingPayment|null,basket:{key:string;items:Array<{id:string;variantId?:string;quantity:number}>},dependencies:{read:(payment:PendingPayment)=>Promise<SavedPaymentRecord>;save:(payment:PendingPayment)=>Promise<void>}):Promise<CheckoutPaymentRecovery>{
 if(!saved||['backend_recorded','closed'].includes(saved.phase))return {action:'continue',payment:saved,sameBasket:false};
 const latest=await dependencies.read(saved);
 if(latest.id!==saved.id)throw new Error('The saved payment response does not match this order. Check Saved checkout before continuing.');
 const phase=['cancelled','rejected','expired','failed','refunded'].includes(latest.status)?'closed':backendPaymentRecorded(latest.paymentStatus)?'backend_recorded':undefined;
 if(phase){const reconciled={...saved,phase} as PendingPayment;await dependencies.save(reconciled);return {action:'continue',payment:reconciled,sameBasket:false};}
 return {action:'resume',payment:saved,sameBasket:saved.kind==='order'&&saved.cartKey===basket.key&&!!saved.cartSignature&&saved.cartSignature===cartSignature(basket.items)};
}
