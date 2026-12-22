import {requestInflection} from './searchNormalization';
import {narrativeClause,independentContextFrame,requestPredicateFrame,referencePresentationClause} from './languageRoles';
import {canonicalDishName} from './dishNameSearch';
import {catalogSpans,type CatalogIndex} from './catalogIndex';
export type ConversationRole={text:string;role:'discourse'|'question'|'narrative'|'negation'|'unresolved';reason:string};
/** Resolve clause operators before lexical cleanup. Unknown content is retained. */
export function conversationRoles(source:string,index?:CatalogIndex){
 const roles:ConversationRole[]=[],excludedDishes:string[]=[];let diet:'veg'|'nonveg'|undefined,clarification:string|undefined;
 const clauses=source.replace(/\s+and\s+(?=(?:I |i |could |would |can |want |need ))/g,';').split(/[,;:.!?।]+/u).map(raw=>canonicalDishName(raw)).filter(Boolean);
 const food=(value:string)=>!!index&&catalogSpans(value,index).some(s=>s.entity.kind==='dish'&&s.start===0&&s.end===value.split(' ').length);
 const safety= /\b(no|not|without|with|bina|nahi|nahin|free|only|allerg\w*|under|over|spicy|diet|vegan|avoid|remove|exclude|less|more)\b|बिना|नहीं|एलर्जी|\d/u;
 // A reply-opening “no” can reject the previous conversational suggestion,
 // while the following first-person clause makes an affirmative food request.
 // Only that opening token is removable; negative predicates or unanchored text
 // retain their original scope for the existing constraint/clarification stages.
 const affirmativeFoodRequest=(value:string)=>{
  if(!index||!catalogSpans(value,index).some(s=>s.entity.kind==='dish'||s.entity.kind==='category'))return false;
  if(!/^(?:i|we|main|mai|mujhe|muje|hume|hame|hum|मैं|मुझे|हमें|हम)(?:\s|$)/u.test(value))return false;
  if(/\b(?:no|not|nahi|nahin|nai|never|dont|don t|do not|can t|cannot|cancel|refund|reject)\b|नहीं|नही|मत/u.test(value))return false;
  return /\b(?:want|need|would like|would love)\b|\b(?:order|khana|khaana|lena|mangwana|mangwaana)\s+(?:karna\s+)?(?:chahta|chahti|chahte|chahata|chahati|chahate)\b|\bchahiye\b|(?:ऑर्डर|खाना|लेना|मंगवाना)\s+(?:करना\s+)?(?:चाहता|चाहती|चाहते)|चाहिए|चाहिये/u.test(value);
 };
 const hasFoodRequest=!!index&&clauses.some(c=>catalogSpans(c,index).some(s=>s.entity.kind==='dish'||s.entity.kind==='category'));
 const currentAvailabilityRequest=clauses.some(c=>/\b(?:now|currently|abhi)\b|अभी/u.test(c)&&/\bavailable\b|उपलब्ध/u.test(c));
 const result=clauses.map((clause,clauseIndex)=>{
  if(hasFoodRequest&&index&&!catalogSpans(clause,index).length&&referencePresentationClause(clause)){roles.push({text:clause,role:'discourse',reason:'presentation of previously anchored catalog references'});return '';}

  // Selection exclusions bind an entire exact catalog identity and an explicit
  // menu/list object. They never convert an ingredient removal into browsing.
  const selection=clause.replace(/^(?:but|lekin|लेकिन)\s+/u,'');
  const excluded=selection.match(/^(?:leave|keep)\s+(.+?)\s+out\s+of\s+(?:(?:the|my|our)\s+)?(?:choices|options|list|menu)$/u)
   ||selection.match(/^cross\s+(.+?)\s+off\s+(?:(?:the|my|our)\s+)?list$/u)
   ||selection.match(/^(.+?)\s+(?:ko|को)\s+(?:choices|options|list|menu|सूची|मेन्यू)\s+(?:mein|me|में)\s+(?:mat|मत)\s+(?:rakhna|rakho|रखिए|रखना|रखो)$/u)
   ||selection.match(/^(?:meri|मेरी)\s+(?:list|सूची)\s+(?:se|से)\s+(.+?)\s+(?:hata\s+(?:do|dena)|हटा\s+(?:दो|दीजिए))$/u);
  if(excluded&&index){const target=excluded[1],span=catalogSpans(target,index).find(s=>s.entity.kind==='dish'&&(s.match==='exact'||s.match==='inflection')&&s.start===0&&s.end===target.split(' ').length);
   if(span){excludedDishes.push(span.entity.name);roles.push({text:clause,role:'negation',reason:'whole catalog identity excluded from selection list'});return '';}}
  const except=clause.match(/^(.+?)\s+(?:except|excluding)\s+(.+)$/u)||clause.match(/^(.+?)\s+(?:को\s+छोड़कर|ko\s+chhodkar)\s+(.+)$/u);
  if(except&&index){const hindi=/छोड़कर|chhodkar/u.test(clause),target=except[hindi?1:2],browse=except[hindi?2:1],span=catalogSpans(target,index).find(s=>s.entity.kind==='dish'&&(s.match==='exact'||s.match==='inflection')&&s.start===0&&s.end===target.split(' ').length);
   if(span&&/\b(?:menu|food|options|choices|browse|all)\b|मेन्यू|खाना|विकल्प/u.test(browse)&&!safety.test(browse)){excludedDishes.push(span.entity.name);roles.push({text:target,role:'negation',reason:'catalog identity excluded from explicit menu browsing'});return browse;}}
  // Inventory stock is distinguished from soup stock only by explicit present
  // orderability plus an open-kitchen conjunction. Otherwise 'with stock'
  // remains an ingredient request and must have verified evidence.
  if(currentAvailabilityRequest)clause=clause.replace(/\bwith\s+stock\s+and\s+(?:an?\s+)?open\s+kitchen\b|(?:स्टॉक\s+हो\s+और\s+रसोई\s+खुली\s+हो)/gu,m=>{roles.push({text:m,role:'discourse',reason:'current inventory and fulfillment request'});return '';});

  // A selection predicate rejects an atomic catalog identity. Ingredient,
  // preparation and nested negation operators remain in the original clause.
  const selectedRejection=clause.match(/^(.+?)\s+(?:ko\s+)?(?:chhod\s+(?:do|dena)|chhodo)$/u)||clause.match(/^(.+?)\s+(?:को\s+)?(?:छोड़\s+(?:दो|दीजिए)|छोड़ो)$/u)||clause.match(/^(?:please\s+)?(?:skip|do not show|don t show|do not order|don t order)\s+(.+)$/u)||clause.match(/^(.+?)\s+(?:mat\s+(?:dikhao|dikhana|mangao)|मत\s+(?:दिखाओ|दिखाना|मंगवाओ))$/u);
  if(index&&selectedRejection){const target=selectedRejection[1].trim(),words=target.split(' '),entity=catalogSpans(target,index).find(a=>a.entity.kind==='dish'&&a.start===0&&a.end===words.length&&(a.match==='exact'||a.match==='inflection'));
   if(entity){excludedDishes.push(entity.entity.name);roles.push({text:clause,role:'negation',reason:'explicit catalog selection rejection'});return '';}
  }
  const frame=hasFoodRequest?independentContextFrame(clause,index):undefined;
  if(frame){roles.push({text:clause,role:frame.kind==='narrative'?'narrative':'discourse',reason:frame.reason});return '';}
  // An additive connector composes two independently grounded catalog identities.
  // 'with' before an ingredient or an unknown dish stays a recipe requirement.
  if(index){const words=clause.split(' '),anchors=catalogSpans(clause,index).filter(s=>(s.entity.kind==='dish'||s.entity.kind==='category')&&(s.match==='exact'||s.match==='inflection')).sort((a,b)=>a.start-b.start||b.end-a.end);
   for(let i=anchors.length-1;i>0;i--){const right=anchors[i],left=anchors.slice(0,i).filter(s=>s.end<=right.start).at(-1);if(!left)continue;const link=words.slice(left.end,right.start).join(' ');
    if(/^(?:along with|together with|ke saath|के साथ)$/u.test(link)){words.splice(left.end,right.start-left.end,'and');roles.push({text:link,role:'discourse',reason:'additive connector between catalog identities'});}}
   clause=words.join(' ');
  }
  const requestFrame=requestPredicateFrame(clause,index);clause=requestFrame.text;roles.push(...requestFrame.removed.map(r=>({text:r.text,role:'discourse' as const,reason:r.reason})));
  if(hasFoodRequest&&narrativeClause(clause,index)){roles.push({text:clause,role:'narrative',reason:'composed completed personal event'});return '';}
  const response=clause.match(/^(?:no|nahi|nahin|नहीं|नही)\s+/u);
  const protectedOpening=!!index&&catalogSpans(clause,index).some(s=>s.match==='exact'&&s.start===0&&(s.entity.kind==='dish'||s.entity.kind==='category'||s.entity.kind==='restaurant'));
  if(!protectedOpening&&response&&affirmativeFoodRequest(clause.slice(response[0].length))){
   roles.push({text:response[0].trim(),role:'discourse',reason:'response negation before an anchored affirmative first-person food request'});
   clause=clause.slice(response[0].length);
  }else if(!protectedOpening&&/^(?:no|nahi|nahin|नहीं|नही)$/u.test(clause)&&affirmativeFoodRequest(clauses[clauseIndex+1]||'')){
   roles.push({text:clause,role:'discourse',reason:'separate response negation before an anchored affirmative first-person food request'});return '';
  }

  if(affirmativeFoodRequest(clause)){
   const words=clause.split(' '),anchors=catalogSpans(clause,index!);
   const protectedRanges=anchors.map(a=>({start:words.slice(0,a.start).join(' ').length+(a.start?1:0),end:words.slice(0,a.end).join(' ').length}));
   // Consume only the affirmative request predicate, not adjacent food words.
   // Exact catalog phrases containing these words remain intact.
   clause=clause.replace(/\b(?:order|khana|khaana|lena|mangwana|mangwaana)\s+(?:karna\s+)?(?:chahta|chahti|chahte|chahata|chahati|chahate)\b|(?:ऑर्डर|खाना|लेना|मंगवाना)\s+(?:करना\s+)?(?:चाहता|चाहती|चाहते)/gu,(value,offset)=>{
    if(protectedRanges.some(r=>offset<r.end&&offset+value.length>r.start))return value;
    roles.push({text:value,role:'discourse',reason:'affirmative first-person food-request predicate'});return ' '.repeat(value.length);
   }).replace(/\s+/g,' ').trim();
  }
  // Catalog retrieval uses 'with' relationally (restaurants with a named dish).
  // Never strip it after an anchored dish or before a lone ingredient token.
  if(index){const anchors=catalogSpans(clause,index);const words=clause.split(' ');
   const relational=anchors.filter(a=>a.entity.kind==='dish'&&words[a.start-1]==='with'&&/\b(?:restaurants?|kitchens?|hotels?|meal|dinner|lunch)\b/.test(words.slice(0,a.start-1).join(' '))&&!anchors.some(b=>b.entity.kind==='dish'&&b.end<a.start));
   for(const a of relational){words[a.start-1]='';roles.push({text:'with',role:'discourse',reason:'catalog relationship, not ingredient certification'});}clause=words.filter(Boolean).join(' ');
  }
  // Unspecified dish language is browsing only with an explicit discovery verb;
  // it is not a food exclusion. Otherwise leave it to referential clarification.
  clause=clause.replace(/\bwithout (?:a |any )?dish in mind\b/g,'');
  if(/^(?:no idea|not sure)\s+(?:which|what)\s+(?:place|restaurant|dish)$/.test(clause)){roles.push({text:clause,role:'narrative',reason:'uncertainty about selection before another request'});return '';}
  clause=clause.replace(/\b(?:hai|hain|ho)\s+(?:tum log\s+)?(?:ya|or)\s+(?:nai|nahi|nahin)\b/g,'hai');
  // Temporal adjuncts have bounded non-food objects and modifiers.
  clause=clause.replace(/\b(?:after|before|since)\s+(?:(?:the|my|our|this|a)\s+)?(?:(?:long|tiring|short|morning|evening)\s+)?(?:commute|walk|meeting|journey|work|office)\b/g,m=>{roles.push({text:m,role:'narrative',reason:'bounded temporal adjunct'});return '';});

  // Negated selection is context only before an explicit browse request, not a
  // rejected ingredient. Keep unknown words outside the bounded predicate.
  const browsing=clauses.some(c=>/\b(browse|overview|available|options|menu)\b|देख|दिख/.test(c));
  const undecided=/^(?:(?:dinner|lunch|meal|food)\s+)?decide\s+(?:nahi|nahin)\s+kiya$/.test(clause)||/^(?:कोई\s+)?तय\s+(?:डिश|खाना)\s+नहीं$/.test(clause);
  if(browsing&&undecided){roles.push({text:clause,role:'narrative',reason:'selection undecided before explicit browse'});return '';}
  // Discourse at a clause boundary is removable only before an evidenced request.
  const opening=!protectedOpening&&clause.match(/^(?:bhai|bhaiya|yaar|buddy|dost|sir|madam|भाई|भैया|यार|जी|acha|achha|accha|arey|arre|aree|waise|well|okay|ok|alright|haan|अच्छा|अरे|वैसे)\s+/u);
  if(opening){const rest=clause.slice(opening[0].length);if((index&&catalogSpans(rest,index).length)||/\b(veg|nonveg|non|show|browse|options|menu)\b|दिखाओ/.test(rest)){roles.push({text:opening[0].trim(),role:'discourse',reason:'clause-opening response before a food request'});clause=rest;}}
  // Productive polite/future request inflections are grammatical predicates,
  // not mandatory dish modifiers. Preserve exact catalog spans and require an
  // independently anchored food/category request before consuming them.
  if(index&&catalogSpans(clause,index).some(s=>s.entity.kind==='dish'||s.entity.kind==='category')){
   const words=clause.split(' '),anchors=catalogSpans(clause,index),protectedAt=(i:number)=>anchors.some(s=>s.match==='exact'&&s.start<=i&&s.end>i);
   const requestPositions=words.map((w,i)=>!protectedAt(i)&&requestInflection(w)?i:-1).filter(i=>i>=0);
   if(requestPositions.length){
    for(const i of requestPositions){roles.push({text:words[i],role:'discourse',reason:'productive Hindi request predicate'});words[i]='';}
    for(let i=0;i<words.length-1;i++)if(/^(?:एक|ek|aik)$/u.test(words[i])&&/^(?:बार|baar|bar)$/u.test(words[i+1])&&!protectedAt(i)&&!protectedAt(i+1)){roles.push({text:words[i]+' '+words[i+1],role:'discourse',reason:'request-frequency adjunct'});words[i]=words[i+1]='';}
    clause=words.filter(Boolean).join(' ');
   }
  }
  // Correct a question auxiliary only inside a question frame, never as a name alias.
  clause=clause.replace(/\b(kya\s+)hia\b|\bhia(\s+kya)\b/g,(_,a,b)=>{roles.push({text:'hia',role:'question',reason:'question auxiliary transposition'});return a?a+'hai':'hai'+b;});
  clause=clause.replace(/(?:\bhai|\bhain|है|हैं)\s+(?:ya|या)\s+(?:nahi|nahin|नहीं)/gu,m=>{roles.push({text:m,role:'question',reason:'availability question, not a food rejection'});return 'hai';});
  if(/\bnot\s+(?:without|with|under|below|over|above|less|more)\b/.test(clause))clarification='Please clarify the scope of the negated requirement.';
  const negativeDiet=clause.match(/\b(non veg|nonveg|non vegetarian|veg|vegetarian)\s+(?:nahi|nahin|नहीं)(?:\s+(?:chahiye|चाहिए))?/u);
  if(negativeDiet){const next=negativeDiet[1].startsWith('non')?'veg':'nonveg';if(diet&&diet!==next)clarification='Your dietary requirements conflict.';diet=next;roles.push({text:negativeDiet[0],role:'negation',reason:'explicit rejection of dietary class'});clause=clause.replace(negativeDiet[0],' ');}
  const reject=clause.match(/^(.*?)\s+(?:nahi|nahin|नहीं)(?:\s+(?:chahiye|चाहिए|चाहिये))?$/u)||clause.match(/^(?:(?:i|we)\s+)?(?:don t|do not|dont)\s+(?:show|want|include)\s+(.+)$/);
  if(reject&&!/containing|\b(?:onion|garlic|milk|peanut)\b|प्याज|लहसुन/.test(clause)){const target=reject[1].replace(/\s+please$/,'').trim();if(food(target)){excludedDishes.push(catalogSpans(target,index!).find(s=>s.entity.kind==='dish'&&s.start===0&&s.end===target.split(' ').length)!.entity.name);roles.push({text:clause,role:'negation',reason:'rejected catalog identity'});return '';}clarification='Which food or requirement are you rejecting?';}

  // A bounded change-of-choice predicate carries no recipe restriction. Keep
  // the following food request and its constraints instead of deleting a clause.
  clause=clause.replace(/^(?:i|we)\s+(?:have\s+)?changed\s+(?:my|our)\s+mind(?:\s+and)?\s*/u,m=>{roles.push({text:m,role:'narrative',reason:'completed change of choice before food request'});return '';});
  // A separate completed travel event or change-of-mind clause does not
  // describe the recipe. Restrictive operators and catalog anchors veto removal.
  const narrative=/^(?:i|we)\s+(?:got|came|returned|arrived|walked|travelled|traveled)\s+(?:(?:off|from|through)\s+(?:(?:the|a|our|my)\s+)?(?:bus|train|station|work|office|airport)|back|home)(?:\s+(?:today|tonight|just now))?$/.test(clause)||/^(?:mann|man|mood|plan|इरादा|मन)\s+(?:badal|बदल)\s+(?:gaya|gayi|गया|गई)$/.test(clause);
  if(narrative&&!safety.test(clause)&&!(index&&catalogSpans(clause,index).length)){roles.push({text:clause,role:'narrative',reason:'completed personal event separate from the food request'});return '';}
  const temporal=/^(?:after|before|since)\s+(?:the |my |our )?(?:commute|work|office|meeting|train ride|journey)(?:\s+(?:today|tonight))?$/.test(clause);
  if(temporal&&!safety.test(clause)&&!(index&&catalogSpans(clause,index).length)){roles.push({text:clause,role:'narrative',reason:'separate temporal clause without food or restriction'});return '';}

  if(index){const anchors=catalogSpans(clause,index).filter(a=>a.entity.kind==='dish'),words=clause.split(' ');
   for(let i=0;i<words.length;i++)if(words[i]==='plus'&&!anchors.some(a=>a.match==='exact'&&a.start<=i&&a.end>i)&&anchors.some(a=>a.end<=i)&&anchors.some(a=>a.start>i)){words[i]='and';roles.push({text:'plus',role:'discourse',reason:'coordinated catalog selection connector'});}
   clause=words.join(' ');
  }
  return clause;
 });
 return {text:result.filter(Boolean).join(' '),roles,diet,excludedDishes,clarification};
}
