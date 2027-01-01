import {validateReviewedVocabulary,type ReviewedVocabulary} from './reviewedVocabulary';
import {textureVocabulary,unresolvedFoodModifiers} from './foodVocabulary';
import {cuisineVocabulary} from './cravingRules';
import {normalizeSearchInput,conversationalToken,vocativeToken} from './searchNormalization';
import {phoneticKey,romanize} from './catalogPhonetics';
import {canonicalDishName,nameSimilarity,catalogTokenKey,MAX_FUZZY_TOKEN_LENGTH} from './dishNameSearch';
import type {Product,Chef,Category} from '../../../core/api/models';
export type CatalogEntity={kind:'dish'|'restaurant'|'category';name:string;ids:string[]};
export type Entry={words:string[];entities:CatalogEntity[]};
export type CatalogSpan={start:number;end:number;entity:CatalogEntity;match:'exact'|'inflection'|'phonetic'|'fuzzy'|'partial'};
export type CatalogIndex={restaurantReferences:Map<string,CatalogEntity>;categoryLabels:Map<string,string>;cuisineAliases:Map<string,Entry[]>;postings:Map<string,Set<string>>;allProductIds:Set<string>;productNames:Map<string,string[]>;variantLabels:Map<string,{id:string;labels:string[]}[]>;productCategories:Map<string,string>;productChefs:Map<string,string>;revision:string;phrases:Map<string,CatalogEntity[]>;tokens:Set<string>;maxWords:number;entries:Entry[];first:Map<string,Entry[]>;joined:Map<string,Entry[]>;forms:Map<string,Set<string>>;phonetics:Map<string,Set<string>>;partial:Map<string,CatalogEntity>;partialCategories:Map<string,CatalogEntity>;categoryPhonetics:Map<string,string[]>;tokenPhonetics:Map<string,string[]>;buckets:Map<string,string[]>;spans:Map<string,CatalogSpan[]>};
let cached:{signature:string;index:CatalogIndex}|undefined;
const append=<T>(m:Map<string,T[]>,key:string,value:T)=>m.set(key,[...(m.get(key)||[]),value]);
const reserve=new Set([...Object.values(textureVocabulary).flat(),...'veg non nonveg vegetarian vegan sweet sour spicy mild hot cold without with no low free less more only under above and or the a an in from of to dish food'.split(' ')]);
/** Index identity only. Eligibility and prices are always read from current products. */
export function buildCatalogIndex(products:Product[],chefs:Chef[],categories:Category[],vocabulary?:ReviewedVocabulary):CatalogIndex {
 const allowed=new Set(chefs.map(c=>c.id)),reviewed=validateReviewedVocabulary(vocabulary);
 const signature=JSON.stringify([products.filter(p=>allowed.has(p.chefId)).map(p=>[p.id,p.chefId,p.name,p.categoryId,p.variants?.map(v=>[v.id,v.name,v.displayName,v.isActive])]),chefs.map(c=>[c.id,c.name]),categories.map(c=>[c.id,c.name]),reviewed]);
 if(cached?.signature===signature)return cached.index;
 const phrases=new Map<string,CatalogEntity[]>(),tokens=new Set<string>();let maxWords=1;
 const add=(kind:CatalogEntity['kind'],name:string,id:string)=>{if(typeof name!=='string')return;const key=canonicalDishName(name);if(!key)return;const words=key.split(' ');maxWords=Math.max(maxWords,words.length);words.forEach(t=>tokens.add(t));const rows=phrases.get(key)||[];const entity=rows.find(r=>r.kind===kind);if(entity)entity.ids.push(id);else rows.push({kind,name:key,ids:[id]});phrases.set(key,rows);};
 for(const p of products)if(allowed.has(p.chefId)){add('dish',p.name,p.id);for(const v of p.variants||[])if(v.isActive)add('dish',p.name+' '+(v.displayName||v.name),p.id);}
 for(const c of chefs)add('restaurant',c.name,c.id);for(const c of categories)add('category',c.name,c.id);

 // Meaningful contiguous restaurant references are catalog-derived. A short
 // reference scopes only one canonical name family; ambiguous shared suffixes
 // never select one restaurant or silently combine unrelated kitchens.
 const restaurantReferences=new Map<string,CatalogEntity>(),ambiguousReferences=new Set<string>();
 for(const [full,entities]of phrases)for(const entity of entities.filter(e=>e.kind==='restaurant')){const words=full.split(' ').slice(0,20);
  for(let start=0;start<words.length;start++)for(let size=2;size<=Math.min(6,words.length-start);size++){
   const part=words.slice(start,start+size);if(part.some(t=>reserve.has(t)||conversationalToken(t)))continue;
   const key=part.join(' ');if(key===full||ambiguousReferences.has(key))continue;
   const previous=restaurantReferences.get(key);if(previous&&previous.name!==full){restaurantReferences.delete(key);ambiguousReferences.add(key);}else restaurantReferences.set(key,entity);
  }
 }
 const aliasKeys=new Set<string>();
 for(const alias of reviewed?.aliases||[]){
  const kind=alias.kind==='product'?'dish':alias.kind;
  const targets=kind==='dish'?products.filter(p=>allowed.has(p.chefId)&&alias.targetIds.includes(p.id)).map(p=>({kind,name:canonicalDishName(p.name),ids:[p.id]})):[...phrases.values()].flat().filter(e=>e.kind===kind&&e.ids.some(id=>alias.targetIds.includes(id)));
  const names=new Set(targets.map(e=>e.name));if(names.size!==1)continue;
  const key=canonicalDishName(alias.term);if(phrases.has(key))continue; // Existing exact identity always wins.
  const ids=[...new Set(targets.flatMap(e=>e.ids).filter(id=>alias.targetIds.includes(id)))];if(!ids.length)continue;
  phrases.set(key,[{kind,name:targets[0].name,ids}]);aliasKeys.add(key);key.split(' ').forEach(t=>tokens.add(t));maxWords=Math.max(maxWords,key.split(' ').length);
 }

 const entries:Entry[]=[],first=new Map<string,Entry[]>(),joined=new Map<string,Entry[]>(),forms=new Map<string,Set<string>>(),phonetics=new Map<string,Set<string>>(),partial=new Map<string,CatalogEntity>(),partialCategories=new Map<string,CatalogEntity>(),buckets=new Map<string,string[]>();
 for(const token of tokens){const key=catalogTokenKey(token),ph=phoneticKey(token);forms.set(key,new Set([...(forms.get(key)||[]),token]));if(ph.length>=2)phonetics.set(ph,new Set([...(phonetics.get(ph)||[]),token]));const singularPh=phoneticKey(catalogTokenKey(token));if(singularPh.length>=1)phonetics.set(singularPh,new Set([...(phonetics.get(singularPh)||[]),token]));append(buckets,token[0]+':'+token.length,token);}
 for(const [name,entities]of phrases){const words=name.split(' '),entry={words,entities};entries.push(entry);append(first,words[0],entry);append(joined,words.join(''),entry);
  for(const entity of entities.filter(e=>e.kind==='dish'&&!aliasKeys.has(name)))for(const token of words)if(token.length>=3&&!reserve.has(token)){const key=catalogTokenKey(token),row=partial.get(key)||{kind:'dish' as const,name:token,ids:[]};row.ids=[...new Set([...row.ids,...entity.ids])];partial.set(key,row);}
  for(const entity of entities.filter(e=>e.kind==='category'&&!aliasKeys.has(name)))for(const token of words)if(token.length>=3&&!reserve.has(token)){const key=catalogTokenKey(token),row=partialCategories.get(key)||{kind:'category' as const,name:token,ids:[]};row.ids=[...new Set([...row.ids,...entity.ids])];partialCategories.set(key,row);}
 }
 const tokenPhonetics=new Map<string,string[]>();
 for(const key of phonetics.keys())if(key.length>=3)append(tokenPhonetics,key[0]+':'+key.length,key);
 const categoryPhonetics=new Map<string,string[]>();
 for(const entity of partialCategories.values()){const ph=phoneticKey(entity.name);if(ph.length>=3)append(categoryPhonetics,ph[0]+':'+ph.length,entity.name);}
 const categoryLabels=new Map(categories.map(c=>[c.id,c.name.replace(/\s*\([^)]*\)\s*/g,' ')]));
 const cuisineAliases=new Map<string,Entry[]>();
 for(const [cuisine,aliases]of Object.entries(cuisineVocabulary)){
  const ids=[...categoryLabels].filter(([,label])=>aliases.some(alias=>(' '+canonicalDishName(label)+' ').includes(' '+canonicalDishName(alias)+' '))).map(([id])=>id);
  if(ids.length)for(const alias of aliases){const words=canonicalDishName(alias).split(' ');append(cuisineAliases,words[0],{words,entities:[{kind:'category',name:canonicalDishName(cuisine),ids}]});}
 }
 const postings=new Map<string,Set<string>>(),allProductIds=new Set<string>(),productNames=new Map<string,string[]>(),variantLabels=new Map<string,{id:string;labels:string[]}[]>(),productCategories=new Map<string,string>(),productChefs=new Map<string,string>();
 for(const p of products)if(allowed.has(p.chefId)){
  allProductIds.add(p.id);productCategories.set(p.id,p.categoryId);productChefs.set(p.id,p.chefId);
  const names=[p.name,...(p.variants||[]).filter(v=>v.isActive).map(v=>p.name+' '+(v.displayName||v.name))].map(canonicalDishName);productNames.set(p.id,names);
  if(p.hasVariants)variantLabels.set(p.id,(p.variants||[]).map(v=>({id:v.id,labels:[...new Set([v.name,v.displayName].filter((label):label is string=>!!label).map(canonicalDishName).filter(Boolean))]})));
  for(const token of new Set(names.flatMap(n=>n.split(' ')))){const key=catalogTokenKey(token),ids=postings.get(key)||new Set<string>();ids.add(p.id);postings.set(key,ids);}
 }
 // Stable non-cryptographic revision labels content, never authenticates it.
 let hash=2166136261;for(let i=0;i<signature.length;i++)hash=Math.imul(hash^signature.charCodeAt(i),16777619);
 const revision='catalog-'+(hash>>>0).toString(16);
 const index={restaurantReferences,categoryLabels,cuisineAliases,postings,allProductIds,productNames,variantLabels,productCategories,productChefs,revision,phrases,tokens,maxWords,entries,first,joined,forms,phonetics,partial,partialCategories,categoryPhonetics,tokenPhonetics,buckets,spans:new Map<string,CatalogSpan[]>()};cached={signature,index};return index;
}
/** Scope one exact dish reference to an explicitly adjacent catalog size.
 * A literal longer dish name wins, and several distinct dishes leave scope to
 * the existing list parser. Prices, stock and metadata are never indexed here.
 */
const variantSizeAliases=[
 ['half','aadha','adha','aadhi','आधा','आधी'],
 ['full','poora','pura','poori','पूरा','पूरी'],
];
function alternateSizeLabels(label:string){
 const family=variantSizeAliases.find(group=>group.includes(label));
 return family?.filter(value=>value!==label)||[];
}

export function exactVariantScope(text:string,spans:CatalogSpan[],index:CatalogIndex) {
 if(!index.variantLabels.size)return;
 const tokens=canonicalDishName(normalizeSearchInput(text).unicode).split(' ');
 const bases=spans.filter(span=>span.match==='exact'&&span.entity.kind==='dish'&&
  span.entity.ids.some(id=>index.productNames.get(id)?.[0]===span.entity.name));
 if(!bases.length||new Set(bases.map(span=>span.entity.name)).size!==1)return;
 const selected=new Map<string,Set<string>>();
 const anchors:CatalogSpan[]=[];
 for(const span of bases)for(const id of span.entity.ids){
  if(index.productNames.get(id)?.[0]!==span.entity.name)continue;
  const variants=index.variantLabels.get(id)||[];
  for(const variant of variants)for(const label of variant.labels.flatMap(value=>[value,...alternateSizeLabels(value).filter(alias=>!variants.some(other=>other.labels.includes(alias)))])){
   const length=label.split(' ').length;
   const prefix=span.start>=length&&tokens.slice(span.start-length,span.start).join(' ')===label;
   const possessive=/^(?:ka|ki|ke|का|की|के)$/u.test(tokens[span.end]||'');
   const suffixStart=span.end+Number(possessive);
   const suffix=tokens.slice(suffixStart,suffixStart+length).join(' ')===label;
   const coversAll=(start:number,end:number)=>spans.every(candidate=>candidate.start>=start&&candidate.end<=end);
   const range=prefix&&coversAll(span.start-length,span.end)?[span.start-length,span.end]:
    suffix&&coversAll(span.start,suffixStart+length)?[span.start,suffixStart+length]:undefined;
   if(range){
    const [start,end]=range;
    anchors.push({...span,start,end});
    const ids=selected.get(id)||new Set<string>();
    ids.add(variant.id);
    selected.set(id,ids);
   }
  }
 }
 if(selected.size)return {ids:Object.fromEntries([...selected].map(([id,ids])=>[id,[...ids]])),anchors};
}

export function catalogSpans(text:string,index:CatalogIndex):CatalogSpan[]{
 const canonical=canonicalDishName(normalizeSearchInput(text).unicode);const prior=index.spans.get(canonical);if(prior)return prior;
 const tokens=canonical.split(' ').slice(0,200),found:CatalogSpan[]=[];
 const put=(start:number,end:number,entity:CatalogEntity,match:CatalogSpan['match'])=>{if(!found.some(s=>s.start===start&&s.end===end&&s.entity.kind===entity.kind&&s.entity.name===entity.name))found.push({start,end,entity,match});};
 // Exact names first; dynamic spelling/plural forms never override an exact name.
 for(let start=0;start<tokens.length;start++)for(let size=Math.min(index.maxWords,tokens.length-start);size>=1;size--){for(const entity of index.phrases.get(tokens.slice(start,start+size).join(' '))||[])put(start,start+size,entity,'exact');}

 for(let start=0;start<tokens.length;start++)for(let size=Math.min(6,tokens.length-start);size>=2;size--){const entity=index.restaurantReferences.get(tokens.slice(start,start+size).join(' '));
  if(entity&&!found.some(s=>s.match==='exact'&&s.start<=start&&s.end>=start+size))put(start,start+size,entity,'partial');
 }
 const candidates=(token:string,position:number)=>{const result=new Map<string,CatalogSpan['match']>();if(conversationalToken(token)&&!(vocativeToken(token)&&position>0)&&!found.some(s=>s.match==='exact'&&s.start<=position&&s.end>position))return result;if(index.tokens.has(token)){result.set(token,'exact');return result;}
  if(unresolvedFoodModifiers.has(token)||token.length>MAX_FUZZY_TOKEN_LENGTH)return result;
  if(new Set('main mai मैं mein me kya hai hain ki ka ke se ko mein mujhe mujko please show tell find under above with without and or ya aur में क्या है हैं के की का से को मुझे बताओ दिखाओ'.split(' ')).has(token))return result;
  for(const t of index.forms.get(catalogTokenKey(token))||[])result.set(t,'inflection');
  // English plural /z/ is often transcribed as final ज/ज़ in Hindi speech.
  // Accept only when the derived singular resolves to one catalog form family.
  if(/[जज़]़?$/.test(token)){
   const singular=phoneticKey(token.replace(/[जज़]़?$/,'')),matches=[...(index.phonetics.get(singular)||[])].filter(t=>nameSimilarity(romanize(token.replace(/[जज़]़?$/,'')),catalogTokenKey(t))>=.8);
   if(singular.length>=1&&new Set(matches.map(catalogTokenKey)).size===1)for(const t of matches)result.set(t,'inflection');
  }

  const ph=index.phonetics.get(phoneticKey(token));if(ph&&ph.size<=4&&(token.length>=4||/[\u0900-\u097f]/.test(token)))for(const t of ph)if(/[\u0900-\u097f]/.test(token)||nameSimilarity(token,t)>=.70)if(!result.has(t))result.set(t,'phonetic');
  // Bounded cross-script category candidates. One phonetic edit must resolve
  // to a unique catalog family; exact entities always take precedence.
  if(!result.size&&/[\u0900-\u097f]/.test(token)){
   const key=phoneticKey(token),near:string[]=[];let work=0;
   if(key.length>=4)for(let length=key.length-1;length<=key.length+1;length++)for(const t of index.categoryPhonetics.get(key[0]+':'+length)||[]){if(++work>96)break;if(nameSimilarity(key,phoneticKey(t))>=.75)near.push(t);}
   if(new Set(near.map(catalogTokenKey)).size===1)for(const t of near)result.set(t,'phonetic');
  }
  // One conservative consonant edit may repair cross-script nasal/ASR
  // variants, but only a unique catalog token family may survive. No recipe
  // property or unresolved adjective is reclassified by this identity path.
  if(!result.size&&/[\u0900-\u097f]/.test(token)){
   const key=phoneticKey(token),near:string[]=[];let work=0;
   if(key.length>=4)for(let length=key.length-1;length<=key.length+1;length++)for(const other of index.tokenPhonetics.get(key[0]+':'+length)||[]){if(++work>128)break;if(nameSimilarity(key,other)>=.75)near.push(...(index.phonetics.get(other)||[]));}
   if(new Set(near.map(catalogTokenKey)).size===1)for(const t of near)result.set(t,'phonetic');
  }
  if(!result.size&&token.length>=4){let work=0;for(let length=token.length-1;length<=token.length+1;length++)for(const t of index.buckets.get(token[0]+':'+length)||[]){if(++work>96)break;if(nameSimilarity(token,t)>=.80)result.set(t,'fuzzy');}}
  return result;
 };
 const alternatives=tokens.map(candidates);
 for(let start=0;start<tokens.length;start++){
  const local:CatalogSpan[]=[];let work=0;
  for(const [head]of alternatives[start])for(const entry of index.first.get(head)||[]){if(++work>256)break;const size=entry.words.length;if(start+size>tokens.length||size===1&&vocativeToken(tokens[start])&&!found.some(s=>s.match==='exact'&&s.start<=start&&s.end>start))continue;
   let changed=0,kind:CatalogSpan['match']='exact';const compatible=entry.words.every((word,i)=>{const m=alternatives[start+i].get(word);if(!m)return false;if(m!=='exact'){changed++;kind=m;}return true;});
   if(compatible&&changed>0&&((kind as CatalogSpan['match'])==='phonetic'||changed<=1))for(const entity of entry.entities)local.push({start,end:start+size,entity,match:kind});
  }
  for(const row of local){const peers=local.filter(s=>s.end===row.end&&s.entity.kind===row.entity.kind);if(new Set(peers.map(p=>p.entity.name)).size===1&&!found.some(s=>s.start===start&&s.end===row.end&&s.entity.kind===row.entity.kind))put(start,row.end,row.entity,row.match);}
  for(let size=2;size<=Math.min(index.maxWords+1,tokens.length-start,12);size++){const entries=index.joined.get(tokens.slice(start,start+size).join(''))||[];if(entries.length===1&&entries[0].words.length!==size)for(const entity of entries[0].entities)put(start,start+size,entity,'inflection');}
  // Partial names aggregate all catalog offerings; never scope a restaurant by one token.
  if(!found.some(s=>s.start<=start&&s.end>start&&s.entity.kind==='dish')&&!reserve.has(tokens[start])&&(!vocativeToken(tokens[start])||found.some(s=>s.match==='exact'&&s.start<=start&&s.end>start))){
   const keys=new Set([...alternatives[start].entries()].filter(([,m])=>m!=='phonetic'||tokens.length===1||/[\u0900-\u097f]/.test(tokens[start])&&(phoneticKey(tokens[start]).length>=3||phoneticKey(tokens[start]).length>=2&&[...alternatives[start].keys()].every(t=>nameSimilarity(romanize(tokens[start]).replace(/a$/,''),catalogTokenKey(t))>=.8))).map(([t])=>catalogTokenKey(t)));if(keys.size===1){const entity=index.partial.get([...keys][0]);if(entity)put(start,start+1,entity,'partial');const category=index.partialCategories.get([...keys][0]);if(category)put(start,start+1,category,'partial');}
  }
 }
 // Adjacent category words compose by intersection, not union. A partial
 // multi-word section such as a menu label with a trailing descriptor retains
 // its modifier instead of broadening to every section sharing the final word.
 const categoryParts=found.filter(s=>s.entity.kind==='category').sort((a,b)=>a.start-b.start||b.end-a.end);
 for(const part of categoryParts){let end=part.end,ids=new Set(part.entity.ids),words=[part.entity.name];
  while(true){const next=categoryParts.filter(s=>s.start===end&&s.entity.ids.some(id=>ids.has(id))).sort((a,b)=>b.end-a.end)[0];if(!next)break;
   ids=new Set([...ids].filter(id=>next.entity.ids.includes(id)));end=next.end;words.push(next.entity.name);
  }
  if(end>part.end&&ids.size)put(part.start,end,{kind:'category',name:words.join(' '),ids:[...ids]},'partial');
 }
 // Cuisine aliases express a category reference, never a product recipe fact.
 // A fully matched menu section remains more specific than a contained cuisine.
 for(let start=0;start<tokens.length;start++)for(const entry of index.cuisineAliases.get(tokens[start])||[]){const words=entry.words;if(start+words.length>tokens.length)continue;
  if(words.every((w,i)=>tokens[start+i]===w)&&!found.some(s=>s.entity.kind==='dish'&&s.start<=start&&s.end>=start+words.length)&&!found.some(s=>s.entity.kind==='category'&&s.match==='exact'&&s.start<=start&&s.end>=start+words.length))for(const entity of entry.entities)put(start,start+words.length,entity,'partial');
 }
 const result=found.filter(span=>!found.some(other=>other.entity.kind===span.entity.kind&&other.start<=span.start&&other.end>=span.end&&other.end-other.start>span.end-span.start));
 if(index.spans.size>=128)index.spans.clear();index.spans.set(canonical,result);return result;
}

/** Optional platform phrase hints from current catalog only; bounded and stable. */
export function catalogSpeechHints(index:CatalogIndex){
 const result:string[]=[];let chars=0;
 for(const entries of index.phrases.values())for(const entity of entries){if(result.length>=96||chars+entity.name.length>4000)return result;if(entity.name.length<=80&&!result.includes(entity.name)){result.push(entity.name);chars+=entity.name.length;}}
 return result;
}
