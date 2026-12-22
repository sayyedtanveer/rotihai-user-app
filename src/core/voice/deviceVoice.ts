import {RecognitionCaptureGate} from './recognitionCapture';
import {Platform} from 'react-native';
import Constants,{ExecutionEnvironment} from 'expo-constants';
import {requireOptionalNativeModule} from 'expo-modules-core';
import {chooseHindiVoice,explainVoiceSupport,type VoiceSupport} from './speechProfile';
import type {VoicePort} from './CravingVoiceSession';

type SpeechEngine=Pick<typeof import('expo-speech'),'speak'|'stop'|'getAvailableVoicesAsync'>;
type RecognitionEngine=Pick<typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule,'isRecognitionAvailable'|'requestPermissionsAsync'|'start'|'stop'|'abort'|'addListener'> & Partial<Pick<typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule,'getStateAsync'>>;

export function boundedSpeechHints(values:string[]=[]){
 const hints:string[]=[],seen=new Set<string>();let size=0;
 for(const raw of values){if(typeof raw!=='string')continue;const phrase=raw.trim().replace(/\s+/g,' ').slice(0,80),key=phrase.toLocaleLowerCase();if(!phrase||seen.has(key)||size+phrase.length>4000)continue;seen.add(key);hints.push(phrase);size+=phrase.length;if(hints.length>=96)break;}
 return hints;
}

const recognitionGates=new WeakMap<RecognitionEngine,RecognitionCaptureGate>();
let currentCapture:RecognitionCaptureGate|undefined;
function captureFor(engine:RecognitionEngine){let gate=recognitionGates.get(engine);if(!gate){gate=new RecognitionCaptureGate(engine);recognitionGates.set(engine,gate);}currentCapture=gate;return gate;}

type SpeechProfile={voices?:Awaited<ReturnType<SpeechEngine['getAvailableVoicesAsync']>>;loadedAt?:number;loading?:Promise<void>;stopping?:Promise<void>};
const profiles=new WeakMap<SpeechEngine,SpeechProfile>();
function profileFor(speech:SpeechEngine){let profile=profiles.get(speech);if(!profile){profile={};profiles.set(speech,profile);}return profile;}
// Enumerating installed voices initializes device TTS, but neither speaks nor
// requests microphone permissions. Cache across sheets; refresh after 5 minutes.
export function prepareSpeech(speech:SpeechEngine):Promise<void>{
 const profile=profileFor(speech);
 if(profile.loading)return profile.loading;
 if(profile.voices&&Date.now()-(profile.loadedAt||0)<300000)return Promise.resolve();
 profile.loading=Promise.resolve().then(()=>speech.getAvailableVoicesAsync()).then(voices=>{profile.voices=voices;profile.loadedAt=Date.now();}).catch(()=>{}).finally(()=>{profile.loading=undefined;});
 return profile.loading;
}
const deviceSpeech=()=>Platform.OS==='web'||requireOptionalNativeModule('ExpoSpeech')?require('expo-speech') as typeof import('expo-speech'):null;
export function prepareDeviceSpeech(){try{const speech=deviceSpeech();if(speech)void prepareSpeech(speech);}catch{/* Voice remains optional; Home must still open. */}}

// Exported for behavioral tests using injected platform engines. A stop also
// invalidates callbacks, so a late completion cannot start recording.
export function createVoicePort(speech:SpeechEngine|null,recognition:RecognitionEngine|null|(()=>RecognitionEngine|null),support:VoiceSupport,onHint?:(hint:string)=>void):VoicePort {
 let generation=0,queuedSpeech=false;
 let loadedRecognition=typeof recognition==='function'?undefined:recognition;
 const recognizer=()=>{if(loadedRecognition===undefined)loadedRecognition=typeof recognition==='function'?recognition():recognition;return loadedRecognition;};
 return {
  speak:(text,done,error)=>{
   const token=++generation;
   if(!speech){error();return;}
   try{
    const profile=profileFor(speech);
    // Home warms TTS and caches Hindi voices. Never wait for enumeration on tap:
    // a cold engine receives explicit spoken status with its Hindi default.
    void prepareSpeech(speech);
    const voice=chooseHindiVoice(profile.voices||[]);
    onHint?.(voice?'Hindi · '+voice.name:profile.voices?'For clearer Hindi, download a Hindi voice in your phone’s speech settings.':'Hindi · device default');
    queuedSpeech=true;
    speech.speak(text,{language:'hi-IN',voice:voice?.identifier,rate:.96,pitch:1.02,onDone:()=>{if(token===generation){queuedSpeech=false;done();}},onError:()=>{if(token===generation){queuedSpeech=false;error();}}});
   }catch{if(token===generation){queuedSpeech=false;error();}}
  },
  stopSpeaking:()=>{
   ++generation;
   if(!speech)return Promise.resolve();
   const profile=profileFor(speech);
   // A new sheet has nothing to stop. Still await any previous sheet's stop,
   // so a rapid reopen cannot have new speech cancelled by a late native stop.
   if(!queuedSpeech)return profile.stopping||Promise.resolve();
   queuedSpeech=false;
   const stopping=Promise.resolve().then(()=>speech.stop());profile.stopping=stopping;
   void stopping.then(()=>{if(profile.stopping===stopping)profile.stopping=undefined;},()=>{if(profile.stopping===stopping)profile.stopping=undefined;});
   return stopping;
  },
  available:()=>support.kind==='ready'&&recognizer()?.isRecognitionAvailable()===true,
  unavailableReason:()=>support.kind==='ready'?explainVoiceSupport(Platform.OS,false,true,false).message:support.message,
  permission:async()=>!!(await recognizer()?.requestPermissionsAsync())?.granted,
  start:(language,hints)=>{const engine=recognizer();if(!engine)return;const gate=captureFor(engine);gate.start();try{engine.start({lang:language,interimResults:true,continuous:false,maxAlternatives:3,contextualStrings:boundedSpeechHints(hints),addsPunctuation:false,recordingOptions:{persist:false},...(Platform.OS==='android'?{androidIntentOptions:{
   // Finite, more forgiving end-pointing for customers who pause before or mid-request.
   // Speech providers may ignore these hints; the session retains a hard timeout.
   EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS:12000,
   EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS:4000,
   EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS:2500,
   ...(Number(Platform.Version)>=34?{EXTRA_ENABLE_LANGUAGE_DETECTION:true,EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES:['hi-IN','en-IN']}:{}),
  }}:{})});}catch(error){gate.failedStart();throw error;}},
  stop:()=>recognizer()?.stop(),
  abort:()=>loadedRecognition?captureFor(loadedRecognition).shutdown():currentCapture?.idle(),
  waitForIdle:()=>currentCapture?.idle()||Promise.resolve(),
  on:(event,callback)=>{const subscription=recognizer()?.addListener(event,callback);return()=>subscription?.remove();},
 };
}
export function inspectDeviceVoice(deferRecognition=false){
 const speech=deviceSpeech();
 const hasModule=Platform.OS==='web'||!!requireOptionalNativeModule('ExpoSpeechRecognition');
 const loadRecognition=()=>hasModule?(require('expo-speech-recognition') as typeof import('expo-speech-recognition')).ExpoSpeechRecognitionModule:null;
 const recognition=deferRecognition?loadRecognition:loadRecognition();
 let service=hasModule;if(!deferRecognition){try{service=loadRecognition()?.isRecognitionAvailable()===true;}catch{service=false;}}
 const support=explainVoiceSupport(Platform.OS,Constants.executionEnvironment===ExecutionEnvironment.StoreClient,hasModule,service);
 return {speech,recognition,support};
}
export function deviceVoice(onHint?:(hint:string)=>void):{port:VoicePort;support:VoiceSupport}{
 // Keep native loading lazy until an explicit microphone attempt. Cancel on a
 // fresh port must not initialize recognition or request permissions.
 const {speech,recognition,support}=inspectDeviceVoice(true);
 return {port:createVoicePort(speech,recognition,support,onHint),support};
}
