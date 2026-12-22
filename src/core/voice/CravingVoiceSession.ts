import {hindiGreeting} from './speechProfile';
export type BuddyState='IDLE'|'PERMISSION'|'PERMISSION_DENIED'|'RECOGNITION_FAILED'|'SPEAKING'|'STARTING'|'LISTENING'|'FINALIZING'|'PROCESSING'|'MATCHING'|'RESULTS';
export type SpeechHypothesis={transcript:string;confidence?:number};
export type SpeechAttempt={locale:string;alternatives:SpeechHypothesis[];final:boolean;ended?:boolean;detectedLanguage?:string};
export type VoicePort={
 speak:(text:string,done:()=>void,error:()=>void)=>void;
 stopSpeaking:()=>Promise<void>;
 available:()=>boolean;
 unavailableReason?:()=>string;
 permission:()=>Promise<boolean>;
 start:(language:string,contextualStrings?:string[])=>void;
 stop?:()=>void;
 abort:()=>void|Promise<void>;
 waitForIdle?:()=>Promise<void>;
 on:(event:'start'|'result'|'end'|'error'|'languagedetection'|'speechend'|'audioend',callback:(event:any)=>void)=>()=>void;
};
export const greeting=hindiGreeting;
// All callbacks and permission continuations belong to one generation. Closing,
// typing, backgrounding or retrying invalidates them before stopping native audio.
export class CravingVoiceSession {
 private lastResponseAttempt=-1;
 private recognitionActive=false;
 private captureStop:Promise<void>=Promise.resolve();
 private generation=0;
 private removers:Array<()=>void>=[];
 private timer:ReturnType<typeof setTimeout>|undefined;
 private foreground=true;
 private permissionSession:number|undefined;
 private resumePermission:((active:boolean)=>void)|undefined;
 private finishListening:(()=>void)|undefined;
 constructor(private voice:VoicePort,private update:(state:BuddyState,message?:string,transcript?:string)=>void,private submit:(text:string,attempt?:SpeechAttempt)=>void,private timeouts={speech:18000,listen:45000},private uncertain?:()=>void,private contextHints?:()=>string[]){}
 cancel(){
  ++this.generation;clearTimeout(this.timer);this.timer=undefined;this.finishListening=undefined;
  this.permissionSession=undefined;this.resumePermission?.(false);this.resumePermission=undefined;
  this.removers.splice(0).forEach(remove=>remove());
  if(this.recognitionActive){this.recognitionActive=false;try{this.captureStop=Promise.resolve(this.voice.abort());}catch(error){this.captureStop=Promise.reject(error);}}
  else if(this.voice.waitForIdle)this.captureStop=Promise.resolve().then(()=>this.voice.waitForIdle!());
  const stopped=Promise.all([this.captureStop,this.voice.stopSpeaking()]).then(()=>true,()=>false);
  void this.captureStop.catch(()=>{});return stopped;
 }
 /** Explicit tap-to-finish asks the native recognizer for its final hypotheses.
  * It never starts another listening session or resubmits on a later end event. */
 finish(){this.finishListening?.();}
 /** Retained TTS service for opt-in spoken status. No completion restarts the mic. */
 async respond(text:string,attempt:number,enabled:boolean,onStatus?:(status:'speaking'|'done'|'unavailable')=>void){
  if(!enabled||!text||attempt<=this.lastResponseAttempt)return;
  this.lastResponseAttempt=attempt;const stopped=this.cancel(),session=this.generation;
  const released=await stopped;if(session!==this.generation||!this.foreground)return;if(!released){onStatus?.('unavailable');return;}
  let completed=false;
  const finish=(status:'done'|'unavailable')=>{if(completed||session!==this.generation)return;completed=true;clearTimeout(this.timer);this.timer=undefined;onStatus?.(status);};
  onStatus?.('speaking');
  this.timer=setTimeout(()=>{if(session!==this.generation)return;void this.cancel();onStatus?.('unavailable');},this.timeouts.speech+15000);
  try{this.voice.speak(text,()=>finish('done'),()=>finish('unavailable'));}catch{finish('unavailable');}
 }
 appStateChanged(state:string){
  if(state==='active'){this.foreground=true;this.resumePermission?.(true);return;}
  if(state!=='background')return;
  this.foreground=false;
  // Android's permission Activity emits background before recording starts.
  if(this.permissionSession===this.generation)return;
  void this.cancel();this.update('IDLE','Voice paused. Tap the mic to continue.');
 }
 async open(language:string,withGreeting=true){
  if(!withGreeting){await this.retry(language);return;}
  const stopped=this.cancel(),session=this.generation;const released=await stopped;
  if(session!==this.generation||!this.foreground)return;
  if(!released){this.update('RECOGNITION_FAILED','Microphone shutdown could not be confirmed. Retry voice search or type your food.');return;}
  let completed=false;
  const listen=async(stopSpeech=false)=>{
   if(completed||session!==this.generation||!this.foreground)return;
   completed=true;clearTimeout(this.timer);this.timer=undefined;
   if(stopSpeech){try{await this.voice.stopSpeaking();}catch{if(session===this.generation)this.update('RECOGNITION_FAILED','Voice output could not stop safely. Retry voice search or type your food.');return;}}
   if(session===this.generation&&this.foreground)await this.listen(language,session);
  };
  this.update('SPEAKING',greeting,'');
  // A missing/slow TTS engine must never block microphone access indefinitely.
  this.timer=setTimeout(()=>{void listen(true);},this.timeouts.speech);
  try{this.voice.speak(greeting,()=>{void listen();},()=>{void listen(true);});}catch{void listen(true);}
 }
 async retry(language:string){const stopped=this.cancel(),session=this.generation;const released=await stopped;if(session!==this.generation)return;if(!released){this.update('RECOGNITION_FAILED','Microphone shutdown could not be confirmed. Retry voice search or type your food.');return;}await this.listen(language,session);}
 private async listen(language:string,session:number){
  let transcript='',alternatives:SpeechHypothesis[]=[],detectedLanguage:string|undefined,ready=false,finishing=false,completed=false;
  const fail=(message:string,uncertain=false,denied=false)=>{if(session!==this.generation||completed)return;completed=true;void this.cancel();this.update(denied?'PERMISSION_DENIED':'RECOGNITION_FAILED',message,transcript);if(uncertain)this.uncertain?.();};
  const complete=(final:boolean,ended=false)=>{if(session!==this.generation||completed)return;completed=true;const attempt:SpeechAttempt={locale:language,alternatives,final,...(ended?{ended:true}:{}),...(detectedLanguage?{detectedLanguage}:{})};void this.cancel();this.update('PROCESSING',undefined,transcript);this.submit(transcript,attempt);};
  try{
   if(!this.foreground){fail('Return to RotiHai and tap the mic.');return;}
   if(!this.voice.available()){fail(this.voice.unavailableReason?.()||'Speech recognition unavailable. Retry the mic or use optional text search.');return;}
   this.update('PERMISSION','Allow microphone access to search by voice.');
   this.permissionSession=session;
   const granted=await this.voice.permission();if(session!==this.generation)return;
   if(granted&&!this.foreground){
    const returned=await new Promise<boolean>(resolve=>{this.resumePermission=resolve;this.timer=setTimeout(()=>resolve(false),1500);});
    if(session!==this.generation)return;
    clearTimeout(this.timer);this.timer=undefined;this.resumePermission=undefined;
    if(!returned){fail('Microphone access is ready. Tap the mic when you return.');return;}
   }
   this.permissionSession=undefined;
   if(!granted){fail('Microphone or speech access was denied. Enable access in device settings, then retry.',false,true);return;}
   this.removers.push(this.voice.on('start',()=>{
    if(session!==this.generation||ready||completed)return;
    ready=true;clearTimeout(this.timer);this.update('LISTENING',undefined,'');
    this.timer=setTimeout(()=>fail('No final speech received. Retry microphone.',true),this.timeouts.listen);
   }));
   const finalizing=()=>{if(session!==this.generation||!ready||completed)return;finishing=true;this.update('FINALIZING','Finishing your words…',transcript);};
   this.removers.push(this.voice.on('speechend',finalizing),this.voice.on('audioend',finalizing));
   this.removers.push(this.voice.on('languagedetection',event=>{
    if(session!==this.generation||completed)return;
    if(typeof event?.detectedLanguage==='string'&&event.confidence>=.5)detectedLanguage=event.detectedLanguage;
   }));
   this.removers.push(this.voice.on('result',event=>{
    if(session!==this.generation||!ready||completed)return;
    const seen=new Set<string>();const next:SpeechHypothesis[]=[];
    for(const row of (Array.isArray(event.results)?event.results:[]).slice(0,5)){
     if(typeof row?.transcript!=='string')continue;
     const value=row.transcript.trim().slice(0,1000);if(!value||seen.has(value))continue;seen.add(value);
     const confidence=typeof row.confidence==='number'&&Number.isFinite(row.confidence)&&row.confidence>=0&&row.confidence<=1&&(event.isFinal||row.confidence>0)?row.confidence:undefined;
     next.push({transcript:value,...(confidence===undefined?{}:{confidence})});
    }
    if(next.length){alternatives=next;transcript=next[0].transcript;}
    this.update(finishing?'FINALIZING':'LISTENING',undefined,transcript);
    if(event.isFinal&&transcript)complete(true);
   }));
   this.removers.push(this.voice.on('end',()=>{
    if(session!==this.generation||completed)return;
    this.recognitionActive=false;
    if(!ready){fail('Speech recognition did not become ready. Retry the mic.');return;}
    // Some services emit only an interim result before end. Preserve it as
    // explicitly non-final evidence; interpretation may require confirmation.
    if(transcript)complete(false,true);else fail('Speech not recognized. Retry microphone.',true);
   }));
   this.removers.push(this.voice.on('error',event=>{
    if(session!==this.generation||completed)return;
    this.recognitionActive=false;
    const errors:Record<string,string>={'not-allowed':'Microphone or speech access was denied. Enable access in device settings, then retry.','language-not-supported':'This speech service does not support the selected language. Try the other language or speech language settings.','no-speech':'Speech not recognized. Retry microphone.','audio-capture':'Microphone unavailable or in use. Close other recording apps, then retry.','network':'Speech service connection failed. Reconnect, then retry microphone.','busy':'Speech service is busy. Wait a moment, then retry microphone.','too-many-requests':'Speech service request limit reached. Wait a moment, then retry.'};
    const languageName=language.startsWith('hi')?'Hindi':language.startsWith('en')?'English':'Selected language';
    if(event.error==='language-not-supported'&&event.code===13){fail(languageName+' speech pack is not downloaded. Download it in your phone’s speech language settings, then retry.');return;}
    fail(errors[event.error]||'Speech recognition failed. Retry microphone.',event.error==='no-speech',event.error==='not-allowed');
   }));
   this.finishListening=()=>{
    if(session!==this.generation||completed||finishing)return;
    if(!ready){void this.cancel();this.update('IDLE');return;}
    finishing=true;clearTimeout(this.timer);this.update('PROCESSING','Processing speech…',transcript);
    if(!this.voice.stop){if(transcript)complete(false);else fail('Speech not recognized. Retry microphone.',true);return;}
    this.timer=setTimeout(()=>fail('Speech processing timed out. Retry microphone.'),5000);
    try{this.voice.stop();}catch{fail('Could not finish speech recognition. Retry microphone.');}
   };
   this.update('STARTING','Getting your microphone ready…','');
   this.timer=setTimeout(()=>fail('Speech recognition did not become ready. Check connection and speech language settings, then retry.'),Math.min(this.timeouts.listen,8000));
   let hints:string[]=[];try{hints=this.contextHints?.()||[];}catch{/* Hints are optional; recognition still starts. */}
   this.recognitionActive=true;this.voice.start(language,hints);
  }catch{fail('Could not start speech recognition. Retry microphone.');}
 }
}
