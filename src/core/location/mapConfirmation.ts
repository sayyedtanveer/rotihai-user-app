import {validPoint} from './addressRules';
type Point={latitude:number;longitude:number};
/** A press on the confirmation CTA is the user's confirmation; a map gesture is optional. */
export function mapConfirmationState(input:{point?:Point|null;mapReady:boolean;checking:boolean;busy:boolean;serviceable:boolean|null;serviceError?:string|null;fieldsComplete:boolean;pincodeValid:boolean;areasAvailable:boolean;previewLoading?:boolean}){
 const reason=input.busy?'Checking your address…':!input.pincodeValid?'Choose a valid delivery pincode.':!input.areasAvailable?'Delivery is not configured for this area.':!input.fieldsComplete?'Complete your building, street and delivery area.':!input.point||!validPoint(input.point)?'Choose a valid delivery location.':!input.mapReady?'Wait for the map to load, or tap Reload map.':input.checking?'Checking delivery to this pin…':input.serviceError||input.serviceable===false?(input.serviceError||'Delivery is not available at this pin. Adjust the location.'):input.serviceable!==true?'Checking delivery to this pin…':'';
 return {enabled:!reason,reason};
}
export function mapPointKey(point:Point,identity:string){return identity+'|'+point.latitude+','+point.longitude;}
