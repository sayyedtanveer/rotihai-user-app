import AsyncStorage from '@react-native-async-storage/async-storage';
import type {Notice} from '../api/models';
type Incoming=Notice&{userId?:string};
const queues=new Map<string,Promise<unknown>>(),listeners=new Map<string,Set<(items:Notice[])=>void>>();
export function mergeNotificationHistory(owner:string,previous:Notice[],incoming:Incoming[],clearedBefore=0){
 const records=new Map(previous.map(item=>[item.id,item]));
 for(const item of incoming){
  if(item.userId!==owner||typeof item.id!=='string'||!item.id.startsWith('order:')||typeof item.orderId!=='string'||typeof item.title!=='string'||typeof item.message!=='string'||!Number.isFinite(Date.parse(item.createdAt))||Date.parse(item.createdAt)<=clearedBefore)continue;
  const old=records.get(item.id);records.set(item.id,{id:item.id,orderId:item.orderId,title:item.title,message:item.message,createdAt:item.createdAt,read:old?.read??false});
 }
 return [...records.values()].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,100);
}
export function subscribeNotices(owner:string,listener:(items:Notice[])=>void){let set=listeners.get(owner);if(!set){set=new Set();listeners.set(owner,set);}set.add(listener);return()=>{set!.delete(listener);if(!set!.size)listeners.delete(owner);};}
export function updateNotices(owner:string,action:{incoming?:Incoming[];append?:Notice;readId?:string;readAll?:boolean;clear?:boolean}={}){
 const work=async()=>{
  const raw=await AsyncStorage.getItem('notices:'+owner);let previous:Notice[]=[];try{const value=JSON.parse(raw||'[]');if(Array.isArray(value))previous=value;}catch{}
  let cutoff=Number(await AsyncStorage.getItem('notices-cleared:'+owner)||0);
  if(action.clear){cutoff=Date.now();await AsyncStorage.setItem('notices-cleared:'+owner,String(cutoff));previous=[];}
  let next=action.incoming?mergeNotificationHistory(owner,previous,action.incoming,cutoff):previous;
  if(action.append&&!next.some(n=>n.id===action.append!.id))next=[action.append,...next].slice(0,100);
  if(action.readAll||action.readId)next=next.map(n=>action.readAll||n.id===action.readId?{...n,read:true}:n);
  await AsyncStorage.setItem('notices:'+owner,JSON.stringify(next));listeners.get(owner)?.forEach(listener=>listener(next));return next;
 };
 const pending=(queues.get(owner)||Promise.resolve()).then(work,work);queues.set(owner,pending);void pending.finally(()=>{if(queues.get(owner)===pending)queues.delete(owner);}).catch(()=>{});return pending;
}
