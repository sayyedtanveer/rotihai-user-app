import { sharedUsbTestMode } from '../api/apiBase';
import {Platform} from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {customerApi} from '../api/customerApi';
const KEY='customer-push-token',REGISTRATION='rotihai.push.registration.v2';
type Registration={token:string;revocationSecret?:string;userId?:string;pendingRevoke?:boolean};
let generation=0,operations:Promise<unknown>=Promise.resolve();
function serial<T>(work:()=>Promise<T>):Promise<T>{const next=operations.then(work,work);operations=next.catch(()=>{});return next;}
function supported(){return !sharedUsbTestMode&&Platform.OS!=='web'&&Constants.executionEnvironment!=='storeClient'&&!(typeof __DEV__!=='undefined'&&__DEV__&&process.env.EXPO_PUBLIC_UI_REVIEW==='1');}
export type MobilePushPermission={status:'unavailable'|'undetermined'|'denied'|'granted';canAskAgain:boolean};
export async function readMobilePushPermission():Promise<MobilePushPermission>{
 const projectId=Constants.easConfig?.projectId||Constants.expoConfig?.extra?.eas?.projectId;
 if(!supported()||!projectId)return {status:'unavailable',canAskAgain:false};
 const Notifications:typeof import('expo-notifications')=require('expo-notifications');
 const permission=await Notifications.getPermissionsAsync();
 return {status:permission.granted||permission.status==='granted'?'granted':permission.status==='undetermined'?'undetermined':'denied',canAskAgain:permission.canAskAgain!==false};
}
// Permission can be granted before login. Account registration still requires an access token.
export async function requestMobilePushPermission():Promise<MobilePushPermission>{
 const current=await readMobilePushPermission();
 if(current.status==='unavailable')throw new Error('Notifications are not available in this build yet.');
 const Notifications:typeof import('expo-notifications')=require('expo-notifications');
 if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('orders',{name:'Order updates',importance:Notifications.AndroidImportance.HIGH,vibrationPattern:[0,200,120,200],lightColor:'#C37322'});
 if(current.status!=='granted'&&current.canAskAgain)await Notifications.requestPermissionsAsync();
 return readMobilePushPermission();
}
async function readRegistration():Promise<Registration|null>{const raw=await SecureStore.getItemAsync(REGISTRATION);return raw?JSON.parse(raw):null;}
async function revoke(record:Registration,accessToken=''){
 await customerApi('/api/mobile/push/devices',{token:record.token,...(record.revocationSecret?{revocationSecret:record.revocationSecret}:{})},record.revocationSecret?'':accessToken,'DELETE');
 await SecureStore.deleteItemAsync(REGISTRATION);await AsyncStorage.removeItem(KEY);
}
export async function retryPendingPushCleanup(){if(!supported())return;return serial(async()=>{const record=await readRegistration();if(record?.pendingRevoke&&record.revocationSecret)await revoke(record);});}
export async function enableMobilePush(accessToken:string,requestPermission=true){
 if(!supported())throw new Error('Notifications require the installed RotiHai app.');
 const current=generation;
 return serial(async()=>{
  if(current!==generation)return;
  const Notifications:typeof import('expo-notifications')=require('expo-notifications');
  Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
  const projectId=Constants.easConfig?.projectId||Constants.expoConfig?.extra?.eas?.projectId;
  if(!projectId)throw new Error('Notifications are not available in this build yet.');
  const previous=await readRegistration();
  if(previous?.pendingRevoke)await revoke(previous,accessToken);
  const config=await customerApi<{enabled:boolean}>('/api/mobile/push/config');
  if(!config.enabled)throw new Error('Order notifications are being set up. Please try again later.');
  if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('orders',{name:'Order updates',importance:Notifications.AndroidImportance.HIGH,vibrationPattern:[0,200,120,200],lightColor:'#C37322'});
  let permission=await Notifications.getPermissionsAsync();
  if(permission.status!=='granted'&&requestPermission&&permission.canAskAgain!==false)permission=await Notifications.requestPermissionsAsync();
  if(permission.status!=='granted'){
   if(previous)await revoke(previous,accessToken);
   if(requestPermission)throw new Error('Allow notifications in your phone settings to receive order updates.');return;
  }
  const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
  if(current!==generation)return;
  // Same-token registration atomically replaces the owner on the server.
  // Only revoke a rotated token; revoking on every resume creates a delivery gap.
  if(previous&&previous.token!==token&&!previous.pendingRevoke&&previous.revocationSecret)await revoke(previous);
  const response=await customerApi<{revocationSecret?:string;userId?:string}>('/api/mobile/push/devices',{token,platform:Platform.OS},accessToken);
  const record:Registration={token,revocationSecret:response?.revocationSecret,userId:response?.userId,pendingRevoke:current!==generation};
  await SecureStore.setItemAsync(REGISTRATION,JSON.stringify(record));await AsyncStorage.setItem(KEY,token);
  if(current!==generation)await revoke(record,accessToken);
 });
}
export async function disableMobilePush(accessToken=''){
 generation++; // Invalidates permission/token requests already in flight.
 if(!supported())return;
 return serial(async()=>{
  const record=await readRegistration()||((await AsyncStorage.getItem(KEY))?{token:(await AsyncStorage.getItem(KEY))!}:null);
  if(!record)return;
  await SecureStore.setItemAsync(REGISTRATION,JSON.stringify({...record,pendingRevoke:true}));
  await revoke(record,accessToken); // On failure retain cleanup capability for the next start/resume.
 });
}
