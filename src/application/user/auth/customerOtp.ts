import type { customerApi, Session } from '../../../core/api/customerApi';
import { normalizeProvisionalPhone } from './entryRules';

export type Options = {preferred:'whatsapp'|'default'|'paused'; smsFallback:boolean};
export type Challenge = {
  phone:string; challengeId:string; channel:'default'|'whatsapp'|'sms';
  codeLength:number; resendAt:number; smsFallback:boolean; unconfirmed?:boolean;
};

export async function otpOptions(request: typeof customerApi): Promise<Options> {
  try {
    const options = await request<Options>('/api/user/otp/options', {});
    if (!options || !['whatsapp','default','paused'].includes(options.preferred))
      throw new Error('Could not check sign-in options. Please retry.');
    return {preferred:options.preferred,smsFallback:options.preferred==='whatsapp' && options.smsFallback===true};
  } catch (error) {
    // Previous backend revisions expose only send and verify.
    if ((error as {status?:number})?.status === 404) return {preferred:'default',smsFallback:false};
    throw error;
  }
}

export async function requestCode(request: typeof customerApi, number:string, options:Options,
  headers:Record<string,string>, previous?:Challenge, sms=false): Promise<Challenge> {
  const phone = normalizeProvisionalPhone(number);
  if (options.preferred==='paused') throw new Error('Sign-in codes are paused. Please try again later.');
  if (previous?.phone===phone && previous.resendAt>Date.now()) throw new Error('Please wait before requesting another code.');
  if (sms && (!options.smsFallback || previous?.channel!=='whatsapp' || previous.phone!==phone))
    throw new Error('SMS is unavailable. Request a WhatsApp code.');
  const channel = sms ? 'sms' : options.preferred;
  const body = sms ? {phone,channel,challengeId:previous!.challengeId} :
    options.smsFallback ? {phone,channel,offerSms:true} : {phone,channel};
  let response:{challengeId:string; codeLength:number; retryAfterSeconds:number};
  try {
    response = await request('/api/user/otp/send',body,undefined,'POST',headers);
  } catch (error) {
    const ticket=(error as {otpFallback?:{id:string;retryAfterSeconds:number}})?.otpFallback;
    if (!ticket || channel!=='whatsapp' || !options.smsFallback) throw error;
    return {phone,channel,challengeId:ticket.id,codeLength:6,resendAt:Date.now()+ticket.retryAfterSeconds*1000,
      smsFallback:true,unconfirmed:true};
  }
  if (!response?.challengeId || response.codeLength!==6 || !Number.isInteger(response.retryAfterSeconds) ||
      response.retryAfterSeconds<1) throw new Error('Could not confirm the request. Please try again.');
  return {phone, channel, challengeId:response.challengeId, codeLength:response.codeLength,
    resendAt:Date.now()+response.retryAfterSeconds*1000, smsFallback:channel==='whatsapp' && options.smsFallback};
}

export async function verifyCode(request:typeof customerApi, challenge:Challenge, code:string,
  headers:Record<string,string>, name?:string) {
  const {phone,challengeId} = challenge;
  if (challenge.unconfirmed) throw new Error('Request a new code first.');
  const session = await request<Session>('/api/user/otp/verify',{phone,challengeId,code,name},undefined,'POST',headers);
  if (!session?.accessToken || !session.user?.id || normalizeProvisionalPhone(session.user.phone)!==phone)
    throw new Error('Verification did not match this phone. Request another code.');
  return session;
}
