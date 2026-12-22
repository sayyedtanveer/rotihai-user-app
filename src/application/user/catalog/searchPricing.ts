import {cartLinePrices,discountedUnitPrice,activeProductOffer} from '../cart/cartRules';
import type {Product} from '../../../core/api/models';
/** Reuses cart offer caps/dates for an estimate; no cart mutation or reservation. */
export function searchFoodAmount(product:Product,raw:number,quantity=1){
 const normal=discountedUnitPrice(raw,product.offerPercentage||0);
 if(!activeProductOffer(product.offer))return normal*quantity;
 return cartLinePrices([{key:product.id,id:product.id,name:product.name,price:raw,quantity,chefId:product.chefId,chefName:'',categoryId:product.categoryId,categoryName:'',effectiveMode:'instant',stockQuantity:product.stockQuantity,offer:product.offer,offerPercentage:product.offerPercentage}])[0].total;
}
export function hasSearchOffer(product:Product){return (product.offerPercentage||0)>0||!!(activeProductOffer(product.offer)?.maxDiscountedQuantity&&activeProductOffer(product.offer)!.promotionalPrice<discountedUnitPrice(product.price,product.offerPercentage||0));}
