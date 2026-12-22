import {openCashfreeSandbox} from "../../../application/user/payments/cashfreeNative";
import {SupportChat} from '../components/SupportChat';
import {CompactOrderPayment} from '../components/CompactOrderPayment';
import {orderForCustomer} from '../../../application/user/orders/orderRules';
import {launchSavedPayment} from '../../../application/user/payments/launchSavedPayment';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,AppState,Linking,Platform,Pressable,Text,View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQueryClient} from '@tanstack/react-query';
import {useApi,useCustomer} from '../../../core/providers/CustomerProvider';
import {requireConnection,useConnectivity} from '../../../core/api/connectivity';
import {pendingPayment} from '../../../core/storage/pendingPayment';
import {confirmedOrderTracking,guestReceiptMatches,manualReferenceEndpoint,backendPaymentRecorded,buildWebUpiUri,canClearPaidBasket,paymentAppUri,paymentStatusLabel,validatePayableAmount,type PendingPayment} from '../../../application/user/payments/paymentRules';
import {useCart} from '../../../application/user/cart/CartProvider';
import type {Order,PaymentSettings,Schedule} from '../../../core/api/models';
import type {Routes} from '../navigation/types';
import {PaymentQR} from '../components/PaymentQR';
import {Page,Title,Heading,Body,Card,Button,Field,Toggle,ErrorView,Loading,currency} from '../components/UI';
import {Icon} from '../components/BrandUI';
import {theme as t} from '../theme/theme';
type PaymentProps=NativeStackScreenProps<Routes,'Payment'>&{guestReceipt?:PendingPayment};
export function PaymentScreen(props:PaymentProps){
 const {id,kind}=props.route.params;
 return <PaymentAttempt key={JSON.stringify([props.route.key,kind,id])} {...props}/>;
}
function PaymentAttempt({route,navigation,guestReceipt}:PaymentProps){
 const {id,kind}=route.params,{request,user,token}=useCustomer(),client=useQueryClient(),cart=useCart(),online=useConnectivity();
 const ownsOrder=(value:Order)=>orderForCustomer(value,user)||(user.id==='guest'&&guestReceiptMatches(value,guestReceipt));
 const settings=useApi<PaymentSettings>('/api/payment-settings');
 const order=useApi<Order>('/api/orders/'+encodeURIComponent(id),{enabled:kind==='order',interval:10000});
 const settlement=useApi<{outcome:string;message:string}>('/api/payments/verification-status/'+encodeURIComponent(id),{enabled:kind==='order',interval:10000});
 const subscriptions=useApi<Schedule>('/api/subscriptions/'+encodeURIComponent(id)+'/schedule',{enabled:kind==='subscription',interval:10000});
 const gatewayMode=kind==='order'?settings.data?.orderGateway:undefined;
 const [gatewayState,setGatewayState]=useState('created');
 const [nativeOpen,setNativeOpen]=useState(false);
 const nativeCleanup=useRef<undefined|(()=>void)>(undefined);
 const checkGateway=useRef<()=>void>(()=>{});
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;nativeCleanup.current?.();};},[]);
 const subscription=subscriptions.data?.subscription;
 const record=kind==='order'?order.data:subscription;
 const amount=kind==='order'?Number(order.data?.total):Number(subscription?.finalAmount??subscription?.totalAmount??subscription?.price??subscriptions.data?.plan?.price);
 const [paid,setPaid]=useState(false),[transaction,setTransaction]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),[attempt,setAttempt]=useState<PendingPayment|null>(null),[qr,setQr]=useState(false),[gpay,setGpay]=useState<boolean|null>(null),[otherUpi,setOtherUpi]=useState<boolean|null>(null),[ready,setReady]=useState(false);
 const navigated=useRef(false),paymentTarget=useRef(id+kind);paymentTarget.current=id+kind;
 const lock=useRef(false),resumeLock=useRef(false),wasOnline=useRef(online);
 const status=kind==='order'?order.data?.paymentStatus:subscription?.isPaid?'paid':subscription?.paymentTransactionId?'pending_verification':'pending';
 const recorded=backendPaymentRecorded(status),closed=['cancelled','rejected','expired'].includes(record?.status||'');
 const unsafeRepeat=status==='pending_verification'||!!attempt&&['launching','returned','reported'].includes(attempt.phase);
 let intent='';try{if(settings.data)intent=buildWebUpiUri(settings.data);}catch{}
 useEffect(()=>{navigated.current=false;let alive=true;setReady(false);setAttempt(null);setTransaction('');setPaid(false);void pendingPayment.read(user.id).then(p=>{if(!alive)return;if(p?.id===id&&p.kind===kind){setAttempt(p);setTransaction(p.reference||'');setPaid(false);}setReady(true);}).catch(()=>{if(alive)setError('Could not restore your payment reference. Open Saved checkout before attempting another payment.');});return()=>{alive=false;};},[id,kind,user.id,route.key]);
 useEffect(()=>{if(!intent)return;let alive=true;void Promise.all([Linking.canOpenURL(paymentAppUri(intent,Platform.OS,'gpay')).catch(()=>false),Linking.canOpenURL(intent).catch(()=>false)]).then(([g,u])=>{if(alive){setGpay(g);setOtherUpi(u);}});return()=>{alive=false;};},[intent]);
 async function freshRecord(){
  await requireConnection();
  const value=kind==='order'?await request<Order>('/api/orders/'+encodeURIComponent(id),undefined,undefined,{'X-RotiHai-Require-Fresh':'1'}):await request<Schedule>('/api/subscriptions/'+encodeURIComponent(id)+'/schedule',undefined,undefined,{'X-RotiHai-Require-Fresh':'1'});
  if(kind==='order'&&!ownsOrder(value as Order))throw new Error('This order is unavailable for your account.');
  client.setQueryData(['customer',user.id,kind==='order'?'/api/orders/'+encodeURIComponent(id):'/api/subscriptions/'+encodeURIComponent(id)+'/schedule'],value);
  return kind==='order'?value as Order:(value as Schedule).subscription;
 }
 async function reconcile(){
  if(resumeLock.current)return;resumeLock.current=true;
  try{
   let latest=await freshRecord();
   const saved=await pendingPayment.read(user.id);
   if(kind==='order'&&gatewayMode&&gatewayMode!=='unavailable'&&!backendPaymentRecorded((latest as Order).paymentStatus)){
    const result=await gatewayRequest('reconcile',saved);
    if(!alive.current)return;
    setGatewayState(result.state);
    if(result.state==='confirmed')latest=await freshRecord();
   }
   if(!alive.current)return;
   const paidStatus=kind==='order'?(latest as Order).paymentStatus:(latest as Schedule['subscription']).isPaid?'paid':'pending';
   if(saved?.id===id){
    const next={...saved,phase:['cancelled','rejected','expired'].includes(latest.status)?'closed' as const:backendPaymentRecorded(paidStatus)?'backend_recorded' as const:saved.phase==='launching'?'returned' as const:saved.phase};await pendingPayment.save(user.id,next);setAttempt(next);
    if(backendPaymentRecorded(paidStatus)&&saved.cartKey){const group=cart.groups.find(g=>g.key===saved.cartKey);if(group&&canClearPaidBasket(saved,group.items))cart.clear(saved.cartKey);}
   }
   if(kind==='order'&&confirmedOrderTracking(latest as Order,id))details();
  }catch(e){setError((e as Error).message+' Your payment reference is saved; do not pay again until its status is checked.');}finally{resumeLock.current=false;}
 }
 useEffect(()=>{let previous=AppState.currentState;const listener=AppState.addEventListener('change',next=>{if(next==='active'&&previous!=='active'){setNativeOpen(false);void reconcile();}previous=next;});return()=>listener.remove();},[id,kind,user.id,cart.groups,gatewayMode]);
 useEffect(()=>{if(ready&&record)void reconcile();},[ready,status,record?.status,gatewayMode]);
 useEffect(()=>{if(online&&!wasOnline.current&&ready&&record)void reconcile();wasOnline.current=online;},[online,ready]);
 useEffect(()=>{if(ready&&kind==='order'&&attempt?.phase==='reported'&&order.data&&ownsOrder(order.data)&&!['cancelled','rejected','expired'].includes(order.data.status))details();},[ready,attempt?.phase,order.data?.id]);
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(null);try{await fn();}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}};
 const openDetails=(acknowledged=false)=>{if(navigated.current||paymentTarget.current!==id+kind||!navigation.isFocused())return;navigated.current=true;if(kind==='order')navigation.reset({index:1,routes:[{name:'Tabs',params:{screen:'Orders'}},{name:'OrderDetails',params:{id,...(acknowledged?{paymentAcknowledged:true}:{})}}]});else navigation.replace('SubscriptionDetails',{id});};
 const details=()=>openDetails();
 checkGateway.current=()=>{void reconcile();};
 async function gatewayRequest(action:'session'|'reconcile',saved:PendingPayment|null){
  const proof=saved?.id===id&&saved.kind==='order'?saved.paymentAccessToken:undefined;
  return request<{state:string;orderId?:string;paymentSessionId?:string;amountPaise?:number}>(
   '/api/payments/gateway/orders/'+encodeURIComponent(id)+'/'+action,{},'POST',
   proof?{'X-RotiHai-Payment-Proof':proof}:undefined
  );
 }
 async function launchGateway(){
  if(!ready||nativeOpen||gatewayMode==='unavailable')return;
  await requireConnection();
  const latest=await freshRecord() as Order;
  if(backendPaymentRecorded(latest.paymentStatus)){await reconcile();return;}
  if(['cancelled','rejected','expired'].includes(latest.status))throw new Error('This order can no longer be paid.');
  const saved=await pendingPayment.read(user.id);
  if(saved&&saved.id!==id&&['launching','returned','reported'].includes(saved.phase))throw new Error('Another payment is awaiting reconciliation. Open Saved checkout first.');
  const current=await gatewayRequest('reconcile',saved);
  if(!alive.current)return;
  setGatewayState(current.state);
  if(current.state==='confirmed'){await reconcile();return;}
  if(!['created','pending','failed','abandoned'].includes(current.state))return;
  const session=await gatewayRequest('session',saved);
  if(!alive.current)return;
  if(session.state==='confirmed'){await reconcile();return;}
  if(!session.orderId||!session.paymentSessionId||session.amountPaise!==Math.round(Number(latest.total)*100))throw new Error('Checkout did not return the saved order total. Check payment status.');
  if(gatewayMode==='mock'){setGatewayState('pending');return;}
  const next:PendingPayment={...(saved?.id===id?saved:{}),id,kind:'order',amount:Number(latest.total),phase:'launching',createdAt:saved?.id===id?saved.createdAt:new Date().toISOString()};
  await pendingPayment.save(user.id,next);
  if(!alive.current)return;
  setAttempt(next);
  setNativeOpen(true);
  try{
   const cleanup=await openCashfreeSandbox(session.orderId,session.paymentSessionId,()=>alive.current,()=>{
    if(!alive.current)return;
    setNativeOpen(false);
    checkGateway.current();
   });
   if(alive.current)nativeCleanup.current=cleanup;
   else cleanup();
  }catch(error){setNativeOpen(false);throw error;}
 }
 async function checkPaymentBeforeRetry(){
  if(kind!=='order')return;
  const path='/api/payments/verification-status/'+encodeURIComponent(id);
  const reply=await request<{outcome:string;message:string}>(path,undefined,undefined,{'X-RotiHai-Require-Fresh':'1'});
  client.setQueryData(['customer',user.id,path],reply);
  if(!['pending','failed'].includes(reply.outcome))throw new Error(reply.message||'Check the order payment status before paying again.');
 }
 async function launch(app:'gpay'|'upi'){
  if(!ready)throw new Error('Your saved checkout is still loading.');
  await checkPaymentBeforeRetry();
  const latest=await freshRecord();
  if(kind==='subscription'&&(latest as Schedule['subscription']).paymentTransactionId)throw new Error('Your payment reference is awaiting admin review. Do not pay again.');
  if(['cancelled','rejected','expired'].includes(latest.status))throw new Error('This order or subscription can no longer be paid.');
  if(kind==='order'?backendPaymentRecorded((latest as Order).paymentStatus):(latest as Schedule['subscription']).isPaid){await reconcile();return;}
  const freshSettings=await request<PaymentSettings>('/api/payment-settings',undefined,undefined,{'X-RotiHai-Require-Fresh':'1'});
  const currentAmount=validatePayableAmount(kind==='order'?(latest as Order).total:(latest as Schedule['subscription']).finalAmount??(latest as Schedule['subscription']).totalAmount??(latest as Schedule['subscription']).price??subscriptions.data?.plan?.price);
  if(currentAmount!==amount)throw new Error('The payable total changed. Review the refreshed order before paying.');
  const uri=paymentAppUri(buildWebUpiUri(freshSettings),Platform.OS,app);
  if(!await Linking.canOpenURL(uri))throw new Error(app==='gpay'?'GPay is unavailable. Use another compatible UPI app or scan the QR code.':'No compatible UPI app was found. Scan the QR code from another device.');
  const saved=await pendingPayment.read(user.id);if(saved&&saved.id!==id&&['launching','returned','reported'].includes(saved.phase))throw new Error('Another payment is awaiting reconciliation. Open Saved checkout first.');
  if(saved?.id===id&&['launching','returned','reported'].includes(saved.phase))throw new Error('A payment may already have been made. Check its status before another attempt.');
  const next:PendingPayment={...(saved?.id===id?saved:{}),id,kind,amount:currentAmount,phase:'launching',createdAt:saved?.id===id?saved.createdAt:new Date().toISOString(),deliveryAddress:kind==='order'?(latest as Order).address:subscription?.address};
  await launchSavedPayment(next,{save:async value=>{await pendingPayment.save(user.id,value);setAttempt(value);},markInitiated:()=>kind==='order'?request<void>('/api/orders/'+encodeURIComponent(id)+'/payment-initiated',{}):Promise.resolve(),open:()=>Linking.openURL(uri)});
 }
 async function report(){
  if(!paid)throw new Error('Confirm that you have paid before continuing.');
  if(['order'].includes(kind)){
   await checkPaymentBeforeRetry();
   const latest=await freshRecord() as Order;
   if(latest.id!==id||validatePayableAmount(latest.total)!==amount)throw new Error('Review the refreshed order total before continuing.');
   if(backendPaymentRecorded(latest.paymentStatus)){details();return;}
   if(['cancelled','expired','rejected'].includes(latest.status))throw new Error('This order is closed.');
   const saved=await pendingPayment.read(user.id);
   if(saved&&saved.id!==id)throw new Error('Another checkout is saved. Check its payment status first.');
   const acknowledgment:PendingPayment={...saved,id,kind,amount,createdAt:saved?.createdAt||new Date().toISOString(),phase:'reported'};
   await pendingPayment.save(user.id,acknowledgment);
   setAttempt(acknowledgment);setPaid(false);setQr(false);
   openDetails(true);
   return;
  }
  if(kind==='subscription'&&!transaction.trim())throw new Error('Enter the UPI transaction/reference ID for admin review.');
  const latest=await freshRecord();
  if(['cancelled','rejected','expired'].includes(latest.status))throw new Error('This order can no longer accept a payment report.');
  if(kind==='order'?backendPaymentRecorded((latest as Order).paymentStatus):(latest as Schedule['subscription']).isPaid){await reconcile();return;}
  if(kind==='subscription'&&(latest as Schedule['subscription']).paymentTransactionId){
    await reconcile();throw new Error('A payment reference is already awaiting admin review. Check its status or contact support.');
  }
  const existing=await pendingPayment.read(user.id);
  const next:PendingPayment={...(existing?.id===id?existing:{}),id,kind,amount:validatePayableAmount(kind==='order'?(latest as Order).total:(latest as Schedule['subscription']).finalAmount??(latest as Schedule['subscription']).totalAmount??(latest as Schedule['subscription']).price??subscriptions.data?.plan?.price),createdAt:existing?.id===id?existing.createdAt:new Date().toISOString(),phase:'reported',reference:transaction.trim()||undefined};
  await pendingPayment.save(user.id,next);setAttempt(next);setQr(false);
  const endpoint=manualReferenceEndpoint(kind,id);
  if(endpoint){await request(endpoint,{paymentTransactionId:transaction.trim()});const sent={...next,referenceSubmitted:true};await pendingPayment.save(user.id,sent);setAttempt(sent);await client.invalidateQueries({queryKey:['customer']});}

 }
 async function allowRetry(){
  await checkPaymentBeforeRetry();
  const latest=await freshRecord();
  if(kind==='subscription'&&(latest as Schedule['subscription']).paymentTransactionId)throw new Error('Your reference is awaiting admin review. Contact support before paying again.');
  if(['cancelled','rejected','expired'].includes(latest.status)||(kind==='order'?backendPaymentRecorded((latest as Order).paymentStatus):(latest as Schedule['subscription']).isPaid)){await reconcile();return;}
  const current=await pendingPayment.read(user.id);
  if(current?.id===id){const next={...current,phase:'ready' as const};await pendingPayment.save(user.id,next);setAttempt(next);setPaid(false);}
 }
 if(settings.isPending||(kind==='order'&&order.isPending)||(kind==='subscription'&&subscriptions.isPending))return <Loading/>;
 if(kind==='order'&&order.data&&!ownsOrder(order.data))return <Page><Title>Payment unavailable</Title><Body>This order is unavailable for your account.</Body></Page>;
 if(kind==='order'&&settlement.isPending)return <Page><Title>Complete your payment</Title><Body muted>Checking your order and payment status…</Body><Loading/></Page>;
 if(kind==='order'&&(settlement.error||!settlement.data))return <Page><Title>Payment status unavailable</Title><Body>If you have paid, please do not pay again. Check your order details for updates.</Body><SupportChat label="Need help with payment? Chat on WhatsApp" orderId={order.data&&ownsOrder(order.data)?id:undefined}/></Page>;
 if(kind==='order'&&['review_required','suspicious'].includes(settlement.data?.outcome||''))return <Page><Title>Payment under review</Title><Body>{settlement.data?.message}</Body><SupportChat label="Need help with payment? Chat on WhatsApp" orderId={order.data&&ownsOrder(order.data)?id:undefined}/><Button title="Order details" onPress={details}/></Page>;
 if(gatewayMode)return <Page>
  <Title>{closed?'Payment unavailable':recorded?'Payment recorded':'Complete your payment'}</Title>
  <Card><Heading>{Number.isFinite(amount)?currency(amount):'Refresh total'}</Heading>
   <Body muted>Order reference · {id}</Body>
   <Body>{gatewayMode==='unavailable'?'Sandbox checkout is unavailable.':recorded?'Payment confirmed by RotiHai.':gatewayState==='authorization_pending'?'Payment authorization is pending. Check status before attempting payment again.':gatewayState==='failed'?'The previous payment failed. Check your bank before retrying.':gatewayState==='abandoned'?'Checkout was closed. Check your bank before retrying.':'RotiHai confirms the payment after checking the gateway.'}</Body>
  </Card>
  <ErrorView error={error||settings.error||order.error} retry={()=>void run(reconcile)}/>
  {!recorded&&!closed&&gatewayMode!=='unavailable'&&['created','pending','failed','abandoned'].includes(gatewayState)&&
   <Button title={gatewayMode==='mock'?'Open mock checkout':'Pay with Cashfree'} disabled={busy||nativeOpen||!ready||!online||!record} onPress={()=>void run(launchGateway)}/>}
  {gatewayMode!=='unavailable'&&<Button title="Check payment status" secondary disabled={busy||!online} onPress={()=>void run(reconcile)}/>}
  <Button title="View order status" secondary onPress={details}/>
  <SupportChat label="Need help with payment? Chat on WhatsApp" orderId={id}/>
 </Page>;
 if(['order'].includes(kind))return <CompactOrderPayment acknowledged={attempt?.phase==='reported'} support={<SupportChat label="Need help with payment? Chat on WhatsApp" orderId={order.data&&ownsOrder(order.data)?id:undefined}/>} amount={amount} merchant={settings.data?.merchantName||'RotiHai'} upiId={settings.data?.upiId} intent={intent} qr={qr} paid={paid} busy={busy} ready={ready&&!!record} online={online} recorded={recorded} closed={closed} unsafeRepeat={unsafeRepeat} gpay={gpay} otherUpi={otherUpi} error={error||settings.error||order.error} onPaid={setPaid} onQr={()=>setQr(!qr)} onPay={app=>void run(()=>launch(app))} onConfirm={()=>void run(report)} onStatus={()=>void run(reconcile)} onRetry={()=>Alert.alert('Check your bank first','Only retry if no money was debited.',[{text:'Go back',style:'cancel'},{text:'Review retry',onPress:()=>void run(allowRetry)}])} onDetails={details}/>;
 return <Page><Text style={{fontFamily:t.semibold,color:t.primary,fontSize:10,letterSpacing:1.4}}>ONE LAST STEP</Text><Title>{closed?'Payment unavailable':recorded?'Payment recorded':'Complete your payment'}</Title>
 <View style={{padding:14,borderRadius:13,backgroundColor:recorded?'#edf7ef':t.pale,flexDirection:'row',gap:10,alignItems:'center'}}><Icon name={recorded?'check':'clock'} color={recorded?t.success:t.primary} size={19}/><View style={{flex:1,gap:3}}><Text style={{fontFamily:t.semibold,color:t.ink,fontSize:12}}>{paymentStatusLabel(status||'pending',attempt?.phase==='reported')}</Text>{attempt?.phase==='reported'&&<Text style={{fontFamily:t.font,fontSize:10,lineHeight:16,color:t.muted}}>{attempt.referenceSubmitted?'Your reference was sent to RotiHai. Admin confirmation is pending.':'Saved on this device. Share your payment reference with RotiHai support for confirmation.'}</Text>}</View></View>
 <Card><Text style={{fontFamily:t.medium,color:t.muted,fontSize:11}}>PAYABLE TO {settings.data?.merchantName||'ROTIHAI'}</Text><Text style={{fontFamily:t.display,color:t.ink,fontSize:31,letterSpacing:-1}}>{Number.isFinite(amount)?currency(amount):'Refresh total'}</Text><Body muted>Order reference · {id}</Body>{settings.data?.upiId&&<Body>{settings.data.upiId}</Body>}<Body muted>Enter this exact amount in your UPI app. RotiHai uses the same payment request as its web app.</Body></Card>
 {kind==='order'&&order.data&&<Card><Heading>Your meal & bill</Heading>{order.data.items?.map((item,i)=><View key={i} style={{flexDirection:'row',gap:12,justifyContent:'space-between'}}><Text style={{fontFamily:t.font,fontSize:12,color:t.ink,flex:1}}>{item.quantity} × {item.name}</Text><Text style={{fontFamily:t.medium,fontSize:12,color:t.ink}}>{currency(item.price*item.quantity)}</Text></View>)}<Body muted>{order.data.address}</Body><Body>Items · {currency(order.data.subtotal)}</Body><Body>Delivery · {currency(order.data.deliveryFee)}</Body>{Number(order.data.platformFee)>0&&<Body>Platform fee · {currency(order.data.platformFee)}</Body>}<Body>Discount · −{currency(order.data.discount)}</Body>{Number(order.data.walletAmountUsed)>0&&<Body>Wallet · −{currency(order.data.walletAmountUsed)}</Body>}<Heading>Total · {currency(order.data.total)}</Heading></Card>}
 <ErrorView error={error||settings.error||order.error||subscriptions.error} retry={()=>void run(reconcile)}/>
 {!recorded&&!closed&&record&&<><Button title={gpay===false?'GPay unavailable on this device':'Pay '+currency(amount)+' with GPay'} disabled={busy||!online||!ready||!intent||gpay!==true||unsafeRepeat} onPress={()=>void run(()=>launch('gpay'))}/>
 {otherUpi&&<Button title="Open another UPI app" secondary disabled={busy||!online||!ready||!intent||unsafeRepeat} onPress={()=>void run(()=>launch('upi'))}/>}
 {intent&&!unsafeRepeat&&<><Button title={qr?'Hide UPI QR code':'Scan a UPI QR code'} secondary disabled={busy} onPress={()=>setQr(!qr)}/>{qr&&<Card><View style={{alignItems:'center'}}><PaymentQR value={intent}/></View><Body muted>Pay exactly {currency(amount)}. Do not start a second payment if money has already been debited.</Body></Card>}</>}
 <Button title="Check payment status" secondary disabled={busy||!online} onPress={()=>void run(reconcile)}/>
 {unsafeRepeat&&<Card><Heading>Already tried paying?</Heading><Body muted>Returning from GPay does not confirm payment. Check status or share your reference with support. Your checkout is saved.</Body><Button title="I was not debited · review retry" secondary disabled={busy||!online} onPress={()=>Alert.alert('Check your bank first','Only retry if no money was debited. RotiHai cannot independently verify a cancelled or failed app payment.',[{text:'Keep checking',style:'cancel'},{text:'Review a new attempt',onPress:()=>void run(allowRetry)}])}/></Card>}
 <Field label="UPI transaction/reference ID" value={transaction} onChangeText={setTransaction} autoCapitalize="none" maxLength={100}/><Toggle title="I have completed this payment" value={paid} onChange={setPaid}/>
 <Button title={kind==='subscription'?'Submit reference for admin review':'Save payment reference for confirmation'} disabled={busy||!online||!paid||!Number.isFinite(amount)||status==='pending_verification'} onPress={()=>void run(report)}/>
 <SupportChat label="Need help with payment? Chat on WhatsApp"/>
 <Body muted>Payment reports are not bank settlement verification. Only the backend can confirm the order and payment status.</Body></>}
 <Button title={recorded||closed?'View order status':'Continue later · keep checkout saved'} secondary onPress={details}/>
 {token&&kind==='order'&&!closed&&!recorded&&<Button title="Review cancellation options" secondary onPress={()=>navigation.navigate('OrderDetails',{id})}/>}
 </Page>;
}
