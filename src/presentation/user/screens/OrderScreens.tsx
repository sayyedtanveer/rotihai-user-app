import {CustomerBillCard} from '../components/CustomerBillCard';
import {SupportChat} from '../components/SupportChat';
import {pendingPayment} from '../../../core/storage/pendingPayment';
import {PaymentAcknowledgmentCelebration} from '../components/PaymentAcknowledgmentCelebration';
import { offerQuantityLabel } from "../../../application/user/cart/cartRules";
import {OrderNotificationReminder} from '../components/NotificationPermission';
import {orderStatusLabel,savedOrderBill,savedMoney,savedItemLine,savedItemSummary,savedPayment,savedOrderDate,orderStatusText,activeHistoryOrder,completedHistoryOrder} from '../../../application/user/orders/orderPresentation';
import {Icon} from '../components/BrandUI';
import {theme as t} from '../theme/theme';
import {endedOrder,clearCompletedActiveOrder,orderForCustomer} from '../../../application/user/orders/orderRules';
import {backendPaymentRecorded,guestReceiptMatches,type PendingPayment} from '../../../application/user/payments/paymentRules';
import {useDeliveryArea} from '../../../core/location/DeliveryAreaProvider';
import {serviceableChefs} from '../../../core/location/discoveryRules';
import {isKitchenOrderable} from '../../../application/user/catalog/menuRules';
import {useConnectivity} from '../../../core/api/connectivity';
import {OrderProgress} from '../components/OrderProgress';
import {OrderTaxDocuments} from '../components/OrderTaxDocuments';
import React, { useEffect,useRef, useState } from 'react';
import { Alert, Linking,Text,View,StyleSheet,Pressable } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApi, useCustomer } from '../../../core/providers/CustomerProvider';
import { useCart } from '../../../application/user/cart/CartProvider';
import { restoreCartItems } from '../../../application/user/cart/restoreCart';
import type { Order,Chef } from '../../../core/api/models';
import { useAppNavigation, type Routes } from '../navigation/types';
import { Page, Title, Heading, Body, Card, Button, Chip, Row, Field, Loading, ErrorView, Empty, currency, nice } from '../components/UI';
export function OrdersScreen() {
 const nav=useAppNavigation(), orders=useApi<Order[]>('/api/orders',{interval:20000});
 const [active,setActive]=useState(false);
 const list=(orders.data||[]).filter(o=>!active || activeHistoryOrder(o.status));
 return <Page compact refreshing={orders.isRefetching} onRefresh={()=>void orders.refetch()}><Title>Your orders</Title><Pressable accessibilityRole="button" onPress={()=>nav.navigate('Recovery')} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:8}}><Icon name="clock" size={17} color={t.primary}/><Text style={cards.trackText}>Saved checkout & pending payments</Text><Icon name="chevron" size={15} color={t.primary}/></Pressable><Row><Chip title="All orders" selected={!active} onPress={()=>setActive(false)}/><Chip title="Active" selected={active} onPress={()=>setActive(true)}/></Row>
 {orders.isPending&&<View accessibilityRole="progressbar" accessibilityLabel="Loading orders" style={{gap:10}}>{[0,1,2].map(index=><View key={index} style={[cards.order,{padding:14,gap:12}]}><View style={{height:13,width:'65%',borderRadius:6,backgroundColor:'#eadfce'}}/><View style={{height:30,borderRadius:8,backgroundColor:'#f4ecdf'}}/><View style={{height:13,width:'35%',borderRadius:6,backgroundColor:'#eadfce'}}/></View>)}</View>}<ErrorView error={orders.error} retry={()=>void orders.refetch()}/>
 {!orders.isPending&&!orders.error&&!list.length&&<Empty title="Your next good meal starts here" subtitle="Your orders and delivery updates will appear here."/>}
 {list.map(o=>{const saved=savedOrderBill(o);return <View key={o.id} style={cards.order}>
 <View style={cards.top}><View style={{flex:1,gap:4}}><Text style={cards.kitchen}>{o.chefName||'RotiHai order'}</Text><Text style={cards.meta}>#{o.id.slice(0,8)} · {savedOrderDate(o.createdAt)}</Text></View><View style={[cards.badge,{backgroundColor:orderTone(o.status).bg}]}><Text style={[cards.badgeText,{color:orderTone(o.status).ink}]}>{orderStatusLabel(o)}</Text></View></View>
 <View style={cards.meals}><Text numberOfLines={2} style={cards.mealText}>{savedItemSummary(o.items)}</Text><Text style={cards.meta}>{o.items?.reduce((n,i)=>n+i.quantity,0)||0} items</Text></View>
 <View style={cards.bottom}><View style={{flex:1}}><Text style={cards.totalLabel}>{saved.payment.totalLabel.toUpperCase()}</Text><Text style={cards.amount}>{savedMoney(saved.totalPaise)}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={'View details for order '+o.id.slice(0,8)} onPress={()=>nav.navigate('OrderDetails',{id:o.id})} style={[cards.trackAction,{minHeight:44}]}><Text style={cards.trackText}>{activeHistoryOrder(o.status)?'Track order':'View details'}</Text><Icon name="arrow" color={t.primary} size={18}/></Pressable></View>

 </View>;})}</Page>;
}
export function OrderDetailsScreen({route,navigation,guestReceipt}:NativeStackScreenProps<Routes,'OrderDetails'>&{guestReceipt?:PendingPayment}){
 const cart=useCart(), reordering=useRef(false);
 const {request,user,token}=useCustomer(),{area}=useDeliveryArea(),online=useConnectivity(),client=useQueryClient(),order=useApi<Order>('/api/orders/'+encodeURIComponent(route.params.id),{interval:10000});
 const settlement=useApi<{outcome:string;message:string}>('/api/payments/verification-status/'+encodeURIComponent(route.params.id),{interval:10000});
 const [reported,setReported]=useState(route.params.paymentAcknowledged===true);
 useEffect(()=>{let alive=true;setReported(route.params.paymentAcknowledged===true);void pendingPayment.read(user.id).then(saved=>{if(alive)setReported(saved?.id===route.params.id&&saved.kind==='order'&&saved.phase==='reported');}).catch(()=>{});return()=>{alive=false;};},[user.id,route.params.id]);
 const needsReview=settlement.data?.outcome==='review_required'||settlement.data?.outcome==='suspicious';

 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
 const o=order.data;
 useEffect(()=>{
  if(!o||order.isCached||(!orderForCustomer(o,user)&&!(user.id==='guest'&&guestReceiptMatches(o,guestReceipt))))return;
  void pendingPayment.reconcileOrder(user.id,o).catch(()=>{});
  void clearCompletedActiveOrder(client,user.id,o).catch(()=>{});
 },[o,order.isCached,user.id,user.phone,guestReceipt,client]);
 useEffect(()=>{navigation.setOptions({title:o&&activeHistoryOrder(o.status)?'Track order':'Order details',headerShadowVisible:false,headerStyle:{backgroundColor:'#fffaf3'},headerTitleStyle:{fontFamily:t.bold,fontSize:18}});},[navigation,o?.status]);
 if(order.isPending)return <Loading/>;
 if(o&&!orderForCustomer(o,user)&&!(user.id==='guest'&&guestReceiptMatches(o,guestReceipt)))return <Page><Empty title="This order is unavailable for your account"/><Button title="Your orders" onPress={()=>navigation.navigate('Tabs',{screen:'Orders'})}/></Page>;
 if(!o)return <Page><ErrorView error={order.error} retry={()=>void order.refetch()}/></Page>;
 const verifiedPayment=settlement.data?.outcome==='confirmed'&&['pending','paid','confirmed'].includes(o.paymentStatus);
 const presentation=savedOrderBill(verifiedPayment?{...o,paymentStatus:'confirmed'}:o);
 const cancel=async()=>{setBusy(true);setError(null);try{await request('/api/orders/'+encodeURIComponent(o.id)+'/cancel',{reason:reason.trim()||'Customer requested cancellation'});await client.invalidateQueries({queryKey:['customer']});}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <Page refreshing={order.isRefetching} onRefresh={()=>void order.refetch()}><PaymentAcknowledgmentCelebration key={o.id} active={route.params.paymentAcknowledged===true} onComplete={()=>navigation.setParams({paymentAcknowledged:undefined})}/><View style={track.hero}><Text style={track.eyebrow}>YOUR ORDER</Text><Text accessibilityRole="header" style={track.status}>{orderStatusLabel(o)}</Text><Text selectable style={track.reference}>Order #{o.id}</Text><Text style={track.reference}>{savedOrderDate(o.createdAt)}</Text></View><OrderPanel><Text style={track.eyebrow}>YOUR KITCHEN</Text><Heading>{o.chefName||o.chef?.name||'RotiHai kitchen'}</Heading>{o.categoryName&&<Body muted>{o.categoryName}</Body>}</OrderPanel>{activeHistoryOrder(o.status)?<OrderPanel><Heading>Order progress</Heading><OrderProgress status={o.status} order={o}/><Body muted>{order.isCached?'Saved order status · reconnect for the latest update.':'Status refreshes automatically.'}</Body></OrderPanel>:<OrderPanel><Heading>Order status</Heading><Body>{orderStatusLabel(o)}</Body>{o.cancellationReason&&<Body muted>{o.cancellationReason}</Body>}</OrderPanel>}
 {token&&activeHistoryOrder(o.status)&&<OrderNotificationReminder/>}
 <OrderPanel tone="sage"><Heading>Delivery information</Heading><Body>{o.address}</Body>{(o.deliveryDate||o.deliveryTime)&&<Body>{o.deliveryDate} {o.deliveryTime}</Body>}{o.deliveryInstructions&&<Body muted>{o.deliveryInstructions}</Body>}{o.deliveryPersonName&&<Body>{o.deliveryPersonName}</Body>}{o.deliveryPersonPhone&&<Button title="Call delivery person" secondary onPress={()=>void Linking.openURL('tel:'+o.deliveryPersonPhone).catch(()=>setError('Unable to open phone app'))}/>}
 {o.customerLatitude!=null&&o.customerLongitude!=null&&<Button title="View delivery location" secondary onPress={()=>void Linking.openURL('https://www.google.com/maps/search/?api=1&query='+o.customerLatitude+','+o.customerLongitude).catch(()=>setError('Unable to open map'))}/>}</OrderPanel>
 <Button title={busy ? 'Please wait…' : 'Reorder at current prices'} disabled={busy || !online || !cart.ready} secondary onPress={()=>Alert.alert('Reorder these dishes?', 'Current prices and availability will be checked. This replaces your basket for the same kitchen and category; review it before checkout.', [{text:'Cancel',style:'cancel'},{text:'Review basket',onPress:()=>{if(reordering.current)return;reordering.current=true;setBusy(true);setError(null);void (async()=>{if(!area)throw new Error('Choose your delivery area before reordering.');const fresh=<T,>(path:string)=>request<T>(path,undefined,'GET',{'X-RotiHai-Require-Fresh':'1'});const chefs=serviceableChefs(await fresh<Chef[]>('/api/chefs/by-location?latitude='+area.latitude+'&longitude='+area.longitude+'&pincode='+area.pincode),area).filter(isKitchenOrderable);return restoreCartItems(o,fresh,{serviceableChefIds:chefs.map(c=>c.id)});})().then(items=>{cart.restore(items);navigation.navigate('Cart');}).catch(e=>setError(e.message)).finally(()=>{reordering.current=false;setBusy(false);});}}])}/>
 <OrderPanel><Heading>Items ordered</Heading>{o.items?.map((i,index)=>{const line=savedItemLine(i);return <View key={index} style={track.item}><View style={track.quantity}><Text style={track.quantityText}>{line.quantity??'?'}×</Text></View><View style={{flex:1,gap:4}}><Text style={track.itemName}>{i.name}{i.variantName?' · '+i.variantName:''}</Text><Body muted>{offerQuantityLabel((i as any).promotion) || savedMoney(line.unitPaise) + " each"}</Body>{i.specialInstructions&&<Body muted>{i.specialInstructions}</Body>}</View><Text style={track.price}>{savedMoney(line.linePaise)}</Text></View>;})}</OrderPanel>
 <View style={{gap:8}}>
 {!presentation.reconciles&&<Body muted>Detailed breakdown unavailable for this historical order. The saved total is shown below.</Body>}
 <CustomerBillCard rows={presentation.rows} tax={presentation.reconciles ? o.billingSnapshot?.tax : undefined}
   total={presentation.totalPaise} totalLabel={presentation.payment.totalLabel}/>
 {presentation.savingsPaise!==undefined&&<Body muted>Product offers of {savedMoney(presentation.savingsPaise)} are already included in the item subtotal.</Body>}
 </View>
 <OrderPanel tone="sage"><Text style={track.eyebrow}>PAYMENT STATUS</Text><Heading>{needsReview?"Payment under review":reported&&activeHistoryOrder(o.status)&&!backendPaymentRecorded(o.paymentStatus)?"Acknowledgment saved — awaiting verification":presentation.payment.statusLabel}</Heading>{needsReview&&<Body>{settlement.data?.message}</Body>}<Body muted>Payment method · {presentation.payment.methodLabel}</Body></OrderPanel>
 {!reported&&!needsReview&&settlement.data&&!settlement.error&&!backendPaymentRecorded(o.paymentStatus)&&!['cancelled','rejected','expired','failed','refunded'].includes(o.status)&&<Button title="Continue payment" onPress={()=>navigation.navigate('Payment',{id:o.id,kind:'order',amount:Number(o.total)})}/>}
 {token&&activeHistoryOrder(o.status)&&<OrderPanel><Field label="Cancellation reason" value={reason} onChangeText={setReason}/><Button title="Cancel order" secondary disabled={busy} onPress={()=>Alert.alert('Cancel this order?','Cancellation eligibility is checked by the server.',[{text:'Keep order',style:'cancel'},{text:'Cancel order',style:'destructive',onPress:()=>void cancel()}])}/></OrderPanel>}
 <OrderTaxDocuments orderId={o.id} savedOffline={order.isCached} historicalRefundPaise={presentation.payment.refundPaise}/>
 <OrderPanel tone="peach"><Heading>Here to help</Heading>{(o.chefPhone||o.chef?.phone)&&<Button title="Call the kitchen" secondary onPress={()=>void Linking.openURL('tel:'+(o.chefPhone||o.chef?.phone)).catch(()=>setError('Unable to open the phone app.'))}/>}<SupportChat label="Contact RotiHai Support" orderId={o.id}/></OrderPanel>
 <Button title="Back to Home" secondary onPress={()=>navigation.navigate('Tabs',{screen:'Home'})}/><ErrorView error={error||order.error}/></Page>;
}


const track=StyleSheet.create({
 hero:{backgroundColor:'#fff0d9',borderWidth:1,borderBottomWidth:5,borderColor:'#ead3b2',borderRadius:24,padding:22,gap:10,shadowColor:'#9b5a24',shadowOffset:{width:0,height:7},shadowOpacity:.12,shadowRadius:14,elevation:3},
 eyebrow:{fontFamily:t.semibold,fontSize:10,letterSpacing:1.4,color:'#9a6a35'},
 status:{fontFamily:t.bold,fontSize:26,letterSpacing:-.6,color:'#503921'},
 reference:{fontFamily:t.font,fontSize:11,lineHeight:18,color:'#826e58'},
 item:{flexDirection:'row',gap:12,alignItems:'center',paddingVertical:8},
 quantity:{backgroundColor:'#fff1dd',borderRadius:8,padding:8},quantityText:{fontFamily:t.bold,fontSize:12,color:'#8a5d2a'},
 itemName:{fontFamily:t.medium,fontSize:14,lineHeight:21,color:t.ink},price:{fontFamily:t.semibold,fontSize:13,color:t.ink},
 bill:{borderRadius:22,overflow:'hidden',borderWidth:1,borderBottomWidth:4,borderColor:'#e7d6bf',backgroundColor:'#fffdf9',elevation:2,shadowColor:'#8c572c',shadowOffset:{width:0,height:5},shadowOpacity:.09,shadowRadius:12},
 billHeader:{backgroundColor:'#fff1db',padding:18,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 billBody:{padding:18,gap:12},
 billTotal:{padding:18,borderTopWidth:1,borderStyle:'dashed',borderColor:'#dcc5a3',backgroundColor:'#fff7eb',flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 total:{fontFamily:t.bold,fontSize:23,color:'#704521'}
});

function orderTone(status:string){
 if(['delivered','completed'].includes(status))return {bg:'#e6f2e9',ink:'#316b49'};
 if(['cancelled','rejected','expired','failed'].includes(status))return {bg:'#f9e8e3',ink:'#a34b3b'};
 if(status==='refunded')return {bg:'#f0eafa',ink:'#74549a'};
 return {bg:'#fff0d6',ink:'#956020'};
}
function OrderPanel({children,tone='cream'}:{children:React.ReactNode;tone?:'cream'|'sage'|'peach'}){
 return <View style={[cards.panel,{backgroundColor:tone==='sage'?'#f3f8f1':tone==='peach'?'#fff2e9':'#fffdf8',borderColor:tone==='sage'?'#dce8d7':tone==='peach'?'#f1d9c8':'#eaddcb'}]}>{children}</View>;
}
const cards=StyleSheet.create({
 order:{backgroundColor:'#fffdf9',borderRadius:16,borderWidth:1,borderColor:'#eadfce',marginVertical:1},
 top:{padding:12,flexDirection:'row',alignItems:'center',gap:11,flexWrap:'wrap'},
 kitchenIcon:{width:44,height:44,borderRadius:15,backgroundColor:'#ffedd9',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#f6d6ae'},
 kitchen:{fontFamily:t.bold,fontSize:14,lineHeight:20,color:'#473225'},meta:{fontFamily:t.font,fontSize:11,lineHeight:17,color:'#877566'},
 badge:{paddingHorizontal:8,paddingVertical:4,borderRadius:8,maxWidth:'100%'},badgeText:{fontFamily:t.semibold,fontSize:11,lineHeight:16},
 meals:{marginHorizontal:12,padding:9,borderRadius:10,backgroundColor:'#f8f3eb',gap:8},mealText:{fontFamily:t.medium,fontSize:13,lineHeight:21,color:'#5e4d3f'},
 bottom:{padding:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12},totalLabel:{fontFamily:t.semibold,fontSize:9,letterSpacing:1.2,color:'#9a7c5e'},amount:{fontFamily:t.bold,fontSize:18,color:'#503824',marginTop:3},
 trackAction:{flexDirection:'row',gap:8,alignItems:'center',backgroundColor:'#fff0df',paddingHorizontal:14,paddingVertical:12,borderRadius:14},trackText:{fontFamily:t.bold,fontSize:12,color:t.primary},
 panel:{borderRadius:22,borderWidth:1,borderBottomWidth:3,padding:19,gap:12,shadowColor:'#8c643c',shadowOffset:{width:0,height:4},shadowOpacity:.07,shadowRadius:10,elevation:2}
});
