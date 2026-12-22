import {parsePriceConstraints} from './priceConstraints';
import {canonicalDishName} from './dishNameSearch';
import type {Requirement} from './cravingRules';
import {spiceVocabulary} from './cravingRules';
const levelTerms=Object.entries(spiceVocabulary).flatMap(([value,aliases])=>[value,...aliases].map(alias=>({value,alias:canonicalDishName(alias)}))).sort((a,b)=>b.alias.length-a.alias.length);
const levelHead='(?:spice\\s+level|level\\s+of\\s+spice|मसाले\\s+का\\s+स्तर|तीखेपन\\s+का\\s+स्तर)';
export type ConstraintSpan={start:number;end:number;text:string;kind:string;value:string};
/** Offsets refer to canonicalSource, never to the original voice transcript. */
export function explicitConstraints(text:string,identityRanges:{start:number;end:number}[]=[]){
 const canonicalSource=canonicalDishName(text);
 // Maximum/minimum modify the following price head, not an independent exact
 // amount. Blank only the intervening grammar, preserving original offsets.
 const moneySource=canonicalSource.replace(/\b(maximum|max|minimum|min)\s+(?:price|cost|amount)\s+(?:of|is)\s+(?=(?:(?:rs|inr|rupees?)\s*)?\d)/gu,(phrase,operator,offset)=>identityRanges.some(r=>offset<r.end&&offset+phrase.length>r.start)?phrase:operator+' '.repeat(phrase.length-operator.length));
 const prices=parsePriceConstraints(moneySource,identityRanges);prices.evidence.forEach(e=>{e.text=canonicalSource.slice(e.start,e.end);});let remaining=prices.remaining;
 const evidence:ConstraintSpan[]=[...prices.evidence],requirements:Requirement[]=[];let unresolved:string|undefined=prices.unresolved;let budget:number|undefined=prices.budget,diet:'veg'|'nonveg'|undefined,conflict=prices.conflict;
 const consume=(pattern:RegExp,apply:(m:RegExpExecArray)=>{kind:string;value:string})=>{for(const m of remaining.matchAll(pattern)){if(identityRanges.some(r=>m.index!>=r.start&&m.index!+m[0].length<=r.end))continue;const fact=apply(m);evidence.push({start:m.index!,end:m.index!+m[0].length,text:m[0],...fact});remaining=remaining.slice(0,m.index!)+ ' '.repeat(m[0].length)+remaining.slice(m.index!+m[0].length);}};
 // Preparation operators bind the preparation, before open ingredient parsing.
 // Never turn 'without oil' into 'no added oil', or certify unknown ingredients.
 const nutrients:Record<string,string[]>={oil:['oil','tel','तेल'],sugar:['sugar','chini','चीनी','shakkar','शक्कर'],salt:['salt','namak','नमक']};
 for(const [nutrient,aliases]of Object.entries(nutrients))for(const alias of aliases){const fact=()=>{requirements.push({kind:'dietary',value:'no added '+nutrient});return {kind:'preparation',value:'no added '+nutrient};};
  consume(new RegExp('(?<![\\p{L}\\p{M}])(?:with\\s+)?(?:no\\s+added|without\\s+added|bina\\s+added|बिना\\s+अतिरिक्त)\\s+'+alias+'(?![\\p{L}\\p{M}])','gu'),fact);
  consume(new RegExp('(?<![\\p{L}\\p{M}])(?:अतिरिक्त|added)\\s+'+alias+'\\s+(?:na|nahi|nahin|न|नहीं)\\s*(?:daalna|daalo|dala|डालना|डालो|डाला|ho|हो)?(?![\\p{L}\\p{M}])','gu'),fact);
 }
 consume(new RegExp('(?:^|\\s)(?:not|no|nahi|nahin|नहीं)\\s+'+levelHead+'\\s+[\\p{L}\\p{M}]+','gu'),m=>{unresolved='Please clarify the negated spice level.';return {kind:'unresolved',value:m[0]};});
 // A typed dimension head disambiguates a level value from an ingredient.
 // Unknown levels, negated levels and catalog names remain unresolved.
 if(/spice|मसाले|तीखेपन/u.test(remaining))for(const {value,alias}of levelTerms){const term=alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const apply=()=>{requirements.push({kind:'spice',value});return {kind:'spice',value};};
  consume(new RegExp('(?<![\\p{L}\\p{N}])(?:with\\s+)?'+levelHead+'\\s+(?:(?:is|be|to\\s+be|only|sirf|सिर्फ)\\s+)?'+term+'(?![\\p{L}\\p{N}])','gu'),apply);
  consume(new RegExp('(?<![\\p{L}\\p{N}])'+term+'\\s+'+levelHead+'(?![\\p{L}\\p{N}])','gu'),apply);
 }
 consume(/\bnot\s+(?:under|below|over|above|without|with)\s+[\p{L}\p{N}]+/gu,m=>{unresolved='Please clarify the scope of the negated requirement.';return {kind:'unresolved',value:m[0]};});
 consume(/\b(?:no more than|not more than|at most|maximum|max|ceiling|limit|cap|अधिकतम|बजट|up to|upto|under|below|within|budget)\s*(?:of |is |rs |rupees )?(\d+(?:\.\d{1,2})?)\b/g,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});
 consume(/\b(?:no|not|without)\s+(non veg|nonveg|non vegetarian|veg|vegetarian)\b/g,m=>{const next=m[1].startsWith('non')?'veg':'nonveg';if(diet&&diet!==next)conflict=true;diet=next;return {kind:'diet',value:next};});
 consume(/\b(\d+(?:\.\d{1,2})?)\s*(?:rupees|rs|rupaye|rupay|रुपये|रुपए)?\s*(?:ke andar|ke under|se kam|tak|के अंदर|से कम|तक)/gu,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});
 consume(/\b(?:only|strictly|sirf|sirph)\s+(non veg|nonveg|non vegetarian|veg|vegetarian)\b/g,m=>{const next=m[1].startsWith('non')?'nonveg':'veg';if(diet&&diet!==next)conflict=true;diet=next;return {kind:'diet',value:next};});
 consume(/\b(\d+(?:\.\d{1,2})?)\s*(?:rupees |rs )?(?:se upar|se zyada|से ऊपर|से ज्यादा)\s+(?:na|nahi|nahin|नहीं)/gu,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});
 consume(/\b(non veg|nonveg|non vegetarian|vegetarian|veg)\b/g,m=>{const next=m[1].startsWith('non')?'nonveg':'veg';if(diet&&diet!==next)conflict=true;diet=next;return {kind:'diet',value:next};});

 consume(/(?:nothing above|no higher than|not exceeding)\s+(\d+)/g,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});
 consume(/(\d+)\s*(?:rupees|rupaye|rupay|रुपये|रुपए)\s*(?:mein|me|में|ke bhitar|के भीतर)/gu,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});
 consume(/\b(nonvegetarian|maasahari|mansahari)\b/g,m=>{if(diet&&diet!=='nonveg')conflict=true;diet='nonveg';return {kind:'diet',value:'nonveg'};});
 consume(/(?:अधिकतम|बजट)\s*(\d+)/gu,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});
 consume(/(?:नॉनवेज|नॉन वेज|मांसाहारी|शाकाहारी|वेज)/gu,m=>{const next=m[0]==='शाकाहारी'||m[0]==='वेज'?'veg':'nonveg';if(diet&&diet!==next)conflict=true;diet=next;return {kind:'diet',value:next};});
 consume(/(\d+)\s+(?:ya usse sasta|or cheaper|or less)/g,m=>{const n=Number(m[1]);budget=budget===undefined?n:Math.min(budget,n);return {kind:'budgetMax',value:String(n)};});

 // A price attachment is typed by a successfully extracted money span. A bare
 // 'with' still denotes an ingredient; unknown ingredient nouns are retained.
 for(const span of evidence.filter(e=>['budgetMax','priceMin','priceRange','priceExact'].includes(e.kind))){
  const prefix=remaining.slice(0,span.start),frame=prefix.match(/\b(?:with|at)\s+(?:(?:a|an|the|my|our)\s+)?(?:(?:budget|price|ceiling|cap|limit|range)(?:\s+(?:of|is))?\s*)?$/u);
  if(!frame)continue;
  const start=frame.index!;if(identityRanges.some(r=>start<r.end&&span.start>r.start))continue;
  evidence.push({start,end:span.start,text:frame[0],kind:'price-framing',value:'captured money attachment'});
  remaining=remaining.slice(0,start)+' '.repeat(span.start-start)+remaining.slice(span.start);
 }
 // Ingredient names are not a closed dictionary. Coordinated exclusions share polarity.
 const noun='[\\p{L}\\p{M}]+', list=noun+'(?:\\s+(?:and|or|aur|ya|और|या)\\s+'+noun+')*';
 const add=(kind:'ingredient'|'exclusion',phrase:string)=>{if(kind==='ingredient'&&/\s+(?:or|ya|या)\s+/u.test(phrase))unresolved='Please clarify which ingredient alternative is required.';for(const raw of phrase.split(/\s+(?:and|or|aur|ya|और|या)\s+/)){const value=canonicalDishName(raw==='onions'?'onion':raw==='peanuts'?'peanut':raw);requirements.push({kind,value});}return {kind,value:phrase};};

 consume(new RegExp('(?:cannot|can not|can t)\\s+(?:eat|have|consume|tolerate)\\s+('+list+')','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('(?:don t|do not|dont)\\s+(?:show|include|want)\\s+('+noun+')\\s+containing','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('('+noun+')\\s+(?:avoid|exclusion|मत\\s+(?:डालना|डालो)|बिल्कुल\\s+न\\s+हो)','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('(?:with\\s+)?zero\\s+('+noun+')(?:\\s+content)?','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('\\b(?:with\\s+)?('+list+')\\s+(?:removed|excluded|free(?!\\s+from))\\b','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('(?:^|\\s)(?:without|no|bina|बिना|exclude|excluding|free from)\\s+(?:(?:any|the|a|an)\\s+)?('+list+')','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('('+list+')\\s+(?:bilkul\\s+)?(?:nahi|nahin|नहीं|bina|बिना)(?:\\s+(?:hona|chahiye|चाहिए))?','gu'),m=>add('exclusion',m[1]));
 consume(new RegExp('\\b(?:with|containing|contains|made with|must contain)\\s+(?:(?:a|an|the|any)\\s+)?('+list+')','gu'),m=>add('ingredient',m[1]));
 consume(new RegExp('(?:^|\\s)(?:में|mein|me)\\s+(?!(?:mil(?:ega|egi|enge|engi|ta|ti|te)|मिल(?:ेगा|ेगी|ेंगे|ता|ती|ते))(?=\\s))('+list+')\\s+(?:चाहिए|चाहिये|chahiye|होना\\s+चाहिए)','gu'),m=>add('ingredient',m[1]));
 if(requirements.some(r=>requirements.some(s=>s.value===r.value&&s.kind!==r.kind)))conflict=true;
 return {canonicalSource,remaining,evidence,requirements,budget,price:prices.price,diet,conflict,unresolved};
}
