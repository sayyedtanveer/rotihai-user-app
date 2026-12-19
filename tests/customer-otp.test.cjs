const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
function auth(name) {
  const src = fs.readFileSync(path.join(__dirname,'../src/application/user/auth',name+'.ts'),'utf8');
  const result = {};
  const {outputText} = ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  new Function('require','exports',outputText)(auth,result);
  return result;
}
const {otpOptions,requestCode,verifyCode}=auth('customerOtp');
const phone='9000000001', headers={'X-RotiHai-Device':'test-device-00001'};
const wa={preferred:'whatsapp',smsFallback:true};
const reply={challengeId:'one',codeLength:6,retryAfterSeconds:60};

test('WhatsApp is first, no automatic SMS, exact challenge and device reach verification',async()=>{
  const requests=[];
  const send=async(...args)=>{requests.push(args);return reply;};
  const c=await requestCode(send,'+91 '+phone,wa,headers);
  assert.deepEqual(requests,[['/api/user/otp/send',{phone,channel:'whatsapp',offerSms:true},undefined,'POST',headers]]);
  await assert.rejects(requestCode(send,phone,wa,headers,c,true),/wait/);
  assert.equal(requests.length,1);
  await verifyCode(async(...args)=>{
    assert.deepEqual(args,['/api/user/otp/verify',{phone,challengeId:'one',code:'123456',name:'Test'},undefined,'POST',headers]);
    return {user:{phone,id:'owner'},accessToken:'test'};
  },c,'123456',headers,'Test');
  await assert.rejects(verifyCode(async()=>({user:{phone:'9000000002',id:'other'},accessToken:'test'}),c,'123456',headers),/did not match/);
});
test('unconfirmed WhatsApp delivery never creates a verifiable code or a second send',async()=>{
  let calls=0;
  const request=async()=>{calls++;throw {otpFallback:{id:'ticket',retryAfterSeconds:60}};};
  const c=await requestCode(request,phone,wa,headers);
  assert.equal(c.unconfirmed,true);
  await assert.rejects(verifyCode(request,c,'000001',headers),/new code/);
  await assert.rejects(requestCode(request,phone,wa,headers,c,true),/wait/);
  assert.equal(calls,1);
});
test('only an enabled fallback for the same number uses the previous WhatsApp challenge',async()=>{
  const old={...reply,phone,channel:'whatsapp',resendAt:0,smsFallback:true};
  let calls=0;
  const send=async(path,body)=>{calls++;assert.deepEqual(body,{phone,channel:'sms',challengeId:'one'});return {...reply,challengeId:'two'};};
  await assert.rejects(requestCode(send,phone,{...wa,smsFallback:false},headers,old,true));
  await assert.rejects(requestCode(send,'9000000002',wa,headers,old,true));
  const next=await requestCode(send,phone,wa,headers,old,true);
  assert.equal(next.channel,'sms');assert.equal(next.challengeId,'two');assert.equal(next.smsFallback,false);
  assert.equal(calls,1);
});
test('missing capabilities support older servers, other failures never downgrade to SMS',async()=>{
  assert.deepEqual(await otpOptions(async()=>{throw {status:404};}),{preferred:'default',smsFallback:false});
  await assert.rejects(otpOptions(async()=>{throw {status:503};}));
  await assert.rejects(otpOptions(async()=>({preferred:'sms'})));
  await assert.rejects(requestCode(async()=>reply,phone,{preferred:'paused'},headers),/paused/);
  await assert.rejects(requestCode(async()=>({...reply,challengeId:null}),phone,wa,headers),/confirm/);
  let calls=0;
  await assert.rejects(requestCode(async()=>{calls++;throw Error('timeout');},phone,wa,headers));
  assert.equal(calls,1);
});
