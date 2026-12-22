const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),cache=new Map();
function load(f){f=path.resolve(f);if(cache.has(f))return cache.get(f).exports;const m={exports:{}};cache.set(f,m);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(n=>n.startsWith('.')?load(path.resolve(path.dirname(f),n+'.ts')):require(n),m,m.exports);return m.exports;}
const {searchFood}=load('src/application/user/catalog/hybridSearch.ts');
const {presentSearchOutcome,searchOutcomeTitle,searchErrorOutcome}=load('src/application/user/catalog/searchPresentation.ts');
const {buddySpeechResponse,defaultBuddyAudio}=load('src/core/voice/buddySpeech.ts');
const {CravingVoiceSession}=load('src/core/voice/CravingVoiceSession.ts');
const {friendlyFallback}=load('src/application/user/catalog/searchFeedback.ts');
const chefs=[{id:'k',name:'QA Copper Terrace',isActive:true,isCurrentlyOpen:true}];
const product={id:'p',chefId:'k',name:'Amber Bowl',price:90,isVeg:true,isAvailable:true,stockQuantity:20,categoryId:'m',catalogMetadata:null};
const run=(q,ps=[product],cs=chefs,options={})=>searchFood(q,ps,cs,[],options);
const interim=q=>({speechAttempt:{locale:'hi-IN',final:false,ended:true,alternatives:[{transcript:q,confidence:.9}]}});
const speech=(r,outcome,prefs=defaultBuddyAudio)=>buddySpeechResponse({...r,feedback:outcome},prefs);

test('an exact newly named dish gets a short completed outcome with result reading off',async()=>{
 const r=await run(product.name),before=JSON.stringify(r),outcome=presentSearchOutcome(r);
 assert.equal(r.feedback,undefined);assert.equal(outcome.kind,'found');assert.match(outcome.text,/1 matching dish/);assert.ok(!outcome.text.includes('restaurant'));
 assert.ok(!outcome.text.includes(product.name));assert.equal(speech(r,outcome).text,outcome.text);assert.equal(defaultBuddyAudio.readResults,false);
 assert.equal(JSON.stringify(r),before);
});
for(const name of ['Cloudstone Tray','Zafira Platter','बादल थाली'])test('completion uses current result counts for dynamic identity '+name,async()=>{
 const p={...product,name},r=await run(name,[p]);assert.equal(r.exact.length,1);const outcome=presentSearchOutcome(r);assert.equal(outcome.kind,'found');assert.ok(!outcome.text.includes(name));
});
for(const q of ['less oil food','low salt food','Amber Bowl without onion','Amber Bowl with sesame','vegan Amber Bowl'])test('missing facts produce actionable evidence-based feedback: '+q,async()=>{
 const r=await run(q),before=JSON.stringify(r),outcome=presentSearchOutcome(r);
 assert.equal(r.exact.length,0);assert.ok(r.intent.requirements.length);assert.equal(outcome.kind,'unverified');
 assert.match(outcome.text,/verified menu details nahi mili/);assert.match(outcome.text,/Dobara boliye, type karein ya saara menu dekhein/);
 assert.doesNotMatch(outcome.text,/seekh rahi|Kya aap|available nahi/);
 assert.equal(speech(r,outcome).text,outcome.text);assert.equal(JSON.stringify(r),before);
});
test('all structured missing requirement kinds share the outcome without a food-word branch',async()=>{
 const seed=await run('Amber Bowl without onion');
 for(const kind of ['taste','spice','cuisine','style','dietary','exclusion','dishType','ingredient','texture','portion']){
  const r={...seed,intent:{...seed.intent,requirements:[{kind,value:'unseen-'+kind}]}};
  assert.equal(presentSearchOutcome(r).text,presentSearchOutcome(seed).text);
 }
});
for(const q of ['without onion','zorbly'])test('an interim echo is not a dead-end correction: '+q,async()=>{
 const r=await run(q,[product],chefs,interim(q)),before=JSON.stringify(r),outcome=presentSearchOutcome(r);
 assert.equal(r.feedback.kind,'suggestion');assert.equal(r.feedback.suggestion,q);assert.equal(outcome.kind,'speech-uncertain');
 assert.equal(outcome.suggestion,undefined);assert.equal(outcome.retryQuery,undefined);assert.ok(!outcome.text.includes(q));
 assert.match(outcome.text,/Matching food confirm nahi kar paayi/);assert.match(outcome.text,/Dobara boliye, type karein ya saara menu dekhein/);
 assert.equal(JSON.stringify(r),before);
});
test('catalog context with a preparation-named identity preserves the reproduced interim-echo recovery',async()=>{
 const f=JSON.parse(fs.readFileSync('tests/fixtures/craving-v3/catalog-base.json','utf8')),q='less oil food';
 const r=await searchFood(q,f.products,f.eligibleChefs,f.categories,interim(q)),outcome=presentSearchOutcome(r);
 assert.equal(r.feedback.kind,'suggestion');assert.equal(r.feedback.suggestion,q);assert.equal(outcome.kind,'speech-uncertain');
 assert.equal(outcome.retryQuery,undefined);assert.ok(!outcome.text.includes(q));assert.match(outcome.text,/Dobara boliye, type karein ya saara menu dekhein/);
});
test('a typed echo cannot invent Android recognition uncertainty',async()=>{
 const r=await run('zorbly');r.feedback={kind:'suggestion',suggestion:'zorbly',text:'Kya aap zorbly keh rahe hain?',retryQuery:'zorbly'};
 const outcome=presentSearchOutcome(r);assert.equal(outcome.kind,'ambiguous');assert.doesNotMatch(outcome.text,/sun|speech|Android/);
});
test('a genuine catalog correction keeps its explicit Try action',async()=>{
 const r=await run('मोम है क्या',[{...product,name:'Steamed Momos'}]),outcome=presentSearchOutcome(r);
 assert.equal(outcome.kind,'suggestion');assert.equal(outcome.suggestion,'Momos');assert.equal(outcome.retryQuery,r.feedback.retryQuery);
 assert.match(outcome.text,/Kya aap Momos/);assert.match(outcome.text,/Try par tap karein/);assert.equal(r.exact.length,0);
});
test('a provisional match announces results without parroting the transcript',async()=>{
 const q='Amber Bowl hai kya',r=await run(q,[product],chefs,interim(q)),outcome=presentSearchOutcome(r);
 assert.equal(r.exact.length,1);assert.equal(outcome.kind,'speech-uncertain');assert.match(outcome.text,/Matching food options mile hain/);assert.ok(!outcome.text.includes(q));
});
test('verified budget mismatch does not claim missing metadata',async()=>{
 const r=await run('Amber Bowl under 10'),outcome=presentSearchOutcome(r);
 assert.equal(r.exact.length,0);assert.equal(outcome.kind,'catalog-no-match');assert.match(outcome.text,/matching food nahi mila/);assert.doesNotMatch(outcome.text,/verified menu details|seekh rahi/);
 assert.equal(r.intent.budget,10);
});
test('unknown identity preserves the approved learning-personality fallback',async()=>{
 const r=await run('zorbly'),outcome=presentSearchOutcome(r);assert.equal(outcome.kind,'identity-unknown');assert.equal(outcome.text,friendlyFallback);
});
for(const condition of [{isAvailable:false},{stockQuantity:0}])test('found unavailable products remain visible '+JSON.stringify(condition),async()=>{
 const r=await run(product.name,[{...product,...condition}]),outcome=presentSearchOutcome(r);assert.equal(r.exact.length,1);
 assert.equal(outcome.kind,'unavailable');assert.doesNotMatch(outcome.text,/nahi mila|seekh rahi/);assert.match(outcome.text,/unka status/);
});
test('a mixed availability result is not described as entirely unavailable',async()=>{
 const r=await run(product.name,[product,{...product,id:'u',isAvailable:false}]),outcome=presentSearchOutcome(r);
 assert.equal(outcome.kind,'found');assert.match(outcome.text,/2 matching dishes/);
});
test('missing area menu is distinct from unknown identity or unknown recipe facts',async()=>{
 const r=await run('without onion',[],chefs),outcome=presentSearchOutcome(r);
 assert.equal(outcome.kind,'catalog-empty');assert.match(outcome.text,/delivery area ka menu/);assert.match(outcome.text,/Location check/);
});
test('broadening never claims verified compliance with the original request',async()=>{
 const r=await run(product.name);r.intent={...r.intent,broadened:'Explicit broader browse'};
 const outcome=presentSearchOutcome(r);assert.equal(outcome.kind,'found');assert.match(outcome.text,/original request ke verified matches nahi/);
});
test('ambiguous modifiers get interpretation feedback, not a fabricated metadata diagnosis',async()=>{
 const r=await run('organic Amber Bowl'),outcome=presentSearchOutcome(r);
 assert.equal(r.exact.length,0);assert.equal(outcome.kind,'ambiguous');assert.match(outcome.text,/Food ya koi requirement clear nahi hui/);
 assert.doesNotMatch(outcome.text,/verified menu details nahi mili/);
});
test('technical search errors are not described as absent food',()=>{
 assert.equal(searchOutcomeTitle(searchErrorOutcome),'Search poori nahi hui');assert.match(searchErrorOutcome.text,/search complete nahi ho paayi/);
 assert.doesNotMatch(searchErrorOutcome.text,/food nahi mila|seekh rahi/);
});
test('mute suppresses all completed outcomes and manual playback',async()=>{
 const results=await Promise.all([run(product.name),run('zorbly'),run('low salt food'),run('organic Amber Bowl')]);
 for(const r of results)for(const readResults of [false,true])for(const manual of [false,true]){
  assert.equal(buddySpeechResponse({...r,feedback:presentSearchOutcome(r)},{assistantVoice:false,readResults},manual),undefined);
 }
});
test('repeated presentation/renders cannot repeat speech for a completed attempt',async()=>{
 const r=await run(product.name),spoken=[];
 const port={speak:(text,done)=>{spoken.push(text);done();},stopSpeaking:async()=>{},available:()=>true,permission:async()=>true,start:()=>{throw Error('Completion must not restart recognition');},abort:()=>{},on:()=>()=>{}};
 const session=new CravingVoiceSession(port,()=>{},()=>{}, {speech:30,listen:30});
 try{for(let n=0;n<20;n++){const outcome=presentSearchOutcome(r);await session.respond(speech(r,outcome).text,1,true);}assert.equal(spoken.length,1);
 await session.respond(presentSearchOutcome(r).text,2,true);assert.equal(spoken.length,2);
 }finally{await session.cancel();}
});

test('short completion and opt-in detailed summary retain separate audio controls',async()=>{
 const r=await run(product.name),outcome=presentSearchOutcome(r),short=speech(r,outcome);
 assert.equal(short.text,outcome.text);assert.ok(!short.text.includes('restaurant'));
 const read=speech(r,outcome,{assistantVoice:true,readResults:true});assert.match(read.text,/1 restaurants/);
 const manual=buddySpeechResponse({...r,feedback:outcome},defaultBuddyAudio,true);assert.match(manual.text,/1 restaurants/);assert.equal(manual.automatic,false);
 assert.equal(defaultBuddyAudio.readResults,false);
});
