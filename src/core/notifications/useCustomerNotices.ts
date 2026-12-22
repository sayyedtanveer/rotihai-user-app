import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import type {Notice} from '../api/models';
import {subscribeNotices,updateNotices} from './notificationHistory';
type Request=<T>(path:string,body?:unknown,method?:string,headers?:Record<string,string>)=>Promise<T>;
export function useCustomerNotices(owner:string|undefined,request:Request){
 const [snapshot,setSnapshot]=useState<{owner:string;items:Notice[]}|null>(null),flight=useRef<{owner:string;promise:Promise<void>}|null>(null);
 const syncNotices=useCallback(async()=>{
  if(!owner||(__DEV__&&process.env.EXPO_PUBLIC_UI_REVIEW==='1'))return;
  if(flight.current?.owner===owner)return flight.current.promise;
  const promise=(async()=>{try{const result=await request<{notices:(Notice&{userId:string})[]}>('/api/mobile/push/history',undefined,'GET',{'X-RotiHai-Require-Fresh':'1'});if(Array.isArray(result.notices))await updateNotices(owner,{incoming:result.notices});}catch{}finally{if(flight.current?.owner===owner)flight.current=null;}})();flight.current={owner,promise};return promise;
 },[owner,request]);
 useEffect(()=>{if(!owner)return;const unsubscribe=subscribeNotices(owner,items=>setSnapshot({owner,items}));void updateNotices(owner).catch(()=>{});void syncNotices();const sub=AppState.addEventListener('change',state=>{if(state==='active')void syncNotices();});const timer=setInterval(()=>{if(AppState.currentState==='active')void syncNotices();},30000);return()=>{unsubscribe();sub.remove();clearInterval(timer);};},[owner,syncNotices]);
 const markRead=useCallback((id?:string)=>{if(owner)void updateNotices(owner,id?{readId:id}:{readAll:true}).catch(()=>{});},[owner]);
 const clearNotices=useCallback(()=>{if(owner)void updateNotices(owner,{clear:true}).catch(()=>{});},[owner]);
 const appendNotice=useCallback((notice:Notice)=>{if(owner)void updateNotices(owner,{append:notice}).catch(()=>{});},[owner]);
 return {notices:snapshot&&snapshot.owner===owner?snapshot.items:[],markRead,clearNotices,appendNotice,syncNotices};
}
