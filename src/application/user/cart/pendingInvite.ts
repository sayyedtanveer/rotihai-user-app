import {readPrivateJson,writePrivateJson,removePrivateJson} from '../../../core/storage/privateJson';

const key=(id?:string)=>'customer.invitation.'+(id||'guest');
export const readInvite=(id?:string)=>readPrivateJson<string>(key(id));
export const forgetInvite=(id?:string)=>removePrivateJson(key(id));
export const saveInvite=(id:string,code:string)=>writePrivateJson(key(id),code.trim().toUpperCase());

export function parseInvitation(url:string|null,webBase?:string,qa=false){
 if(!url)return '';
 try{
  const u=new URL(url);
  const web=webBase && u.protocol==='https:' && u.origin===new URL(webBase).origin && u.pathname==='/';
  const native=qa && u.protocol==='rotihai-customer-qa:' && u.hostname==='invite';
  if(!web&&!native)return '';
  const code=u.searchParams.get('ref')?.trim().toUpperCase()||'';
  return /^[A-Z0-9_-]{1,20}$/.test(code)?code:'';
 }catch{return '';}
}
let queue=Promise.resolve();
export function bindInvite(id?:string,code=''){
 queue=queue.catch(()=>{}).then(async()=>{
  const guest=await readInvite();
  const next=guest||code;
  if(next && !(await readInvite(id)))await writePrivateJson(key(id),next);
  if(id && guest)await forgetInvite();
 });
 return queue;
}
