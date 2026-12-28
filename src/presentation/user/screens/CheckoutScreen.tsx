import {readInvite,forgetInvite,saveInvite} from '../../../application/user/cart/pendingInvite';
import {CustomerBillCard,receiptChargeRows} from '../components/CustomerBillCard';
import {recoveryRequest,validateAttemptRecovery,recoveredDestination,type OrderAttempt} from '../../../application/user/payments/orderAttemptRecovery';
import {recoverCheckoutPayment} from '../../../application/user/payments/checkoutPaymentRecovery';
import {orderForCustomer} from '../../../application/user/orders/orderRules';
import { offerQuantityLabel, cartLinePrices } from "../../../application/user/cart/cartRules";
import {feeEstimate,validateBillingQuote,assertReviewedBill,checkoutQuoteInput,checkoutQuoteQuery} from '../../../application/user/cart/billingQuote';
import {validatedDeliveryFee} from '../../../core/location/discoveryRules';
import {verificationContact} from '../../../application/user/auth/entryRules';
import {provisionalContact} from '../../../core/storage/provisionalContact';
import {verifyCheckoutReferral} from '../../../application/user/cart/couponRules';
import {checkoutDraftKey} from '../../../core/storage/checkoutState';
import {pendingPayment} from '../../../core/storage/pendingPayment';
import {cartSignature,guestReceiptMatches,receiptForCreatedOrder,type PendingPayment} from '../../../application/user/payments/paymentRules';
import {requireConnection} from '../../../core/api/connectivity';
import {readPrivateJson,writePrivateJson,removePrivateJson} from '../../../core/storage/privateJson';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { Alert,ActivityIndicator,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,View } from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icon} from '../components/BrandUI';
import {theme as t} from '../theme/theme';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApi, useCustomer } from '../../../core/providers/CustomerProvider';
import type { Category, Chef, Order, PaymentSettings, Slot, WalletSettings, CartSettings, Product, ProductOffer, RotiSettings, Schedule } from '../../../core/api/models';
import { useCart } from '../../../application/user/cart/CartProvider';
import { cartFulfillment, addressText, businessDate, lineTotal, money, platformFee, readAddress, validateAddress } from '../../../application/user/cart/cartRules';
import { currentProductOffer,validateFreshItem, slotTiming,slotHasCapacity,selectedDeliverySchedule,formatScheduleTime,scheduleSlotLabel,availablePreorderMeals,selectedPreorderMeal,rotiOrderingBlocked,assertRotiOrderingAllowed } from '../../../application/user/cart/checkoutRules';
import type { Routes } from '../navigation/types';
import { Page, Title, Card, Heading, Body, Button, Field, Row, Chip, Toggle, ErrorView, Empty, Loading, Photo, currency } from '../components/UI';
const confirm = (title: string, message: string) => new Promise<boolean>(resolve => Alert.alert(title, message, [{ text: 'Go back', style: 'cancel', onPress: () => resolve(false) }, { text: 'Continue', onPress: () => resolve(true) }], { cancelable: false }));
export function CheckoutScreen({ route, navigation }: NativeStackScreenProps<Routes, 'Checkout'>) {
  const cart = useCart(), { user, token, deliveryAddress:address, request: apiRequest, login } = useCustomer(), client = useQueryClient();
  const request=React.useCallback(<T,>(path:string,body?:unknown,method?:string)=>apiRequest<T>(path,body,method,{'X-RotiHai-Require-Fresh':'1'}),[apiRequest]);
  const insets=useSafeAreaInsets(),scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(()=>{navigation.setOptions({title:'Review order',headerShadowVisible:false,headerStyle:{backgroundColor:'#fffaf3'},headerTitleStyle:{fontFamily:t.bold,fontSize:18},headerTintColor:'#22262e'});},[navigation]);
  const group = cart.groups.find(g => g.key === route.params.cartKey);
  const cartSubtotal = money(cartLinePrices(group?.items ?? []).reduce((sum, line) => sum + line.total, 0));
  const payment = useApi<PaymentSettings>('/api/payment-settings');
  const wallet = useApi<{balance: number}>('/api/user/wallet',{enabled:!!token});
  const walletSettings = useApi<WalletSettings>('/api/wallet-settings');
  const categories = useApi<Category[]>('/api/categories');
  const cartSettings = useApi<CartSettings[]>('/api/cart-settings');
  const slots = useApi<Slot[]>('/api/delivery-slots');
  const preorderSettings = useApi<Record<string, string>>('/api/admin-settings');
  const [date, setDate] = useState(businessDate(group?.items.some(i=>i.effectiveMode==='preorder')?1:0)), [slotId, setSlotId] = useState(''), [meal, setMeal] = useState('');
  const [coupon, setCoupon] = useState(''), [applied, setApplied] = useState<{code: string; discountAmount: number; subtotal: number} | null>(null);
  const [customerName,setCustomerName]=useState(user.name==='Guest'?'':user.name);
  useEffect(()=>{if(user.name&&user.name!=='Guest')setCustomerName(user.name);},[user.name]);
  const [showDetails,setShowDetails]=useState(false),[showCoupon,setShowCoupon]=useState(false),[showSchedule,setShowSchedule]=useState(false),[scheduleNow,setScheduleNow]=useState(Date.now());
  const [referralInput,setReferralInput]=useState(''),[checkedReferral,setCheckedReferral]=useState<{code:string;message:string}|null>(null);
  const referralEligibility=useApi<{eligible:boolean;reason?:string;pendingCode?:string}>('/api/user/referral-eligibility',{enabled:!!token});
  const [useWallet, setUseWallet] = useState(false);
  const [instructions, setInstructions] = useState(''), [email, setEmail] = useState(user.email || '');
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), lock = useRef(false);
  const attemptKey = (__DEV__&&process.env.EXPO_PUBLIC_UI_REVIEW==='1'?'rotihai.review.order-attempt:':'customer-order-attempt:') + user.id;
  const secureAttemptKey=(__DEV__&&process.env.EXPO_PUBLIC_UI_REVIEW==='1'?'rotihai.review.order-request.':'customer-order-request.')+user.id;
  const [savedPayment,setSavedPayment]=useState<PendingPayment|null>(null),[draftReady,setDraftReady]=useState(false);
  const draftKey=checkoutDraftKey(user.id,route.params.cartKey);
  useEffect(()=>{let active=true;setReferralInput('');setCheckedReferral(null);setDraftReady(false);setMeal('');setSlotId('');setDate(businessDate(group?.items.some(i=>i.effectiveMode==='preorder')?1:0));setShowSchedule(false);void Promise.all([pendingPayment.read(user.id),readPrivateJson<any>(draftKey)]).then(([payment,draft])=>{if(!active)return;setSavedPayment(payment);if(draft){setEmail(draft.email||'');setInstructions(draft.instructions||'');setDate(draft.date||businessDate(group?.items.some(i=>i.effectiveMode==='preorder')?1:0));setSlotId(draft.slotId||'');setMeal(draft.meal||'');setCoupon(draft.coupon||'');}setDraftReady(true);}).catch(()=>setError('Your saved checkout could not be restored. Please review it before continuing.'));return()=>{active=false;};},[draftKey,user.id]);
  useEffect(()=>{if(!draftReady)return;const timer=setTimeout(()=>void writePrivateJson(draftKey,{email,instructions,date,slotId,meal,coupon,referralInput}).catch(()=>setError('Could not save checkout on this device.')),300);return()=>clearTimeout(timer);},[draftReady,draftKey,email,instructions,date,slotId,meal,coupon,referralInput]);
  const [unresolved,setUnresolved] = useState(false), [attemptReady,setAttemptReady] = useState(false);
  const [recoveredOrders,setRecoveredOrders]=useState<Order[]>([]);
  async function readAttempt():Promise<OrderAttempt|null>{const secure=await readPrivateJson<OrderAttempt>(secureAttemptKey);if(secure)return secure;const raw=await AsyncStorage.getItem(attemptKey);return raw?JSON.parse(raw):null;}
  useEffect(()=>{let active=true;void readAttempt().then(value=>{if(active){setUnresolved(!!value);setAttemptReady(true);}}).catch(()=>{if(active)setError('Cannot check the previous order attempt. Restart the app before placing an order.');});return()=>{active=false;};},[attemptKey]);
  const fulfillment=cartFulfillment(group?.items||[]),preorder=fulfillment.preorder;
  const category = categories.data?.find(c => c.id === group?.categoryId);
  const rotiCategory=!!(category?.name||group?.categoryName||'').toLowerCase().includes('roti');
  const offersSchedule = preorder || !!category?.requiresDeliverySlot || rotiCategory;
  useEffect(()=>{if(!offersSchedule)return;const timer=setInterval(()=>setScheduleNow(Date.now()),30000);return()=>clearInterval(timer);},[offersSchedule]);
  const preorderChef=useApi<Chef>('/api/chefs/'+encodeURIComponent(group?.chefId||''),{enabled:preorder&&!!group?.chefId,interval:60000});
  const chefForSlots=preorderChef.data?.id===group?.chefId?preorderChef.data:undefined;
  const preorderOptions=availablePreorderMeals(chefForSlots,preorderSettings.data,date,scheduleNow);
  const chosenPreorder=preorderOptions.find(option=>option.id===meal);
  // As on web, the existing backend endpoint performs the final chef-confirmation check.
  const preorderReady=!preorder||(!!chosenPreorder&&!chosenPreorder.expired&&!!chefForSlots&&chefForSlots.isActive!==false&&!preorderChef.isPending&&!preorderSettings.isPending&&!preorderChef.error&&!preorderSettings.error);
  const rotiSettings=useApi<RotiSettings>('/api/roti-settings',{enabled:rotiCategory,interval:60000});
  const rotiBlocked=rotiOrderingBlocked(rotiSettings.data,rotiCategory);
  const quoteInput=checkoutQuoteInput(group?.chefId,group?.items,address,applied?.code,useWallet,false);
  const fee = useQuery({...checkoutQuoteQuery(user.id,request,quoteInput),enabled:!!group&&!!address,retry:1});
  const offers=useQuery({
    queryKey:['customer',user.id,'checkout-coupons',JSON.stringify(quoteInput)],
    enabled:showCoupon && !!fee.data && !applied,retry:false,staleTime:0,
    queryFn:()=>request<Array<{code:string;validUntil:string;minOrderAmount:number;restrictions:string;reason?:string;savingsPaise:number}>>('/api/checkout/coupons',quoteInput)
  });
  useEffect(()=>{
    if(applied && ['COUPON_INELIGIBLE','COUPON_CHANGED'].includes((fee.error as any)?.code)){
      setCoupon('');setApplied(null);setError(fee.error!.message);
    }
  },[applied,fee.error]);
  const applyCoupon=async(value:string)=>{
    const code=value.trim().toUpperCase();
    const quote=validateBillingQuote(await request('/api/checkout/quote',{...quoteInput,couponCode:code}));
    if(!(quote.bill.discountPaise>0))throw Error('No eligible savings on this basket.');
    setCoupon(code);setApplied({code,discountAmount:quote.bill.discountPaise/100,subtotal:quote.bill.subtotalPaise/100});setShowCoupon(false);
  };
  const estimate = feeEstimate(fee.error);
  const subtotal=fee.data?fee.data.bill.subtotalPaise/100:cartSubtotal;
  useEffect(()=>{
    if(!draftReady || !token || !referralEligibility.data?.eligible)return;
    let active=true;
    void readInvite(user.id).then(async saved=>{
      const code=referralEligibility.data?.pendingCode || saved;
      if(!active||!code)return;
      setReferralInput(old=>old||code);
    });
    return()=>{active=false;};
  },[draftReady,user.id,token,referralEligibility.data?.eligible,referralEligibility.data?.pendingCode]);
  useEffect(()=>{
    let live=true;
    setCheckedReferral(null);
    if(token && referralInput && referralEligibility.data?.eligible){
      void readInvite(user.id).then(async saved=>{
        if(!live || referralInput!==(referralEligibility.data?.pendingCode||saved))return;
        const result=await verifyCheckoutReferral(request,referralInput,subtotal);
        if(live)setCheckedReferral(result);
      }).catch(e=>{if(live)setError(e.message);});
    }
    return()=>{live=false;};
  },[token,user.id,referralInput,subtotal,referralEligibility.data?.eligible,referralEligibility.data?.pendingCode]);
  const productSavings=(fee.data?.productSavingsPaise??0)/100;
  const discount = fee.data?.bill.discountPaise/100 || 0;
  const feeExplanation=fee.data?.platformFeeExplanation||'';
  const convenience = fee.data?.bill.platformFeePaise/100 || 0;
  const walletAmount=fee.data?.bill.walletCreditPaise/100 || 0;
  const quotedWallet=fee.data?.wallet;
  const total=fee.data?.bill.payablePaise/100 || 0;
  const setting = cartSettings.data?.find(s => s.categoryId === group?.categoryId);
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(null);
    try { await fn(); } catch (e) { const failure=e as any;setError(failure.message);if(failure.status===409){await fee.refetch();} }
    finally { lock.current = false; setBusy(false); }
  };
  const verifyCheckoutContact = async () => {
    await writePrivateJson(draftKey, {email,instructions,date,slotId,meal,coupon,referralInput});
    login({name:'Checkout',params:route.params});
  };
  const placeOrder = () => run(async () => {
    if(fulfillment.mixed)throw new Error('Instant and preorder-only items need separate checkouts. Remove one delivery type from this basket.');
    if(!customerName.trim())throw new Error('Enter your name for this order.');
    await requireConnection();
    const checkoutPhone=await verificationContact([user.phone],()=>provisionalContact.read());
    if(!checkoutPhone)throw new Error('Your saved delivery number could not be restored. Reopen the app and try again.');
    if(!token)await provisionalContact.save(checkoutPhone,customerName);
    if (!group || !address) throw new Error('Choose a delivery address first.');
    const recovery=await recoverCheckoutPayment(await pendingPayment.read(user.id),{key:group.key,items:group.items},{
      read:async saved=>{
        if(saved.kind==='order'){
          const latest=await request<Order>('/api/orders/'+encodeURIComponent(saved.id));
          if(token?!orderForCustomer(latest,user):!guestReceiptMatches(latest,saved))throw new Error('The saved order could not be verified for this account. Check Saved checkout before continuing.');
          return {id:latest.id,status:latest.status,paymentStatus:latest.paymentStatus};
        }
        const latest=(await request<Schedule>('/api/subscriptions/'+encodeURIComponent(saved.id)+'/schedule')).subscription;
        return {id:latest.id,status:latest.status,paymentStatus:latest.isPaid?'paid':'pending'};
      },
      save:async saved=>{await pendingPayment.save(user.id,saved);setSavedPayment(saved);},
    });
    if(recovery.action==='resume'&&recovery.payment){
      const saved=recovery.payment;
      if(!recovery.sameBasket&&!await confirm('Another payment is saved','A previous '+(saved.kind==='order'?'order':'subscription')+' payment of '+currency(saved.amount)+' is still pending. Open that payment first? Your current basket stays saved.'))return;
      navigation.navigate('Payment',{id:saved.id,kind:saved.kind,amount:saved.amount});return;
    }
    if(!attemptReady)throw new Error('Your saved checkout is still loading.');
    if(unresolved||await readAttempt()){setUnresolved(true);throw new Error('Your checkout is saved. Tap Continue to payment to resume it safely.');}
    const invalid = validateAddress(address); if (invalid) throw new Error(invalid);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    if (preorder && !meal) throw new Error('Choose a preorder meal time.');
    if (coupon.trim() && (!applied || applied.code !== coupon.trim().toUpperCase())) throw new Error('Apply or remove the coupon before continuing.');
    const [latestCategories,chef,products,freshPayment,freshWallet,freshWalletSettings,freshSlots,orderingRules] = await Promise.all([
      request<Category[]>('/api/categories'),
      request<Chef>('/api/chefs/'+encodeURIComponent(group.chefId)),
      Promise.all(group.items.map(async item => {
        const product=await request<Product>('/api/products/'+encodeURIComponent(item.id));
        return {item,product,offer:await currentProductOffer(request,product,item.offer)};
      })),
      payment.refetch(), token?wallet.refetch():Promise.resolve({error:null}), walletSettings.refetch(),
      offersSchedule&&!preorder&&slotId?request<Slot[]>('/api/delivery-slots'):Promise.resolve(undefined),
      rotiCategory?request<RotiSettings>('/api/roti-settings'):Promise.resolve(undefined),
    ]);
    const currentCategory=latestCategories.find(c=>c.id===group.categoryId);if(!currentCategory)throw new Error('This food category is no longer available.');client.setQueryData(['customer',user.id,'/api/categories'],latestCategories);
    const latestRoti=currentCategory.name.toLowerCase().includes('roti');if((preorder||!!currentCategory.requiresDeliverySlot||latestRoti)!==offersSchedule||latestRoti!==rotiCategory)throw new Error('The delivery options changed. Review your refreshed checkout before continuing.');
    if(latestRoti)assertRotiOrderingAllowed(orderingRules);
    if (chef.isActive===false||(!(chef.isCurrentlyOpen ?? chef.isActive) && !preorder)) throw new Error('This kitchen is currently closed.');
    for (const {item,product,offer} of products) validateFreshItem(item,product,offer,chef,true);
    let freshRegularSlot:Slot|undefined;
    if (freshSlots) {
      client.setQueryData(['customer',user.id,'/api/delivery-slots'],freshSlots);
      const selected = freshSlots.find(s => s.id === slotId && s.isActive !== false && slotHasCapacity(s));
      if (!selected || slotTiming(selected, date).ended) throw new Error('This slot has passed or is unavailable. Choose another slot.');
      freshRegularSlot=selected;
      if (slotTiming(selected, date).late && !await confirm('Kitchen confirmation required', 'The booking cutoff has passed. The kitchen must confirm this delivery. Continue?')) return;
    }
    if (freshPayment.error || freshWallet.error || freshWalletSettings.error) throw new Error('Could not refresh checkout settings. Please try again.');
    let preorderTime: string | undefined;
    if (preorder) {
      const settings = await preorderSettings.refetch();
      if (settings.error || !settings.data) throw new Error('Could not load meal delivery times. Please try again.');
      preorderTime=selectedPreorderMeal(chef,settings.data,date,meal).startTime;
      const check = await request<{allowed: boolean; requiresChefConfirmation: boolean; warning?: string}>('/api/orders/validate-preorder', { chefId: group.chefId, deliverySlotId: meal, deliveryDate: date });
      if (!check.allowed) throw new Error(check.warning || 'This preorder slot is unavailable.');
      if (check.requiresChefConfirmation && !await confirm('Kitchen confirmation required', check.warning || 'This preorder needs confirmation from the kitchen. Continue?')) return;
    }
    if(referralInput.trim()&&!checkedReferral)throw new Error('Apply your referral code or clear it before placing the order.');
    if(checkedReferral&&!token){await verifyCheckoutContact();return;}
    if(checkedReferral)await verifyCheckoutReferral(request,checkedReferral.code,subtotal);
    // The order endpoint compares this exact reviewed quote with authoritative current pricing.
    const freshFee = fee.data && Date.parse(fee.data.expiresAt)>Date.now()+15_000
      ? {data:fee.data,error:null} : await fee.refetch();
    if (freshFee.error || !freshFee.data) throw freshFee.error || new Error('Unable to validate delivery charges.');
    if (freshFee.data.deliveryRangeName?.toLowerCase().includes('outside')) throw new Error('This kitchen does not deliver to your selected location. Choose another kitchen or address.');
    const freshDelivery = validatedDeliveryFee(freshFee.data);
    if (freshFee.data !== fee.data) assertReviewedBill(fee.data,freshFee.data);

    let claimed = 0;

    const schedule=selectedDeliverySchedule(preorder,offersSchedule?slotId:'',date,freshRegularSlot?[freshRegularSlot]:slots.data||[],meal,preorderTime);
    const payload = {
      customerName: customerName.trim(), phone: checkoutPhone, email, address: addressText(address),
      locationConfirmed:address.locationConfirmed===true,addressLandmark:address.landmark,
      addressBuilding: address.building, addressStreet: address.street, addressArea: address.area, addressCity: address.city, addressPincode: address.pincode,
      customerLatitude: address.latitude, customerLongitude: address.longitude, deliveryInstructions: instructions.trim(),
      chefId: group.chefId, categoryId: group.categoryId, categoryName: currentCategory.name,
      items: group.items.map(item => ({ id: item.id, name: item.name, price: money(lineTotal(item) / item.quantity), quantity: item.quantity,
        chefId: item.chefId, categoryId: item.categoryId, variantId: item.variantId, variantName: item.variantName, specialInstructions: item.specialInstructions })),
      quoteId:freshFee.data.quoteId,useWallet,referralCode:checkedReferral?.code,
      subtotal, deliveryFee: freshDelivery, platformFee: convenience, discount, total, couponCode: applied?.code, walletAmountUsed: walletAmount, bonusUsedAtCheckout: claimed,
      effectiveMode: preorder ? 'preorder' : undefined, ...schedule,
      status: 'pending', paymentStatus: 'pending',
    };
    const attempt:OrderAttempt={version:2,paymentAccessToken:freshFee.data.paymentAccessToken,amount:freshFee.data.bill.payablePaise/100,requestKey:freshFee.data.quoteId,quoteId:freshFee.data.quoteId,createdAt:new Date().toISOString(),cartKey:group.key,items:group.items.map(i=>({id:i.id,variantId:i.variantId,quantity:i.quantity,specialInstructions:i.specialInstructions}))};
    await writePrivateJson(secureAttemptKey,attempt);
    await AsyncStorage.setItem(attemptKey,JSON.stringify({createdAt:attempt.createdAt,cartKey:attempt.cartKey,items:attempt.items}));
    setUnresolved(true);
    const result = await request<Order | {order: Order}>('/api/orders', {...payload,idempotencyKey:freshFee.data.quoteId});
    const order = 'order' in result ? result.order : result;
    if (!order?.id) throw new Error('Order submission returned an unexpected response. Check My Orders before trying again.');
    // Start the payment status read while the durable order receipt is being saved.
    if(checkedReferral)void forgetInvite(user.id).catch(()=>{});
    const verificationPath='/api/payments/verification-status/'+encodeURIComponent(order.id);
    void client.prefetchQuery({queryKey:['customer',user.id,verificationPath],queryFn:()=>request(verificationPath)});
    await pendingPayment.save(user.id,{id:order.id,kind:'order',amount:Number(order.total),phase:'ready',createdAt:new Date().toISOString(),cartKey:group.key,cartSignature:cartSignature(group.items),cartReleased:true,deliveryAddress:addressText(address),...(freshFee.data.paymentAccessToken?{paymentAccessToken:freshFee.data.paymentAccessToken}:{}),guestReceipt:token?undefined:receiptForCreatedOrder(order,checkoutPhone)});
    await AsyncStorage.removeItem(attemptKey);
    await removePrivateJson(secureAttemptKey);
    setUnresolved(false);
    // The durable receipt is saved above; unrelated refreshes must not delay payment.
    client.setQueryData(['customer',user.id,'/api/orders/'+encodeURIComponent(order.id)],order);
    // Mark order lists stale without refetching the entire mounted catalog/checkout.
    for (const path of ['/api/orders','/api/user/orders','/api/orders/active']) {
      void client.invalidateQueries({queryKey:['customer',user.id,path],refetchType:'none'}).catch(()=>{});
    }
    if(Number(order.total)!==freshFee.data.bill.payablePaise/100&&!await confirm('Review your saved order','The saved order amount is '+currency(order.total)+'. Continue to payment for this order?'))return;
    cart.clear(group.key,cartSignature(group.items));
    navigation.replace('Payment', { id: order.id, kind: 'order', amount: Number(order.total) });
  });
  const completeRecovery=async(found:Order,attempt:OrderAttempt,legacy:boolean)=>{
    const contact=await verificationContact([user.phone],()=>provisionalContact.read());
    const guestReceipt=token?undefined:receiptForCreatedOrder(found,contact||'');
    if(token&&!orderForCustomer(found,user))throw new Error('This order is unavailable for your account.');
    const previous=await pendingPayment.read(user.id);
    const prior=previous?.id===found.id&&previous.kind==='order'?previous:null;
    const alreadyReleased=prior?.cartReleased===true;
    const serverDestination=recoveredDestination(found),reported=prior?.phase==='reported'&&serverDestination==='Payment';
    const destination=reported?'OrderDetails':serverDestination,submittedSignature=cartSignature(found.items);
    const sameBasket=!!group&&group.key===attempt.cartKey&&cartSignature(group.items)===cartSignature(attempt.items);
    if(!legacy&&!sameBasket&&!await confirm('Another checkout is saved','The previous order is '+currency(found.total)+'. Continue with that reference? Your current basket stays saved.'))return;
    const phase:PendingPayment['phase']=reported?'reported':destination==='Payment'?(prior&&!['closed','backend_recorded'].includes(prior.phase)?prior.phase:'ready'):'closed';
    if(!legacy&&destination==='Payment'&&attempt.amount!==undefined&&Number(found.total)!==attempt.amount&&!await confirm('Review your saved order','The saved order amount is '+currency(found.total)+'. Continue to payment for this order?'))return;
    const saved:PendingPayment={...prior,...(attempt.paymentAccessToken?{paymentAccessToken:attempt.paymentAccessToken}:{}),id:found.id,kind:'order',amount:Number(found.total),phase,createdAt:found.createdAt,cartKey:attempt.cartKey,cartSignature:submittedSignature,cartReleased:true,deliveryAddress:found.address,guestReceipt};
    await pendingPayment.save(user.id,saved);setSavedPayment(saved);
    await AsyncStorage.removeItem(attemptKey);await removePrivateJson(secureAttemptKey);setUnresolved(false);setRecoveredOrders([]);
    client.setQueryData(['customer',user.id,'/api/orders/'+encodeURIComponent(found.id)],found);
    if(!legacy&&!alreadyReleased&&sameBasket)cart.clear(attempt.cartKey,cartSignature(attempt.items));
    if(destination==='OrderDetails')navigation.replace('OrderDetails',{id:found.id});
    else navigation.replace('Payment',{id:found.id,kind:'order',amount:Number(found.total)});
  };
  const reconcile = () => run(async () => {
    await requireConnection();
    const attempt=await readAttempt();
    if(!attempt){setUnresolved(false);return;}
    const contact=await verificationContact([user.phone],()=>provisionalContact.read());
    const result=validateAttemptRecovery(await request('/api/orders/recover-attempt',recoveryRequest(attempt,contact||'')));
    if(!result.orders.length){
      await AsyncStorage.removeItem(attemptKey);await removePrivateJson(secureAttemptKey);
      setUnresolved(false);setRecoveredOrders([]);await fee.refetch();return;
    }
    if(result.legacy||result.orders.length>1){setRecoveredOrders(result.orders);return;}
    await completeRecovery(result.orders[0],attempt,false);
  });
  const selectRecovered=(candidate:Order)=>run(async()=>{
    const attempt=await readAttempt();if(!attempt)throw new Error('Your checkout changed. Please reopen it.');
    const latest=await request<Order>('/api/orders/'+encodeURIComponent(candidate.id));
    if(latest.id!==candidate.id)throw new Error('The order response could not be verified.');
    await completeRecovery(latest,attempt,true);
  });
  if (!cart.ready) return <Loading />;
  if (!group) return <Page><Empty title="This basket is empty" /><Button title="View baskets" onPress={() => navigation.navigate('Cart')} /></Page>;
  const checkoutDisabled=!preorderReady||fulfillment.mixed||!customerName.trim()||busy||!!rotiBlocked||(rotiCategory&&(rotiSettings.isPending||!!rotiSettings.error||!rotiSettings.data))||unresolved||!attemptReady||!draftReady||!address||!!validateAddress(address)||fee.isFetching||fee.isPending||!!fee.error||!payment.data||!walletSettings.data;
  return <KeyboardAvoidingView style={c.screen} behavior={Platform.OS==='ios'?'padding':undefined} keyboardVerticalOffset={96}>
    <ScrollView ref={scroll} onContentSizeChange={()=>{if(error)scroll.current?.scrollToEnd({animated:true});}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={c.content}>
      <View style={[c.card,c.addressCard]}>
        <View style={c.topRow}><View style={c.iconTile}><Icon name="pin" color={t.primary} size={20}/></View><View style={c.grow}><Text style={c.caption}>DELIVER TO</Text><Text style={c.sectionTitle}>{address?.building||'Choose delivery address'}</Text>{address&&address.locationConfirmed!==true&&<Text style={c.secondary}>Using your saved location · change to review its pin</Text>}</View><CheckoutLink title={address?'Change':'Add'} onPress={()=>navigation.navigate('Address')}/></View>
        {address&&<Text style={c.address}>{[address.street,address.area,address.city,address.pincode].filter(Boolean).join(', ')}</Text>}{address?.landmark&&<Text style={c.addressHint}>Landmark · {address.landmark}</Text>}
        <View style={c.contactRow}><Icon name="account" size={15} color="#78808a"/><Text style={c.secondary}>{user.phone?'+91 '+user.phone:'Restoring your saved contact…'}</Text></View>
        {address&&!!validateAddress(address)&&<Text style={c.error}>{validateAddress(address)}</Text>}
      </View>

      <View style={c.card}>
        <View style={c.topRow}><View style={c.iconTile}><Icon name="home" size={20} color={t.primary}/></View><View style={c.grow}><Text style={c.caption}>YOUR ORDER</Text><Text style={c.kitchen}>{group.chefName}</Text></View><CheckoutLink title="Edit" onPress={()=>navigation.navigate('Cart')}/></View>
        <View style={c.divider}/>
        {group.items.map((item,index)=>{
          const quotedItem=fee.data?.items?.find((q:any)=>q.id===item.id&&(q.variantId||null)===(item.variantId||null));
          const quotedTotal=quotedItem?.lineTotalPaise!=null?quotedItem.lineTotalPaise/100:(quotedItem?.price??lineTotal(item)/item.quantity)*item.quantity;
          const offerLabel=offerQuantityLabel(quotedItem?.promotion);
          const originalTotal=(quotedItem?.originalPrice??item.price)*item.quantity;
          return <View key={item.key} style={[c.item,index>0&&c.itemDivider]}>
          {!!item.image&&<View style={c.foodImage}><Photo uri={item.image} height={48}/></View>}
          <View style={c.grow}><Text style={c.itemName}>{item.name}</Text>{!!item.variantName&&<Text style={c.secondary}>{item.variantName}</Text>}{offerLabel&&<Text style={c.secondary}>{offerLabel}</Text>}{!!item.specialInstructions&&<Text style={c.note}>{item.specialInstructions}</Text>}</View>
          <View style={c.quantity}><Text style={c.quantityText}>× {item.quantity}</Text></View><View style={{alignItems:'flex-end',gap:4}}>{originalTotal>quotedTotal&&<Text style={[c.secondary,{textDecorationLine:'line-through'}]}>{currency(originalTotal)}</Text>}<Text style={c.itemPrice}>{currency(quotedTotal)}</Text></View>
        </View>;})}
        <Pressable accessibilityRole="button" accessibilityState={{expanded:showDetails}} onPress={()=>setShowDetails(v=>!v)} style={c.noteAction}><Icon name="orders" size={16} color="#78808a"/><Text style={[c.secondary,c.grow]}>{instructions||'Add delivery instructions or email'}</Text><Icon name={showDetails?'down':'chevron'} size={15} color="#78808a"/></Pressable>
        {user.name==='Guest'&&<View style={c.card}><Field label="Name for your order" value={customerName} onChangeText={setCustomerName} maxLength={80}/></View>}
        {showDetails&&<View style={c.expanded}><Field label="Delivery instructions (optional)" multiline value={instructions} onChangeText={setInstructions} maxLength={300}/><Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"/></View>}
      </View>

      {offersSchedule&&<View testID="delivery-schedule-card" style={c.scheduleCard}>
        <View style={c.scheduleHeader}><View style={c.iconTile}><Icon name="clock" size={20} color={t.primary}/></View><View style={c.grow}><Text style={c.scheduleEyebrow}>MADE FRESH, ON YOUR TIME</Text><Text style={c.sectionTitle}>When should we deliver?</Text></View><Text style={c.scheduleBadge}>{preorder?'PREORDER':'OPTIONAL'}</Text></View>
        <View style={c.scheduleBody}>
        {!preorder&&<>
          <Pressable accessibilityRole="radio" accessibilityState={{checked:!slotId,disabled:busy}} disabled={busy} onPress={()=>{setSlotId('');setDate(businessDate(0));setShowSchedule(false);}} style={[c.scheduleOption,!slotId&&c.scheduleSelected]}><View style={[c.scheduleRadio,!slotId&&c.scheduleRadioSelected]}>{!slotId&&<View style={c.scheduleRadioDot}/>}</View><View style={c.grow}><Text style={c.scheduleTitle}>Deliver now</Text><Text style={c.secondary}>Regular delivery · no time slot needed</Text></View>{!slotId&&<Icon name="check" color={t.success} size={17}/>}</Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:showSchedule,disabled:busy}} disabled={busy} onPress={()=>setShowSchedule(v=>!v)} style={[c.scheduleOption,!!slotId&&c.scheduleSelected]}><Icon name="clock" color={t.primary} size={20}/><View style={c.grow}><Text style={c.scheduleTitle}>Schedule for later</Text><Text style={c.secondary}>{slotId?`${date===businessDate(0)?'Today':'Tomorrow'} · ${formatScheduleTime(slots.data?.find(s=>s.id===slotId)?.startTime||'')}`:'Browse preferred delivery times'}</Text></View><Icon name={showSchedule?'down':'chevron'} color={t.primary} size={16}/></Pressable>
        </>}
        {(preorder||showSchedule)&&<View style={c.schedulePicker}>
          <Text style={c.scheduleLabel}>{preorder?'Choose your delivery day':'Choose a preferred day'}</Text>
          <View style={c.scheduleDays}>{[0,1].map(offset=>{const value=businessDate(offset),selected=date===value;return <Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:selected,disabled:busy}} disabled={busy} onPress={()=>{if(value!==date)setSlotId('');setDate(value);}} style={[c.scheduleDay,selected&&c.scheduleSelected]}><Text style={[c.scheduleTitle,selected&&{color:t.primary}]}>{offset?'Tomorrow':'Today'}</Text><Text style={c.secondary}>{new Date(value+'T12:00:00+05:30').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})}</Text></Pressable>;})}</View>
          <Text style={c.scheduleLabel}>{preorder?'Your meal time':'Available times'}</Text>
          {preorder?preorderChef.isPending||preorderSettings.isPending?<Text style={c.secondary}>Loading this chef's preorder times…</Text>:preorderOptions.map(option=>{const selected=meal===option.id;return <Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={option.title+' '+formatScheduleTime(option.startTime)+' to '+formatScheduleTime(option.endTime)} accessibilityState={{checked:selected,disabled:busy||option.expired}} disabled={busy||option.expired} onPress={()=>setMeal(option.id)} style={[c.scheduleOption,selected&&c.scheduleSelected,option.expired&&{opacity:.48}]}><View style={[c.scheduleRadio,selected&&c.scheduleRadioSelected]}>{selected&&<View style={c.scheduleRadioDot}/>}</View><View style={c.grow}><Text style={c.scheduleTitle}>{option.title}</Text><Text style={c.secondary}>{formatScheduleTime(option.startTime)} – {formatScheduleTime(option.endTime)}</Text><Text style={[c.note,{color:option.expired?t.muted:option.late?t.primary:t.success}]}>{!option.valid?'Time unavailable':option.expired?'Ended for this day':option.late?'Kitchen confirmation needed':'Available'}</Text></View></Pressable>;}):slots.isPending?<Text style={c.secondary}>Loading available times…</Text>:(slots.data||[]).filter(s=>s.isActive!==false).sort((a,b)=>a.startTime.localeCompare(b.startTime)).map(s=>{const timing=slotTiming(s,date,scheduleNow),full=!slotHasCapacity(s),unavailable=timing.ended||full,selected=slotId===s.id,remaining=s.capacity!=null?Number(s.capacity)-Number(s.currentOrders??0):null;return <Pressable key={s.id} accessibilityRole="radio" accessibilityLabel={(s.label||s.name||'Delivery')+' '+formatScheduleTime(s.startTime)+' to '+formatScheduleTime(s.endTime)} accessibilityState={{checked:selected,disabled:busy||unavailable}} disabled={busy||unavailable} onPress={()=>setSlotId(s.id)} style={[c.scheduleOption,selected&&c.scheduleSelected,unavailable&&{opacity:.48}]}><View style={[c.scheduleRadio,selected&&c.scheduleRadioSelected]}>{selected&&<View style={c.scheduleRadioDot}/>}</View><View style={c.grow}><Text style={c.scheduleTitle}>{formatScheduleTime(s.startTime)} – {formatScheduleTime(s.endTime)}</Text>{!!scheduleSlotLabel(s)&&<Text style={c.secondary}>{scheduleSlotLabel(s)}</Text>}<Text style={[c.note,{color:unavailable?t.muted:timing.late?t.primary:t.success}]}>{full?'Fully booked':timing.ended?'Passed for this day':timing.late?'Kitchen confirmation needed':remaining!==null&&remaining<=5?remaining+' slots left':'Available'}</Text></View>{selected&&<Icon name="check" color={t.success} size={16}/>}</Pressable>;})}
          {!preorder&&!slots.isPending&&!slots.data?.some(s=>s.isActive!==false)&&<Text style={c.secondary}>No preferred times are available. You can continue with Deliver now.</Text>}
          {preorder&&!preorderChef.isPending&&!preorderSettings.isPending&&!preorderOptions.length&&<Text style={c.error}>This chef has no preorder meal times enabled. Choose another kitchen.</Text>}
          {preorder&&chosenPreorder&&<Text style={chosenPreorder.expired?c.error:c.secondary}>{chosenPreorder.expired?'This time has ended. Choose another day or time.':chosenPreorder.late?'This request needs kitchen confirmation. We will check again before placing your order.':'Your selected chef’s delivery time will be checked before placing the order.'}</Text>}
          <ErrorView error={preorder?preorderChef.error||preorderSettings.error:slots.error} retry={()=>{if(preorder){void preorderSettings.refetch();void preorderChef.refetch();}else void slots.refetch();}}/>
        </View>}
        <View style={c.scheduleHint}><Icon name="check" size={14} color={t.primary}/><Text style={[c.secondary,{flex:1,color:'#8a6037'}]}>{preorder?'Your kitchen checks availability and confirms late preorder requests.':slotId?'Your preferred time will be checked again before placing the order.':'No preferred time selected. Your order will use regular delivery.'}</Text></View>
        </View>
      </View>}

      <View style={c.card}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:showCoupon}} onPress={()=>setShowCoupon(v=>!v)} style={c.actionRow}><View style={[c.iconTile,c.offerIcon]}><Text style={c.percent}>%</Text></View><View style={c.grow}><Text style={c.sectionTitle}>{applied && discount>0?applied.code+' applied':'Apply a coupon'}</Text><Text style={!!applied?c.saving:c.secondary}>{applied && discount>0?'You save '+currency(discount):'Use your available offer code'}</Text></View><Icon name={showCoupon?'down':'chevron'} size={18} color="#78808a"/></Pressable>
        {showCoupon&&<View style={c.expanded}><Field label="Coupon code" editable={!busy} value={coupon} onChangeText={value=>{setCoupon(value);setApplied(null);}} autoCapitalize="characters"/><Button title="Apply coupon" secondary disabled={busy||!coupon.trim()} onPress={()=>void run(()=>applyCoupon(coupon))}/>
          {!applied && <><Text style={c.sectionTitle}>Available coupons</Text>
            {!fee.data?<Text style={c.secondary}>Confirm your address to see offers.</Text>:offers.isPending?<Text>Checking offers…</Text>:offers.error?
              <CheckoutLink title="Retry loading offers" onPress={()=>void offers.refetch()}/>:offers.data?.length?offers.data.map(o=>
              <View key={o.code} style={c.walletRow}>
               <Text style={c.sectionTitle}>{o.code} · {o.reason||'Save '+currency(o.savingsPaise/100)}</Text>
               <Text style={c.secondary}>Minimum {currency(o.minOrderAmount)} · Ends {new Date(o.validUntil).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST. {o.restrictions}</Text>
               {!!o.savingsPaise && <Button title={'Apply '+o.code} secondary disabled={busy} onPress={()=>void run(()=>applyCoupon(o.code))}/>}
              </View>):<Text style={c.secondary}>No public offers. You can still enter a code.</Text>}
          </>}
        </View>}
        {fee.data?.promotionPolicy?.couponMessage&&<Text style={c.secondary}>{fee.data.promotionPolicy.couponMessage}</Text>}
        {fee.data?.promotionPolicy?.bonusMessage&&<Text style={c.secondary}>{fee.data.promotionPolicy.bonusMessage}</Text>}
        {!!applied&&<CheckoutLink title="Remove coupon" onPress={()=>{setCoupon('');setApplied(null);}}/>}
        {(!token||referralEligibility.data?.eligible||!!referralInput)&&<View style={c.walletRow}><Text style={c.sectionTitle}>Have an invite code?</Text><Field label="Referral code" value={referralInput} editable={!busy} autoCapitalize="characters" onChangeText={value=>{setReferralInput(value);setCheckedReferral(null);if(!value&&token)void forgetInvite(user.id).catch(()=>{});}}/><Button title={token?'Apply referral code':'Verify mobile to use code'} secondary disabled={busy||!referralInput.trim()} onPress={()=>void run(async()=>{if(!token){await saveInvite("guest",referralInput);await verifyCheckoutContact();return;}const result=await verifyCheckoutReferral(request,referralInput,subtotal);await saveInvite(user.id,result.code);setCheckedReferral(result);})}/>{checkedReferral&&<Text style={c.secondary}>{checkedReferral.message}</Text>}</View>}

        {token&&Number(wallet.data?.balance)>0&&<View style={c.walletRow}>
          <Toggle title={useWallet&&walletAmount>0?'Use wallet · '+currency(walletAmount)+' applied':'Use wallet credit'} value={useWallet} disabled={busy||fee.isFetching||(!useWallet&&(!quotedWallet||!quotedWallet.eligible))} onChange={setUseWallet}/>
          <Text style={c.secondary}>Wallet balance {currency(wallet.data?.balance)}{quotedWallet?' · Maximum '+currency(quotedWallet.maxUsagePerOrderPaise/100)+' per order':''}</Text>
          {quotedWallet&&<Text style={c.secondary}>{quotedWallet.eligible
            ? (useWallet?'Applying '+currency(walletAmount):'You can use '+currency(quotedWallet.maxApplicablePaise/100)+' on this order')+'. Minimum order '+currency(quotedWallet.minOrderAmountPaise/100)+'.'
            : quotedWallet.reason||'Wallet credit is unavailable for this order.'}</Text>}
        </View>}
      </View>

      {fee.isSuccess ? <View style={{gap:8}}>
        <CustomerBillCard rows={receiptChargeRows(fee.data.bill)} tax={fee.data.tax} total={fee.data.bill.payablePaise}/>
        {productSavings>0&&<Text style={c.secondary}>Product discounts are included in the food subtotal.</Text>}
        {!!feeExplanation&&<View testID="platform-fee-notice" style={c.feeNotice}><Text style={c.feeNoticeText}>{feeExplanation}</Text></View>}
        {Number(fee.data.amountForFreeDelivery)>0&&<Text style={c.saving}>Add {currency(fee.data.amountForFreeDelivery)} in items for free delivery</Text>}
      </View> : <View style={c.billCard} accessibilityLiveRegion="polite">
        <View style={c.billBody}>
          {address&&fee.isFetching&&<ActivityIndicator color={t.primary}/>}
          {estimate ? <>
            <Text style={c.sectionTitle}>Bill estimate</Text>
            <Text style={c.secondary}>Food subtotal {currency(estimate.subtotalPaise/100)}</Text>
            <Text style={c.secondary}>Delivery fee {currency(estimate.deliveryFeePaise/100)}</Text>
            {estimate.platformFeePaise>0 && <Text style={c.secondary}>Platform fee {currency(estimate.platformFeePaise/100)}</Text>}
            {estimate.discountPaise>0 && <Text style={c.secondary}>Discount −{currency(estimate.discountPaise/100)}</Text>}
            {estimate.foodTax.additionalPaise>0 && <Text style={c.secondary}>Additional food GST {currency(estimate.foodTax.additionalPaise/100)}</Text>}
            <Text style={c.secondary}>Final charges are pending. Refresh the bill before placing your order.</Text>
          </> : <Text style={c.secondary}>{!address?'Add your delivery address to see the total.':fee.error?'Bill unavailable. Try again below.':'Getting your current bill…'}</Text>}
        </View>
      </View>}

      {unresolved&&<View style={c.card}><Text style={c.sectionTitle}>Continue your saved checkout</Text><Text style={c.secondary}>{recoveredOrders.length?'Select the order to continue. Your current basket is kept.':'Your basket is saved. Continue to recover your checkout safely.'}</Text>{recoveredOrders.map(o=><Button key={o.id} title={'Continue order #'+o.id.slice(-8)+' · '+currency(o.total)} secondary disabled={busy} onPress={()=>void selectRecovered(o)}/>)}</View>}
      {savedPayment&&!['backend_recorded','closed'].includes(savedPayment.phase)&&<View style={c.card}><Text style={c.sectionTitle}>Continue your existing payment</Text><Text style={c.secondary}>Your order is already saved. Continue with the same reference.</Text><Button title="Resume payment" secondary onPress={()=>navigation.navigate('Payment',{id:savedPayment.id,kind:savedPayment.kind,amount:savedPayment.amount})}/></View>}
      {rotiBlocked&&<View style={c.card}><Text style={c.sectionTitle}>Ordering window</Text><Text style={c.secondary}>{rotiSettings.data?.blockMessage}</Text></View>}
      <ErrorView error={error||(fulfillment.mixed?'Instant and preorder-only items need separate checkouts. Please update your cart.':null)||fee.error||payment.error||walletSettings.error||(rotiCategory?rotiSettings.error:null)} retry={()=>{void fee.refetch();void payment.refetch();}}/>
      <Text style={c.reviewNote}>Please check your items and delivery address before placing your order.</Text>
    </ScrollView>
    <View style={[c.footer,{paddingBottom:Math.max(insets.bottom,12)}]}>
      <View style={c.paymentRow}><View style={c.upiBadge}><Text style={c.upiText}>UPI</Text></View><Text style={c.paymentText}>GPay, UPI apps or QR</Text><Icon name="check" color={t.success} size={16}/></View>
      <View style={c.footerRow}><View style={c.footerAmount}><Text style={c.total}>{estimate ? "Pending" : fee.isSuccess?currency(total):fee.error?'Unavailable':'—'}</Text><Text style={c.secondary}>TOTAL TO PAY</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel={busy?'Please wait':unresolved?'Continue to payment':'Place order · '+currency(total)} accessibilityState={{disabled:busy||!attemptReady||(!unresolved&&checkoutDisabled)}} disabled={busy||!attemptReady||(!unresolved&&checkoutDisabled)} onPress={()=>void (unresolved?reconcile():placeOrder())} style={({pressed})=>[c.placeButton,((busy||!attemptReady||(!unresolved&&checkoutDisabled))||pressed)&&{opacity:.5}]}>{busy?<><ActivityIndicator color="#fff"/><Text style={c.placeText}>Please wait…</Text></>:<><Text style={c.placeText}>{unresolved?'Continue to payment':'Place order'}</Text><Icon name="arrow" color="#fff" size={19}/></>}</Pressable>
      </View>
    </View>
  </KeyboardAvoidingView>;
}
function CheckoutLink({title,onPress}:{title:string;onPress:()=>void}){return <Pressable accessibilityRole="button" onPress={onPress} style={c.link}><Text style={c.linkText}>{title}</Text></Pressable>;}
function BillLine({label,value,saving=false}:{label:string;value:string;saving?:boolean}){return <View style={c.billRow}><Text style={c.billLabel}>{label}</Text><Text style={[c.billValue,saving&&{color:t.success}]}>{value}</Text></View>;}
const c=StyleSheet.create({
 scheduleCard:{borderRadius:20,backgroundColor:'#fffdf8',borderWidth:1,borderColor:'#ead8bd',overflow:'hidden',shadowColor:'#9a6b36',shadowOffset:{width:0,height:3},shadowOpacity:.06,shadowRadius:10,elevation:2},
 scheduleHeader:{flexDirection:'row',gap:10,alignItems:'center',padding:16,backgroundColor:'#fff0da'},
 scheduleEyebrow:{fontFamily:t.semibold,fontSize:8,lineHeight:13,letterSpacing:1,color:'#966a3a'},scheduleBadge:{fontFamily:t.bold,fontSize:8,color:'#946327',backgroundColor:'#fff9ee',paddingHorizontal:7,paddingVertical:5,borderRadius:7,overflow:'hidden'},
 scheduleBody:{padding:14,gap:10},scheduleOption:{minHeight:64,flexDirection:'row',alignItems:'center',gap:12,padding:13,borderRadius:14,borderWidth:1,borderColor:'#eadfd1',backgroundColor:'#fff'},scheduleSelected:{borderColor:'#b77936',backgroundColor:'#fff6e8'},
 scheduleTitle:{fontFamily:t.semibold,fontSize:13,lineHeight:20,color:t.ink},scheduleRadio:{width:20,height:20,borderWidth:1.5,borderColor:'#c9b9a5',borderRadius:10,alignItems:'center',justifyContent:'center'},scheduleRadioSelected:{borderColor:t.primary},scheduleRadioDot:{height:9,width:9,borderRadius:5,backgroundColor:t.primary},
 schedulePicker:{gap:10,paddingTop:5},scheduleLabel:{fontFamily:t.semibold,fontSize:11,color:'#80694e',marginTop:4},scheduleDays:{flexDirection:'row',gap:9},scheduleDay:{flex:1,padding:12,gap:3,minHeight:65,borderRadius:12,borderWidth:1,borderColor:'#eadfd1',backgroundColor:'#fff'},scheduleHint:{flexDirection:'row',gap:8,alignItems:'center',paddingTop:7},

 addressCard:{backgroundColor:'#fff3e2',borderColor:'#ecd3b3'},addressHint:{fontFamily:t.font,fontSize:11,lineHeight:17,color:t.muted},screen:{flex:1,backgroundColor:t.bg},content:{padding:14,gap:12,paddingBottom:18},
 card:{backgroundColor:'#fffdf9',borderRadius:16,padding:13,gap:9,borderWidth:1,borderColor:'#efe5d9'},
 topRow:{flexDirection:'row',alignItems:'center',gap:10},grow:{flex:1,gap:3},
 iconTile:{width:36,height:36,borderRadius:12,backgroundColor:'#fff2e8',alignItems:'center',justifyContent:'center'},
 caption:{fontFamily:t.semibold,fontSize:10,lineHeight:15,letterSpacing:1.2,color:'#7b818b'},
 sectionTitle:{fontFamily:t.bold,fontSize:15,lineHeight:22,color:'#22262e',letterSpacing:-.25},
 kitchen:{fontFamily:t.bold,fontSize:18,lineHeight:25,color:'#22262e',letterSpacing:-.5},
 address:{fontFamily:t.font,fontSize:13,lineHeight:21,color:t.ink},
 contactRow:{flexDirection:'row',alignItems:'center',gap:7},
 secondary:{fontFamily:t.font,fontSize:12,lineHeight:19,color:'#737985'},
 error:{fontFamily:t.medium,fontSize:12,color:t.danger,lineHeight:19},
 divider:{height:1,backgroundColor:'#f0f1f3',marginVertical:2},
 item:{flexDirection:'row',gap:9,alignItems:'center',paddingVertical:5},
 itemDivider:{borderTopWidth:1,borderTopColor:'#f4f4f5',paddingTop:13},
 foodImage:{width:48,borderRadius:11,overflow:'hidden'},
 itemName:{fontFamily:t.medium,fontSize:14,lineHeight:21,color:'#272b33'},
 itemPrice:{fontFamily:t.semibold,fontSize:13,lineHeight:20,color:'#272b33',textAlign:'right'},
 quantity:{paddingHorizontal:9,paddingVertical:4,borderRadius:7,backgroundColor:'#f4f5f7'},
 quantityText:{fontFamily:t.semibold,fontSize:12,color:'#555e68'},
 note:{fontFamily:t.font,fontSize:11,color:'#818894',lineHeight:17},
 noteAction:{flexDirection:'row',alignItems:'center',gap:8,minHeight:48,borderTopWidth:1,borderTopColor:'#f0f1f3',paddingTop:8},
 expanded:{gap:12,paddingTop:5},link:{minHeight:48,paddingHorizontal:5,justifyContent:'center',alignSelf:'flex-start'},
 linkText:{fontFamily:t.semibold,color:t.primary,fontSize:12,lineHeight:20},
 actionRow:{flexDirection:'row',alignItems:'center',gap:11,minHeight:48},
 offerIcon:{backgroundColor:'#ecf5ef'},percent:{fontFamily:t.bold,fontSize:21,color:t.success},
 saving:{fontFamily:t.medium,fontSize:12,lineHeight:19,color:t.success},
 walletRow:{borderTopWidth:1,borderTopColor:'#f0f1f3',paddingTop:8,gap:6},
 billRow:{flexDirection:'row',justifyContent:'space-between',gap:16,alignItems:'center'},
 billLabel:{fontFamily:t.font,color:'#737985',fontSize:13,lineHeight:21},
 billValue:{fontFamily:t.medium,color:'#343942',fontSize:13,lineHeight:21},
 totalRow:{borderTopWidth:1,borderTopColor:'#eaecef',paddingTop:14,marginTop:3,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 total:{fontFamily:t.bold,fontSize:19,lineHeight:26,color:'#22262e',letterSpacing:-.4},
 reviewNote:{fontFamily:t.font,fontSize:11,lineHeight:18,color:'#8a909a',textAlign:'center',paddingHorizontal:12},
 billCard:{borderRadius:20,overflow:'hidden',borderWidth:1,borderColor:'#e9d8bf',backgroundColor:'#fffdf8'},
 billHeader:{paddingHorizontal:14,paddingVertical:12,backgroundColor:'#fff1db',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 billHeading:{flexDirection:'row',alignItems:'center',gap:9},
 billBrand:{fontFamily:t.bold,fontSize:9,letterSpacing:1.2,color:'#9a7547'},
 billBody:{padding:14,gap:9},
 feeNotice:{paddingLeft:8,borderLeftWidth:2,borderLeftColor:'#d6a163',marginTop:1},
 feeNoticeText:{fontFamily:t.medium,fontSize:12,lineHeight:19,color:'#96602f'},
 billSaving:{flexDirection:'row',gap:7,alignItems:'center',paddingHorizontal:18,paddingBottom:14},
 billTotalRow:{borderTopWidth:1,borderStyle:'dashed',borderColor:'#e1cba9',backgroundColor:'#fff7eb',padding:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 billTotalLabel:{fontFamily:t.bold,fontSize:11,lineHeight:18,letterSpacing:.9,color:'#8e6132'},
 billTotalAmount:{fontFamily:t.bold,fontSize:21,lineHeight:28,letterSpacing:-.7,color:'#704521'},
 footer:{paddingTop:9,paddingHorizontal:18,backgroundColor:'#fffaf3',borderTopWidth:1,borderTopColor:'#ebdfcf',gap:8},
 paymentRow:{flexDirection:'row',alignItems:'center',gap:8},upiBadge:{borderRadius:5,backgroundColor:'#edf5ef',paddingHorizontal:7,paddingVertical:4},
 upiText:{fontFamily:t.bold,fontSize:10,color:t.success},paymentText:{fontFamily:t.medium,fontSize:12,color:'#555e68',flex:1},
 footerRow:{flexDirection:'row',alignItems:'center',gap:14},footerAmount:{gap:2,minWidth:96,flexShrink:1},
 placeButton:{flex:1,minHeight:48,borderRadius:14,backgroundColor:t.primary,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:12,paddingHorizontal:16},
 placeText:{fontFamily:t.bold,fontSize:15,color:'#fff'},
});
