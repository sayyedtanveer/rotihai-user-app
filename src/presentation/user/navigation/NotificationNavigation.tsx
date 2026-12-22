import {createOrderNotificationTap} from '../../../core/notifications/orderNotificationTap';
import React,{useEffect} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {refreshCustomerOrder} from '../../../core/notifications/refreshCustomerOrder';
import {AppState} from 'react-native';
import Constants from 'expo-constants';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {useCustomer} from '../../../core/providers/CustomerProvider';
import type {Order} from '../../../core/api/models';
import type {Routes} from './types';
export function NotificationNavigation(){
 const navigation=useNavigation<NativeStackNavigationProp<Routes>>(),client=useQueryClient();
 const {request,user,token,syncNotices}=useCustomer();
 useEffect(()=>{
  if(!token||Constants.executionEnvironment==='storeClient'||(__DEV__&&process.env.EXPO_PUBLIC_UI_REVIEW==='1'))return;
  const Notifications:typeof import('expo-notifications')=require('expo-notifications');
  Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
  let active=true;
  const handle=createOrderNotificationTap(user.id,{
   ready:()=>active&&!!navigation.getState()?.key,
   owns:async id=>{const orders=await request<Order[]>('/api/user/orders',undefined,'GET',{'X-RotiHai-Require-Fresh':'1'});return orders.some(order=>order.id===id);},
   open:id=>id?navigation.navigate('OrderDetails',{id}):navigation.navigate('Tabs',{screen:'Orders'}),
   sync:syncNotices,clear:()=>Notifications.clearLastNotificationResponseAsync(),
  });
  const response=(value:import('expo-notifications').NotificationResponse|null)=>{
   if(!value)return;
   const data=value.notification.request.content.data||{};
   void refreshCustomerOrder(client,user.id,data).catch(()=>{});
   void handle(value.notification.request.identifier,data).catch(()=>{});
  };
  const resume=()=>{
   void Notifications.getLastNotificationResponseAsync().then(response).catch(()=>{});
   void syncNotices();
  };
  resume();
  const appState=AppState.addEventListener('change',state=>{if(state==='active')resume();});
  const listener=Notifications.addNotificationResponseReceivedListener(response);
  const received=Notifications.addNotificationReceivedListener(notification=>{
   void refreshCustomerOrder(client,user.id,notification.request.content.data||{}).catch(()=>{});
   void syncNotices();
  });
  return()=>{active=false;appState.remove();listener.remove();received.remove();};
 },[navigation,request,user.id,token,syncNotices,client]);
 return null;
}
