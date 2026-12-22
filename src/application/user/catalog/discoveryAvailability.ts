import type {Product,Chef} from '../../../core/api/models';
import {isProductOrderable} from './menuRules';
export function discoveryAvailability(product:Product,chef:Chef,orderable:boolean){
 const reasons:string[]=[];
 if(chef.isActive===false)reasons.push('Restaurant Unavailable');
 else if(!isProductOrderable(chef,product))reasons.push('Currently Closed');
 if(!product.isAvailable)reasons.push('Product Unavailable');
 const variants=product.variants?.filter(v=>v.isActive);
 if(product.hasVariants){
  if(!product.madeToOrder&&!variants?.some(v=>v.stockQuantity>0))reasons.push('Out of Stock');
  if(!variants?.some(v=>v.isAvailable))reasons.push('Sizes Unavailable');
 }else if(!product.madeToOrder&&!(product.stockQuantity>0))reasons.push('Out of Stock');
 return reasons.length?reasons:orderable?['Available']:['Currently Unavailable'];
}
export const CRAVING_SEARCH_VERSION='craving-buddy-3.2-20261128';
