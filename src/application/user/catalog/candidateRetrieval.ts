import {catalogSpans,type CatalogIndex,type CatalogEntity} from './catalogIndex';
import type {CravingIntent} from './cravingRules';
import {canonicalDishName,catalogTokenKey,nameSimilarity,dishNameScore,MAX_FUZZY_TOKEN_LENGTH} from './dishNameSearch';
import {phoneticKey,romanize} from './catalogPhonetics';
const intersect=(a:Set<string>,b:Set<string>)=>a.size<=b.size?new Set([...a].filter(id=>b.has(id))):new Set([...b].filter(id=>a.has(id)));
/** Computational shortlist only. The original matcher still enforces every constraint. */
export function retrieveCatalogCandidates(intent:CravingIntent,index:CatalogIndex){
 const choices=intent.catalogOptions||intent.dishOptions?.map(words=>({groups:words.map(t=>[t]),categoryIds:[] as string[]}))||[{groups:intent.groups,categoryIds:[] as string[]}];
 const output=new Set<string>();let work=0;
 for(const choice of choices){let ids:Set<string>|undefined;
  for(const token of choice.groups.flatMap(g=>canonicalDishName(g[0]).split(' ')).filter(Boolean)){
   const key=catalogTokenKey(token);let found=new Set(index.postings.get(key)||[]);
   // Bound fuzzy expansion by first-letter/length buckets, preserving all exact IDs.
   if(!found.size&&token.length>=4&&token.length<=MAX_FUZZY_TOKEN_LENGTH)for(let size=token.length-1;size<=token.length+1;size++)for(const other of index.buckets.get(token[0]+':'+size)||[]){if(++work>384)break;if(nameSimilarity(token,other)>=.70)for(const id of index.postings.get(catalogTokenKey(other))||[])found.add(id);}
   ids=ids?intersect(ids,found):found;if(!ids.size)break;
  }
  for(const id of ids||index.allProductIds)if(!choice.categoryIds.length||choice.categoryIds.includes(index.productCategories.get(id)||''))output.add(id);
 }
 return {ids:output,work};
}
/** Independent bounded name scan for zero/low primary retrieval. It neither
 * reparses nor relaxes the user's restrictions and cannot produce new products. */
export function recoverCatalogCandidates(intent:CravingIntent,index:CatalogIndex,maxProducts=2000){
 const ids=new Set<string>();let work=0;
 const choices=intent.catalogOptions||intent.dishOptions?.map(words=>({groups:words.map(t=>[t]),categoryIds:[] as string[]}))||[{groups:intent.groups,categoryIds:[] as string[]}];
 if(!intent.groups.length&&!intent.catalogOptions&&!intent.dishOptions)return {ids,work,truncated:false};
 for(const [id,names]of index.productNames){if(++work>maxProducts)break;
  if(choices.some(choice=>(!choice.categoryIds.length||choice.categoryIds.includes(index.productCategories.get(id)||''))&&names.some(name=>dishNameScore(choice.groups,name,undefined,.70)!==null)))ids.add(id);
 }
 return {ids,work:Math.min(work,maxProducts),truncated:work>maxProducts};
}
/** Correction is a question, not a confirmed identity. Exact/different known
 * catalog terms win. Short ambiguous sounds never trigger automatic recovery. */
export function catalogCorrection(query:string,index:CatalogIndex,interpretedEntities?:{entity:CatalogEntity}[]){
 const phraseTokens=canonicalDishName(query).split(' ').filter(Boolean);
 const interpretedNames=interpretedEntities&&new Set(interpretedEntities.filter(e=>e.entity.kind==='dish').map(e=>e.entity.name));
 const phraseOptions=catalogSpans(query,index).filter(s=>s.entity.kind==='dish'&&s.match!=='exact'&&s.match!=='inflection'&&(!interpretedNames||interpretedNames.has(s.entity.name))).filter(s=>{
  const observed=phraseTokens.slice(s.start,s.end),target=s.entity.name.split(' ');
  // Cross-script transliteration alone is not a spelling mistake. Identity words
  // that already exist in the catalog are never replaced by a different food.
  return observed.length===target.length&&observed.some((w,i)=>/^[a-z]+$/.test(w)&&!index.tokens.has(w)&&catalogTokenKey(w)!==catalogTokenKey(target[i])&&nameSimilarity(w,target[i])>=.75);
 });
 const names=new Set(phraseOptions.map(s=>s.entity.name));
 if(names.size===1){const best=phraseOptions[0],observed=phraseTokens.slice(best.start,best.end).join(' ');return {suggestedIdentity:best.entity.name[0].toUpperCase()+best.entity.name.slice(1),confidence:nameSimilarity(observed,best.entity.name),method:'bounded-catalog-phrase-spelling',requiresConfirmation:true,productIds:best.entity.ids.slice(0,20)};}
 const tokens=canonicalDishName(query).split(' ').filter(Boolean);if(interpretedEntities?.some(e=>e.entity.kind!=='dish')||tokens.length!==1||tokens[0].length<4||tokens[0].length>MAX_FUZZY_TOKEN_LENGTH||index.tokens.has(tokens[0]))return;
 const word=tokens[0],roman=romanize(word).replace(/a$/,''),choices:{name:string;score:number;ids:string[]}[]=[];let work=0;
 for(const [key,entity]of index.partial){if(++work>512)break;if(entity.name.length<3)continue;
  const score=nameSimilarity(roman,catalogTokenKey(entity.name));
  if(score>=.8&&(word[0]===entity.name[0]||phoneticKey(word)===phoneticKey(entity.name)))choices.push({name:entity.name,score,ids:entity.ids});
 }
 choices.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));const best=choices[0];
 if(!best||choices[1]&&best.score-choices[1].score<.12)return;
 return {suggestedIdentity:best.name[0].toUpperCase()+best.name.slice(1),confidence:best.score,method:'bounded-catalog-spelling',requiresConfirmation:true,productIds:best.ids.slice(0,20)};
}
