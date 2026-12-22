import type {Customer, Session, customerApi} from "../../../core/api/customerApi";
// Contact capture is deliberately separate from authenticated identity.
export function normalizeProvisionalPhone(value:string){const digits=value.replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');if(!/^[6-9]\d{9}$/.test(digits))throw new Error('Enter a valid 10-digit Indian mobile number.');return digits;}
// Resolve contact at the protected-action boundary; navigation state can be empty after restore.
export async function verificationContact(candidates:readonly (string|null|undefined)[],readSaved:()=>Promise<string|null>){
 for(const value of candidates){if(!value)continue;try{return normalizeProvisionalPhone(value);}catch{}}
 const saved=await readSaved();if(!saved)return null;try{return normalizeProvisionalPhone(saved);}catch{return null;}
}
export function initialCustomerStep(hasSession:boolean,phone:string|null):'home'|'phone'{return hasSession||!!phone?'home':'phone';}

export function resumedNavigationState(destination?:{name:string;params?:Record<string,unknown>}){if(!destination)return undefined;const routes=destination.name==='Tabs'?[destination]:[{name:'Tabs'},destination];return {index:routes.length-1,routes};}

export async function verifyCustomerSession(
  contact: { phone: string; code: string; challengeId: string; name?: string },
  headers: Record<string, string>,
  request: typeof customerApi,
) {
  const phone = normalizeProvisionalPhone(contact.phone);
  const session = await request<Session>('/api/user/otp/verify', {...contact, phone}, undefined, 'POST', headers);
  if (!session.accessToken || !session.user?.id || normalizeProvisionalPhone(session.user.phone) !== phone) {
    throw new Error('The verification response did not match this mobile number.');
  }
  return session;
}

export function unexpiredCachedSession(token: string, now = Date.now()) {
  try {
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, '=')));
    return payload.phoneVerified === true && typeof payload.exp === 'number' && payload.exp * 1000 > now &&
      (!payload.purpose || payload.purpose === 'customer-access');
  } catch { return false; }
}

export function isVerifiedProfile(profile: Customer) {
  return !!profile.id && profile.phoneVerified === true;
}

// Delivery selection precedes contact entry; restored accounts still need a valid delivery area.
export function customerEntryScreen<T extends string>(step:T,deliveryReady:boolean,hasArea:boolean):T|'restore'|'location'{
 if(!deliveryReady||step==='restore')return 'restore';
 return hasArea?step:'location';
}
