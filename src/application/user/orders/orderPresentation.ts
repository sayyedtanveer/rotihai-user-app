// Presentation of saved order data only. Never reads today's catalog or fee settings.
export type SavedBillRow = {label:string;paise:number};
export function savedPaise(value:unknown):number|undefined {
 if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()==='')return;
 const n=Number(value),rounded=Math.round(n*100);
 if(!Number.isFinite(n)||n<0||!Number.isSafeInteger(rounded)||Math.abs(n*100-rounded)>0.00001)return;
 return rounded;
}
const integerPaise=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:undefined;
export const savedMoney=(paise:number|undefined)=>paise===undefined?'Not recorded':(paise<0?'−':'')+'₹'+(Math.abs(paise)/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const orderStatusText=(value?:string)=>(({accepted_by_chef:'Kitchen accepted',prepared:'Ready for pickup',accepted_by_delivery:'Delivery assigned',out_for_delivery:'Out for delivery'} as Record<string,string>)[value||'']||(value||'Not recorded').replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase()));
export const activeHistoryOrder=(status:string)=>['pending','confirmed','accepted','accepted_by_chef','preparing','ready','prepared','accepted_by_delivery','out_for_delivery'].includes(status);
export const completedHistoryOrder=(status:string)=>['delivered','completed'].includes(status);
export function savedOrderDate(value:unknown){const date=new Date(value instanceof Date?value.getTime():typeof value==='string'||typeof value==='number'?value:NaN);return Number.isNaN(date.getTime())?'Date not recorded':date.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});}
export function savedPayment(order:any){
 const status=String(order.paymentStatus||'').toLowerCase();
 const method=String(order.paymentMethod||order.paymentSource||'').toLowerCase().replace(/[ -]+/g,'_');
 const methods:Record<string,string>={cod:'Cash on delivery',cash_on_delivery:'Cash on delivery',cash:'Cash',upi:'UPI',gpay:'Google Pay',google_pay:'Google Pay',online:'Online payment',cashfree:'Online payment',mock:'Online payment',bank_transfer:'Bank transfer'};
 const refundPaise=savedPaise(order.refundAmount);
 const refund=status.includes('refund')||order.status==='refunded'||(refundPaise!==undefined&&refundPaise>0);
 const cancelled=['cancelled','rejected','expired','failed','refunded'].includes(order.status);
 const due=!cancelled&&!refund&&(status==='unpaid'||status==='failed'||status==='pending'&&['cod','cash_on_delivery'].includes(method));
 return {totalLabel:refund?'Order Total':status==='confirmed'?'Total Paid':due?'Amount Due':'Order Total',
  statusLabel:({paid:'Reported paid · awaiting confirmation',confirmed:'Confirmed',pending:'Pending confirmation',unpaid:'Unpaid',failed:'Failed',refunded:'Refunded',partially_refunded:'Partially refunded',cancelled:'Cancelled'} as Record<string,string>)[status]||orderStatusText(status),
  methodLabel:methods[method]||'Not recorded',refundPaise:refundPaise&&refundPaise>0?refundPaise:undefined};
}
export function savedOrderBill(order:any){
 const snap=order.billingSnapshot?.bill;
 const keys=['subtotalPaise','deliveryFeePaise','platformFeePaise','discountPaise','walletCreditPaise','bonusCreditPaise'] as const;
 const fromSnapshot=snap!==undefined&&snap!==null;
 const values=fromSnapshot?keys.map(k=>integerPaise(snap?.[k])):[savedPaise(order.subtotal),savedPaise(order.deliveryFee),savedPaise(order.platformFee??0),savedPaise(order.discount??0),savedPaise(order.walletAmountUsed??0),0];
 const totalPaise=savedPaise(order.total)??integerPaise(snap?.payablePaise);
 const [subtotal,delivery,platform,discount,wallet,bonus]=values;
 const additional=snap?.gstAdditionalPaise===undefined?0:integerPaise(snap.gstAdditionalPaise);
 const sum=additional!==undefined&&values.every(v=>v!==undefined)?subtotal!+delivery!+platform!+additional-discount!-wallet!-bonus!:undefined;
 const reconciles=totalPaise!==undefined&&sum!==undefined&&Number.isSafeInteger(sum)&&sum===totalPaise&&(!fromSnapshot||integerPaise(snap.payablePaise)===totalPaise);
 const labels=['Item subtotal','Delivery fee','Platform fee','Coupon discount','Wallet credit','Checkout bonus'];
 const rows:SavedBillRow[]=reconciles?values.flatMap((value,i)=>i>0&&value===0?[]:[{label:labels[i],paise:i>=3?-value!:value!}]):[];
 const savings=integerPaise(order.billingSnapshot?.productSavingsPaise),original=integerPaise(order.billingSnapshot?.originalSubtotalPaise);
 return {rows,totalPaise,reconciles,savingsPaise:reconciles&&savings!==undefined&&savings>0&&original!==undefined&&original - subtotal! === savings?savings:undefined,payment:savedPayment(order)};
}
export function savedItemLine(item:any){
 const unitPaise=savedPaise(item.price),quantity=Number(item.quantity);
 const validQuantity=(typeof item.quantity==='number'||typeof item.quantity==='string')&&Number.isSafeInteger(quantity)&&quantity>0;
 const hasLine=item.lineTotalPaise!=null||item.lineTotal!=null;
 const explicit= item.lineTotalPaise!=null?integerPaise(item.lineTotalPaise):savedPaise(item.lineTotal);
 const calculated=unitPaise!==undefined&&validQuantity&&Number.isSafeInteger(unitPaise*quantity)?unitPaise*quantity:undefined;
 return {unitPaise,linePaise:hasLine?explicit:calculated,quantity:validQuantity?quantity:undefined,originalPaise:savedPaise(item.originalPrice)};
}
export function savedItemSummary(items:unknown,limit=3){
 if(!Array.isArray(items)||!items.length)return 'Item details not recorded';
 return items.slice(0,limit).map(i=>String(i.name||'Item')+(i.variantName?' · '+i.variantName:'')+' × '+(savedItemLine(i).quantity??'?')).join(', ')+(items.length>limit?' +'+(items.length-limit)+' more':'');
}

export type OrderMilestoneRecord={status:string;preparedAt?:string|Date|null;deliveryAcceptedAt?:string|Date|null};
const recordedOrderTime=(value:unknown)=>value instanceof Date?Number.isFinite(value.getTime()):typeof value==='string'&&value.trim()!==''&&Number.isFinite(Date.parse(value));
export function orderMilestones(order:OrderMilestoneRecord){return {prepared:order.status==='prepared'||recordedOrderTime(order.preparedAt),driverAccepted:order.status==='accepted_by_delivery'||recordedOrderTime(order.deliveryAcceptedAt),moving:['out_for_delivery','delivered','completed'].includes(order.status)};}
export function orderStatusLabel(order:OrderMilestoneRecord){
 if(['prepared','accepted_by_delivery'].includes(order.status)){const facts=orderMilestones(order);if(facts.prepared)return facts.driverAccepted?'Ready for pickup · driver accepted':'Ready for pickup';if(facts.driverAccepted)return 'Driver accepted · awaiting kitchen ready';}
 return orderStatusText(order.status);
}
