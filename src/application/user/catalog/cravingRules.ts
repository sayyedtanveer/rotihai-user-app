import {searchFoodAmount,hasSearchOffer} from './searchPricing';
import {textureVocabulary,tasteVocabulary} from './foodVocabulary';
import {priceMatches,priceLabels,type PriceConstraint} from './priceConstraints';
import {dishAliases as foods} from './dishAliases';
import {dishNameScore, DEFAULT_NAME_THRESHOLD} from './dishNameSearch';
import {applicableMetadata} from './catalogMetadata';
import type {Category, Chef, Product} from '../../../core/api/models';
import {discountedUnitPrice} from '../cart/cartRules';
import {effectiveFulfillmentMode, isProductOrderable, isKitchenOrderable} from './menuRules';

const tastes=tasteVocabulary;
const spices:Record<string,string[]>={none:['no spice','without spice','bina mirch','बिना मिर्च'],mild:['mild','less spicy','less spice','kam teekha','kam tikha','halka teekha','halka tikha','हल्का तीखा','कम तीखा'],medium:['medium spice','medium spicy','medium teekha','मध्यम तीखा'],hot:['hot spice','hot spicy','very spicy','bahut teekha','बहुत तीखा']};

// Compose intensity grammar with adjective variants; never map a whole sentence.
const heatWords=['spice','spicy','teekha','tikha','teekhi','tikhi','तीखा','तीखी'];
const intensityWords:Record<string,string[]>={mild:['less','kam','halka','halki','कम','हल्का','हल्की'],hot:['very','bahut','बहुत'],medium:['medium','मध्यम']};
for(const [level,modifiers]of Object.entries(intensityWords))for(const modifier of modifiers)for(const heat of heatWords)spices[level].push(modifier+' '+heat);
const cuisines:Record<string,string[]>={'South Indian':['south indian','dakshin bhartiya','दक्षिण भारतीय'],'North Indian':['north indian','उत्तर भारतीय'],Punjabi:['punjabi','पंजाबी'],Maharashtrian:['maharashtrian','महाराष्ट्रीयन'],Gujarati:['gujarati','गुजराती'],'Indo-Chinese':['indo chinese','इंडो चाइनीज','chinese','chinees','chines','chainese','चाइनीज','चाइनीज़','चायनीज','चायनीज़','चाइनीस','चायनीस','चाइनीज़','चायनीज़']};
const styles:Record<string,string[]>={'home-style':['homemade','home style','homestyle','ghar ka','ghar jaisa','घर का','घर जैसा'],'street-style':['street style','street food','स्ट्रीट स्टाइल']};
const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c))).replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
// Only closed taxonomy phrases are cached; customer utterances are never keys.
const normalizedTerms=new Map<string,string>();
const normalizedTerm=(term:string)=>{let known=normalizedTerms.get(term);if(known!==undefined)return known;known=normalize(term);if(normalizedTerms.size>=4096)normalizedTerms.clear();normalizedTerms.set(term,known);return known;};
const contains=(text:string,term:string)=>(' '+text+' ').includes(' '+normalizedTerm(term)+' ');
type PreparedTerm={key:string;alias:string;canonical:string};
const preparedDictionaries=new WeakMap<Record<string,string[]>,PreparedTerm[]>();
const preparedTerms=(dictionary:Record<string,string[]>)=>{let rows=preparedDictionaries.get(dictionary);if(!rows){rows=Object.entries(dictionary).flatMap(([key,aliases])=>aliases.map(alias=>({key,alias,canonical:normalizedTerm(alias)}))).sort((a,b)=>b.alias.length-a.alias.length);preparedDictionaries.set(dictionary,rows);}return rows;};
const breakfastFoods={breakfast:foods.breakfast},dishVocabulary={...foods,breakfast:[]};
const filler=new Set(normalize('mujhe muje chahiye chahie khana khane ka ki ke kuch khuch koi hai hain ho mann man mera mere meri aaj please want would like something food eat eating i am craving for a an the and with to options under below within upto up to budget rs rupees rupee rupaye rupay tak se kam mein me only sirf bas andar vegetarian veg non nonveg मुझे चाहिए खाना खाने का की के कुछ कोई है हैं मन मेरा मेरी आज रुपये रुपए तक से कम में अंदर सिर्फ केवल aur और ya या or do you have show find kya milega milegi milenge milta milti mil sakta sakti bhai bhaiya yaar zara jara peena peene ko available availability hai na batao batana dikhana dikhao dena dedo mereko merko apun can could get me some looking look order ordering drink drinking serve serving tell us hello hi hey kindly today tonight now menu on your any there is are it thank thanks you क्या मिलेगा मिलेगी मिलेंगे मिलता मिलती मिल सकता सकती भाई भैया यार ज़रा जरा पीना पीने को बताओ बताना दिखाओ देना उपलब्ध नमस्ते मुझे चाहिये').split(' '));
export type Requirement={kind:'taste'|'spice'|'cuisine'|'style'|'dietary'|'exclusion'|'dishType'|'ingredient'|'texture'|'portion';value:string};
export type CravingIntent={text:string;softPreferences?:Requirement[];discoveryCuisine?:{value:string;categoryIds:string[]};discoveryTaste?:{value:string;categoryIds:string[]};excludedDishes?:string[];dishOptions?:string[][];catalogOptions?:{groups:string[][];categoryIds:string[]}[];quantity?:number;priceBasis?:'quantity';offerOnly?:boolean;availableOnly?:boolean;variantScope?:Record<string,string[]>;price?:PriceConstraint;budget?:number;diet?:'veg'|'nonveg';groups:string[][];labels:string[];warnings:string[];requirements:Requirement[];tasteOperator:'and'|'or';clarification?:string;broadened?:string};
function labelsFor(intent:Pick<CravingIntent,'diet'|'budget'|'price'|'requirements'|'groups'|'tasteOperator'>){return [...priceLabels(intent.price,intent.budget),...(intent.diet?[intent.diet==='veg'?'Vegetarian':'Non-vegetarian']:[]),...intent.groups.map(g=>g[0]),...intent.requirements.map(r=>r.value),...(intent.requirements.filter(r=>r.kind==='taste').length>1?[intent.tasteOperator.toUpperCase()]:[])];}
export function interpretCraving(text:string):CravingIntent{
 const tooLong=text.length>1000; text=text.slice(0,1000).trim();let value=normalize(text);
 const requirements:Requirement[]=[],groups:string[][]=[];
 const consume=(phrase:string)=>{value=(' '+value+' ').split(' '+normalize(phrase)+' ').join(' ').trim().replace(/\s+/g,' ');};
 const digits=text.toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c)));
 const number='(\\d+(?:\\.\\d{1,2})?)';
 const budgetMatch=digits.match(new RegExp('(?:under|below|within|upto|up to|budget|rs\\.?|rupees)\\s*₹?\\s*'+number))||digits.match(new RegExp(number+'\\s*(?:rupees|rs|rupaye|rupay|रुपये|रुपए)?\\s*(?:ke andar|ke under|se kam|tak|के अंदर|से कम|तक)'))||digits.match(new RegExp('₹\\s*'+number));
 const budget=budgetMatch?Number(budgetMatch[1]):undefined;if(budgetMatch)consume(budgetMatch[0]);
 const hasOr=['ya','or','या'].some(term=>contains(value,term));
 let clarification:string|undefined;
 let diet:CravingIntent['diet'];
 const nonveg=['non veg','nonveg','non vegetarian','मांसाहारी','नॉन वेज','नॉनवेज','नॉन वेजिटेरियन'].filter(p=>contains(value,p));
 if(nonveg.length){diet='nonveg';nonveg.sort((a,b)=>b.length-a.length).forEach(consume);}
 const veg=['veg','vegetarian','शाकाहारी','वेज','वेजिटेरियन'].filter(p=>contains(value,p));
 if(veg.length){if(diet)clarification='Would you like vegetarian or non-vegetarian food?';else diet='veg';veg.forEach(consume);}
 if(['vegan','वीगन'].some(p=>contains(value,p))){requirements.push({kind:'dietary',value:'vegan'});consume('vegan');consume('वीगन');}
 // Unsupported dietary/allergy phrases are restrictions, never dish-name keywords.
 const unsupported=['sugarless','unsweetened','saltless','oil less','oilless','fat free','gluten free','dairy free','lactose free','nut free','peanut free','allergy','allergies','allergic','intolerance','celiac','coeliac','diabetic friendly','diabetes friendly','low glycemic','low gi','renal','hypertension','एलर्जी','शुगर फ्री'];
 for(const phrase of unsupported.sort((a,b)=>b.length-a.length))if(contains(value,phrase)){requirements.push({kind:'dietary',value:'unsupported dietary restriction'});consume(phrase);}
 // Medical suitability is unsupported, even if marketing text contains these words.
 for(const term of ['diabetic','diabetes','diabetes friendly','diabetic safe','heart healthy','kidney friendly','weight loss','मधुमेह'])if(contains(value,term)){requirements.push({kind:'dietary',value:'medical suitability'});consume(term);}
 // Preparation is separate from culinary identity. Never turn no-added into
 // free/low, or a less-salt request into a low-sodium assertion.
 const nutrients:Record<string,string[]>={sugar:['sugar','shugar','शुगर','shakkar','chini','चीनी','शक्कर'],salt:['salt','namak','नमक'],sodium:['sodium','सोडियम'],oil:['oil','tel','तेल'],protein:['protein','प्रोटीन']};
 for(const [nutrient,aliases]of Object.entries(nutrients)){
  const modifiers:Record<string,string[]>={'no added':['no added','without added','bina added','बिना अतिरिक्त','नो एडेड','नो ऐडेड'],'no added / exclusion':['without','no','bina','बिना','नो'],low:['low'],less:['less','kam','कम'],high:['high','zyada','ज्यादा']};
  let found=false;
  for(const [modifier,prefixes]of Object.entries(modifiers))for(const alias of aliases)for(const prefix of prefixes){const phrase=prefix+' '+alias;if(contains(value,phrase)){requirements.push({kind:'dietary',value:modifier+' '+nutrient});consume(phrase);found=true;}}
  for(const alias of aliases)for(const suffix of ['free','kam','nahi','नहीं','rich']){const phrase=alias+' '+suffix;if(contains(value,phrase)){requirements.push({kind:'dietary',value:alias+' '+suffix});consume(phrase);found=true;}}
  if(found)aliases.forEach(consume);
 }
 // Only explicit ingredient language creates ingredient requirements. A named
 // dish such as wheat roti stays a name query, never a recipe certification.
 for(const [ingredient,aliases]of Object.entries({wheat:foods.wheat,garlic:foods.garlic,onion:foods.onion,milk:foods.milk,peanut:foods.peanut})){
  for(const alias of aliases)for(const prefix of ['with','containing','contains','made with','must contain']){
   const phrase=prefix+' '+alias;if(contains(value,phrase)){requirements.push({kind:'ingredient',value:ingredient});consume(phrase);}
  }
 }
 const extract=(dictionary:Record<string,string[]>,kind:Requirement['kind']|null)=>{
  const phrases=preparedTerms(dictionary);
  const found=new Set<string>();for(const {key,alias,canonical}of phrases)if((' '+value+' ').includes(' '+canonical+' ')){if(!found.has(key)){if(kind)requirements.push({kind,value:key});else groups.push(dictionary[key]);found.add(key);}consume(alias);}
 };
 extract(textureVocabulary,'texture');extract(spices,'spice');extract(tastes,'taste');extract(cuisines,'cuisine');extract(styles,'style');extract(breakfastFoods,'dishType');extract(dishVocabulary,null);
 if(['hot','medium'].some(p=>contains(value,p))){clarification='Do you mean the spice level, serving temperature, or portion size?';consume('hot');consume('medium');}
 if(['not','no','without','nahi','nahin','bina','बिना','नहीं'].some(p=>contains(value,p)))requirements.push({kind:'exclusion',value:'ingredient or preparation exclusion'});
 for(const token of value.split(' '))if(token&&!filler.has(token)&&!/^\d+$/.test(token))groups.push([token]);
 if(!groups.length&&!requirements.length&&!diet&&budget===undefined)clarification='Which dish would you like to find?';
 if(groups.length>1&&['and','aur','और'].some(term=>contains(normalize(text),term)))clarification='Which dish should I search for first?';
 if(tooLong)clarification='Please shorten your request to one dish and its requirements.';
 const tasteCount=requirements.filter(r=>r.kind==='taste').length;
 // Only an OR entirely between taste terms has an unambiguous scope. Mixed
 // dish/diet/preparation expressions need clarification instead of lost ANDs.
 if(hasOr&&(tasteCount<2||requirements.some(r=>r.kind!=='taste')||groups.length>0||tasteCount>2&&['and','aur','और'].some(term=>contains(value,term))))clarification='Which options should I treat as alternatives? Please search one dish or preference at a time.';
 // No sugar is ambiguous: no-added recipes may still contain natural sugar.
 if(requirements.some(r=>r.kind==='dietary'&&r.value==='no added / exclusion sugar'))clarification='Do you mean no added sugar, or sugar-free? A no-added-sugar dish can still contain natural sugar. Please clarify your request.';
 const intent:CravingIntent={text,budget,diet,groups,requirements,tasteOperator:hasOr?'or':'and',clarification,labels:[],warnings:[]};
 intent.labels=labelsFor(intent);
 if(requirements.length)intent.warnings=[requirements.some(r=>r.kind==='dietary'||r.kind==='exclusion'||r.kind==='ingredient')?'This preference requires reviewed default-recipe facts for the selected dish and size.':'This preference requires reviewed product details; menu text alone cannot verify it.'];
 return intent;
}

export type CravingMatch={product:Product;chef:Chef;price:number;quantityPrice?:number;mode:string;score:number;orderable:boolean};
export type CravingMatches={exact:CravingMatch[];alternatives:CravingMatch[];intent:CravingIntent;status:'matches'|'no-match'|'unverified'|'clarify'};
export function matchCraving(intent:CravingIntent,products:Product[],chefs:Chef[],categories:Category[],options:{evidenceStatus?:boolean;nameThreshold?:number;includeUnavailable?:boolean;ignoreStock?:boolean;includeUnavailableRestaurants?:boolean;includeUnavailableProducts?:boolean;limit?:number;diverse?:boolean;onReject?:(reason:string)=>void}={}):CravingMatches{
 const result:CravingMatches={intent,exact:[],alternatives:[],status:intent.clarification?'clarify':!options.evidenceStatus&&intent.requirements.length?'unverified':'no-match'};
 // No automatic fallback. Strict preferences need applicable reviewed facts.
 if(intent.clarification||!intent.text)return result;
 const reject=(reason:string)=>{if(reason==='unverified')result.status='unverified';options.onReject?.(reason);};
 const chefMap=new Map(chefs.map(c=>[c.id,c])),categoryMap=new Map(categories.map(c=>[c.id,c]));
 for(const original of products){
  if(intent.excludedDishes?.some(name=>dishNameScore(name.split(' ').map(t=>[t]),original.name,undefined,1)!==null)){reject('excluded-dish');continue;}
  const chef=chefMap.get(original.chefId);
  if(!chef){reject('location');continue;}
  const identities=intent.catalogOptions||intent.dishOptions?.map(words=>({groups:words.map(t=>[t]),categoryIds:[] as string[]}))||[{groups:intent.groups,categoryIds:[] as string[]}];
  const nameScore=(groups:string[][],variantId?:string)=>{const names=[original.name,...(original.variants||[]).filter(v=>v.isActive&&(!variantId||v.id===variantId)).map(v=>original.name+' '+(v.displayName||v.name))];const scores=names.map(name=>dishNameScore(groups,name,categoryMap.get(original.categoryId)?.name,options.nameThreshold??DEFAULT_NAME_THRESHOLD)).filter((s):s is number=>s!==null);return scores.length?Math.max(...scores):null;};
  const scores=identities.map(choice=>choice.categoryIds.length&&!choice.categoryIds.includes(original.categoryId)?null:nameScore(choice.groups)).filter((score):score is number=>score!==null);
  const score=scores.length?Math.max(...scores):null;
  if(score===null){reject('identity');continue;}
  if(intent.availableOnly&&(!original.isAvailable||!isKitchenOrderable(chef)||!original.hasVariants&&!original.madeToOrder&&!(original.stockQuantity>=(intent.quantity||1)))){reject('availability');continue;}
  if(intent.offerOnly&&!hasSearchOffer(original)){reject('offer');continue;}
  if(!options.includeUnavailable&&(!options.includeUnavailableProducts&&!original.isAvailable||!options.includeUnavailableRestaurants&&!isProductOrderable(chef,original))){reject('availability');continue;}
  if(intent.diet==='veg'&&original.isVeg!==true||intent.diet==='nonveg'&&original.isVeg!==false){reject('diet');continue;}
  const selectedVariants=intent.variantScope?.[original.id];
  if(intent.variantScope&&!selectedVariants?.length){reject('variant-identity');continue;}
  let variants=original.variants?.filter(v=>v.isActive&&(!selectedVariants||selectedVariants.includes(v.id))&&(!intent.availableOnly||v.isAvailable&&(original.madeToOrder||v.stockQuantity>=(intent.quantity||1)))&&(options.includeUnavailable||(options.includeUnavailableProducts||v.isAvailable)&&(options.ignoreStock||original.madeToOrder||v.stockQuantity>=(intent.availableOnly?intent.quantity||1:1)))&&Number.isFinite(v.price)&&v.price>=0);
  if(original.hasVariants?!variants?.length:!options.includeUnavailable&&!options.ignoreStock&&!original.madeToOrder&&!(original.stockQuantity>=(intent.availableOnly?intent.quantity||1:1))){reject('stock-or-variant-scope');continue;}
  if(original.hasVariants)variants=variants?.filter(v=>identities.some(choice=>(!choice.categoryIds.length||choice.categoryIds.includes(original.categoryId))&&nameScore(choice.groups,v.id)!==null));
  if(original.hasVariants&&!variants?.length){reject('variant-identity');continue;}
  if(intent.discoveryCuisine&&!intent.discoveryCuisine.categoryIds.includes(original.categoryId)){
   if(original.hasVariants)variants=variants?.filter(v=>applicableMetadata(original,v.id)?.discovery.cuisine===intent.discoveryCuisine!.value);
   else if(applicableMetadata(original)?.discovery.cuisine!==intent.discoveryCuisine.value){reject('scope');continue;}
  }
  if(original.hasVariants&&(intent.price||intent.budget!==undefined)){
   variants=variants?.filter(v=>priceMatches(searchFoodAmount(original,v.price,intent.priceBasis==='quantity'?intent.quantity||1:1),intent.price,intent.budget));
   if(!variants?.length){reject('budget');continue;}
  }
  if(!original.hasVariants){if(!Number.isFinite(original.price)||original.price<0){reject('invalid-price');continue;}if(!priceMatches(searchFoodAmount(original,original.price,intent.priceBasis==='quantity'?intent.quantity||1:1),intent.price,intent.budget)){reject('budget');continue;}}
  const beforeRequirements=variants;
  if(original.hasVariants)variants=variants?.filter(v=>verifiedRequirements(intent,original,v.id));
  if(original.hasVariants?!variants?.length:!verifiedRequirements(intent,original)){const known=original.hasVariants?beforeRequirements?.every(v=>requirementsEvidenceKnown(intent,original,v.id)):requirementsEvidenceKnown(intent,original);reject(known?'constraint-not-met':'unverified');continue;}

  const raw=original.hasVariants?Math.min(...variants!.map(v=>v.price)):original.price;
  if(!Number.isFinite(raw)||raw<0){reject('invalid-price');continue;}
  const price=discountedUnitPrice(raw,original.offerPercentage||0);
  if(!priceMatches(searchFoodAmount(original,raw,intent.priceBasis==='quantity'?intent.quantity||1:1),intent.price,intent.budget)){reject('budget');continue;}
  result.exact.push({product:original.hasVariants?{...original,variants}:original,chef,price,...(intent.quantity?{quantityPrice:searchFoodAmount(original,raw,intent.quantity)}:{}),mode:effectiveFulfillmentMode(original,chef),score:score+Math.min(.25,(intent.softPreferences||[]).filter(r=>verifiedRequirements({...intent,requirements:[r],discoveryTaste:undefined},original,original.hasVariants?variants?.[0]?.id:undefined)).length*.05),orderable:original.isAvailable&&isProductOrderable(chef,original)&&(original.hasVariants?!!variants?.some(v=>v.isAvailable&&(original.madeToOrder||v.stockQuantity>0)&&priceMatches(searchFoodAmount(original,v.price,intent.priceBasis==='quantity'?intent.quantity||1:1),intent.price,intent.budget)):(original.madeToOrder||original.stockQuantity>0))});
 }
 result.exact.sort((a,b)=>b.score-a.score||Number(b.orderable)-Number(a.orderable)||(a.chef.distanceFromUser??Infinity)-(b.chef.distanceFromUser??Infinity)||a.price-b.price||a.product.id.localeCompare(b.product.id));
 if(options.diverse){
  const ranked:CravingMatch[]=[];
  for(const key of [...new Set(result.exact.map(r=>r.score+':'+Number(r.orderable)))]){
   const [score,orderable]=key.split(':').map(Number);
   const buckets=new Map<string,CravingMatch[]>();
   for(const row of result.exact.filter(r=>r.score===score&&Number(r.orderable)===orderable)){const bucket=buckets.get(row.chef.id)||[];bucket.push(row);buckets.set(row.chef.id,bucket);}
   while([...buckets.values()].some(rows=>rows.length))for(const rows of buckets.values()){const row=rows.shift();if(row)ranked.push(row);}
  }
  result.exact=ranked;
 }
 result.exact=result.exact.slice(0,options.limit??12);if(result.exact.length){result.status='matches';result.intent={...intent,warnings:[]};}return result;
}

function verifiedRequirements(intent:CravingIntent,product:Product,variantId?:string):boolean{
 // A broad sweet craving may browse a real dessert section without certifying
 // taste/recipe facts. All other explicit requirements still need reviewed facts.
 const reviewed=applicableMetadata(product,variantId);
 const requirements=intent.requirements.filter(r=>!(r.kind==='taste'&&r.value===intent.discoveryTaste?.value&&intent.discoveryTaste.categoryIds.includes(product.categoryId)&&(!reviewed?.discovery.tasteTags?.length||reviewed.discovery.tasteTags.includes(r.value))));
 if(!requirements.length)return true;
 const m=reviewed;if(!m)return false;
 const check=(r:Requirement)=>{
  if(r.kind==='taste')return m.discovery.tasteTags?.includes(r.value)===true;
  if(r.kind==='spice')return m.discovery.spiceLevel===r.value;
  if(r.kind==='cuisine')return m.discovery.cuisine===r.value;
  if(r.kind==='style')return m.discovery.foodStyle===r.value;
  if(r.kind==='dishType')return m.discovery.dishType===r.value;
  if(r.kind==='dietary'){
   const keys:Record<string,keyof typeof m.defaultPreparation>={'no added sugar':'noAddedSugar','low sugar':'lowSugar','no added salt':'noAddedSalt','low salt':'lowSalt','no added oil':'noAddedOil','low oil':'lowOil',vegan:'vegan'};
   const key=keys[r.value];return !!key&&m.defaultPreparation[key]==='YES'&&(key!=='vegan'||product.isVeg===true);
  }
  return false; // Unsupported relative/exclusion/nutrition claims remain UNKNOWN.
 };
 const taste=requirements.filter(r=>r.kind==='taste');
 return requirements.filter(r=>r.kind!=='taste').every(check)&&(!taste.length||(intent.tasteOperator==='or'?taste.some(check):taste.every(check)));
}

export type BroadeningChoice={id:string;label:string};
export function broadeningChoices(intent:CravingIntent):BroadeningChoice[]{
 // Dietary/exclusion requirements are never offered a one-click relaxation.
 if(intent.clarification||intent.requirements.some(r=>r.kind==='dietary'||r.kind==='exclusion'||r.kind==='ingredient'))return [];
 if(intent.requirements.length)return [{id:'without-unverified',label:intent.groups.length?'Search '+intent.groups.map(g=>g[0]).join(' + ')+' without '+intent.requirements.map(r=>r.value).join(' + ')+' requirements':'Browse dishes without '+intent.requirements.map(r=>r.value).join(' + ')+' requirements'}];
 if(intent.groups.length)return [{id:'browse',label:'Browse dishes without dish-name keywords'}];
 return [];
}
export function broadenCraving(intent:CravingIntent,choiceId:string):CravingIntent|undefined{
 const choice=broadeningChoices(intent).find(c=>c.id===choiceId);if(!choice)return;
 const broader:CravingIntent={...intent,groups:choiceId==='browse'?[]:intent.groups,dishOptions:choiceId==='browse'?undefined:intent.dishOptions,catalogOptions:choiceId==='browse'?undefined:intent.catalogOptions,requirements:[],discoveryTaste:undefined,warnings:[],labels:[],broadened:choice.label};
 broader.labels=labelsFor(broader);return broader;
}

export function unsupportedCraving(intent:CravingIntent):boolean {
 const supported=['no added sugar','low sugar','no added salt','low salt','no added oil','low oil','vegan'];
 return intent.requirements.some(r=>r.kind==='ingredient'||r.kind==='exclusion'||r.kind==='dietary'&&!supported.includes(r.value));
}

/** Distinguish verified non-compliance from facts we cannot certify. */
function requirementsEvidenceKnown(intent:CravingIntent,product:Product,variantId?:string){
 const m=applicableMetadata(product,variantId);if(!m)return false;
 return intent.requirements.every(r=>{
  if(r.kind==='taste')return !!m.discovery.tasteTags?.length;
  if(r.kind==='spice')return !!m.discovery.spiceLevel;
  if(r.kind==='cuisine')return !!m.discovery.cuisine;
  if(r.kind==='style')return !!m.discovery.foodStyle;
  if(r.kind==='dishType')return !!m.discovery.dishType;
  if(r.kind==='dietary'){const keys:Record<string,keyof typeof m.defaultPreparation>={'no added sugar':'noAddedSugar','low sugar':'lowSugar','no added salt':'noAddedSalt','low salt':'lowSalt','no added oil':'noAddedOil','low oil':'lowOil',vegan:'vegan'};const key=keys[r.value];return !!key&&['YES','NO'].includes(m.defaultPreparation[key]||'UNKNOWN');}
  return false;
 });
}

export {cuisines as cuisineVocabulary,spices as spiceVocabulary};
