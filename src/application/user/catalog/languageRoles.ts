import {canonicalDishName} from './dishNameSearch';
import {catalogSpans,type CatalogIndex} from './catalogIndex';
import type {Requirement} from './cravingRules';
import {tasteVocabulary,textureVocabulary} from './foodVocabulary';
import {requestInflection} from './searchNormalization';
// Compile-time rollback for optional language recovery. Strict checks stay active.
const languageRecovery=process.env.EXPO_PUBLIC_CRAVING_LANGUAGE_RECOVERY!=='0';
const referenceObjects=new Set('entry entries listing listings choices options list conditions requirements constraints एंट्री सूची विकल्प शर्तों conditions'.split(' '));
const referenceLinks=new Set('please the that those these this both all of them show open find bring up satisfying meeting only same hi dono teeno waali wali ko ki ke de do dena dikhao nikaalo khol do दोनों तीनों वाली को की के दीजिए दो'.split(' '));
/** Deictic presentation clauses refer to catalog entities in another clause.
 * Every token must have a grammatical role; recipe adjectives cannot pass. */
export function referencePresentationClause(text:string){
 const explicitListPresentation=/^(?:please\s+)?(?:show|keep|include|list)\s+(?:all|both)(?:\s+(?:two|three|four))?(?:\s+(?:of\s+them|(?:named\s+)?(?:dishes|choices|options|items)))?\s+(?:in|on)\s+(?:the\s+)?(?:results?|list)$/u;
 const canonical=canonicalDishName(text);
 if(explicitListPresentation.test(canonical))return true;
 if(languageRecovery&&/^(?:(?:please\s+)?(?:find|search|look up|pull up)\s+(?:for\s+|by\s+)?(?:that|this|the same)\s+(?:(?:current|exact|catalog|menu)\s+)*(?:name|title)|(?:isi|ussi|usi|wahi)\s+(?:naam|title)\s+se\s+(?:search|khoj)\s+(?:karo|kijiye)|(?:इसी|उसी)\s+नाम\s+से\s+(?:खोज|सर्च)\s+(?:करो|करिए|कीजिए))$/u.test(canonical))return true;
const tokens=canonicalDishName(text).split(' ');return tokens.some(t=>referenceObjects.has(t))&&tokens.some(t=>/^(?:show|open|find|bring|dikhao|nikaalo|khol)$/u.test(t)||requestInflection(t))&&tokens.every(t=>referenceObjects.has(t)||referenceLinks.has(t)||requestInflection(t));}

// Compiled once: grammar and controlled language are independent of catalog data.
const optionalLexemes=[...Object.entries(tasteVocabulary).flatMap(([value,aliases])=>aliases.map(term=>({term,requirement:{kind:'taste' as const,value}}))),...Object.entries(textureVocabulary).flatMap(([value,aliases])=>aliases.map(term=>({term,requirement:{kind:'texture' as const,value}})))].sort((a,b)=>b.term.length-a.term.length).map(entry=>{
 const escaped=entry.term.replace(/[.*+?^$\{\}()|[\]\\]/g,value=>'\\'+value);
 const optionalOnly='(?:but\\s+(?:that|it)\\s+is\\s+only\\s+(?:a\\s+)?preference|lekin\\s+(?:woh|wo|yeh|ye)\\s+sirf\\s+preference\\s+hai|लेकिन\\s+(?:यह|वह)\\s+(?:केवल|सिर्फ)\\s+पसंद\\s+है)';
 const tasteHead='(?:taste|flavour|flavor|स्वाद)';
 const optionalPredicate='(?:would\\s+be\\s+nice|(?:ho\\s+)?toh?\\s+(?:achha|accha|acha)\\s+(?:hai|hoga)|(?:हो\\s+)?तो\\s+अच्छा\\s+(?:है|होगा))';
 const explicitOptional=new RegExp('(?:^|[ .,;])((?:a\\s+)?(?:'+tasteHead+'\\s+)?'+escaped+'(?:\\s+'+tasteHead+')?\\s+'+optionalPredicate+'\\s*(?:[,;]\\s*)?'+optionalOnly+')(?=$|[ .,;])','giu');
 return {...entry,patterns:[...(languageRecovery?[explicitOptional]:[]),new RegExp('(?:^|[ ,;])((?:(?:taste|flavour|flavor|स्वाद)\\s+)?'+escaped+'\\s+(?:(?:ho|हो)\\s+)?(?:toh?|तो)\\s+(?:achha|accha|acha|अच्छा)\\s+(?:hai|hoga|है|होगा))(?=$|[ ,;])','giu'),new RegExp('(?:^|[ ,;])((?:preferably|ideally|if possible)\\s+'+escaped+')(?=$|[ ,;])','giu'),new RegExp('(?:^|[ ,;])('+escaped+'\\s+(?:would|could)\\s+be\\s+(?:nice|good|great|welcome)\\s+(?:if\\s+possible|preferably))(?=$|[ ,;])','giu')]};
});
const contextHeads=new Set('phone charger laptop computer notebook bag watch clock tram bus train taxi journey trip commute weather rain window office meeting traffic battery network गाड़ी घड़ी फोन लैपटॉप कंप्यूटर बैग नोटबुक मौसम बारिश ऑफिस दफ्तर'.split(' '));
const contextDeterminers=new Set('i we main mai maine hum humne मैं मैंने हम हमने my our the this that a an old new small large late early mera meri mere मेरी मेरा मेरे'.split(' '));
const safety=/\b(?:no|not|never|without|with|bina|nahi|nahin|only|sirf|allerg\w*|sugar|salt|oil|diet|vegan|healthy|light|organic|under|above|over|less|more)\b|नहीं|बिना|मत|सिर्फ|कम|ज्यादा|एलर्जी|\d/u;
const eventWords=new Set('phone charge charger plugged plug bag put placed down checked menu set kept lagaya lagayi lagaa रखा रखी लगाया लगाई फोन चार्ज बैग चेक arrived returned came got walked travelled traveled aaya aayi aaye lauta lauti laut ghar home office work meeting commute train bus station airport journey travel trip rain बारिश घर दफ्तर ऑफिस आया आयी आए लौटा लौटी लौट आ गया गई गये गए अभी आज हूँ हूं है हैं मैं हम'.split(' '));
const eventGrammar=new Set('and on put my the pe par पर पे अपना अपनी मैंने अपना i we have had am was just now back from the a an my our after before since to off at today tonight and se abhi aaj main mai hum hun hoon ho gaya gayi gaye se ke baad bahut der ka ki में से के बाद बहुत देर'.split(' '));
/** Closed event grammar is composed from roles, never a customer sentence list.
 * Every token must be explained, with a completed event and separate food anchor. */
export function narrativeClause(clause:string,index?:CatalogIndex){
 if(!index||safety.test(clause)||catalogSpans(clause,index).length)return false;
 const tokens=canonicalDishName(clause).split(' ');
 const event=tokens.some(t=>/^(?:put|placed|checked|plugged|kept|lagaya|lagayi|रखा|रखी|लगाया|arrived|returned|came|got|walked|travelled|traveled|aaya|aayi|lauta|lauti|आया|आयी|लौटा|लौटी|आ)$/.test(t));
 const personal=tokens.some(t=>/^(?:phone|bag|menu|फोन|बैग|i|we|my|our|main|mai|hum|मैं|हम|मैंने|हूँ|हूं|hoon|hun)$/.test(t));
 return event&&personal&&tokens.every(t=>eventWords.has(t)||eventGrammar.has(t));
}
/** Optional culinary preference scope. Safety/ingredient requirements never
 * become soft because of a casual phrase. Catalog identities are protected. */
export function preferenceScope(source:string,index?:CatalogIndex){
 const softPreferences:Requirement[]=[];let text=source.normalize('NFKC').replace(/\?/g,' ').replace(/[!।]/g,';');
 for(const {requirement,patterns}of optionalLexemes){
  for(const pattern of patterns)text=text.replace(pattern,(whole:string,phrase:string,offset:number)=>{
   const before=text.slice(0,offset),start=canonicalDishName(before).split(' ').filter(Boolean).length,end=start+canonicalDishName(whole).split(' ').filter(Boolean).length;
   if(index&&catalogSpans(text,index).some(s=>s.match==='exact'&&s.start<end&&s.end>start))return whole;
   const prefix=text.slice(Math.max(0,offset-40),offset);if(/(?:only|must|sirf|सिर्फ|not|nahi|नहीं)\s*$/u.test(prefix))return whole;
   if(!softPreferences.some(r=>r.kind===requirement.kind&&r.value===requirement.value))softPreferences.push(requirement);
   return ' ';
  });
 }
 return {text,softPreferences};
}

/** Unsupported requested service time must not be mistaken for harmless prose.
 * Exact catalog names containing a time word remain identities. Calendar words
 * in a separate completed past clause do not turn today's search into booking. */
export function requestedServiceTime(text:string,index?:CatalogIndex){
 const words=canonicalDishName(text).split(' '),protectedPositions=new Set((index?catalogSpans(text,index):[]).filter(s=>s.match==='exact'&&s.entity.kind==='dish').flatMap(s=>Array.from({length:s.end-s.start},(_,i)=>s.start+i)));
 const rest=words.filter((_,i)=>!protectedPositions.has(i)).join(' ');
 if(/\b(?:tomorrow|tonorrow|next\s+(?:day|week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|(?:आने वाले|अगले|अगली)\s|(?:^|\s)(?:परसों|कल)(?=\s|$)/u.test(rest))return true;
 return /\b(?:kal|parso|parson)\b/u.test(rest)&&!/\b(?:yesterday|ate|had|khaya|khayi|khaya tha)\b|खाया|खायी|खाई/u.test(rest);
}

export type ClauseFrame={kind:'narrative'|'request-framing';reason:string};
const recipeScope=/\b(?:without|with|no|not|never|bina|nahi|nahin|mat|only|must|sirf|allerg\w*|intoler\w*|diet\w*|vegan|gluten|sugar|salt|oil|organic|healthy|light|spic\w*|mild|crispy|creamy|soft|low|free|less|more|under|above|below|budget|price|cost|pay|avoid|remove|exclude|require\w*|diabet\w*|hypertens\w*|pregnan\w*|celiac|coeliac|medicat\w*|doctor|medical|renal|kidney)\b|बिना|नहीं|नही|मत|सिर्फ|केवल|जरूर|कम|ज्यादा|एलर्जी|तेल|चीनी|नमक|तीखा|नरम|कुरकुरा|\d/u;
const foodHeads=/\b(?:food|dish|meal|dinner|lunch|breakfast|recipe|ingredient|preparation|portion|order|request|preference|khana|khaana|bhojan)\b|खाना|खाने|भोजन|व्यंजन|सामग्री|पकवान|पसंद|पसन्द/u;
/** Finite context frames retain their subjects/objects for evidence, but do not
 * force unknown non-food object words into a recognized food noun phrase. */
export function independentContextFrame(clause:string,index?:CatalogIndex):ClauseFrame|undefined{
 if(!index)return;
 const tokens=canonicalDishName(clause).split(' '),anchors=catalogSpans(clause,index);
 const literal=anchors.some(s=>s.match==='exact'||s.match==='inflection'||canonicalDishName(tokens.slice(s.start,s.end).join(' '))===s.entity.name);
 if(literal)return;
 // A separate clause can explicitly decline metadata details without rejecting
 // a food. Its closed grammatical object cannot name an ingredient/restriction.
 if(/^(?:ignore|disregard|omit)\s+(?:(?:recipe|cooking|preparation)\s+)?(?:details|information)\s+(?:for|during)\s+(?:this|the)\s+(?:lookup|search)$/u.test(clause)
  ||/^(?:इस|इसी)\s+(?:खोज|सर्च)\s+में\s+(?:रेसिपी|तैयारी)\s+का\s+(?:विवरण|जानकारी)\s+नहीं\s+(?:मांग|माँग)\s+रहा\s+(?:हूँ|हूं)$/u.test(clause)
  ||/^(?:is|iss)\s+(?:lookup|search)\s+mein\s+(?:recipe|preparation)\s+details\s+(?:nahi|nahin)\s+maang\s+raha$/u.test(clause))return {kind:'request-framing',reason:'metadata details declined, no food restriction expressed'};
 const metaNegative=/^no\s+(?:rush|hurry)(?:\s+to\s+(?:choose|decide|select))?(?:\s|$)|^no\s+(?:need|reason)\s+to\s+(?:choose|decide|select)(?:\s|$)/u.exec(clause);
 if(metaNegative&&!recipeScope.test(clause.slice(metaNegative[0].length)))return {kind:'request-framing',reason:'selection urgency/necessity predicate, not a food exclusion'};
 const communication=/^(?:i|we)\s+(?:(?:am|are|have|has|had|can|could|may|might|did|was|were)\s+)*(?:typed?|mistyped|type|read|reading|said|say|saying|spoken|speaking|paused)\b/u.exec(clause);
 if(communication&&!recipeScope.test(clause)&&clause.split(' ').every(t=>/^(?:i|we|am|are|have|has|had|can|could|may|might|did|was|were|type|typed|mistyped|read|reading|said|say|saying|spoken|speaking|paused|the|a|an|this|that|it|name|word|words|transcript|voice|speech|again|before|after|if|needed|finally|just)$/u.test(t)))return {kind:'request-framing',reason:'speech/text communication predicate without food requirements'};
 if(recipeScope.test(clause)||foodHeads.test(clause))return;
 const actor=/^(?:i|we|my|our|the|this|that|a|an|main|mai|maine|hum|humne|mera|meri|mere|मैं|हम|मैंने|हमने|मेरी|मेरा|मेरे)(?:\s|$)/u.test(clause);
 const finite=/\b(?:am|is|are|was|were|have|has|had|can|could|hai|hain|tha|thi|hun|hoon|diya|gaya|gayi)\b|(?:^|\s)(?:है|हैं|हूँ|हूं|था|थी|थे|दिया|दी|गया|गई)(?=\s|$)/u.test(clause);

 const subjectTokens=tokens.slice(0,5).filter(t=>!contextDeterminers.has(t));
 const contextSubject=contextHeads.has(subjectTokens[0]||'');
 const request=/\b(?:want|need|prefer|require|request|order|eat|cook|consume|tolerate|desire|chahiye|chahata|chahta|mangwana)\b|चाहिए|चाहिये|मंगवाना|खाऊँ|खाऊं/u.test(clause);
 const completed=/^[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){0,8}\s+(?:kar|कर|rakh|रख)\s+(?:diya|di|दिया|दी)(?:\s+(?:hai|है))?$/u.test(clause);
 const reportedPast=actor&&/\b[\p{L}]+ed\b/u.test(clause);
 if(!request&&(actor&&finite&&(contextSubject||/^(?:i|we|main|mai|मैं|हम)(?:\s|$)/u.test(clause)&&/\b(?:home|back|settled|sat|seated|rested|arrived|returned|finished)\b|घर|लौट/u.test(clause))||completed&&contextSubject||reportedPast&&contextSubject))return {kind:'narrative',reason:'independent finite non-food context clause'};
}

/** Scoped predicate complements around atomic catalog names. Unlike a global
 * stopword bag, rules identify an action, its grammatical object and its span.
 * A safety operator or unknown food adjective is never consumed as framing. */
export function requestPredicateFrame(clause:string,index?:CatalogIndex){
 const removed:{text:string;reason:string}[]=[];if(!index)return {text:clause,removed};let text=clause;
 const strong=()=>{const words=canonicalDishName(text).split(' ');return catalogSpans(text,index).filter(s=>(s.entity.kind==='dish'||s.entity.kind==='category'||s.entity.kind==='restaurant')&&(s.match==='exact'||s.match==='inflection'||words.slice(s.start,s.end).join(' ')===s.entity.name));};
 if(!strong().length)return {text,removed};
 const replace=(pattern:RegExp,reason:string)=>{text=text.replace(pattern,(value,offset)=>{const words=canonicalDishName(text).split(' '),start=canonicalDishName(text.slice(0,offset)).split(' ').filter(Boolean).length,end=start+canonicalDishName(value).split(' ').filter(Boolean).length;
  if(catalogSpans(text,index).some(s=>s.match==='exact'&&s.start<end&&s.end>start))return value;
  removed.push({text:value,reason});return ' ';});text=text.replace(/\s+/g,' ').trim();};
 const atomic=strong(),first=atomic.filter(a=>!atomic.some(b=>b!==a&&b.entity.name.split(' ').length>a.entity.name.split(' ').length)).sort((a,b)=>a.start-b.start)[0],words=text.split(' '),before=words.slice(0,first.start).join(' ');
 const provenance=/^(?:(?:a|an|the|my|our|your)\s+)?[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){0,3}\s+(?:recommended|suggested|mentioned|recommends|suggests|mentions)$/u;
 // Reported speech is a finite source/verb frame; only its source and speech verb are removed.
 const reportedHindi=before.match(/^(?:(?:मेरे|मेरी|हमारे|हमारी|किसी|एक)\s+)?[\p{L}\p{M}]+\s+ने$/u)||before.match(/^(?:(?:mere|meri|hamare|hamari|kisi|ek)\s+)?[\p{L}\p{M}]+\s+ne$/u);
 const after=words.slice(first.end).join(' '),reportVerb=/^(?:का\s+नाम\s+)?(?:बताया|सुझाया|लिखा|कहा|सिफारिश\s+की)(?:\s+(?:था|थी|है|हैं))?$|^(?:ka\s+naam\s+)?(?:bataya|sujhaya|likha|kaha|recommend\s+kiya)(?:\s+(?:tha|thi|hai|hain))?$/u;
 if(reportedHindi&&reportVerb.test(after)&&!recipeScope.test(before)){removed.push({text:before+' … '+after,reason:'reported food-name source and speech predicate'});text=words.slice(first.start,first.end).join(' ');}
 const serving=/^(?:(?:can|could|would|please)\s+)*(?:(?:the|a)\s+)?kitchen\s+(?:please\s+)?(?:send|bring|show|serve)\s+(?:(?:me|us)\s+)?(?:a\s+(?:portion|serving)\s+of)?$/u;
 if(before&&!recipeScope.test(before)&&(provenance.test(before)||serving.test(before))){removed.push({text:before,reason:provenance.test(before)?'reported recommendation source':'serving-request subject and generic unit'});text=words.slice(first.start).join(' ');}

 // A question about types of an identified food browses that food family.
 replace(/^(?:(?:which|what)\s+(?:types?|kinds?|varieties)\s+of\s+|have\s+you\s+got\s+|(?:kaun(?:\s+kaun)?\s+s[aei]|kis(?:\s+kis)?)\s+(?:type|tarah)\s+k[aei]\s+|(?:कौन(?:\s+कौन)?\s+स[ेीा]|किस(?:\s+किस)?)\s+(?:टाइप|प्रकार|तरह)\s+क[ीेा]\s+)/u,'question about menu offerings');

 replace(/\b(?:(?:menu|catalog|list)\s+)?(?:entry|dish|item|option|name)\s+(?:called|named|labelled|titled)\b/gu,'catalog identity naming predicate');
 if(languageRecovery){
  replace(/^(?:the\s+)?(?:current\s+)?(?:menu|catalog|catalogue)\s+(?:uses|lists|shows)\s+(?:the\s+)?(?:title|name)\s+/giu,'catalog title introduction');
  replace(/^(?:current\s+)?(?:menu|catalog)\s+(?:mein|me)\s+(?:title|naam)\s+|^(?:मौजूदा\s+)?(?:मेन्यू|मेनू|कैटलॉग)\s+में\s+नाम\s+/gu,'catalog title introduction');
 }
 replace(/\b(?:newly|recently)\s+(?:named|added|listed)\b/gu,'catalog identity status framing');
 replace(/\b(?:current|live|updated|full|complete|entire)\s+(?:menu|catalog|listing|list)\b/gu,'current catalog reference');
 replace(/(?:मेरी|हमारी)\s+(?:खाने\s+की\s+)?(?:पसंद|पसन्द|चॉइस)(?:\s+(?:आज|अभी))?/gu,'Hindi choice predicate');
 replace(/\b(?:is|are)\s+(?:(?:my|our|the)\s+(?:choice|request|selection)|(?:(?:the\s+)?(?:one|food|dish|option)\s+)?(?:what|that)?\s*(?:i|we)\s+(?:really\s+)?(?:want|need|meant|chose|choose|requested))\b/gu,'food selection predicate');
 if(languageRecovery) replace(/^(?:(?:my|our)\s+)?(?:main|first|primary)\s+(?:choice|pick)\s*(?:is\s+)?|^(?:(?:मेरी|हमारी)\s+)?मुख्य\s+पसंद\s*/gu,'primary dish selection framing');
 replace(/\b(?:i am|we are|i m|we re)\s+comparing\b/gu,'explicit comparison framing');
 replace(/\b(?:appear|appears|shown|listed)\s+(?:in|on)\s+(?:the\s+)?(?:results?|list|menu|cards?)\b/gu,'catalog presentation predicate');
 replace(/\b(?:would|could)\s+(?:help|suit)(?:\s+(?:me|us))?\b/gu,'request benefit predicate');
 replace(/\b(?:looks?|sounds?)\s+(?:interesting|good|nice|great|appealing)\b/gu,'non-restrictive evaluation predicate');
 replace(/\b(?:in|on)\s+(?:(?:the|my|our)\s+)?(?:search\s+|menu\s+)?(?:results?|list|cards?)\b/gu,'search presentation object');
 replace(/\bincluding\s+(?:the\s+)?(?:second|other|all|both)\s+offerings?\b/gu,'presentation coverage adjunct');
 replace(/\b(?:together|instead)\b/gu,'coordinated or changed selection adjunct');
 // Presentation predicates may refer to already extracted catalog scopes. Keep
 // unknown adjective objects: satisfying gluten-free is not this grammar.
 replace(/\b(?:satisfying|meeting)\s+(?:both|all|these|those)\s*(?:conditions|constraints|requirements)?\b/gu,'reference to composed extracted conditions');
 // The object is metadata/details, never an ingredient or a preparation value.
 replace(/\b(?:ignore|disregard|omit)\s+(?:(?:recipe|cooking|preparation)\s+)?(?:details|information)\s+(?:for|during)\s+(?:this|the)\s+(?:lookup|search)\b/gu,'nonrestrictive metadata lookup framing');
 replace(/(?:इस|इसी)\s+(?:खोज|सर्च)\s+में\s+(?:रेसिपी|तैयारी)\s+का\s+(?:विवरण|जानकारी)\s+नहीं\s+(?:मांग|माँग)\s+रहा\s+(?:हूँ|हूं)/gu,'negated metadata request, not an ingredient exclusion');
 replace(/\b(?:is|iss)\s+(?:lookup|search)\s+mein\s+(?:recipe|preparation)\s+details\s+(?:nahi|nahin)\s+maang\s+raha\b/gu,'negated metadata request, not an ingredient exclusion');
 // A size/unit head refers to a known catalog variant value; the head itself
 // does not add another dish. Unknown size/weight requirements remain intact.
 const spans=catalogSpans(text,index),tokens=text.split(' ');
 for(let i=0;i<tokens.length;i++)if(/^(?:portion|size|serving|आकार|साइज़|साइज)$/u.test(tokens[i])&&!spans.some(s=>s.match==='exact'&&s.start<=i&&s.end>i)){
  const adjacent=spans.some(s=>s.entity.kind==='dish'&&(s.end===i||s.start===i+1)&&index.productNames.get(s.entity.ids[0])?.some(n=>n!==index.productNames.get(s.entity.ids[0])?.[0]&&(n===s.entity.name||s.entity.name.split(' ').length===1&&n.split(' ').includes(s.entity.name))));
  if(adjacent){removed.push({text:tokens[i],reason:'catalog variant dimension head'});tokens[i]='';}
 }
 text=tokens.filter(Boolean).join(' ');
 return {text,removed};
}

/** Explicit current fulfillment is separate from browsing today's menu. */
export function requestedCurrentAvailability(source:string,index?:CatalogIndex){
 if(!/\b(?:now|currently|abhi|only|sirf|in stock)\b|अभी|सिर्फ/u.test(source.toLowerCase()))return {requested:false,unresolved:undefined,supplier:false};
 const clauses=source.split(/[,;.!?।]+/u).map(raw=>{
  const tokens=canonicalDishName(raw).split(' '),positions=new Set((index?catalogSpans(raw,index):[]).filter(s=>s.match==='exact').flatMap(s=>Array.from({length:s.end-s.start},(_,i)=>s.start+i)));
  return tokens.filter((_,i)=>!positions.has(i)).join(' ');
 });
 let requested=false,supplierRequest=false,unresolved:string|undefined;
 for(const clause of clauses){
  if(/\b(?:in stock|available now|only\s+(?:currently\s+)?(?:available|open)|sirf\s+(?:abhi\s+)?(?:available|open))\b|सिर्फ\s+(?:अभी\s+)?उपलब्ध/u.test(clause))requested=true;
  const current=/\b(?:now|currently|abhi)\b|अभी/u.test(clause);if(!current)continue;
  const availability=/\b(?:available|open|orderable|in stock)\b|उपलब्ध|खुल[ीाे]/u.test(clause);
  const predicate=/\b(?:can|could|may)\s+(?:i|we)\s+(?:please\s+)?order\b|\border\s+(?:kar|ho)\s+sak(?:ta|ti|te)\b|\bmil\s+sak(?:ta|ti|te)\b|ऑर्डर\s+(?:कर|हो)\s+सक(?:ता|ती|ते)|मिल\s+सक(?:ता|ती|ते)/u.test(clause);
  const supplier=/\b(?:can|could|which|what)\s+(?:(?:any|a|the|nearby|local)\s+)*(?:kitchens?|restaurants?|chefs?|places?|vendors?)\s+(?:can\s+|could\s+)?(?:supply|serve|prepare|fulfill|deliver)\b/u.test(clause);
  const currentOrder=/\border\s+ke\s+liye(?:\s+abhi)?\s+mil\s+rah[aiet]+\b|ऑर्डर\s+के\s+लिए(?:\s+अभी)?\s+मिल\s+रह[ाीे]/u.test(clause);
  const localSupplier=/\b(?:kaun\s+s[aei]|kauns[aei]|kis)\s+(?:kitchen|chef|restaurant)\s+(?:abhi\s+)?(?:de|bana|bhej)\s+sak(?:ta|ti|te)\b|(?:कौन\s+स[ाीे]|किस)\s+(?:किचन|रसोई|शेफ|रेस्टोरेंट)\s+(?:अभी\s+)?(?:दे|बना|भेज)\s+सक(?:ता|ती|ते)/u.test(clause);
  if(/\b(?:not|nahi|nahin|never)\b|नहीं|नही|मत/u.test(clause)&&(availability||predicate||supplier||currentOrder||localSupplier||/^(?:not now|abhi nahi|अभी नहीं)(?:\s|$)/u.test(clause)))unresolved='Please clarify whether you want currently orderable food.';
  if(availability||predicate||supplier||currentOrder||localSupplier)requested=true;
  if(supplier)supplierRequest=true;
 }
 return {requested,unresolved,supplier:supplierRequest};
}
