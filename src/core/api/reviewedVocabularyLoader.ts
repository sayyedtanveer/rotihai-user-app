import {builtinVocabulary,validateReviewedVocabulary,type ReviewedVocabulary} from '../../application/user/catalog/reviewedVocabulary';
/** Optional reviewed config is memory-only. A missing/old backend, invalid
 * document or deadline always falls back to built-ins without blocking search. */
export function createReviewedVocabularyLoader(fetchConfig:(signal:AbortSignal)=>Promise<unknown>,now=Date.now,ttlMs=15000,timeoutMs=1500){
 let value:ReviewedVocabulary=builtinVocabulary,expires=0,flight:Promise<ReviewedVocabulary>|undefined;
 return {current:()=>value,refresh(){
  if(now()<expires)return Promise.resolve(value);
  if(flight)return flight;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>;
  const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Optional vocabulary timeout'));},Math.min(2000,Math.max(1,timeoutMs)));});
  flight=Promise.race([Promise.resolve().then(()=>fetchConfig(controller.signal)),deadline]).then(input=>validateReviewedVocabulary(input)||builtinVocabulary,()=>builtinVocabulary).then(next=>{value=next;expires=now()+ttlMs;return value;}).finally(()=>{clearTimeout(timer);flight=undefined;});
  return flight;
 }};
}
