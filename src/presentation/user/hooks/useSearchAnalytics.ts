import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useCustomer} from '../../../core/providers/CustomerProvider';
import {customerApi} from '../../../core/api/customerApi';
import {isConnected} from '../../../core/api/connectivity';
import {SearchTelemetryQueue} from '../../../core/analytics/searchTelemetryQueue';
import {SearchConsent,SEARCH_ANALYTICS_POLICY,type ConsentState} from '../../../core/analytics/searchConsent';
import {beginSearchAttempt,buildSearchEvent,type AnalyticsAttempt} from '../../../core/analytics/searchEvent';
export function useSearchAnalytics(){
 const {token,user}=useCustomer(),scope=token&&user.id!=='guest'?'account:'+user.id:'guest-session';
 const [enabled,setEnabled]=useState(false),[consentState,setConsentState]=useState<ConsentState>({scope:'',ready:false,consented:false}),[status,setStatus]=useState<'loading'|'ready'|'unavailable'>('loading'),[delivery,setDelivery]=useState('no submitted search yet');
 const alive=useRef(false),generation=useRef(0),configEnabled=useRef(enabled);configEnabled.current=enabled;
 const gate=useMemo(()=>new SearchConsent(AsyncStorage,state=>{if(alive.current)setConsentState(state);}),[]);
 const consent=consentState.scope===scope&&consentState.ready&&consentState.consented;
 const refresh=useCallback(()=>{const id=++generation.current;void customerApi<{enabled:boolean;consentVersion:string}>('/api/craving-analytics/config',undefined,undefined,'GET',{'X-RotiHai-Require-Fresh':'1'},{timeoutMs:4000}).then(c=>{if(alive.current&&id===generation.current){setEnabled(c.enabled===true&&c.consentVersion===SEARCH_ANALYTICS_POLICY);setStatus('ready');}}).catch(()=>{if(alive.current&&id===generation.current){setEnabled(false);setStatus('unavailable');}});},[]);
 useEffect(()=>{alive.current=true;refresh();const listener=AppState.addEventListener('change',state=>{if(state==='active')refresh();});return()=>{alive.current=false;++generation.current;listener.remove();gate.dispose();};},[refresh,gate]);
 useEffect(()=>{void gate.select(scope,scope.startsWith('account:'));},[gate,scope]);
 const queue=useMemo(()=>new SearchTelemetryQueue(async event=>{if(!configEnabled.current||!gate.permits(scope))throw Object.assign(new Error('Analytics consent changed'),{status:403});await customerApi('/api/craving-analytics/events',event,token,'POST',undefined,{timeoutMs:4000});},isConnected,Date.now,undefined,note=>{if(alive.current)setDelivery(note);}),[token,scope,consent,gate]);
 useEffect(()=>{queue.foreground(AppState.currentState==='active');const listener=AppState.addEventListener('change',state=>queue.foreground(state==='active'));return()=>{listener.remove();queue.dispose();};},[queue]);
 const toggle=useCallback(()=>gate.toggle(scope),[gate,scope]);
 const beginAttempt=useCallback((text:string,source:'TEXT'|'VOICE'):AnalyticsAttempt=>({...beginSearchAttempt(text,source,enabled&&consent&&gate.permits(scope)),consentScope:scope}),[enabled,consent,gate,scope]);
 const submit=useCallback((attempt:AnalyticsAttempt,info:Omit<Parameters<typeof buildSearchEvent>[1],'appVersion'|'platform'>)=>{try{if(!enabled||!consent||!attempt.consented||attempt.consentScope!==scope||!gate.permits(scope))return;queue.enqueue(attempt.eventId,()=>buildSearchEvent(attempt,{...info,appVersion:Constants.expoConfig?.version||'unknown',platform:Platform.OS}));}catch{}},[queue,enabled,consent,gate,scope]);
 return{enabled,status,refresh,delivery,consented:enabled&&consent,toggle,beginAttempt,submit};
}
