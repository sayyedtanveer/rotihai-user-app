import {countWords} from './foodVocabulary';
import type {CatalogSpan} from './catalogIndex';
/** Parse counts only adjacent to an evidenced catalog identity, after prices. */
export function quantityConstraints(remaining:string,tokens:string[],spans:CatalogSpan[],pricePresent:boolean,unitPrice=false){
 let quantity:number|undefined,servings:number|undefined,unresolved:string|undefined;const evidence:{start:number;end:number;text:string;kind:string;value:string}[]=[];
 const offsets=tokens.map((_,i)=>tokens.slice(0,i).join(' ').length+(i?1:0));
 const anchors=spans.filter(s=>s.entity.kind==='dish'||s.entity.kind==='category');
 for(const m of remaining.matchAll(/([\p{L}\p{M}]+|\d+)\s+(?:people|persons?|log|लोग|लोगों|जन)(?![\p{L}\p{M}])/gu)){
  const number=/^\d/.test(m[1])?Number(m[1]):countWords[m[1]];if(number===undefined)continue;
  if(anchors.some(a=>offsets[a.start]<=m.index!&&offsets[a.end-1]+tokens[a.end-1].length>=m.index!+m[0].length))continue;
  servings=number;evidence.push({start:m.index!,end:m.index!+m[0].length,text:m[0],kind:'servings',value:String(number)});
  remaining=remaining.slice(0,m.index!)+' '.repeat(m[0].length)+remaining.slice(m.index!+m[0].length);
 }

 const consumeQuantity=(raw:string,start:number,end:number)=>{
  const number=/^\d/.test(raw)?Number(raw.replace('p','.')):countWords[raw];if(number===undefined)return;
  if(anchors.some(a=>offsets[a.start]<=start&&offsets[a.end-1]+tokens[a.end-1].length>=end)||evidence.some(e=>start<e.end&&end>e.start))return;
  if(!Number.isSafeInteger(number)||number<1||number>1000)unresolved='Please specify a whole item quantity from 1 to 1000.';
  else if(quantity!==undefined&&quantity!==number)unresolved='Please search one quantity at a time, or clarify which quantity belongs to each food.';else quantity=number;
  evidence.push({start,end,text:remaining.slice(start,end),kind:'quantity',value:String(number)});remaining=remaining.slice(0,start)+' '.repeat(end-start)+remaining.slice(end);
 };
 for(const span of anchors){
  const end=offsets[span.start],prefix=remaining.slice(0,end),m=prefix.match(/(?:^|\s)([\p{L}\p{M}]+|\d+(?:p\d+)?)\s+(?:(?:pieces?|pcs|plates?|portions?|items?|पीस|प्लेट|आइटम)\s+(?:of\s+)?)?$/u);
  if(!m)continue;const raw=m[1],number=/^\d/.test(raw)?Number(raw.replace('p','.')):countWords[raw];if(number===undefined)continue;
  const start=prefix.lastIndexOf(raw);if(anchors.some(a=>offsets[a.start]<=start&&offsets[a.end-1]+tokens[a.end-1].length>=end))continue;if(evidence.some(e=>e.start===start))continue;
  consumeQuantity(raw,start,end);
 }
 // Postposed counts require an explicit item unit. A bare trailing number can
 // be a price or a catalog modifier and is never silently treated as quantity.
 for(const span of anchors){const start=offsets[span.end-1]+tokens[span.end-1].length,tail=remaining.slice(start),m=tail.match(/^\s+(?:(?:ke|ka|ki|के|का|की)\s+)?([\p{L}\p{M}]+|\d+(?:p\d+)?)\s+(?:pieces?|pcs|plates?|portions?|items?|पीस|प्लेट|आइटम)(?![\p{L}\p{M}])/u);if(m)consumeQuantity(m[1],start,start+m[0].length);}
 // A bare postposed count needs a request predicate: do/दो alone can mean give.
 for(const span of anchors){const start=offsets[span.end-1]+tokens[span.end-1].length,tail=remaining.slice(start),m=tail.match(/^\s+(?:(?:ke|ka|ki|के|का|की)\s+)?([\p{L}\p{M}]+|\d+(?:p\d+)?)\s+(?:chahiye|chahie|चाहिए|चाहिये|please|requested|needed)(?![\p{L}\p{M}])/u);if(m)consumeQuantity(m[1],start,start+m[0].length);}
 const protectedPositions=new Set(anchors.flatMap(a=>Array.from({length:a.end-a.start},(_,i)=>a.start+i))),scope=tokens.filter((_,i)=>!protectedPositions.has(i)).join(' ');
 const totalMention=/(?:^|\s)(?:total|combined|altogether|kul|milakar|मिलाकर|कुल|दोनों\s+का|dono\s+ka)(?=\s|$)/u.test(scope);
 if(pricePresent&&totalMention&&quantity===undefined)unresolved='Please specify the item quantity for the total food budget.';
 if(pricePresent&&totalMention&&unitPrice)unresolved='Please clarify whether the price limit is per item or for the total quantity.';
 return {remaining,quantity,servings,priceBasis:quantity!==undefined&&pricePresent&&!unitPrice?'quantity' as const:undefined,evidence,unresolved};
}
