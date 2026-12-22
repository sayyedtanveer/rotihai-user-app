import AsyncStorage from '@react-native-async-storage/async-storage';
import {defaultBuddyAudio,type BuddyAudioPreferences} from './buddySpeech';
export const BUDDY_AUDIO_KEY='craving-buddy-audio-v1';
type PreferenceStorage={getItem:(key:string)=>Promise<string|null>;setItem:(key:string,value:string)=>Promise<void>};
export function decodeBuddyAudio(value:string|null):BuddyAudioPreferences{
 try{const parsed=JSON.parse(value||'null');if(parsed?.version===1&&typeof parsed.assistantVoice==='boolean'&&typeof parsed.readResults==='boolean')return {assistantVoice:parsed.assistantVoice,readResults:parsed.readResults};}catch{}
 return {...defaultBuddyAudio};
}
/** Device-level audio choice only; never stores text, identity or consent. */
export function createBuddyAudioPreferences(storage:PreferenceStorage){
 let writes=Promise.resolve();
 return {read:async()=>{await writes.catch(()=>{});return decodeBuddyAudio(await storage.getItem(BUDDY_AUDIO_KEY).catch(()=>null));},
  save:(preferences:BuddyAudioPreferences)=>{const serialized=JSON.stringify({version:1,assistantVoice:preferences.assistantVoice===true,readResults:preferences.readResults===true});writes=writes.catch(()=>{}).then(()=>storage.setItem(BUDDY_AUDIO_KEY,serialized));return writes;}};
}
export const buddyAudioPreferences=createBuddyAudioPreferences(AsyncStorage);
