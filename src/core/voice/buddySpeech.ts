export type BuddyAudioPreferences={assistantVoice:boolean;readResults:boolean};
export const defaultBuddyAudio:Readonly<BuddyAudioPreferences>={assistantVoice:true,readResults:false};
export function buddySpeechResponse(result:{feedback?:{text:string;kind?:string};totalProducts:number;totalRestaurants:number},preferences:BuddyAudioPreferences,manual=false){
 if(!preferences.assistantVoice)return;
 if(result.feedback&&(result.feedback.kind!=='found'||!manual&&!preferences.readResults))return {text:result.feedback.text,automatic:true};
 if(!result.totalProducts||!manual&&!preferences.readResults)return;
 return {text:result.totalProducts+' dishes mil gayi hain, '+result.totalRestaurants+' restaurants se. Neeche options dekhiye.',automatic:!manual};
}
