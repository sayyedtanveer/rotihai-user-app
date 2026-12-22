import type {PriceConstraint} from './priceConstraints';
import type {CravingIntent} from './cravingRules';
import type {CatalogEntity} from './catalogIndex';
export type SearchInterpretation={
 intent:string;softPreferences?:CravingIntent['requirements'];entities:{start:number;end:number;entity:CatalogEntity}[];scope:{restaurantIds:string[];categoryIds:string[]};
 constraints:{diet?:'veg'|'nonveg';price?:{operator:'lte';value:number}|({operator:'interval'}&PriceConstraint);requirements:CravingIntent['requirements'];rejectedIdentities:string[]};
 evidence:{canonicalSource:string;spans:unknown[];roles:unknown[]};unresolved:string[];ambiguity?:string;confidence:'anchored'|'scoped'|'unresolved';unresolvedRole?:'request-framing'|'meaningful-modifier'|'unknown';
};
/** One merge policy: contradictory evidence blocks retrieval, never last-wins. */
export function finalizeInterpretation(intent:CravingIntent){
 const requirements=[...new Map(intent.requirements.map(r=>[r.kind+':'+r.value,r])).values()];intent.requirements=requirements;
 if(requirements.some(r=>(r.kind==='ingredient'||r.kind==='exclusion')&&requirements.some(s=>s.value===r.value&&s.kind!==r.kind&&(s.kind==='ingredient'||s.kind==='exclusion'))))intent.clarification='Your ingredient requirements conflict. Please clarify.';
 if(intent.excludedDishes?.some(n=>intent.groups.length>0&&n.split(' ').every(t=>intent.groups.some(g=>g[0]===t))))intent.clarification='The same food is both requested and rejected. Please clarify.';
 return intent;
}
