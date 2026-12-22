import React,{createContext,useContext,useEffect,useMemo,useSyncExternalStore} from 'react';
import {AppState,Linking} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {enableMobilePush,readMobilePushPermission,requestMobilePushPermission,retryPendingPushCleanup} from '../../../core/notifications/mobilePush';
import {createNotificationPreferences,notificationEntryIntroKey} from '../../../core/notifications/notificationPreferences';
const Context=createContext<ReturnType<typeof usePreferences>|null>(null);
function usePreferences(token:string,stage:'entry'|'account',promptEnabled:boolean){
 const controller=useMemo(()=>createNotificationPreferences({
  introKey:stage==='entry'?notificationEntryIntroKey:undefined,
  readPermission:readMobilePushPermission,
  register:async ask=>{if(!token){if(ask)await requestMobilePushPermission();return;}await retryPendingPushCleanup();return enableMobilePush(token,ask);},
  read:key=>AsyncStorage.getItem(key),write:(key,value)=>AsyncStorage.setItem(key,value),openSettings:()=>Linking.openSettings(),
 }),[token,stage]);
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
 useEffect(()=>{
  if(!token&&stage!=='entry')return;
  controller.activate();
  let active=true,tokenListener:{remove:()=>void}|undefined;
  void controller.refresh().then(()=>{
   if(!active||!token||controller.getSnapshot().permission==='unavailable')return;
   const Notifications:typeof import('expo-notifications')=require('expo-notifications');
   tokenListener=Notifications.addPushTokenListener(()=>{void controller.refresh();});
  });
  const appState=AppState.addEventListener('change',next=>{if(next==='active')void controller.refresh();});
  return()=>{active=false;appState.remove();tokenListener?.remove();controller.dispose();};
 },[controller,token,stage]);
 return {state,promptEnabled,authenticated:!!token,enable:controller.enable,dismissIntro:controller.dismissIntro,dismissReminder:controller.dismissReminder,openSettings:controller.openSettings};
}
export function NotificationPreferencesProvider({children,token='',stage='account',promptEnabled=true}:React.PropsWithChildren<{token?:string;stage?:'entry'|'account';promptEnabled?:boolean}>){return <Context.Provider value={usePreferences(token,stage,promptEnabled)}>{children}</Context.Provider>;}
export function useNotificationPreferences(){const context=useContext(Context);if(!context)throw new Error('Notification preferences provider missing');return context;}
