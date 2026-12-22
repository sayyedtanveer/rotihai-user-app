type CaptureEngine={abort:()=>void;addListener:(event:any,callback:(event:any)=>void)=>{remove:()=>void};getStateAsync?:()=>Promise<string>};
/** One native recognizer is shared by every sheet. A cancellation is complete
 * only after END (or an explicit inactive state), never after void abort(). */
export class RecognitionCaptureGate {
 private active=false;
 private blocked=false;
 private pending:Promise<void>|undefined;
 private release:((error?:Error)=>void)|undefined;
 constructor(private engine:CaptureEngine,private timeoutMs=2500){
  engine.addListener('end',()=>{this.active=false;this.blocked=false;this.release?.();});
 }
 start(){if(this.active||this.pending||this.blocked)throw Error('Speech capture is still stopping. Retry the microphone.');this.active=true;}
 failedStart(){this.active=false;}
 private inactive():Promise<boolean>{
  if(!this.engine.getStateAsync)return Promise.resolve(false);
  return new Promise(resolve=>{let settled=false;const finish=(value:boolean)=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value);};const timer=setTimeout(()=>finish(false),250);void Promise.resolve().then(()=>this.engine.getStateAsync!()).then(state=>finish(state==='inactive'),()=>finish(false));});
 }
 async idle(){
  if(this.pending)return this.pending;
  if(this.active)return this.shutdown();
  if(this.blocked){
   if(await this.inactive()){this.active=false;this.blocked=false;return;}
   throw Error('Speech capture shutdown was not confirmed. Retry voice search.');
  }
 }
 shutdown():Promise<void>{
  if(this.pending)return this.pending;
  if(!this.active)return this.idle();
  let settle!:(error?:Error)=>void;
  const pending=new Promise<void>((resolve,reject)=>{let finished=false;let timer:ReturnType<typeof setTimeout>;
   settle=(error?:Error)=>{if(finished)return;finished=true;clearTimeout(timer);this.release=undefined;this.pending=undefined;if(error){this.blocked=true;reject(error);}else{this.active=false;this.blocked=false;resolve();}};
   this.release=settle;
   timer=setTimeout(()=>{
    void this.inactive().then(inactive=>settle(inactive?undefined:Error('Speech capture shutdown was not confirmed.')));
   },this.timeoutMs);
  });
  this.pending=pending;
  try{this.engine.abort();}catch{settle(Error('Could not stop speech capture.'));}
  // Closing a sheet may intentionally ignore cancellation; retain a handled
  // rejection while callers awaiting this same promise still receive failure.
  void pending.catch(()=>{});return pending;
 }
}
