import type {CravingMatches} from './cravingRules';
import type {CatalogIndex} from './catalogIndex';
import {catalogTokenKey,nameSimilarity} from './dishNameSearch';
import {phoneticKey,romanize} from './catalogPhonetics';
export type SearchFeedback={kind:'catalog-empty'|'speech-uncertain'|'identity-unknown'|'catalog-no-match'|'suggestion'|'unverified'|'ambiguous'|'unavailable';text:string;suggestion?:string;retryQuery?:string};
export const friendlyFallback='Oops! Mujhe abhi woh food nahi mila. Ho sakta hai woh app mein available ho, lekin main usse pehchaan nahi paayi. Main abhi seekh rahi hoon! Ek baar food ka naam dobara bolenge ya type karenge?';
export const speechUncertain:SearchFeedback={kind:'speech-uncertain',text:'Oops! Main aapki baat saaf nahi sun paayi. Ek baar food ka naam dobara bolenge ya type karenge?'};
/** A suggestion is a question, never a rewritten search or recipe claim. */
export function catalogSuggestion(result:CravingMatches,index:CatalogIndex):string|undefined{
 const i=result.intent;if(i.requirements.length||i.diet||i.budget!==undefined||i.price||i.excludedDishes?.length)return;
 const words=i.groups.flatMap(g=>g[0].split(' '));if(words.length!==1)return;
 const word=words[0],roman=romanize(word).replace(/a$/,'');if(roman.length<3)return;
 const candidates=[...index.partial.values()].filter(e=>phoneticKey(catalogTokenKey(e.name))===phoneticKey(word)&&nameSimilarity(roman,catalogTokenKey(e.name))>=.70);
 const families=new Set(candidates.map(e=>catalogTokenKey(e.name)));if(families.size!==1)return;
 const family=[...families][0];const names=[...index.tokens].filter(t=>catalogTokenKey(t)===family).sort((a,b)=>b.length-a.length||a.localeCompare(b));
 const name=names[0];return name?name[0].toUpperCase()+name.slice(1):undefined;
}
export function searchFeedback(result:CravingMatches,identityRecognized:boolean,index:CatalogIndex,evidence:{verifiedMismatch?:boolean;identityMissing?:boolean}={}):SearchFeedback|undefined{
 if(result.exact.length)return result.exact.some(r=>r.orderable)?undefined:{kind:'unavailable',text:'Food mil gaya! Abhi order available nahi hai. Neeche dishes aur unka status dekh sakte hain.'};
 const i=result.intent;
 if(evidence.verifiedMismatch&&!i.clarification)return {kind:'catalog-no-match',text:i.price||i.budget!==undefined?'Is price aur aapki requirements mein matching dish nahi mili. Price range badal kar try karenge?':'Food mil gaya, lekin matching offering aapki sab requirements poori nahi karti. Kisi aur food ka naam bolenge ya type karenge?'};
 if(evidence.identityMissing&&i.requirements.length)return {kind:'catalog-no-match',text:'Is food aur aapki requirements ka matching menu item nahi mila. Food ka naam dobara bolenge ya type karenge?'};
 if(result.status==='unverified'||i.requirements.length)return {kind:'unverified',text:'Is requirement ke liye verified details nahi mil paayi. Main ise confirm nahi kar sakti. Requirement dobara bolenge ya type karenge?'};
 const suggestion=identityRecognized?undefined:catalogSuggestion(result,index);if(suggestion)return {kind:'suggestion',suggestion,text:'Kya aap '+suggestion+' keh rahe hain? Confirm karein ya food ka naam dobara bol dein.'};
 if(result.status==='clarify'&&!identityRecognized&&(i.price||i.budget!==undefined))return {kind:'ambiguous',text:i.clarification||'Price samajh aaya. Food ka naam dobara bolenge ya type karenge?'};
 if(result.status==='clarify'&&identityRecognized)return {kind:'ambiguous',text:i.clarification||'Food ka naam samajh aaya, lekin ek preference clear nahi hui. Use dobara batayenge?'};
 if(result.status==='clarify'&&i.clarification&&/modifier|means for|Please clarify:/i.test(i.clarification))return {kind:'ambiguous',text:i.clarification};
 if(!i.groups.length&&(i.price||i.budget!==undefined)){if(result.status==='clarify')return {kind:'ambiguous',text:i.clarification||'Price dobara clear karenge?'};return {kind:'catalog-no-match',text:'Is price aur aapki requirements mein matching dish nahi mili. Price range badal kar try karenge?'};}
 if(identityRecognized)return {kind:'catalog-no-match',text:i.price||i.budget!==undefined?'Food ka naam samajh aaya, par is price aur aapki requirements mein matching menu item nahi mila. Price range badal kar try karenge?':friendlyFallback};
 return {kind:'identity-unknown',text:friendlyFallback};
}
