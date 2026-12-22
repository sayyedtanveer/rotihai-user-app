import {dishAliases} from './dishAliases';

export const DEFAULT_NAME_THRESHOLD = 0.70;
export const MAX_FUZZY_TOKEN_LENGTH = 64;
export function normalizeDishName(value:string):string {
 return value.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c)))
  .replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
}
const singleAliases=new Map<string,string>();
const phraseAliases:{key:string;value:string}[]=[];
for(const [key,values]of Object.entries(dishAliases))for(const value of values){
 const normalized=normalizeDishName(value);
 if(normalized.includes(' '))phraseAliases.push({key,value:normalized});
 else singleAliases.set(normalized,key);
}
phraseAliases.sort((a,b)=>b.value.length-a.value.length);
export function canonicalDishName(value:string):string {
 let text=' '+normalizeDishName(value)+' ';
 for(const alias of phraseAliases)text=text.split(' '+alias.value+' ').join(' '+alias.key+' ');
 return text.trim().split(' ').map(token=>singleAliases.get(token)||token).join(' ');
}
/** Productive inflection/orthographic keys, only compared against catalog tokens. */
export function catalogTokenKey(token:string){let key=token;if(key.length>4&&key.endsWith('ies'))key=key.slice(0,-3)+'y';else if(key.length>3&&key.endsWith('s')&&!/(ss|us|is)$/.test(key))key=key.slice(0,-1);if(key.length>4)key=key.replace(/(?:ie|y)$/,'i');return key;}
// Normalized Levenshtein similarity, bounded by the parser's 300-character input.
export function nameSimilarity(a:string,b:string):number {
 if(a===b)return 1;
 if(!a||!b)return 0;
 let row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  const next=[i];
  for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));
  row=next;
 }
 return 1-row[b.length]/Math.max(a.length,b.length);
}
const identities=new Set(Object.keys(dishAliases));
const categories=new Set(['dessert','snack']);
/** null means identity mismatch. Each query token needs distinct name-token coverage.
 * Category-only browsing is exact and limited to the existing generic meal groups.
 * Descriptions never supply dish identity or verified attributes.
 */
export function dishNameScore(groups:string[][],name:string,category:string|undefined,threshold=DEFAULT_NAME_THRESHOLD):number|null {
 if(!Number.isFinite(threshold)||threshold<0||threshold>1)throw new RangeError('Name threshold must be between 0 and 1');
 if(!groups.length)return 0;
 const query=groups.map(g=>canonicalDishName(g[0])).join(' ');
 const target=canonicalDishName(name);
 const wanted=[...new Set(query.split(' ').filter(Boolean))];
 const available=[...new Set(target.split(' ').filter(Boolean))];
 const categoryTokens=canonicalDishName(category||'').split(' ');
 let total=0;
 // Exact known identities first, then long tokens before short ambiguous ones.
 wanted.sort((a,b)=>Number(identities.has(b))-Number(identities.has(a))||b.length-a.length||a.localeCompare(b));
 for(const token of wanted){
  let index=available.findIndex(t=>catalogTokenKey(t)===catalogTokenKey(token)),score=1;
  if(index<0&&categories.has(token)&&categoryTokens.includes(token)){total+=1;continue;}
  if(index<0){
   score=0;
   for(let i=0;i<available.length;i++){
    const candidate=available[i];
    // Known different foods cannot collapse into one another (e.g. roti/rice).
    if(identities.has(token)&&identities.has(candidate)&&token!==candidate)continue;
    if(token.length<4||candidate.length<4||token.length>MAX_FUZZY_TOKEN_LENGTH||candidate.length>MAX_FUZZY_TOKEN_LENGTH)continue;
    const similarity=nameSimilarity(token,candidate);
    if(similarity>score){score=similarity;index=i;}
   }
  }
  if(index<0||score<threshold)return null;
  available.splice(index,1);total+=score;
 }
 const coverage=total/wanted.length;
 // Full canonical name > exact partial tokens > fuzzy; deterministic tie breaks in caller.
 return (coverage===1&&available.length===0?3:coverage===1?2:1)+coverage;
}
