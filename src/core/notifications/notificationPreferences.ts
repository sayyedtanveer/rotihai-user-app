import type {MobilePushPermission} from './mobilePush';
export const notificationIntroKey='rotihai.notifications.post-login.v2';
export const notificationEntryIntroKey='rotihai.notifications.first-open.v1';
export const notificationReminderKey='rotihai.notifications.order-reminder.v1';
export type NotificationPreferencesState={
 ready:boolean;permission:MobilePushPermission['status'];canAskAgain:boolean;
 introSeen:boolean;reminderSeen:boolean;busy:boolean;registration:'idle'|'ready'|'error';error:string|null;
};
type Dependencies={
 introKey?:string;
 readPermission:()=>Promise<MobilePushPermission>;register:(ask:boolean)=>Promise<unknown>;
 read:(key:string)=>Promise<string|null>;write:(key:string,value:string)=>Promise<unknown>;openSettings:()=>Promise<unknown>;
};
// One controller per signed-in session. Permission is OS-owned; only prompt decisions are persisted.
export function createNotificationPreferences(deps:Dependencies){
 const introKey=deps.introKey||notificationIntroKey;
 let state:NotificationPreferencesState={ready:false,permission:'unavailable',canAskAgain:false,introSeen:false,reminderSeen:false,busy:false,registration:'idle',error:null};
 let disposed=false,revision=0,flight:{revision:number;promise:Promise<void>}|null=null;
 const listeners=new Set<()=>void>();
 const update=(next:Partial<NotificationPreferencesState>)=>{if(disposed)return;state={...state,...next};listeners.forEach(listener=>listener());};
 const remember=async(key:string)=>{try{await deps.write(key,'1');}catch{/* Keep the in-session decision even if device storage is unavailable. */}};
 const openSettings=async()=>{
  if(disposed)return;
  try{await deps.openSettings();}catch{update({error:'Could not open phone settings. Open Settings, Apps, RotiHai, then Notifications.'});}
 };
 const refresh=()=>{
  if(disposed||state.busy)return Promise.resolve();
  if(flight?.revision===revision)return flight.promise;
  const current=revision;
  const promise=(async()=>{
   try{
    const [permission,intro,reminder]=await Promise.all([deps.readPermission(),deps.read(introKey),deps.read(notificationReminderKey)]);
    if(disposed||state.busy||current!==revision)return;
    update({ready:true,permission:permission.status,canAskAgain:permission.canAskAgain,introSeen:state.introSeen||intro==='1',reminderSeen:state.reminderSeen||reminder==='1'});
    if(permission.status==='unavailable')return;
    try{await deps.register(false);if(current!==revision)return;update({registration:permission.status==='granted'?'ready':'idle',error:null});}
    catch{if(current!==revision)return;update({registration:permission.status==='granted'?'error':'idle',error:permission.status==='granted'?'Permission is allowed. We could not connect order alerts yet. Try again when you are online.':null});}
   }catch{if(current!==revision)return;update({ready:true,registration:'error',error:'Could not check notification settings. Please try again.'});}
  })().finally(()=>{if(flight?.promise===promise)flight=null;});
  flight={revision:current,promise};
  return promise;
 };
 return {
  getSnapshot:()=>state,
  subscribe:(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};},
  refresh,openSettings,
  async enable(){
   if(disposed||state.busy||!state.ready||state.permission==='unavailable')return;
   revision++;
   update({busy:true,introSeen:true,error:null});
   await remember(introKey);
   if(disposed)return;
   try{
    if(state.permission==='denied'&&!state.canAskAgain){await openSettings();return;}
    await deps.register(true);
    const permission=await deps.readPermission();
    update({permission:permission.status,canAskAgain:permission.canAskAgain,registration:permission.status==='granted'?'ready':'idle'});
   }catch{
    try{const permission=await deps.readPermission();update({permission:permission.status,canAskAgain:permission.canAskAgain});}catch{}
    update({registration:state.permission==='granted'?'error':'idle',error:state.permission==='denied'?null:'Could not connect order alerts. Check your connection and try again.'});
   }finally{update({busy:false});}
  },
  async dismissIntro(){update({introSeen:true});await remember(introKey);},
  async dismissReminder(){update({reminderSeen:true});await remember(notificationReminderKey);},
  activate(){disposed=false;},
  dispose(){disposed=true;revision++;listeners.clear();},
 };
}
export function shouldOfferNotificationIntro(state:NotificationPreferencesState,afterSignIn=false){return state.ready&&!state.busy&&!state.introSeen&&(state.permission==='undetermined'||state.permission==='denied'&&(afterSignIn||state.canAskAgain));}
export function shouldOfferOrderReminder(state:NotificationPreferencesState){return state.ready&&state.introSeen&&!state.reminderSeen&&['undetermined','denied'].includes(state.permission);}
