import {readPrivateJson,writePrivateJson,removePrivateJson} from './privateJson';
import {reconcileSavedOrderPayment,type PendingPayment} from '../../application/user/payments/paymentRules';
const key=(owner:string)=>(typeof __DEV__!=='undefined'&&__DEV__&&process.env.EXPO_PUBLIC_UI_REVIEW==='1'?'rotihai.review.pending-payment.':'rotihai.pending-payment.')+owner;
const pendingWrites=new Map<string,Promise<unknown>>();
function serialized<T>(owner:string,run:()=>Promise<T>):Promise<T>{
 const next=(pendingWrites.get(owner)||Promise.resolve()).catch(()=>{}).then(run);
 pendingWrites.set(owner,next);
 const finished=()=>{if(pendingWrites.get(owner)===next)pendingWrites.delete(owner);};
 void next.then(finished,finished);
 return next;
}
export const pendingPayment={
 read:(owner:string)=>serialized(owner,()=>readPrivateJson<PendingPayment>(key(owner))),
 save:(owner:string,payment:PendingPayment)=>serialized(owner,()=>writePrivateJson(key(owner),payment)),
 clear:(owner:string)=>serialized(owner,()=>removePrivateJson(key(owner))),
 reconcileOrder:(owner:string,order:{id:string;status:string;paymentStatus:string})=>serialized(owner,async()=>{
  const saved=await readPrivateJson<PendingPayment>(key(owner)),next=reconcileSavedOrderPayment(saved,order);
  if(next&&next!==saved)await writePrivateJson(key(owner),next);
  return next;
 }),
};

export type SubscriptionCreationAttempt={kind:'plan'|'custom'|'renewal';createdAt:string;planId?:string;originalId?:string;rotiPerDay?:number;duration?:string;deliverySlotId?:string};
const creationKey=(owner:string)=>'rotihai.subscription-creation.'+owner;
export const subscriptionCreationAttempt={read:(owner:string)=>readPrivateJson<SubscriptionCreationAttempt>(creationKey(owner)),save:(owner:string,value:SubscriptionCreationAttempt)=>writePrivateJson(creationKey(owner),value),clear:(owner:string)=>removePrivateJson(creationKey(owner))};
