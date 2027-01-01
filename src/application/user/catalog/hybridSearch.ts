import {applicableMetadata} from './catalogMetadata';
import type {ReviewedVocabulary} from './reviewedVocabulary';
import type {CatalogContext,SearchDiagnostics,SearchReason} from './searchDiagnostics';
import {preferenceScope,requestedServiceTime,requestedCurrentAvailability} from './languageRoles';
import {retrieveCatalogCandidates,recoverCatalogCandidates,catalogCorrection} from './candidateRetrieval';
import {dishAliases} from './dishAliases';
import {unresolvedFoodModifiers,tasteVocabulary} from './foodVocabulary';
import type {SpeechAttempt} from '../../../core/voice/CravingVoiceSession';
import {quantityConstraints,totalBudgetFraming} from './quantityConstraints';
import {normalizeMoneySyntax,priceLabels,type PriceConstraint} from './priceConstraints';
import {searchFeedback,type SearchFeedback} from './searchFeedback';
import {normalizeSearchInput,normalizeTasteSpelling,normalizePreferenceSpelling} from './searchNormalization';
import {romanize} from './catalogPhonetics';
import {CRAVING_SEARCH_VERSION} from './discoveryAvailability';
import {finalizeInterpretation,type SearchInterpretation} from './searchInterpretation';
import {clauseResiduals} from './clauseResiduals';
import {conversationRoles} from './conversationRoles';
import {explicitConstraints} from './explicitConstraints';
import {buildCatalogIndex,catalogSpans,exactVariantScope,type CatalogIndex,type CatalogSpan} from './catalogIndex';
import type {CravingIntent,Requirement,CravingMatch,CravingMatches} from './cravingRules';
import {interpretCraving,matchCraving} from './cravingRules';
import {canonicalDishName,normalizeDishName,nameSimilarity} from './dishNameSearch';
import type {Product,Chef,Category} from '../../../core/api/models';

export type FoodSearchIntent={intent:'food_search';dishQuery:string;dishTokens:string[];ingredientRequirements:string[];diet:'veg'|'nonveg'|null;budgetMax:number|null;price?:PriceConstraint;dishOptions?:string[][];quantity?:number;priceBasis?:'quantity';preferences:Requirement[];negations:string[];needsClarification:boolean};
const fields=['intent','dishQuery','dishTokens','ingredientRequirements','diet','budgetMax','preferences','negations','needsClarification'];
const kinds=['taste','spice','cuisine','style','dietary','exclusion','dishType','ingredient','texture','portion'];
const strings=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=1000&&v.every(x=>typeof x==='string'&&x.length>0&&x.length<=1000);
/** Strict local schema: no additional fields, product IDs, prices or facts allowed. */
export function validateFoodSearchIntent(value:unknown):FoodSearchIntent|undefined {
 if(!value||typeof value!=='object'||Array.isArray(value))return;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==fields.length+(v.price===undefined?0:1)+(v.dishOptions===undefined?0:1)+(v.quantity===undefined?0:1)+(v.priceBasis===undefined?0:1)||Object.keys(v).some(k=>k!=='price'&&k!=='dishOptions'&&k!=='quantity'&&k!=='priceBasis'&&!fields.includes(k)))return;
 if(v.quantity!==undefined&&(!Number.isSafeInteger(v.quantity)||Number(v.quantity)<1||Number(v.quantity)>1000)||v.priceBasis!==undefined&&(v.priceBasis!=='quantity'||v.quantity===undefined))return;
 if(v.dishOptions!==undefined&&(!Array.isArray(v.dishOptions)||v.dishOptions.length<2||v.dishOptions.length>8||!v.dishOptions.every(words=>strings(words)&&words.length>0&&words.every(t=>canonicalDishName(t)===t&&!t.includes(' ')))))return;
 if(v.price!==undefined){const p=v.price as PriceConstraint;if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['min','max','minInclusive','maxInclusive'].includes(k))||p.min===undefined&&p.max===undefined||[p.min,p.max].some(n=>n!==undefined&&(typeof n!=='number'||!Number.isFinite(n)||n<0))||[p.minInclusive,p.maxInclusive].some(b=>b!==undefined&&typeof b!=='boolean'))return;}
 if(v.intent!=='food_search'||typeof v.dishQuery!=='string'||v.dishQuery.length>1000||!strings(v.dishTokens)||!strings(v.ingredientRequirements)||!strings(v.negations))return;
 if(![null,'veg','nonveg'].includes(v.diet as null|string)||!(v.budgetMax===null||typeof v.budgetMax==='number'&&Number.isFinite(v.budgetMax)&&v.budgetMax>=0)||typeof v.needsClarification!=='boolean')return;
 if(!Array.isArray(v.preferences)||v.preferences.length>1000||!v.preferences.every(p=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===2&&kinds.includes(p.kind)&&typeof p.value==='string'&&p.value.length>0&&p.value.length<=1000))return;
 if(v.dishTokens.join(' ')!==v.dishQuery||v.dishTokens.some(t=>normalizeDishName(t)!==t||t.includes(' ')))return;
 return v as FoodSearchIntent;
}
export function structuredIntent(intent:CravingIntent):FoodSearchIntent {
 // Parser groups are unordered identity requirements; deterministic canonical order.
 const dishTokens=[...new Set(intent.groups.flatMap(g=>canonicalDishName(g[0]).split(' ')).filter(Boolean))].sort();
 const value:FoodSearchIntent={intent:'food_search',dishQuery:dishTokens.join(' '),dishTokens,ingredientRequirements:intent.requirements.filter(r=>r.kind==='ingredient').map(r=>r.value),diet:intent.diet??null,budgetMax:intent.budget??null,...(intent.price?{price:intent.price}:{}),...(intent.dishOptions?{dishOptions:intent.dishOptions}:{}),...(intent.quantity?{quantity:intent.quantity}:{}),...(intent.priceBasis?{priceBasis:intent.priceBasis}:{}),preferences:intent.requirements.filter(r=>r.kind!=='ingredient'&&r.kind!=='exclusion'),negations:intent.requirements.filter(r=>r.kind==='exclusion').map(r=>r.value),needsClarification:!!intent.clarification};
 const validated=validateFoodSearchIntent(value);if(!validated)throw new Error('Invalid food search intent');return validated;
}
export interface IntentModelAdapter {extract(text:string,signal:AbortSignal):Promise<unknown>}
export const OPTIONAL_INTENT_MODEL_ENABLED=false;
export type HybridOptions={speechAttempt?:SpeechAttempt;enabled?:boolean;adapter?:IntentModelAdapter;timeoutMs?:number;signal?:AbortSignal};
export type Extraction={intent:CravingIntent;structured:FoodSearchIntent;strategy:'deterministic'|'model'|'fallback';model:'skipped'|'accepted'|'timeout'|'error'|'invalid'|'cancelled'};
export async function extractFoodIntent(text:string,options:HybridOptions={}):Promise<Extraction>{
 const intent=interpretCraving(text),structured=structuredIntent(intent);
 const result:Extraction={intent,structured,strategy:'deterministic',model:'skipped'};
 // Basic search never depends on a model. No model implementation or download is bundled.
 if(!(options.enabled??OPTIONAL_INTENT_MODEL_ENABLED)||!options.adapter||!intent.clarification)return result;
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 let cancel:()=>void=()=>{};
 const stop=new Promise<never>((_,reject)=>{cancel=()=>{controller.abort();reject(new Error('cancelled'));};options.signal?.addEventListener('abort',cancel,{once:true});if(options.signal?.aborted)cancel();timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'));},Math.max(1,Math.min(options.timeoutMs??800,1500)));});
 try{

  const raw=await Promise.race([Promise.resolve().then(()=>{if(controller.signal.aborted)throw new Error('cancelled');return options.adapter!.extract(text,controller.signal);}),stop]);
  const candidate=validateFoodSearchIntent(raw);
  // Model output is untrusted. It cannot broaden identity or weaken any parsed
  // restriction, resolve multi-dish/medical ambiguity, or invent recipe evidence.
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  if(!candidate||candidate.diet!==structured.diet||candidate.budgetMax!==structured.budgetMax||JSON.stringify(candidate.price)!==JSON.stringify(structured.price)||JSON.stringify(candidate.dishOptions)!==JSON.stringify(structured.dishOptions)||candidate.quantity!==structured.quantity||candidate.priceBasis!==structured.priceBasis||!same(candidate.preferences,structured.preferences)||!same(candidate.negations,structured.negations)||!same(candidate.ingredientRequirements,structured.ingredientRequirements)||!same([...candidate.dishTokens].sort(),structured.dishTokens)||candidate.needsClarification!==structured.needsClarification){return {...result,strategy:'fallback',model:'invalid'};}
  return {...result,structured:candidate,strategy:'model',model:'accepted'};
 }catch(error){const reason=error instanceof Error?error.message:'';return {...result,strategy:'fallback',model:reason==='timeout'?'timeout':reason==='cancelled'?'cancelled':'error'};}
 finally{if(timer)clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);controller.abort();}
}
export type SearchDiagnostic={version?:string;rawTranscript?:string;recognizerLocale?:string;normalizedQuery?:string;romanRepresentation?:string;entities?:SearchInterpretation['entities'];confidence?:string;constraints?:SearchInterpretation['constraints'];reason?:string;transcriptReceived:boolean;dishIntent:string;normalizedTokens:string[];parserStrategy:string;model:string;candidateCount:number;matchScores:number[];rejections:Record<string,number>;finalCount:number};
/** In-memory dev callback only. No speech, product IDs, persistence or console logging. */
export type DiscoveryIntent='DISH_SEARCH'|'CATEGORY_DISCOVERY'|'RESTAURANT_DISCOVERY'|'RESTAURANT_BY_DISH'|'BROWSE_ALL'|'CLARIFICATION_REQUIRED';
export type DiscoveryResults=CravingMatches&{observation?:{diagnostics?:SearchDiagnostics;interpretation:SearchInterpretation;romanQuery:string;candidateCount:number;rejections:Record<string,number>};feedback?:SearchFeedback;searchIntent:DiscoveryIntent;restaurants:{chef:Chef;matches:CravingMatch[]}[];totalProducts:number;totalRestaurants:number};
const restaurantWords=['restaurant','restaurants','hotel','hotels','kitchen','kitchens','chef','chefs','vendor','vendors','establishment','establishments','rasoi','होटलों','होटल','रेस्टोरेंट','रसोई'];
const locationWords=['where','which','kahan','kidhar','kis','kaunse','कहाँ','कहां','किधर','किस','कौनसे'];
const requestWords=['ek','plate','aapke','paas','aap','apke','पास','आपके','एक','प्लेट','nearby','near','serves','serve','karte','karta','करते','करता','serving','what','wala','वाला','has','mood','wagaira','vagaira','tumhare','tumhaare','tum','aapka','apka','mann','man','today','tonight','looking','look','feel','feeling','having','fancy','fancies','craving','really','actually','just','maybe','perhaps','please','could','would','recommend','suggest','suggestions','selection','menu','menus','देखना','दिखाना','आज','मन','मूड','तुम्हारे','वगैरह'];
export function parseDiscovery(text:string,index?:CatalogIndex){
 const originalText=text,representation=normalizeSearchInput(text),preferences=preferenceScope(text,index),conversation=conversationRoles(normalizeMoneySyntax(normalizeTasteSpelling(preferences.text,index?.tokens)),index);text=conversation.text.replace(/\b(?:is|iss|this)\s+(?:baar|time)\b/giu,' ');
 const normalized=normalizeDishName(text),tokens=canonicalDishName(text).split(' ');
 const offerOnly=/\b(?:offers?|deals?|discounts?)\b|ऑफर/u.test(normalized);
 const currentAvailability=requestedCurrentAvailability(preferences.text,index);
 const availableOnly=currentAvailability.requested;
 const subjectiveBrowse=/\b(?:tasty|delicious)\b|स्वादिष्ट/u.test(normalized);
 const browseRequest=offerOnly||subjectiveBrowse||/\b(browse|browsing|explore|overview|selection|menu|listings|options|choices|dish|dishes|meal|meals|item|items|food|khana|khaane|khane)\b|खाने|खाना|भोजन|मेन्यू|सूची|डिश|व्यंजन|विकल्प/.test(normalized);
 const vagueReference=/\b(previous|previously|usual|same|earlier|other order|one i had|can t name|my preference|something nice|something like|alag|pasand|samajh|achha sa)\b|वैसा|पसंद|समझ|तय नहीं|पता नहीं|कुछ\s+अच्छा\s+सा/.test(normalized);
 const restaurant=tokens.some(t=>restaurantWords.includes(t)),where=tokens.some(t=>locationWords.includes(t))&&!/entry|एंट्री|listing/.test(normalized);
 const allSpans=index?catalogSpans(text,index):[];
 const listRequest=tokens.some(t=>['or','and','ya','aur','या','और'].includes(t));
 const spans=allSpans.filter(s=>!(s.entity.kind==='dish'&&s.match==='partial'&&allSpans.some(c=>c.entity.kind==='category'&&c.start===s.start&&c.end===s.end&&c.match!=='partial')));
 const named=spans.filter(s=>s.entity.kind==='restaurant'&&(restaurant||where||s.entity.name.split(' ').length>1||canonicalDishName(text)===s.entity.name));
 const restaurantIds=[...new Set(named.flatMap(s=>s.entity.ids))];
 const category=spans.filter(s=>s.entity.kind==='category'&&!spans.some(d=>d.entity.kind==='dish'&&d.start<=s.start&&d.end>=s.end));
 const categoryIds=[...new Set(category.flatMap(s=>s.entity.ids))];
 const entityPositions=new Set([...named,...category].flatMap(s=>Array.from({length:s.end-s.start},(_,i)=>s.start+i)));
 // A partial product word inside a resolved restaurant name is part of that
 // restaurant reference, not an additional mandatory food identity.
 let dishSpans=spans.filter(s=>s.entity.kind==='dish'&&!(s.match!=='exact'&&named.some(n=>n.match==='exact'&&n.start<=s.start&&n.end>=s.end)));
 // Catalog name words express identity, not recipe certification. Only the
 // surrounding wording is parsed as preferences. Explicit operators touching
 // an entity are retained by parsing constraints before masking name spans.
 const requestText=text.replace(/\b(?:no idea|not sure|do not know|don.t know)\b/gi,' ').replace(/\bnazar\s+(?:nahi|nahin)\b/gi,' ');
 const requestTokens=canonicalDishName(requestText).split(' ');
 const offsets=requestTokens.map((_,i)=>requestTokens.slice(0,i).join(' ').length+(i?1:0));
 const protectedNames=(index?catalogSpans(requestText,index):[]).filter(s=>s.entity.kind==='dish').map(s=>({start:offsets[s.start],end:offsets[s.end-1]+requestTokens[s.end-1].length}));
 const explicit=explicitConstraints(requestText,protectedNames);
 const priceResidual=protectedNames.slice().sort((a,b)=>b.start-a.start).reduce((value,span)=>value.slice(0,span.start)+' '.repeat(span.end-span.start)+value.slice(span.end),explicit.remaining);
 const legacyBudget=explicit.price?undefined:interpretCraving(priceResidual).budget;
 // Entity words inside explicit constraints are evidence, not another requested dish.
 dishSpans=dishSpans.filter(span=>!explicit.evidence.some(e=>e.start<=offsets[span.start]&&e.end>=offsets[span.end-1]+requestTokens[span.end-1]?.length));
 const budgetFraming=totalBudgetFraming(explicit.remaining,requestTokens,spans,
  explicit.evidence.filter(e=>['budgetMax','priceMin','priceRange','priceExact'].includes(e.kind)));
 const insideBudgetFraming=(s:CatalogSpan)=>s.match!=='exact'&&budgetFraming.some(e=>
  e.start<=offsets[s.start]&&e.end>=offsets[s.end-1]+requestTokens[s.end-1]?.length);
 dishSpans=dishSpans.filter(s=>!insideBudgetFraming(s));
 const variant=index?exactVariantScope(text,[...dishSpans,...category],index):undefined;
 const counts=quantityConstraints(explicit.remaining,tokens,[...spans.filter(s=>!insideBudgetFraming(s)),...(variant?.anchors||[])],!!explicit.price||explicit.budget!==undefined,/\b(?:per|each|prati)\b|प्रति/u.test(explicit.canonicalSource),budgetFraming);
 explicit.remaining=counts.remaining;explicit.evidence.push(...counts.evidence);
 if(counts.unresolved)explicit.unresolved=counts.unresolved;
 const constrained=explicit.remaining.trim().split(/\s+/);
 const retained=new Set(constrained);
 const scopedDiet=explicit.diet||interpretCraving(text).diet;
 const identityPositions=new Set([...dishSpans,...(variant?.anchors||[])].flatMap(s=>Array.from({length:s.end-s.start},(_,i)=>s.start+i)));
 const outside=tokens.filter((t,i)=>!entityPositions.has(i)&&!identityPositions.has(i)&&retained.has(t));
 const context=new Set([...requestWords,...restaurantWords,...locationWords,'from','at','by','s','ka','ki','ke','se','mein','list','bring','send','getting','need','needed','try','trying','wanting','thinking','about','wondering','check','checking','find','help','helping','hungry','lunch','dinner','break','office','work','home','back','after','before','since','been','long','day','weather','rain','raining','outside','evening','morning','boss','scene','sorted','sort','out','usual','usuals','scene','bhidu','boss','haan','arre','arey','accha','acha','toh','to','bata','de','dekh','raha','rahi','tha','thi','ab','abhi','kal','thoda','sa','bas','अपना','अब','अभी','जरा','देखो','मिल','रहा','रही','था','थी']);
 const discourse='lena lene lete kar karo karna karke de do lao laana laane mangao mangwana mangvaana mangwa laa bhejo bhejna dhoondo dhoondho dhoondhna dhundo dikha dikhaye dikhaao bata bataiye bataye milne milen sakte liye hum hume hame main mujko bhookh lagi lag gayi gaya socha soch raha rahe chalo achha haan na naam choice choices decide decided deciding towards leaning sounds sound right my our we in this area place places vendor vendors outlet outlets establishment establishments offering offers carry carrying sells selling selling list listing listings dish dishes item items section sections glass bowl bowls portion portions up down more again else anything everything someone anyone something here around through browse browsing explore exploring search searching eating grab pick get getting let lets me us well okay ok alright sure possible available availability currently stock offer offers deal deals discount discounts tasty delicious स्वादिष्ट menu menus recommendation recommendations please thanks thank मंगवाना मंगवाओ मंगवा मँगवाना मँगवाओ दफ्तर लौटा हूँ लेने बना लेना लाओ भेजो चाहिए बता बताइए बताएं बताओ दिखाना दिखाओ दिखाइए बताना ढूंढो ढूँढो दिखाइए दिखा दो देख मेरे लिए हमें कौन कहाँ यहाँ आसपास दुकान दुकानों';
 discourse.split(' ').forEach(t=>context.add(t));
 // Closed-class grammar and request verbs; food adjectives are deliberately absent.
 const grammar='somewhere anywhere everywhere here there of off into onto upon over through across along among between during until while as if then than because so but however although whether whoever whichever whose whom who why how when where once twice still yet already also too either neither both each every all another other such these those they them their theirs he him his she her hers its itself myself yourself ourselves themselves m d ve re ll t don doesn didn isn aren wasn weren couldn wouldn shouldn must may might shall should will did does done had haven has have been being were was went came come coming prefer preferred rather settle settled thinking thought know knows known knew understand understood remember remembered forget forgotten saw seen see seeing heard hear heard discussing discussed voted chose chosen choose chose wish wishes wished hope hoped hoped expect expected hoping wonder wondered chance possibility possible time times moment minute evening morning afternoon night meal meals eat eats eaten ate bring brought take took taken give gave given help helped locate located app application platform screen page someone somebody anybody nobody person people folks friend friends family colleague colleagues guys sir madam maam buddy dude dost dosto fir phir फिर yeh ye woh wo idhar udhar yahan wahan pe par bhi toh hi hiya apna apni apne aapse tumse inse unse kisika kiska kaunsa kaunsi kaun si wala wali wale log sab hona hoga hoga honge hogi aaya aayi aaye jaaye jayega jayegi jaata jaati jaate jayen chale chalega chalegi chalta chalti karne karte karta karti karu karun kare karein kariye karenge le lo lelo lete lijiye milna milne milta milti milte milenge milengi milaye rakhte rakhta rakhti rakhne rakhna rakha rakhi sunke sunkar suna suno sunna soch sochke sochna socha sochi sochte mangta mangti mangte mangane mangvane mangwane dhundh dhoond dhoondne dhundne bikta bikti bikte mil sakta sakti sakte samjha samjhe samjho bataiye bataye batayen bol bolo boliye intezam jugaad intazam madad khila bhejne irada ummeed उम्मीद मेन्यू ऐप एप किसी कोई तो ही के की का से पर लिए भी सब आप हम मैं मुझे तुम मेरा मेरी आपका अपने हमारी हमारे उसका उसकी उनके सुनिए जी तलाश सोच मंगवाने मंगाने मदद करिए मिलने खोला दर्ज डिश ढूँढ ढूंढ वही लूँगा लूंगा बन गया गई रहे रही है हैं हो हूँ हूं था थे थी सकता सकती सकते देना बताना देखना देखिए रखना रखते मिलना मिलती मिलता करेंगे करें करो';
 grammar.split(' ').forEach(t=>context.add(t));context.add('कर');
 const supplyVerb=/^(?:supply|serve|prepare|fulfill|deliver)$/u;
 const lexical=outside.filter(t=>!context.has(t)&&!(currentAvailability.supplier&&supplyVerb.test(t))).join(' ');
 const residual=clauseResiduals(lexical,{anchored:spans.length>0||!!scopedDiet,reference:categoryIds.length>0||restaurantIds.length>0,constrained:explicit.requirements.length>0||!!explicit.price||explicit.budget!==undefined||legacyBudget!==undefined,browse:browseRequest});
 const cleaned=residual.text;
 const intent=interpretCraving(dishSpans.length?cleaned:explicitConstraints(cleaned).remaining);intent.text=originalText;intent.softPreferences=preferences.softPreferences;
 // Preserve source evidence alongside normalized constraints for diagnostics.
 const constraintEvidence=explicit.evidence;
 const categoryRestrictions=interpretCraving(category.map(s=>s.entity.name).join(' '));
 if(categoryRestrictions.diet)intent.diet=categoryRestrictions.diet;
 const cuisine=categoryRestrictions.requirements.filter(r=>r.kind==='cuisine');
 if(cuisine.length===1&&category.every(s=>s.match==='partial'))intent.discoveryCuisine={value:cuisine[0].value,categoryIds};
 // A catalog cuisine/category label selects a menu section, not verified recipe facts.
 // Dietary safety words stay explicit even when a category shares the label.
 intent.requirements.push(...categoryRestrictions.requirements.filter(r=>['dietary','exclusion','ingredient'].includes(r.kind)));
 if(categoryIds.length&&intent.clarification==='Which dish would you like to find?')intent.clarification=undefined;
 intent.price=explicit.price&&(explicit.price.min!==undefined||explicit.price.maxInclusive===false)?explicit.price:undefined;
 intent.offerOnly=offerOnly;intent.availableOnly=availableOnly;
 if(counts.servings!==undefined)intent.requirements.push({kind:'portion',value:String(counts.servings)+' people'});
 intent.quantity=counts.quantity;intent.priceBasis=counts.priceBasis;
 intent.budget=explicit.unresolved?undefined:explicit.budget??intent.budget??legacyBudget;
 if(conversation.diet){if(intent.diet&&intent.diet!==conversation.diet)explicit.conflict=true;intent.diet=conversation.diet;}
 intent.excludedDishes=conversation.excludedDishes;
 if((conversation.diet||conversation.excludedDishes.length)&&intent.clarification==='Which dish would you like to find?')intent.clarification=undefined;
 if(explicit.diet){if(intent.diet&&intent.diet!==explicit.diet)explicit.conflict=true;intent.diet=explicit.diet;}
 if((intent.diet||explicit.price)&&intent.clarification==='Which dish would you like to find?')intent.clarification=undefined;
 intent.requirements.push(...explicit.requirements.filter(r=>!intent.requirements.some(s=>s.kind===r.kind&&s.value===r.value)));
 if(dishSpans.length){
  const identity=[...new Set(dishSpans.flatMap(s=>s.entity.name.split(' ')))];
  const residual=intent.groups.flatMap(g=>canonicalDishName(g[0]).split(' '));
  // Known identity words remain mandatory even when that dish is absent. This
  // composes postposed modifiers without dropping a requested grain or filling.
  const knownIdentity=residual.length>0&&residual.every(t=>Object.hasOwn(dishAliases,t));
  // An unresolved modifier is never silently thrown away.
  intent.clarification=residual.length&&!knownIdentity?'Please clarify the dish modifier: '+residual.join(' '):intent.requirements.length||intent.diet||intent.budget!==undefined?intent.clarification:undefined;
  if(intent.clarification==='Which dish would you like to find?')intent.clarification=undefined;
  intent.groups=[...new Set([...identity,...(knownIdentity?residual:[])])].map(t=>[t]);
 }
 const orderedReferences=[...dishSpans,...category].filter(s=>![...dishSpans,...category].some(o=>o!==s&&o.start<=s.start&&o.end>=s.end&&o.end-o.start>s.end-s.start)).sort((a,b)=>a.start-b.start||b.end-a.end);
 const segments:{start:number;end:number;words:string[];categoryIds:string[]}[]=[];
 for(const span of orderedReferences){const previous=segments.at(-1);if(previous&&span.start<previous.end){previous.end=Math.max(previous.end,span.end);if(span.entity.kind==='dish')previous.words=[...new Set([...previous.words,...span.entity.name.split(' ')])];else previous.categoryIds.push(...span.entity.ids);}else segments.push({start:span.start,end:span.end,words:span.entity.kind==='dish'?span.entity.name.split(' '):[],categoryIds:span.entity.kind==='category'?span.entity.ids:[]});}
 const variantScope=variant?.ids;
 if(segments.length>1&&listRequest&&!variantScope){
  const connector=/^(?:(?:ho|है|हो)\s+)?(?:and|or|aur|ya|और|या)(?:\s+(?:fir|phir|फिर|else))?$/u;
  const composable=segments.length<=8&&segments.slice(1).every((span,i)=>!tokens.slice(segments[i].end,span.start).length||connector.test(tokens.slice(segments[i].end,span.start).join(' ')));
  const first=offsets[segments[0].start],last=offsets[segments.at(-1)!.end-1]+requestTokens[segments.at(-1)!.end-1].length;
  const branchConstraint=explicit.evidence.some(e=>e.start>first&&e.end<last);
  if(composable&&!branchConstraint&&intent.clarification==='Which options should I treat as alternatives? Please search one dish or preference at a time.')intent.clarification=undefined;
  if(composable&&!branchConstraint&&!intent.clarification){
   intent.catalogOptions=segments.map(s=>({groups:s.words.map(t=>[t]),categoryIds:s.categoryIds}));
   if(segments.every(s=>!s.categoryIds.length))intent.dishOptions=segments.map(s=>s.words);
   intent.tasteOperator='and';
  }else intent.clarification='Which food and requirements belong together? Please clarify the choices.';
 }
 if(variantScope&&!intent.clarification)intent.variantScope=variantScope;
 if(intent.catalogOptions&&intent.quantity)intent.clarification='Please clarify the quantity for each food choice.';
 if(explicit.conflict)intent.clarification='Your requirements conflict. Which restriction should apply?';
 if(text.length>1000)intent.clarification='Please shorten your request to one dish and its requirements.';
 intent.labels=[...(intent.dishOptions?[intent.dishOptions.map(words=>words.join(' ')).join(' / ')]:intent.groups.map(g=>g[0])),...(intent.diet?[intent.diet]:[]),...priceLabels(intent.price,intent.budget),...(intent.quantity?[String(intent.quantity)+' items'+(intent.priceBasis==='quantity'?' · total food budget':'')]:[]),...intent.requirements.map(r=>r.value)];
 const broad=browseRequest||/\b(show|options|order|available|dikhao|khana|browse|everything|all|overview|selection|menu)\b|दिखाओ|खाना/.test(normalized);
 const ambiguous=/\b(that|woh|wohi|wahi|same|previous|usual|special)\b|वह|वो|वाला|वही/.test(explicit.remaining.replace(/\bthat\s+(?:can|could|is|are|has|have)\b/g,''))&&!dishSpans.length&&!categoryIds.length&&!restaurantIds.length&&!intent.diet;
 if(!intent.groups.length&&!intent.requirements.length&&!intent.diet&&!ambiguous&&(broad||restaurant||restaurantIds.length>0||categoryIds.length>0))intent.clarification=undefined;
 const residualTokens=intent.groups.flat().filter(t=>!index?.tokens.has(canonicalDishName(t)));
 if(!dishSpans.length&&residualTokens.length&&(intent.diet||categoryIds.length||restaurantIds.length))intent.clarification='Please clarify: '+residualTokens.join(' ');
 if(!spans.length&&!intent.diet&&!conversation.excludedDishes.length&&(vagueReference||!intent.requirements.length&&intent.budget===undefined&&!browseRequest&&intent.groups.length>0&&!intent.groups.some(g=>index?.tokens.has(canonicalDishName(g[0])))))intent.clarification='Which dish or category do you mean?';
 if(!spans.length&&(intent.price||intent.budget!==undefined)&&intent.groups.length&&intent.groups.every(g=>!g.some(t=>index?.tokens.has(canonicalDishName(t)))))intent.clarification='Price samajh aaya, lekin food ya category ka naam clear nahi hua. Naam dobara bolenge ya type karenge?';
 if(!spans.length&&/\b(?:my|mera|meri)\s+(?:orders?|cart|wallet|payments?|address|profile)|\b(?:cancel|refund|track)\s+(?:my\s+)?order|मेरे\s+ऑर्डर/u.test(normalized))intent.clarification='This is food search. Open Orders or Profile for that action.';
 if(availableOnly&&/\b(?:not|no)\s+(?:currently\s+)?available\b|उपलब्ध\s+नहीं/u.test(normalized))intent.clarification='Please clarify whether you want currently available food.';
 if(conversation.clarification||explicit.unresolved||currentAvailability.unresolved)intent.clarification=conversation.clarification||explicit.unresolved||currentAvailability.unresolved;
 // Broad taste discovery uses existing menu sections, never guessed dish names.
 // A named dish, combined taste request or unresolved modifier remains strict.
 const taste=intent.requirements.filter(r=>r.kind==='taste');
 const tasteTerms=Object.values(tasteVocabulary).flat().map(normalizeDishName);
 const strictTaste=tasteTerms.some(term=>new RegExp('(?:^| )(?:(?:only|strictly|sirf|sirph|keval|सिर्फ|केवल) '+term+'|'+term+' (?:only|hi|ही))(?= |$)','u').test(normalized));
 if(index&&!intent.groups.length&&!intent.clarification&&!strictTaste&&taste.length===1&&taste[0].value==='sweet'){
  const dessertSections=[...index.phrases.values()].flat().filter(e=>e.kind==='category'&&/^(?:dessert|sweet|sweets|mithai|मिठाई|मिष्ठान)(?: (?:and )?(?:dessert|sweet|sweets|mithai|मिठाई|मिष्ठान))*$/.test(canonicalDishName(index.categoryLabels.get(e.ids[0])||e.name)));
  const ids=[...new Set(dessertSections.flatMap(e=>e.ids))];
  if(ids.length)intent.discoveryTaste={value:'sweet',categoryIds:ids};
 }
 const unresolvedModifier=tokens.find((t,i)=>unresolvedFoodModifiers.has(t)&&!identityPositions.has(i)&&retained.has(t)&&intent.groups.some(g=>g.includes(canonicalDishName(t))));
 if(unresolvedModifier&&!intent.clarification)intent.clarification='Please clarify what '+unresolvedModifier+' means for this food request.';
 if(requestedServiceTime(text,index))intent.clarification='Future meal timing cannot be verified here. Would you like to browse the current menu, or confirm a delivery time with the restaurant?';
 finalizeInterpretation(intent);
 let searchIntent:DiscoveryIntent=intent.clarification?'CLARIFICATION_REQUIRED':restaurant||where||restaurantIds.length?(intent.groups.length?'RESTAURANT_BY_DISH':'RESTAURANT_DISCOVERY'):intent.groups.length?'DISH_SEARCH':intent.diet||intent.requirements.length||categoryIds.length?'CATEGORY_DISCOVERY':'BROWSE_ALL';
 if(ambiguous){intent.clarification='Which dish or food category would you like?';searchIntent='CLARIFICATION_REQUIRED';}
 // A catalog phrase is evidence, not permission to discard an unknown modifier.
 if(index&&dishSpans.length&&intent.groups.length&&!intent.clarification){
  const covered=new Set(dishSpans.flatMap(s=>s.entity.name.split(' ')));
  const residual=intent.groups.flatMap(g=>canonicalDishName(g[0]).split(' ')).filter(t=>!covered.has(t));
  if(residual.length&&!intent.requirements.length&&!residual.every(t=>Object.hasOwn(dishAliases,t))){intent.clarification='Do you mean '+dishSpans[0].entity.name+', or a different dish or requirement?';searchIntent='CLARIFICATION_REQUIRED';}
 }
 const roles=[...conversation.roles,...residual.removed.map(r=>({...r,reason:'scoped residual grammar'})),...tokens.map((token,i)=>({text:token,role:identityPositions.has(i)?'dish':entityPositions.has(i)?'catalog-reference':!retained.has(token)?'constraint':context.has(token)?'request':residualTokens.includes(token)?'unresolved':'interpreted',reason:'catalog and constraint scoped residual classification'}))];
 const displayInput=normalizeTasteSpelling(originalText,index?.tokens);
 const romanTokens=canonicalDishName(displayInput).split(' ').map(t=>normalizeSearchInput(t).roman);
 for(const span of (index?catalogSpans(displayInput,index):[]).slice().sort((a,b)=>b.start-a.start))romanTokens.splice(span.start,span.end-span.start,span.entity.name);
 const romanSearchText=romanTokens.join(' ');
 const interpretation:SearchInterpretation={intent:searchIntent,softPreferences:intent.softPreferences,entities:spans.filter(s=>s.entity.kind!=='dish'||dishSpans.includes(s)),scope:{restaurantIds,categoryIds},constraints:{diet:intent.diet,price:intent.price?{operator:'interval',...intent.price}:intent.budget===undefined?undefined:{operator:'lte',value:intent.budget},requirements:intent.requirements,rejectedIdentities:intent.excludedDishes||[]},evidence:{canonicalSource:explicit.canonicalSource,spans:constraintEvidence,roles},unresolved:intent.clarification?residualTokens:[],ambiguity:intent.clarification,unresolvedRole:residual.unresolvedRole,confidence:intent.clarification?'unresolved':spans.length?'anchored':'scoped'};
 return {representation:{...representation,romanSearchText},interpretation,intent,searchIntent,restaurantIds,categoryIds,constraintEvidence,canonicalSource:explicit.canonicalSource,roles,normalizedConstraints:{diet:intent.diet,budget:intent.budget,...(intent.dishOptions?{dishOptions:intent.dishOptions}:{}),...(intent.price?{price:intent.price}:{}),requirements:intent.requirements,excludedDishes:intent.excludedDishes},scopeEvidence:conversation.roles.filter(r=>r.role==='negation'||r.role==='unresolved'),normalizedInput:canonicalDishName(originalText)};
}
export async function searchFood(text:string,products:Product[],chefs:Chef[],categories:Category[],options:HybridOptions&{approvedIntent?:CravingIntent;vocabulary?:ReviewedVocabulary;catalogContext?:CatalogContext;requireStock?:boolean;requireRestaurantAvailable?:boolean;requireProductAvailable?:boolean;recognizerLocale?:string;development?:boolean;diagnostic?:(d:SearchDiagnostic)=>void}={}):Promise<DiscoveryResults>{
 // Single-turn deterministic discovery. The optional model is never invoked here.
 const index=buildCatalogIndex(products,chefs,categories,options.vocabulary);
 const parsed=parseDiscovery(text,index);
 const intent=options.approvedIntent?{...options.approvedIntent,...(parsed.intent.variantScope?{variantScope:parsed.intent.variantScope}:{})}:parsed.intent;
 const scope=parsed.interpretation.scope;
 const partial=options.speechAttempt?.final===false;
 // Some Android providers end normally after emitting only interim hypotheses.
 // Keep that evidence provisional; never fabricate a final flag or rewrite text.
 const meaning=(p:ReturnType<typeof parseDiscovery>)=>JSON.stringify({groups:p.intent.groups,variantScope:p.intent.variantScope,choices:p.intent.catalogOptions,dishOptions:p.intent.dishOptions,diet:p.intent.diet,price:p.intent.price,budget:p.intent.budget,quantity:p.intent.quantity,priceBasis:p.intent.priceBasis,requirements:p.intent.requirements,tasteOperator:p.intent.tasteOperator,availableOnly:!!p.intent.availableOnly,offerOnly:!!p.intent.offerOnly,excluded:p.intent.excludedDishes,scope:p.interpretation.scope});
 const endedInterpretable=partial&&options.speechAttempt?.ended===true&&options.speechAttempt.alternatives.length>0&&!intent.clarification&&options.speechAttempt.alternatives.every(a=>{const other=parseDiscovery(a.transcript,index);return !other.intent.clarification&&meaning(other)===meaning(parsed);});
 if(partial&&!endedInterpretable)intent.clarification=intent.clarification||'Speech ended before a final transcript. Retry or confirm the recognized words.';
 const rejections:Record<string,number>={};
 const scopedProducts=products.filter(p=>(!scope.restaurantIds.length||scope.restaurantIds.includes(p.chefId))&&(!!intent.catalogOptions||!scope.categoryIds.length||scope.categoryIds.includes(p.categoryId)||!!intent.discoveryCuisine&&(applicableMetadata(p)?.discovery.cuisine===intent.discoveryCuisine.value||(p.variants||[]).some(v=>v.isActive&&applicableMetadata(p,v.id)?.discovery.cuisine===intent.discoveryCuisine!.value))));
 const primary=retrieveCatalogCandidates(intent,index);
 const recovery=primary.ids.size===0?recoverCatalogCandidates(intent,index):{ids:new Set<string>(),work:0,truncated:false};
 const candidateIds=new Set([...primary.ids,...recovery.ids]);
 const candidates=scopedProducts.filter(p=>candidateIds.has(p.id));
 const matches=matchCraving(intent,candidates,chefs,categories,{evidenceStatus:true,ignoreStock:!options.requireStock&&!intent.availableOnly,includeUnavailableRestaurants:!options.requireRestaurantAvailable&&!intent.availableOnly,includeUnavailableProducts:!options.requireProductAvailable&&!intent.availableOnly,limit:Number.MAX_SAFE_INTEGER,diverse:true,onReject:reason=>{rejections[reason]=(rejections[reason]||0)+1;}});
 const hasAreaCatalog=index.allProductIds.size>0;
 const preference=normalizePreferenceSpelling(text,index.tokens);
 const preferenceCorrection=preference.corrections.length?{suggestedIdentity:[...new Set(preference.corrections.map(c=>c.normalized))].join(' / '),confidence:Math.min(...preference.corrections.map(c=>nameSimilarity(c.original.toLowerCase(),c.normalized))),method:'controlled-preference-spelling',requiresConfirmation:true,productIds:matches.exact.map(m=>m.product.id).slice(0,20)}:undefined;
 // Corrections belong to interpreted food identities. Discourse, rejected
 // choices and kitchen/category references cannot become spelling proposals.
 const spelling=catalogCorrection(text,index,parsed.interpretation.entities)||preferenceCorrection;
 const context=options.catalogContext||{completeness:'unknown' as const,scope:'area' as const,fresh:true};
 const reasons:SearchReason[]=[];const addReason=(r:SearchReason)=>{if(!reasons.includes(r))reasons.push(r);};
 if(options.speechAttempt&&(partial||spelling))addReason('ASR_UNCERTAIN');
 const unresolvedSafety=!matches.exact.length&&!!intent.clarification&&/\ballerg\w*\b|एलर्जी/u.test(canonicalDishName(text));
 if(unresolvedSafety){addReason('MISSING_METADATA');addReason('RESTRICTION_UNVERIFIED');}
 else if(intent.clarification)addReason(parsed.interpretation.unresolvedRole==='request-framing'&&parsed.interpretation.entities.some(e=>e.entity.kind==='dish')?'POSSIBLE_ENGINE_MISS':'AMBIGUOUS');
 if(matches.exact.some(m=>recovery.ids.has(m.product.id)&&!primary.ids.has(m.product.id)))addReason('POSSIBLE_ENGINE_MISS');
 if(!matches.exact.length&&rejections.unverified&&intent.requirements.length){addReason('MISSING_METADATA');if(intent.requirements.some(r=>['dietary','ingredient','exclusion','texture','portion'].includes(r.kind)))addReason('RESTRICTION_UNVERIFIED');}
 if(matches.exact.length&&!matches.exact.some(r=>r.orderable)||!matches.exact.length&&(rejections.availability||rejections['stock-or-variant-scope']))addReason('UNAVAILABLE');
 // Existence outside the eligible input is diagnostic only; never display it.
 const excluded=matches.exact.length?[]:products.filter(p=>!index.allProductIds.has(p.id));
 const outsideEvidence=excluded.filter(p=>(' '+canonicalDishName(text)+' ').includes(' '+canonicalDishName(p.name)+' ')||intent.groups.length>0&&intent.groups.every(g=>canonicalDishName(p.name).split(' ').some(t=>t===canonicalDishName(g[0])))).slice(0,20);
 if(outsideEvidence.some(p=>(!scope.restaurantIds.length||scope.restaurantIds.includes(p.chefId))&&(!scope.categoryIds.length||scope.categoryIds.includes(p.categoryId)))&&!candidateIds.size&&!matches.exact.length)addReason('LOCATION_EXCLUDED');
 if(!matches.exact.length&&!unresolvedSafety&&!intent.requirements.length&&!intent.diet&&!intent.price&&intent.budget===undefined&&!intent.offerOnly&&intent.groups.length>0&&!parsed.interpretation.entities.length&&!catalogSpans(text,index).length&&!intent.clarification&&!candidateIds.size&&!outsideEvidence.length&&context.completeness==='complete'&&context.scope==='global'&&context.fresh)addReason('POSSIBLE_CATALOG_GAP');
 if(!matches.exact.length&&!reasons.length)addReason('NO_MATCH');
 const diagnostics:SearchDiagnostics={vocabularyVersion:options.vocabulary?.version||'builtin',primaryReason:reasons.includes('LOCATION_EXCLUDED')?'LOCATION_EXCLUDED':reasons.includes('RESTRICTION_UNVERIFIED')?'RESTRICTION_UNVERIFIED':reasons.includes('POSSIBLE_CATALOG_GAP')?'POSSIBLE_CATALOG_GAP':reasons.includes('UNAVAILABLE')?'UNAVAILABLE':reasons[0]||'NONE',contributingReasons:reasons,stages:{catalogCount:products.length,eligibleCount:index.allProductIds.size,indexCandidateCount:primary.ids.size,recoveryCandidateCount:recovery.ids.size,retainedCount:matches.exact.length,scopedCandidateCount:candidates.length,missingFactCount:rejections.unverified||0,nonCompliantCount:(rejections['constraint-not-met']||0)+(rejections.diet||0)+(rejections.budget||0)},catalog:{...context,revision:context.revision||index.revision},recognition:{uncertain:!!options.speechAttempt&&(!!partial||!!spelling),...(options.speechAttempt?{final:options.speechAttempt.final,ended:options.speechAttempt.ended}:{})},catalogReferences:{productIds:[...new Set([...parsed.interpretation.entities.filter(e=>e.entity.kind==='dish').flatMap(e=>e.entity.ids),...(spelling?.productIds||[])])].slice(0,20),categoryIds:scope.categoryIds.slice(0,20),restaurantIds:scope.restaurantIds.slice(0,50)},...(spelling?{correction:spelling}:{}),...(recovery.truncated?{recoveryTruncated:true}:{})};
 const speechCorrection=options.speechAttempt&&!matches.exact.length
  ?nativeHypothesisSuggestion(text,parsed,index,options.speechAttempt)||speechDishSuggestion(text,parsed,index)
  :undefined;
 const correction=speechCorrection||(partial&&!endedInterpretable?text:undefined);
 const grouped=new Map<string,{chef:Chef;matches:CravingMatch[]}>();
 for(const row of matches.exact){const entry=grouped.get(row.chef.id)||{chef:row.chef,matches:[]};entry.matches.push(row);grouped.set(row.chef.id,entry);}
 if(typeof __DEV__!=='undefined'&&__DEV__&&options.development){const structured=structuredIntent(intent);options.diagnostic?.({version:CRAVING_SEARCH_VERSION,rawTranscript:text,recognizerLocale:options.recognizerLocale,normalizedQuery:parsed.normalizedInput,romanRepresentation:parsed.representation.romanSearchText,entities:parsed.interpretation.entities,confidence:parsed.interpretation.confidence,constraints:parsed.interpretation.constraints,reason:intent.clarification||matches.status,transcriptReceived:!!text,dishIntent:structured.dishQuery,normalizedTokens:structured.dishTokens,parserStrategy:parsed.searchIntent,model:'skipped',candidateCount:products.length,matchScores:matches.exact.map(m=>m.score),rejections,finalCount:matches.exact.length});}
 const feedback:SearchFeedback|undefined=!hasAreaCatalog?{kind:'catalog-empty',text:'Is delivery area ka menu abhi nahi mila. Location check karein ya thodi der mein dobara try karein.'}:spelling&&matches.exact.length&&!intent.clarification?{kind:'suggestion',suggestion:spelling.suggestedIdentity,text:'Kya aap '+spelling.suggestedIdentity+' keh rahe hain? Neeche catalog ke related options hain; naam confirm karein.'}:endedInterpretable&&matches.exact.length?{kind:'speech-uncertain',text:'Maine “'+text+'” suna. Neeche matching food options dekh kar naam confirm kar lijiye.'}:correction?{kind:'suggestion',suggestion:correction,text:'Kya aap “'+correction+'” keh rahe hain?'}:searchFeedback(matches,parsed.interpretation.entities.some(e=>e.entity.kind==='dish')||!!intent.groups.length&&!intent.clarification&&intent.groups.every(g=>index.tokens.has(canonicalDishName(g[0]))),index,{verifiedMismatch:!!(rejections['constraint-not-met']||rejections.budget||rejections.diet)&&!rejections.unverified,identityMissing:!candidates.length&&!intent.clarification});
 if(feedback?.suggestion){
  const signature=(p:ReturnType<typeof parseDiscovery>)=>JSON.stringify({diet:p.intent.diet,budget:p.intent.budget,price:p.intent.price,quantity:p.intent.quantity,priceBasis:p.intent.priceBasis,variantScope:p.intent.variantScope,availableOnly:!!p.intent.availableOnly,offerOnly:!!p.intent.offerOnly,softPreferences:p.intent.softPreferences||[],discoveryCuisine:p.intent.discoveryCuisine,discoveryTaste:p.intent.discoveryTaste,requirements:p.intent.requirements,excluded:p.intent.excludedDishes,scope:p.interpretation.scope});
  const safe=(proposal:string)=>{const next=parseDiscovery(proposal,index);return signature(next)===signature(parsed)?proposal:undefined;};
  if(preferenceCorrection&&spelling===preferenceCorrection)feedback.retryQuery=safe(preference.text);
  else if(correction)feedback.retryQuery=safe(correction);
  else {
   const raw=normalizeSearchInput(text).tokens,canonical=canonicalDishName(text).split(' '),target=canonicalDishName(feedback.suggestion);
   const span=catalogSpans(text,index).find(s=>s.entity.kind==='dish'&&s.entity.name===target&&s.match!=='exact');
   if(span&&raw.length===canonical.length&&raw[span.start]&&raw[span.end-1])feedback.retryQuery=safe(text.slice(0,raw[span.start].start)+feedback.suggestion+text.slice(raw[span.end-1].end));
   else if(!intent.requirements.length&&!intent.diet&&intent.budget===undefined&&!intent.price&&!intent.quantity&&!intent.availableOnly&&!intent.offerOnly&&!intent.softPreferences?.length&&!intent.excludedDishes?.length&&!scope.restaurantIds.length&&!scope.categoryIds.length)feedback.retryQuery=safe(feedback.suggestion);
  }
 }
 return {...matches,observation:{diagnostics,interpretation:parsed.interpretation,romanQuery:parsed.representation.romanSearchText,candidateCount:products.length,rejections},feedback,searchIntent:parsed.searchIntent,restaurants:[...grouped.values()],totalProducts:matches.exact.length,totalRestaurants:grouped.size};
}





/** A native alternative is offered for confirmation, never silently substituted. */
function nativeHypothesisSuggestion(original:string,parsed:ReturnType<typeof parseDiscovery>,index:CatalogIndex,attempt:SpeechAttempt){
 if(parsed.interpretation.entities.length||parsed.intent.requirements.length||parsed.intent.excludedDishes?.length)return;
 const top=canonicalDishName(original).split(' '),unsafe=/\b(?:without|no|not|bina|nahi|nahin|with|only|allerg\w*|organic|vegan|sugar|salt|oil|under|above|below|over|less|more)\b|बिना|नहीं|एलर्जी|केवल|\d/u;
 const signature=(p:ReturnType<typeof parseDiscovery>)=>JSON.stringify({diet:p.intent.diet,budget:p.intent.budget,price:p.intent.price,quantity:p.intent.quantity,priceBasis:p.intent.priceBasis,variantScope:p.intent.variantScope,availableOnly:!!p.intent.availableOnly,offerOnly:!!p.intent.offerOnly,softPreferences:p.intent.softPreferences||[],requirements:p.intent.requirements,excluded:p.intent.excludedDishes,scope:p.interpretation.scope});
 const accepted=new Map<string,string>();
 for(const hypothesis of attempt.alternatives.slice(1,4)){
  const words=canonicalDishName(hypothesis.transcript).split(' ');if(words.length!==top.length)continue;
  const changed=top.map((t,i)=>t===words[i]?null:[t,words[i]]).filter((x):x is string[]=>!!x);if(changed.length!==1||changed.some(pair=>pair.some(t=>unsafe.test(t))))continue;
  const alternate=parseDiscovery(hypothesis.transcript,index);if(alternate.intent.clarification||!alternate.interpretation.entities.length||signature(alternate)!==signature(parsed))continue;
  const entityKey=alternate.interpretation.entities.map(e=>e.entity.kind+':'+e.entity.name).sort().join('|');accepted.set(entityKey,hypothesis.transcript);
 }
 return accepted.size===1?[...accepted.values()][0]:undefined;
}

/** A known speech error can suggest a real menu item without changing the search. */
function speechDishSuggestion(original:string,parsed:ReturnType<typeof parseDiscovery>,index:CatalogIndex){
 const {intent}=parsed;
 if(!intent.clarification||intent.requirements.length||intent.excludedDishes?.length||index.tokens.has('जावा'))return;
 const heard=/(?<![\p{L}\p{M}])जावा\s+(?:की\s+)?(?:रोटी|roti)(?![\p{L}\p{M}])/u;
 if(!heard.test(original))return;
 const proposal=original.replace(heard,'ज्वार रोटी');
 const next=parseDiscovery(proposal,index);
 if(!next.intent.clarification&&catalogSpans(proposal,index).some(e=>e.match==='exact'&&e.entity.kind==='dish'&&e.entity.name==='jowar roti'))return proposal;
}
