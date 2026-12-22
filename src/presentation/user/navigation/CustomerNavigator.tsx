import {NotificationPreferencesProvider} from '../hooks/NotificationPreferencesProvider';
import {ownsGuestOrder,type PendingPayment} from '../../../application/user/payments/paymentRules';
import {pendingPayment} from '../../../core/storage/pendingPayment';
import {resumedNavigationState} from '../../../application/user/auth/entryRules';
import React from 'react';
import {Text} from 'react-native';
import Svg,{Defs,LinearGradient,Stop,Rect,Path} from 'react-native-svg';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme as t} from '../theme/theme';
import {Icon} from '../components/BrandUI';
import {DeliveryAreaScreen} from '../screens/DeliveryAreaScreen';
import {ExploreScreen} from '../screens/DiscoveryScreen';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {Page,Title,Body,Button,Loading} from '../components/UI';
import {CustomerProvider,useCustomer} from '../../../core/providers/CustomerProvider';
import {CartProvider,useCart} from '../../../application/user/cart/CartProvider';
import type {Routes,Tabs} from './types';
import {CustomerHomeScreen,CatalogScreen,ProductScreen} from '../screens/CatalogScreens';
import {CartScreen} from '../screens/CartScreen';
import {CheckoutScreen} from '../screens/CheckoutScreen';
import {PaymentScreen} from '../screens/PaymentScreen';
import {OrdersScreen,OrderDetailsScreen} from '../screens/OrderScreens';
import {SubscriptionsScreen,SubscribeScreen,SubscriptionDetailsScreen,CustomSubscriptionScreen} from '../screens/SubscriptionScreens';
import {AccountScreen,ProfileScreen,WalletScreen,ReferralsScreen,NotificationsScreen,PrivacyScreen} from '../screens/AccountScreens';
import {NotificationNavigation} from './NotificationNavigation';
import {RecoveryScreen} from '../screens/RecoveryScreen';
import {AddressScreen} from '../screens/AddressScreen';
function protectedScreen(Component: React.ComponentType<any>) { return function Protected(props:any) { const {token,login}=useCustomer(); return token ? <Component {...props}/> : <Page><Title>Continue with your RotiHai account</Title><Body>Sign in to continue. Your basket stays saved.</Body><Button title="Sign in with mobile" onPress={()=>login(['Orders','Account','Subscriptions','Referrals'].includes(props.route.name) ? {name:'Tabs',params:{screen:props.route.name}} : {name:props.route.name,params:props.route.params})}/></Page>; }; }
// Guest access requires the encrypted receipt saved from this device's successful
// public order-creation response. A phone number alone never opens order history.
function receiptProtectedScreen(Component:React.ComponentType<any>){
 const Protected=protectedScreen(Component);
 return function ReceiptProtected(props:any){
  const {token}=useCustomer(),id=props.route.params?.id,kind=props.route.params?.kind||'order';
  const [loaded,setLoaded]=React.useState<{id:string;receipt:PendingPayment|null}|null>(null);
  React.useEffect(()=>{let alive=true;if(!token)void pendingPayment.read('guest').then(receipt=>{if(alive)setLoaded({id,receipt});}).catch(()=>{if(alive)setLoaded({id,receipt:null});});return()=>{alive=false;};},[token,id]);
  if(token)return <Component {...props}/>;
  if(!loaded||loaded.id!==id)return <Loading/>;
  return ownsGuestOrder(loaded.receipt,id,kind)?<Component {...props} guestReceipt={loaded.receipt}/>:<Protected {...props}/>;
 };
}

const Stack=createNativeStackNavigator<Routes>();
const Tab=createBottomTabNavigator<Tabs>();
const ProtectedOrdersScreen=protectedScreen(OrdersScreen);
const ProtectedAccountScreen=protectedScreen(AccountScreen);
const ProtectedSubscriptionsScreen=protectedScreen(SubscriptionsScreen);
const ProtectedCustomSubscriptionScreen=protectedScreen(CustomSubscriptionScreen);
const ProtectedRecoveryScreen=protectedScreen(RecoveryScreen);
const ProtectedReferralsScreen=protectedScreen(ReferralsScreen);
const ProtectedNotificationsScreen=protectedScreen(NotificationsScreen);
const ProtectedWalletScreen=protectedScreen(WalletScreen);
const ProtectedProfileScreen=protectedScreen(ProfileScreen);
const ProtectedPaymentScreen=receiptProtectedScreen(PaymentScreen);
const ProtectedOrderDetailsScreen=receiptProtectedScreen(OrderDetailsScreen);
const ProtectedSubscriptionDetailsScreen=protectedScreen(SubscriptionDetailsScreen);
// Match the orange gift and gold ribbon on the Home hanging invitation.
function InviteTabGift(){return <Svg width={23} height={23} viewBox="0 0 44 44" accessible={false}><Defs><LinearGradient id="footerInviteGift" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#f7a12f"/><Stop offset="1" stopColor="#b9511c"/></LinearGradient><LinearGradient id="footerInviteRibbon" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#ffe0a1"/><Stop offset="1" stopColor="#eab65c"/></LinearGradient></Defs><Rect x={8} y={18} width={28} height={22} rx={4} fill="url(#footerInviteGift)"/><Rect x={6} y={13} width={32} height={8} rx={2.5} fill="#de7823"/><Path d="M22 13c-11 0-13-8-7-7 4 0 7 7 7 7s3-7 7-7c6-1 4 7-7 7" fill="none" stroke="#e9b45c" strokeWidth={2.5}/><Path d="M19 13h6v27h-6z" fill="url(#footerInviteRibbon)"/></Svg>;}
function CustomerTabs(){return <><NotificationNavigation/><Tab.Navigator backBehavior="history" screenOptions={({route})=>({headerShown:false,animation:'none',tabBarActiveTintColor:t.primary,tabBarInactiveTintColor:t.muted,tabBarActiveBackgroundColor:'#fff2df',tabBarStyle:{backgroundColor:'#fffdf8',borderTopColor:t.border,elevation:0},tabBarItemStyle:{paddingVertical:4},tabBarLabelStyle:{fontFamily:t.semibold,fontSize:10,lineHeight:14},tabBarIcon:({color})=>route.name==='Referrals'?<InviteTabGift/>:<Icon size={21} color={color} name={route.name==='Home'?'home':route.name==='Subscriptions'?'calendar':route.name==='Orders'?'orders':'account'}/>})}>
<Tab.Screen name="Home" component={CustomerHomeScreen}/><Tab.Screen name="Subscriptions" component={SubscriptionsScreen} options={{title:'Subscribe'}}/><Tab.Screen name="Referrals" component={ProtectedReferralsScreen} options={{title:'Invite',tabBarActiveTintColor:'#b9511c',tabBarInactiveTintColor:'#b9511c'}}/><Tab.Screen name="Orders" component={ProtectedOrdersScreen}/><Tab.Screen name="Account" component={AccountScreen} options={{title:'Profile'}}/>
</Tab.Navigator></>;}
export function CustomerNavigator({token,onLogout,onLogin,destination,notificationPromptEnabled=true}:{notificationPromptEnabled?:boolean;token:string;onLogout:()=>void;onLogin:(destination?:any,contactPhone?:string)=>void;destination?:any}){
 return <SafeAreaProvider><SafeAreaView style={{flex:1}} edges={['top','left','right']}><CustomerProvider token={token} onLogout={onLogout} onLogin={onLogin}><CartProvider><NotificationPreferencesProvider token={token} promptEnabled={notificationPromptEnabled}><NavigationContainer initialState={resumedNavigationState(destination)}><Stack.Navigator screenOptions={{
  animation:'none',
  headerTintColor:t.primary,headerStyle:{backgroundColor:t.bg},contentStyle:{backgroundColor:t.pale},
 }}>
 <Stack.Screen name="Tabs" component={CustomerTabs} options={{headerShown:false}}/>
 <Stack.Screen name="Cart" component={CartScreen}/><Stack.Screen name="Explore" component={ExploreScreen}/><Stack.Screen name="DeliveryArea" component={DeliveryAreaScreen} options={{title:'Delivery area'}}/>
 <Stack.Screen name="Catalog" component={CatalogScreen} options={{title:'Menu'}}/><Stack.Screen name="Product" component={ProductScreen} options={{title:'Dish details'}}/>
 <Stack.Screen name="Checkout" component={CheckoutScreen}/><Stack.Screen name="Payment" component={ProtectedPaymentScreen}/><Stack.Screen name="OrderDetails" component={ProtectedOrderDetailsScreen} options={{title:'Order tracking'}}/>
 <Stack.Screen name="Subscribe" component={SubscribeScreen}/><Stack.Screen name="SubscriptionDetails" component={ProtectedSubscriptionDetailsScreen} options={{title:'Manage subscription'}}/><Stack.Screen name="CustomSubscription" component={ProtectedCustomSubscriptionScreen} options={{title:'Custom roti plan'}}/>
 <Stack.Screen name="Recovery" component={ProtectedRecoveryScreen} options={{title:'Saved checkout'}}/>
 <Stack.Screen name="Profile" component={ProtectedProfileScreen}/><Stack.Screen name="Wallet" component={ProtectedWalletScreen}/><Stack.Screen name="Notifications" component={ProtectedNotificationsScreen}/><Stack.Screen name="Address" component={AddressScreen}/><Stack.Screen name="Privacy" component={PrivacyScreen}/>
 </Stack.Navigator></NavigationContainer></NotificationPreferencesProvider></CartProvider></CustomerProvider></SafeAreaView></SafeAreaProvider>;}
