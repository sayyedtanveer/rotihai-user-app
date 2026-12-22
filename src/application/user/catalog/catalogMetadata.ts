import type {Product} from '../../../core/api/models';

export type PublicCatalogMetadata = {
 schemaVersion:1;revision:number;reviewedRevision:number;reviewStatus:'verified';productId:string;
 discovery:{cuisine?:string|null;tasteTags?:string[]|null;spiceLevel?:string|null;dishType?:string|null;foodStyle?:string|null};
 defaultPreparation:Partial<Record<'noAddedSugar'|'lowSugar'|'noAddedSalt'|'lowSalt'|'noAddedOil'|'lowOil'|'vegan','YES'|'NO'|'UNKNOWN'>>;
 scope:{base:boolean;variantIds:string[]};
};
const vocabulary:Record<string,readonly string[]>={cuisine:['Maharashtrian','Punjabi','North Indian','South Indian','Gujarati','Indo-Chinese','Other'],tasteTags:['sweet','sour','spicy','savoury'],spiceLevel:['none','mild','medium','hot'],dishType:['breakfast','main','snack','dessert','beverage'],foodStyle:['home-style','street-style']};
// Trust only the versioned public review contract. Unknown/malformed payloads fail closed.
export function applicableMetadata(product:Product,variantId?:string):PublicCatalogMetadata|undefined{
 const m=product.catalogMetadata;
 if(!m||m.schemaVersion!==1||m.reviewStatus!=='verified'||m.productId!==product.id||!Number.isSafeInteger(m.revision)||m.revision<1||m.reviewedRevision!==m.revision)return;
 if(!m.scope||typeof m.scope.base!=='boolean'||!Array.isArray(m.scope.variantIds)||m.scope.variantIds.length>100||!m.scope.variantIds.every(id=>typeof id==='string'&&id.length>0&&id.length<=128)||new Set(m.scope.variantIds).size!==m.scope.variantIds.length)return;
 if(variantId?!m.scope.variantIds.includes(variantId):product.hasVariants||!m.scope.base)return;
 if(!m.discovery||typeof m.discovery!=='object'||!m.defaultPreparation||typeof m.defaultPreparation!=='object')return;
 for(const [key,value]of Object.entries(m.discovery)){
  if(!(key in vocabulary))return;
  if(value==null)continue;
  if(key==='tasteTags'){if(!Array.isArray(value)||value.length>4||!value.every(v=>vocabulary[key].includes(v))||new Set(value).size!==value.length)return;}
  else if(typeof value!=='string'||!vocabulary[key].includes(value))return;
 }
 const preparation=['noAddedSugar','lowSugar','noAddedSalt','lowSalt','noAddedOil','lowOil','vegan'];
 if(Object.entries(m.defaultPreparation).some(([key,value])=>!preparation.includes(key)||!['YES','NO','UNKNOWN'].includes(value)))return;
 return m;
}
