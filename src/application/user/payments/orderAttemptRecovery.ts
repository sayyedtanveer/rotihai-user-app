import type {Order} from '../../../core/api/models';
import {backendPaymentRecorded} from './paymentRules';
import {endedOrder} from '../orders/orderRules';
export type OrderAttempt={version?:2;amount?:number;requestKey?:string;quoteId?:string;paymentAccessToken?:string;createdAt:string;cartKey:string;items:Array<{id:string;variantId?:string;quantity:number;specialInstructions?:string}>};
export type AttemptRecovery={resolved:true;legacy:boolean;orders:Order[]};
export function recoveryRequest(attempt:OrderAttempt,contact:string){
 if(attempt.version===2||attempt.requestKey!==undefined||attempt.quoteId!==undefined){
  if(!attempt.requestKey||attempt.requestKey!==attempt.quoteId)throw new Error('Your saved checkout reference could not be read.');
  return {requestKey:attempt.requestKey,quoteId:attempt.quoteId,phone:contact};
 }
 return {cartKey:attempt.cartKey,items:attempt.items};
}
export function validateAttemptRecovery(value:any):AttemptRecovery{
 if(value?.resolved!==true||typeof value.legacy!=='boolean'||!Array.isArray(value.orders)||value.orders.some((o:any)=>typeof o?.id!=='string'||!o.id||!Number.isFinite(Number(o.total))||typeof o.status!=='string'||typeof o.paymentStatus!=='string'))throw new Error('Your checkout recovery could not be verified. Please retry.');
 return value;
}
export function recoveredDestination(order:Order&{expiresAt?:string}){
 return order.paymentStatus==='pending_verification'||backendPaymentRecorded(order.paymentStatus)||endedOrder(order.status)||['failed','refunded'].includes(order.status)||(order.status==='pending'&&order.paymentStatus==='pending'&&!!order.expiresAt&&Date.parse(order.expiresAt)<=Date.now())?'OrderDetails' as const:'Payment' as const;
}
