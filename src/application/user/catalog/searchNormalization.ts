import {dishAliases} from './dishAliases';
import {tasteVocabulary,textureVocabulary,unresolvedFoodModifiers} from './foodVocabulary';
import {spiceVocabulary} from './cravingRules';
import {canonicalDishName,catalogTokenKey,nameSimilarity} from './dishNameSearch';
import {phoneticKey,romanize} from './catalogPhonetics';
import {normalizeDishName} from './dishNameSearch';
// Closed-class language forms, not food names. Preserve polarity verbatim in
// the original evidence; Roman forms are an additional search representation.
const grammar:Record<string,string>={'मुझे':'mujhe','है':'hai','हैं':'hain','क्या':'kya','चाहिए':'chahiye','चाहिये':'chahiye','बिना':'bina','नहीं':'nahi','मत':'mat','न':'na','और':'aur','या':'ya','के':'ke','की':'ki','का':'ka','में':'mein','से':'se','कम':'kam','सिर्फ':'sirf','केवल':'keval','दिखाओ':'dikhao','मिलेंगे':'milenge','खाना':'khana'};
export type SearchToken={original:string;start:number;end:number;unicode:string;roman:string};
export function normalizeSearchInput(original:string){
 const tokens:SearchToken[]=[];
 for(const m of original.matchAll(/[\p{L}\p{M}\p{N}]+/gu)){
  const unicode=m[0].normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c)));
  const roman=grammar[unicode]||romanize(unicode).replace(/a$/,'');
  tokens.push({original:m[0],start:m.index!,end:m.index!+m[0].length,unicode,roman:/[\u0900-\u097f]/.test(unicode)?roman:unicode});
 }
 return {original,unicode:original.normalize('NFKC'),normalized:normalizeDishName(original),roman:tokens.map(t=>t.roman).join(' '),tokens};
}

/** Small language vocabulary, not a dish list. Keep exact catalog words and
 * all polarity/ingredient expressions unchanged. Only unique close Hindi taste
 * spellings in ordinary requests receive an additional normalized reading. */
function normalizeHindiTasteSpelling(text:string,catalogTokens?:Set<string>){
 if(/\b(?:with|without|no|not|bina|containing|allerg\w*)\b|बिना|नहीं|मत|एलर्जी/u.test(text.toLowerCase()))return text;
 return text.replace(/[\u0900-\u097f]+/g,word=>{
  if(word.length<3||catalogTokens?.has(canonicalDishName(word))||conversationalToken(word))return word;
  if(new Set('के की का में से तक अंदर भीतर ऊपर नीचे कम अधिक अधिकतम न्यूनतम रुपए रुपये रुपया पैसे बजट बिना नहीं मत सिर्फ केवल और या साथ बहुत हल्का हल्की'.split(' ')).has(word))return word;
  const catalogFamilies=new Set([...(catalogTokens||[])].filter(t=>phoneticKey(t)===phoneticKey(word)).map(catalogTokenKey));
  if(catalogFamilies.size>1)return word;
  const neutral=['कुछ','मुझे','चाहिए','चाहिये','खाना'].filter(t=>phoneticKey(t)===phoneticKey(word)&&nameSimilarity(romanize(word),romanize(t))>=.8);
  if(new Set(neutral.map(t=>grammar[t]||t)).size===1&&neutral.length)return neutral[0];
  if(word.length<4)return word;
  const candidates=Object.entries(tasteVocabulary).flatMap(([value,terms])=>terms.filter(t=>/[\u0900-\u097f]/.test(t)&&phoneticKey(t)===phoneticKey(word)&&nameSimilarity(romanize(word),romanize(t))>=.8).map(term=>({value,term})));
  // Preserve Hindi lexical form so compound modifiers such as less/very spicy
  // are interpreted together, rather than reducing them to a plain taste tag.
  if(new Set(candidates.map(c=>c.value)).size===1&&candidates.length)return candidates.find(c=>c.term===word)?.term||candidates[0].term;
  const identities=Object.entries(dishAliases).flatMap(([value,terms])=>terms.filter(t=>/[\u0900-\u097f]/.test(t)&&!t.includes(' ')&&phoneticKey(t)===phoneticKey(word)&&(phoneticKey(word).length>=3||nameSimilarity(romanize(word).replace(/a$/,''),value)>=.8)).map(()=>value));
  return new Set(identities).size===1&&identities.length&&(!catalogFamilies.size||catalogFamilies.has(catalogTokenKey(identities[0])))?identities[0]:word;
 });
}

/** Closed-class request/address grammar is never fuzzy food evidence. Exact
 * catalog phrases are protected by the caller before applying these roles. */
const conversationalWords=new Set('bhai bhaiya yaar buddy dost dosto sir madam hello hi hey please kindly got came arrived returned walked put checked my our your i we me us have had would could can should want need order ordering show tell find browse menu options भाई भैया यार जी मुझे हमें मेरे हमारे आपका क्या है हैं था थी अभी आज एक बार सूची'.split(' '));
for(const token of 'per each prati प्रति jis jiska jiski jiske uska uski uske usi जिस जिसकी जिसका जिसके उसकी उसका उसी'.split(' '))conversationalWords.add(token);
export function requestInflection(token:string){if(/^(?:दे|दी|दें|देंगे|दोगे|दीजिए|दिजिए|लेना|लीजिए|सकते|सकती|सकता|पाओगे|पाएंगे)$/u.test(token))return true;return /^(?:जाए|जाये|जाय)(?:गा|गी|ंगे|ेंगे|ँगे|ेंगी)$/u.test(token)||/^(?:दिखा|बता|देख|ढूँढ|ढूंढ|खोज|खोल|निकाल|चुन|मिल)(?:ओ|इए|इये|एं|एँ|एंगे|ेंगे|ेंगी|ेगा|ेगी|ना|ने|ते|ती|ता|िए|िये|ें|ूँ|ूं)?$/u.test(token);}
export function conversationalToken(token:string){return conversationalWords.has(token)||requestInflection(token);}

const vocatives=new Set('bhai bhaiya yaar buddy dost dosto sir madam भाई भैया यार जी'.split(' '));
export function vocativeToken(token:string){return vocatives.has(token);}


export type PreferenceCorrection={original:string;normalized:string;kind:'taste'|'spice';value:string;start:number;end:number};
const preferenceWords=[...Object.entries(tasteVocabulary).flatMap(([value,terms])=>terms.map(term=>({term,kind:'taste' as const,value}))),...Object.entries(spiceVocabulary).flatMap(([value,terms])=>terms.map(term=>({term,kind:'spice' as const,value})))].filter(x=>/^[a-z]{4,}$/u.test(x.term));
const knownLexicalWords=new Set([...Object.values(dishAliases).flat(),...Object.values(textureVocabulary).flat(),...unresolvedFoodModifiers,...Object.values(spiceVocabulary).flat(),...Object.values(tasteVocabulary).flat(),...'khana khaana khane khaane chahiye chahie mujhe mujko mereko merko milega milegi milenge hai hain kya please show search something spice spicy allergy allergic intolerance without with no not only vegan sugar salt oil healthy low mild hot food dish meal'.split(' ')].map(normalizeDishName));
/** A bounded lexical proposal over the existing reviewed language taxonomy.
 * It preserves the raw utterance and operators. It never establishes recipe
 * compliance, rewrites an exact catalog term or repairs an ingredient object. */
export function normalizePreferenceSpelling(source:string,catalogTokens?:Set<string>){
 const corrections:PreferenceCorrection[]=[];let work=0;
 const text=source.replace(/[A-Za-z]+/g,(original,offset)=>{
  const word=original.toLowerCase();if(word.length<5||word.length>18||knownLexicalWords.has(word)||catalogTokens?.has(canonicalDishName(word)))return original;
  const prefix=normalizeDishName(source.slice(Math.max(0,offset-160),offset).split(/[,;.!?।]/u).at(-1)||'');
  const operators=[...prefix.matchAll(/(?:^| )(?:with|without|no|not|bina|containing|contains|include|including|exclude|excluding|avoid|allergic to|allergy to|intolerant to|बिना|नहीं)(?= |$)/gu)];
  const operator=operators.at(-1),objectTail=operator?prefix.slice(operator.index!+operator[0].length).trim().split(' ').filter(Boolean):[];
  if(operator&&objectTail.length<=12&&objectTail.every(t=>/^[\p{L}\p{M}\p{N}]+$/u.test(t))&&!objectTail.some(t=>/^(?:want|need|find|show|give|serve|bring|chahiye|dikhao|dikhaiye|चाहिए|दिखाओ)$/u.test(t)))return original;
  // Operators bind their following object (including article/intensity words).
  // A restriction elsewhere in the query does not disable unrelated spelling.
  if(/(?:^| )(?:with|without|no|not|bina|containing|contains|include|including|exclude|excluding|avoid|allergic to|allergy to|intolerant to)(?: (?:any|the|a|an|added|very|less|more))?$/u.test(prefix))return original;
  const choices:{term:string;kind:'taste'|'spice';value:string;score:number}[]=[];
  for(const candidate of preferenceWords){if(++work>384)break;if(candidate.term[0]!==word[0]||Math.abs(candidate.term.length-word.length)>1)continue;
   const score=nameSimilarity(word,candidate.term);if(score>=.8&&Math.round((1-score)*Math.max(word.length,candidate.term.length))===1)choices.push({...candidate,score});
  }
  choices.sort((a,b)=>b.score-a.score||a.term.localeCompare(b.term));const best=choices[0];if(!best)return original;
  if(choices.some(x=>x.kind+':'+x.value!==best.kind+':'+best.value&&best.score-x.score<.12))return original;
  corrections.push({original,normalized:best.term,kind:best.kind,value:best.value,start:offset,end:offset+original.length});return best.term;
 });
 return {text:normalizeHindiTasteSpelling(text,catalogTokens),corrections};
}
/** Compatibility entry point used by existing discovery and display code. */
export function normalizeTasteSpelling(source:string,catalogTokens?:Set<string>){return normalizePreferenceSpelling(source,catalogTokens).text;}
