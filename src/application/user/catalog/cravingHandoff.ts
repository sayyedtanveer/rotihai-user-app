import type {Product} from '../../../core/api/models';
import {applicableMetadata} from './catalogMetadata';
export type CravingReview={revision:number;variantIds:string[];labels:string[]};
/** Search evidence is selection-specific. Acknowledgment permits a deliberate
 * change of preference; it is never a new recipe-safety certification. */
export function cravingSelectionReview(product:Product,variantId:string,requested:CravingReview|undefined,cached=false){
 const metadata=applicableMetadata(product,product.hasVariants?variantId:undefined);
 const verified=!requested||!cached&&!!metadata&&metadata.revision===requested.revision&&(!product.hasVariants||requested.variantIds.includes(variantId));
 const key=JSON.stringify({productId:product.id,variantId:product.hasVariants?variantId:null,cached,requested:requested||null,current:{name:product.name,description:product.description,isVeg:product.isVeg,metadata:product.catalogMetadata||null}});
 return {verified,requiresAcknowledgment:!!requested&&!verified,key};
}
export function canAcceptCravingSelection(review:ReturnType<typeof cravingSelectionReview>,acknowledgedKey:string|null){return !review.requiresAcknowledgment||review.key===acknowledgedKey;}
