/** Per-account, per-policy opt-in. Legacy device-wide consent is deliberately not imported. */
export const SEARCH_ANALYTICS_POLICY='search-analytics-v1';
export const consentStorageKey=(scope:string)=>'craving-analytics-consent-v2:'+SEARCH_ANALYTICS_POLICY+':'+encodeURIComponent(scope);
type Storage={getItem:(key:string)=>Promise<string|null>;setItem:(key:string,value:string)=>Promise<unknown>};
export type ConsentState={scope:string;ready:boolean;consented:boolean};
export class SearchConsent {
 state:ConsentState={scope:'',ready:false,consented:false};
 private generation=0;private persistent=false;private writes=Promise.resolve();
 constructor(private storage:Storage,private changed:(state:ConsentState)=>void=()=>{}){}
 private update(state:ConsentState){this.state=state;this.changed(state);}
 async select(scope:string,persistent:boolean){const generation=++this.generation;this.persistent=persistent;this.update({scope,ready:false,consented:false});
  let value:string|null=null;try{if(persistent)value=await this.storage.getItem(consentStorageKey(scope));}catch{}
  if(generation===this.generation)this.update({scope,ready:true,consented:persistent&&value==='yes'});
 }
 toggle(scope:string){if(this.state.scope!==scope||!this.state.ready)return;const next=!this.state.consented;this.update({...this.state,consented:next});
  if(this.persistent){const key=consentStorageKey(scope);this.writes=this.writes.catch(()=>{}).then(()=>this.storage.setItem(key,next?'yes':'no')).then(()=>{}).catch(()=>{});}
 }
 permits(scope:string|undefined){return !!scope&&this.state.scope===scope&&this.state.ready&&this.state.consented;}
 dispose(){++this.generation;this.update({scope:'',ready:false,consented:false});}
}
