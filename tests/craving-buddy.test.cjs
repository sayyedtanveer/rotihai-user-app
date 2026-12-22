const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(relative){
 const file=path.resolve(__dirname,'..',relative);if(cache.has(file))return cache.get(file).exports;
 const module={exports:{}};cache.set(file,module);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>name.startsWith('.')?load(path.relative(path.resolve(__dirname,'..'),path.resolve(path.dirname(file),name+'.ts'))):require(name),module,module.exports);
 return module.exports;
}
const {interpretCraving,matchCraving,broadeningChoices,broadenCraving}=load('src/application/user/catalog/cravingRules.ts');
const chef={id:'c',name:'Actual kitchen',isActive:true,isCurrentlyOpen:true,distanceFromUser:2};
const chicken={id:'chicken',name:'Spicy chicken',description:'Freshly cooked',section:'Dinner',chefId:'c',categoryId:'food',price:145,stockQuantity:4,isAvailable:true,isVeg:false};
const veg={...chicken,id:'veg',name:'Ghar ka thali',description:'Home style meal',price:100,isVeg:true};
const categories=[{id:'food',name:'Meals'}];
const match=(text,products=[chicken,veg],chefs=[chef])=>matchCraving(interpretCraving(text),products,chefs,categories);
test('Hinglish spicy chicken extracts separate taste, food and budget without claiming verified spice',()=>{const intent=interpretCraving('Mujhe spicy chicken chahiye under 150');assert.equal(intent.budget,150);assert.equal(intent.groups[0][0],'chicken');assert.deepEqual(intent.requirements,[{kind:'taste',value:'spicy'}]);assert.equal(match(intent.text).status,'unverified');assert.deepEqual(match(intent.text).exact,[]);});
test('Hindi script and Devanagari budget preserve spice intent without using menu text as verification',()=>{const result=match('मुझे तीखा चिकन १५० रुपये तक चाहिए');assert.equal(result.intent.budget,150);assert.equal(result.intent.groups[0][0],'chicken');assert.equal(result.intent.requirements[0].value,'spicy');assert.equal(result.status,'unverified');assert.deepEqual(result.exact,[]);});
test('vegetarian home-style craving keeps diet but does not certify home-style from text',()=>{const result=match('Veg ghar ka khana chahiye');assert.equal(result.intent.diet,'veg');assert.equal(result.intent.requirements[0].value,'home-style');assert.equal(result.status,'unverified');assert.deepEqual(result.exact,[]);});
test('dessert category remains useful for ordinary browsing but cannot verify meetha taste',()=>{const sweet={...veg,id:'dessert',name:'Kheer',description:'Rice pudding',categoryId:'sweet'};const cats=[{id:'sweet',name:'Desserts'}];assert.equal(matchCraving(interpretCraving('dessert'),[sweet],[chef],cats).exact.length,1);const strict=matchCraving(interpretCraving('Kuch meetha khana hai'),[sweet],[chef],cats);assert.equal(strict.exact.length,0);assert.equal(strict.status,'unverified');});
test('budget accepts decimal prices, Hindi suffixes and currency notation',()=>{for(const [text,budget]of [['under 149.50',149.5],['₹120',120],['120 se kam',120],['within ₹150',150]])assert.equal(interpretCraving(text).budget,budget);assert.equal(match('chicken under 144').exact.length,0);assert.equal(match('chicken under 145').exact.length,1);});
test('matching uses existing rupees-off discount calculation',()=>{const result=match('chicken under 130',[{...chicken,offerPercentage:20}]);assert.equal(result.exact[0].price,125);});
test('no-match never creates alternatives; explicit browse preserves budget and vegetarian flag',()=>{const result=match('veg pizza under 110');assert.equal(result.exact.length,0);assert.deepEqual(result.alternatives,[]);const broader=broadenCraving(result.intent,'browse');assert.equal(broader.budget,110);assert.equal(broader.diet,'veg');assert.deepEqual(matchCraving(broader,[chicken,veg],[chef],categories).exact.map(r=>r.product.id),['veg']);assert.equal(match('veg pizza under 50').alternatives.length,0);});
test('unknown dietary flags are excluded rather than inferred from names',()=>{assert.equal(match('veg',[{...veg,isVeg:undefined}]).exact.length,0);assert.equal(match('non veg',[{...chicken,isVeg:undefined}]).exact.length,0);});
test('non-veg does not accidentally become vegetarian',()=>{assert.equal(interpretCraving('non-veg chicken').diet,'nonveg');assert.deepEqual(match('non-veg chicken').exact.map(r=>r.product.id),['chicken']);});
test('missing home-style metadata does not claim a home-style match',()=>{assert.equal(match('ghar ka khana',[chicken]).exact.length,0);});
test('serviceable chef list is the search boundary',()=>{assert.equal(match('chicken',[chicken],[]).exact.length,0);assert.equal(match('chicken',[{...chicken,chefId:'outside'}]).exact.length,0);});
test('inactive, closed instant, unavailable and out-of-stock food is excluded',()=>{for(const candidate of [{...chef,isActive:false},{...chef,isCurrentlyOpen:false}])assert.equal(match('chicken',[chicken],[candidate]).exact.length,0);for(const candidate of [{...chicken,isAvailable:false},{...chicken,stockQuantity:0},{...chicken,price:NaN}])assert.equal(match('chicken',[candidate]).exact.length,0);});
test('preorder availability reuses the catalog fulfillment rule',()=>{const result=match('chicken',[{...chicken,effectiveMode:'preorder'}],[{...chef,isCurrentlyOpen:false}]);assert.equal(result.exact[0].mode,'preorder');});
test('variant budget and displayed options use only available in-stock sizes within budget',()=>{const variants=[{id:'empty',price:10,isActive:true,isAvailable:true,stockQuantity:0},{id:'small',price:100,isActive:true,isAvailable:true,stockQuantity:2},{id:'large',price:200,isActive:true,isAvailable:true,stockQuantity:1}];const product={...chicken,hasVariants:true,price:1,stockQuantity:0,variants};const row=match('chicken under 150',[product]).exact[0];assert.equal(row.price,100);assert.deepEqual(row.product.variants.map(v=>v.id),['small']);assert.equal(product.variants.length,3);assert.equal(match('chicken under 99',[product]).exact.length,0);});
test('multiple chefs rank ordinary dish relevance then actual distance without mutating inputs',()=>{const far={...chef,id:'far',distanceFromUser:10},products=[{...chicken,id:'far-dish',chefId:'far'},chicken];const result=match('chicken',products,[far,chef]);assert.deepEqual(result.exact.map(r=>r.chef.id),['c','far']);assert.equal(products[0].id,'far-dish');});
test('unsupported exclusions and vegan requirements do not produce misleading alternatives',()=>{for(const text of ['not spicy','chicken nahi','vegan khana']){const result=match(text);assert.equal(result.exact.length,0);assert.equal(result.alternatives.length,0);assert.ok(result.intent.warnings.length);}});
test('less spicy is parsed once as mild',()=>{const intent=interpretCraving('less spicy chicken');assert.ok(intent.labels.includes('mild'));assert.ok(!intent.labels.includes('spicy'));});

test('sweet and sour are explicit AND by default; ya/or represent taste-only OR',()=>{
 for(const text of ['meetha khatta','meetha aur khatta','sweet and sour']){const i=interpretCraving(text);assert.equal(i.tasteOperator,'and');assert.deepEqual(i.requirements.map(r=>r.value).sort(),['sour','sweet']);assert.deepEqual(i.groups,[]);assert.equal(match(text).status,'unverified');}
 for(const text of ['meetha ya khatta','sweet or tangy','मीठा या खट्टा']){const i=interpretCraving(text);assert.equal(i.tasteOperator,'or');assert.deepEqual(i.requirements.map(r=>r.value).sort(),['sour','sweet']);assert.equal(i.clarification,undefined);assert.deepEqual(i.groups,[]);assert.equal(match(text).exact.length,0);}
});
test('Hindi and Hinglish equivalent tastes have the same requirements and no category-certified matches',()=>{
 const p={...veg,name:'Kala Khatta Sweet',description:'Sweet and sour',categoryId:'dessert'};
 for(const text of ['meetha khatta','मीठा खट्टा']){const i=interpretCraving(text);assert.deepEqual(i.requirements.map(r=>r.value).sort(),['sour','sweet']);const r=matchCraving(i,[p],[{...chef,chefType:'home'}],[{id:'dessert',name:'Sweets and Desserts'}]);assert.equal(r.status,'unverified');assert.deepEqual(r.exact,[]);assert.deepEqual(r.alternatives,[]);}
});
test('sour synonyms including standalone khatta are recognized without literal food keywords',()=>{for(const text of ['kuch khatta chahiye','कुछ खट्टा चाहिए','tangy','sour','khata']){const i=interpretCraving(text);assert.equal(i.requirements[0].value,'sour');assert.deepEqual(i.groups,[]);}});
test('sirf/only/के अंदर are fillers; veg and INR are real constraints',()=>{
 for(const text of ['Sirf veg chahiye','Only vegetarian','सिर्फ शाकाहारी चाहिए']){const r=match(text);assert.equal(r.intent.diet,'veg');assert.deepEqual(r.intent.groups,[]);assert.deepEqual(r.exact.map(r=>r.product.id),['veg']);}
 for(const text of ['₹150 ke andar','150 ke andar','१५० के अंदर','under 150','150 tak']){const i=interpretCraving(text);assert.equal(i.budget,150);assert.deepEqual(i.groups,[]);assert.ok(match(text).exact.length);}
});
test('mild paneer and spicy chicken cannot certify spice from product names or descriptions',()=>{for(const text of ['mild paneer','halka teekha paneer','हल्का तीखा पनीर','spicy chicken']){const r=match(text,[{...veg,name:'Mild paneer',description:'Verified mild spicy home food'},{...chicken,tasteTags:['spicy']}]);assert.equal(r.status,'unverified');assert.equal(r.exact.length,0);}});
test('medium portion size and hot soup temperature never prove a spice level',()=>{const products=[{...veg,name:'Paneer Medium',description:'Hot food served fresh'}];for(const text of ['medium spice','hot spice','medium paneer','hot paneer']){const r=match(text,products);assert.equal(r.exact.length,0);assert.ok(['clarify','unverified'].includes(r.status));}});
test('cuisine/meal and home-style intents remain separate from category and chef type',()=>{
 const i=interpretCraving('South Indian breakfast');assert.deepEqual(i.requirements,[{kind:'cuisine',value:'South Indian'},{kind:'dishType',value:'breakfast'}]);assert.deepEqual(i.groups,[]);assert.equal(match(i.text).status,'unverified');
 const r=match('ghar jaisa khana',[{...veg,name:'Home style thali'}],[{...chef,chefType:'home'}]);assert.equal(r.status,'unverified');assert.equal(r.exact.length,0);
});
test('low/no-added/less/free sugar salt and oil remain unverified and cannot be broadened away',()=>{
 const products=[{...veg,name:'Low salt Low sugar Low oil Sugar free No added oil',description:'healthy low sodium high protein'}];
 for(const text of ['low sugar','no added sugar','sugar free','low salt','no added salt','less salt','low sodium','low oil','no added oil','less oil','bina chini','कम नमक','kam tel','high protein']){const r=match(text,products);assert.equal(r.status,text==='bina chini'?'clarify':'unverified',text);assert.equal(r.exact.length,0,text);assert.deepEqual(r.alternatives,[]);assert.ok(r.intent.requirements.some(r=>r.kind==='dietary'));assert.deepEqual(broadeningChoices(r.intent),[]);assert.equal(broadenCraving(r.intent,'without-unverified'),undefined);}
 const noAdded=interpretCraving('no added sugar');assert.equal(noAdded.requirements[0].value,'no added sugar');assert.ok(!noAdded.labels.includes('sugar-free'));
});
test('vegan stays unverified even when every product is vegetarian',()=>{const r=match('vegan food',[veg]);assert.equal(r.status,'unverified');assert.equal(r.exact.length,0);assert.deepEqual(broadeningChoices(r.intent),[]);});
test('explicit taste relaxation is the only way to show ordinary food for a strict craving',()=>{
 const i=interpretCraving('veg mild paneer under 150'),products=[{...veg,name:'Paneer thali'}];const before=matchCraving(i,products,[chef],categories);assert.equal(before.exact.length,0);assert.deepEqual(before.alternatives,[]);
 assert.equal(broadenCraving(i,'browse'),undefined);const options=broadeningChoices(i);assert.equal(options.length,1);assert.match(options[0].label,/without mild/);
 const approved=broadenCraving(i,options[0].id);assert.equal(approved.budget,150);assert.equal(approved.diet,'veg');assert.equal(approved.groups[0][0],'paneer');assert.ok(approved.broadened);assert.equal(i.requirements[0].value,'mild');assert.equal(matchCraving(approved,products,[chef],categories).exact.length,1);
});
test('explicit browse retains location stock diet budget and variant pricing guards',()=>{
 const i=broadenCraving(interpretCraving('veg mild paneer under 150'),'without-unverified');
 const variant={id:'s',price:140,isActive:true,isAvailable:true,stockQuantity:2};
 const good={...veg,name:'Paneer',id:'good',hasVariants:true,price:1,variants:[{...variant,id:'zero',price:1,stockQuantity:0},variant]};
 const rows=matchCraving(i,[good,{...good,id:'far',chefId:'outside'},{...good,id:'costly',variants:[{...variant,price:151}]},{...good,id:'empty',variants:[]},{...good,id:'nonveg',isVeg:false},{...good,id:'unavailable',isAvailable:false}],[chef],categories).exact;
 assert.deepEqual(rows.map(r=>r.product.id),['good']);assert.equal(rows[0].price,140);assert.equal(rows[0].product.variants.length,1);
});
test('ordinary paneer roti biryani and dish-only Hindi searches retain relevance',()=>{
 const products=[{...veg,id:'paneer',name:'Paneer bhurji'},{...veg,id:'roti',name:'Phulka'},{...veg,id:'biryani',name:'Veg biryani'},{...veg,id:'unrelated',name:'Chocolate pudding'}];
 for(const [query,id]of [['paneer','paneer'],['पनीर','paneer'],['roti','roti'],['biryani','biryani']])assert.deepEqual(match(query,products).exact.map(r=>r.product.id),[id]);
 assert.deepEqual(match('unfindable food',products).exact,[]);assert.deepEqual(match('unfindable food',products).alternatives,[]);
});
test('mixed or ambiguous conjunctions request clarification rather than silently weaken identity',()=>{for(const text of ['paneer ya chicken','sweet and sour or spicy','veg non veg','medium','hot soup']){const i=interpretCraving(text);assert.ok(i.clarification,text);assert.equal(match(text).exact.length,0);assert.deepEqual(broadeningChoices(i),[]);}});

const {CravingVoiceSession,greeting}=load('src/core/voice/CravingVoiceSession.ts');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function harness(options={}){
 const listeners=new Map(),changes=[],submitted=[],attempts=[],calls={start:0,abort:0,stop:0,stopRecognition:0,permission:0,speak:0};let done,error;
 const port={speak:(text,onDone,onError)=>{assert.equal(text,greeting);calls.speak++;done=onDone;error=onError;},stopSpeaking:async()=>{calls.stop++;},available:()=>options.available!==false,permission:async()=>{calls.permission++;return options.permission?options.permission():options.granted!==false;},start:(language,hints)=>{calls.start++;calls.language=language;calls.hints=hints;if(options.startError)throw Error('No microphone');if(!options.deferStart)listeners.get('start')?.();},...(options.nativeStop?{stop:()=>calls.stopRecognition++}:{}),abort:()=>{calls.abort++;},on:(event,callback)=>{listeners.set(event,callback);return()=>listeners.delete(event);}};
 const session=new CravingVoiceSession(port,(state,message,text)=>changes.push({state,message,text}),(text,attempt)=>{submitted.push(text);attempts.push(attempt);},options.timeouts||{speech:1000,listen:1000},undefined,options.hints);
 return {session,changes,submitted,attempts,calls,listeners,captureDone:()=>done,done:()=>done(),error:()=>error(),emit:(event,data)=>listeners.get(event)?.(data)};
}
test('explicit greeting-off open goes straight to permission and recognition',async()=>{const h=harness();await h.session.open('hi-IN',false);assert.equal(h.calls.speak,0);assert.equal(h.calls.permission,1);assert.equal(h.calls.start,1);assert.equal(h.calls.language,'hi-IN');assert.ok(h.changes.some(c=>c.state==='PERMISSION'));assert.equal(h.changes.at(-1).state,'LISTENING');assert.equal(h.listeners.size,7);await h.session.cancel();assert.equal(h.listeners.size,0);});

test('final recognition submits once and releases native listeners',async()=>{const h=harness();await h.session.retry('en-IN');const oldEnd=h.listeners.get('end'),oldResult=h.listeners.get('result');h.emit('result',{isFinal:true,results:[{transcript:'spicy chicken'}]});oldEnd();oldResult({isFinal:true,results:[{transcript:'duplicate'}]});assert.deepEqual(h.submitted,['spicy chicken']);assert.equal(h.listeners.size,0);assert.equal(h.changes.at(-1).state,'PROCESSING');await h.session.cancel();});
test('interim transcript becomes search only after recognition ends',async()=>{const h=harness();await h.session.retry('hi-IN');h.emit('result',{isFinal:false,results:[{transcript:'veg thali'}]});assert.equal(h.submitted.length,0);h.emit('end');assert.deepEqual(h.submitted,['veg thali']);await h.session.cancel();});
test('permission denied and missing recognizer keep manual fallback',async()=>{for(const options of [{granted:false},{available:false},{startError:true}]){const h=harness(options);await h.session.retry('hi-IN');assert.equal(h.changes.at(-1).state,options.granted===false?'PERMISSION_DENIED':'RECOGNITION_FAILED');assert.ok(h.changes.at(-1).message);assert.equal(h.listeners.size,0);await h.session.cancel();}});
test('closing while permission is pending never starts the microphone',async()=>{let grant;const h=harness({permission:()=>new Promise(resolve=>grant=resolve)});const pending=h.session.retry('hi-IN');await flush();await h.session.cancel();grant(true);await pending;assert.equal(h.calls.start,0);});
test('closing during direct-open permission prevents recording after approval',async()=>{let grant;const h=harness({permission:()=>new Promise(r=>grant=r)});const opening=h.session.open('hi-IN',false);await flush();assert.equal(h.changes.at(-1).state,'PERMISSION');await h.session.cancel();grant(true);await opening;assert.equal(h.calls.start,0);assert.equal(h.calls.speak,0);});

test('closing or typing during listening rejects late native events',async()=>{const h=harness();await h.session.retry('hi-IN');const old=h.listeners.get('result');await h.session.cancel();old({isFinal:true,results:[{transcript:'late'}]});assert.equal(h.submitted.length,0);assert.equal(h.listeners.size,0);});
test('silence, recognizer failure and timeout release microphone and offer text',async()=>{for(const reason of ['end','error','timeout']){const h=harness({timeouts:{speech:20,listen:10}});await h.session.retry('hi-IN');if(reason==='end')h.emit('end');else if(reason==='error')h.emit('error',{error:'network'});else await new Promise(resolve=>setTimeout(resolve,25));assert.equal(h.changes.at(-1).state,'RECOGNITION_FAILED');assert.equal(h.listeners.size,0);assert.equal(h.submitted.length,0);await h.session.cancel();}});
test('greeting-off microphone does not depend on TTS availability or completion',async()=>{const h=harness();await h.session.open('hi-IN',false);assert.equal(h.calls.speak,0);assert.equal(h.calls.start,1);assert.equal(h.changes.at(-1).state,'LISTENING');await h.session.cancel();});

test('repeated opens invalidate previous recognizer callbacks',async()=>{const h=harness();await h.session.open('hi-IN',false);const oldResult=h.listeners.get('result');await h.session.open('en-IN',false);oldResult({isFinal:true,results:[{transcript:'stale'}]});assert.equal(h.calls.speak,0);assert.equal(h.calls.start,2);assert.equal(h.calls.language,'en-IN');assert.deepEqual(h.submitted,[]);await h.session.cancel();});

test('Android permission Activity background does not cancel direct microphone request',async()=>{let grant;const h=harness({permission:()=>new Promise(r=>grant=r)});const opening=h.session.open('hi-IN',false);await flush();h.session.appStateChanged('background');assert.equal(h.calls.start,0);h.session.appStateChanged('active');grant(true);await opening;assert.equal(h.calls.start,1);assert.equal(h.changes.at(-1).state,'LISTENING');await h.session.cancel();});

test('permission resolved before Activity resume waits for foreground before recording',async()=>{
 let grant;const h=harness({permission:()=>new Promise(resolve=>grant=resolve)});
 const pending=h.session.retry('hi-IN');await flush();h.session.appStateChanged('background');grant(true);await flush();
 assert.equal(h.calls.start,0);h.session.appStateChanged('active');await pending;
 assert.equal(h.calls.start,1);await h.session.cancel();
});
test('closing while waiting for permission Activity resume rejects stale microphone start',async()=>{
 let grant;const h=harness({permission:()=>new Promise(resolve=>grant=resolve)});
 const pending=h.session.retry('hi-IN');await flush();h.session.appStateChanged('background');grant(true);await flush();
 await h.session.cancel();h.session.appStateChanged('active');await pending;assert.equal(h.calls.start,0);
});
test('real background during listening releases microphone and resume never auto-starts',async()=>{
 const h=harness();await h.session.retry('hi-IN');const old=h.listeners.get('result');
 h.session.appStateChanged('background');assert.equal(h.listeners.size,0);assert.equal(h.changes.at(-1).state,'IDLE');
 old({isFinal:true,results:[{transcript:'late'}]});h.session.appStateChanged('active');await flush();
 assert.equal(h.calls.start,1);assert.equal(h.submitted.length,0);await h.session.retry('hi-IN');assert.equal(h.calls.start,2);await h.session.cancel();
});
test('background after direct-open stops recognition and never auto-restarts',async()=>{const h=harness();await h.session.open('hi-IN',false);h.session.appStateChanged('background');h.session.appStateChanged('active');await flush();assert.equal(h.calls.start,1);assert.equal(h.changes.at(-1).state,'IDLE');assert.equal(h.listeners.size,0);await h.session.cancel();});

test('permission denial after Activity background remains recoverable without recording',async()=>{
 let grant;const h=harness({permission:()=>new Promise(resolve=>grant=resolve)});const pending=h.session.retry('hi-IN');await flush();h.session.appStateChanged('background');grant(false);await pending;assert.equal(h.calls.start,0);assert.match(h.changes.at(-1).message,/denied/);await h.session.cancel();
});
test('permission result during a genuine app switch expires without an automatic restart',async()=>{
 let grant;const h=harness({permission:()=>new Promise(resolve=>grant=resolve)});const pending=h.session.retry('hi-IN');await flush();h.session.appStateChanged('background');grant(true);await pending;h.session.appStateChanged('active');assert.equal(h.calls.start,0);assert.match(h.changes.at(-1).message,/Tap the mic/);await h.session.cancel();
});


// Phase 2 fixtures are isolated; no real product is tagged or changed.
function reviewed(product,discovery={},defaultPreparation={},scope={base:true,variantIds:[]}){
 return {...product,catalogMetadata:{schemaVersion:1,revision:2,reviewedRevision:2,reviewStatus:'verified',productId:product.id,discovery,defaultPreparation,scope}};
}
test('verified sweet AND sour and explicit OR preserve Hindi and Hinglish semantics',()=>{
 const both=reviewed({...veg,id:'both'},{tasteTags:['sweet','sour']}),sweet=reviewed({...veg,id:'sweet'},{tasteTags:['sweet']}),sour=reviewed({...veg,id:'sour'},{tasteTags:['sour']});
 for(const text of ['Meetha khatta chahiye','मीठा खट्टा चाहिए','sweet and sour'])assert.deepEqual(match(text,[both,sweet,sour]).exact.map(r=>r.product.id),['both']);
 for(const text of ['meetha ya khatta','मीठा या खट्टा','sweet or sour'])assert.deepEqual(new Set(match(text,[both,sweet,sour]).exact.map(r=>r.product.id)),new Set(['both','sweet','sour']));
 assert.deepEqual(match('meetha khatta',[{...veg,name:'Kala Khatta sweet dessert'}]).exact,[]);
});
test('mild identity and spicy paneer use reviewed applicable facts, not serving size',()=>{
 const paneer=reviewed({...veg,name:'Paneer bhurji'},{spiceLevel:'mild',tasteTags:['spicy']}),other=reviewed({...veg,id:'other',name:'Dal'},{spiceLevel:'mild',tasteTags:['spicy']});
 for(const text of ['mild paneer','halka teekha paneer','हल्का तीखा पनीर','kuch spicy paneer']){const r=match(text,[paneer,other]);assert.deepEqual(r.exact.map(r=>r.product.id),['veg']);assert.deepEqual(r.intent.warnings,[]);}
 assert.equal(match('medium spice',[reviewed({...veg,name:'Paneer Medium'},{spiceLevel:'mild'})]).exact.length,0);
 assert.equal(match('mild chicken',[reviewed(chicken,{spiceLevel:'mild'})]).exact.length,1);
});
test('South Indian breakfast and home style require both reviewed product classifications',()=>{
 const yes=reviewed({...veg,id:'yes',name:'Idli'},{cuisine:'South Indian',dishType:'breakfast',foodStyle:'home-style'}),unknown=reviewed({...veg,id:'unknown',name:'South Indian breakfast'},{cuisine:'South Indian'});
 assert.deepEqual(match('South Indian breakfast',[yes,unknown]).exact.map(r=>r.product.id),['yes']);
 assert.deepEqual(match('दक्षिण भारतीय breakfast',[yes,unknown]).exact.map(r=>r.product.id),['yes']);
 assert.deepEqual(match('ghar jaisa khana',[yes,unknown]).exact.map(r=>r.product.id),['yes']);
});
test('default preparation uses exact YES; no-added never implies low, free, relative or medical suitability',()=>{
 const low=reviewed(veg,{}, {lowSugar:'YES',lowSalt:'YES',lowOil:'YES',vegan:'YES'}),noAdded=reviewed({...veg,id:'no-added'}, {},{noAddedSugar:'YES',noAddedSalt:'YES',noAddedOil:'YES'});
 for(const text of ['low sugar','low salt','low oil','vegan'])assert.deepEqual(match(text,[low,noAdded]).exact.map(r=>r.product.id),['veg']);
 for(const text of ['no added sugar','no added salt','no added oil'])assert.deepEqual(match(text,[low,noAdded]).exact.map(r=>r.product.id),['no-added']);
 for(const text of ['less oil','less salt','less sugar','sugar free','no sugar','low sodium','high protein','diabetic safe'])assert.equal(match(text,[low,noAdded]).exact.length,0,text);
 for(const value of ['UNKNOWN','NO',undefined])assert.equal(match('low salt',[reviewed(veg,{}, {lowSalt:value})]).exact.length,0);
 assert.equal(match('vegan',[reviewed(chicken,{}, {vegan:'YES'})]).exact.length,0);
 assert.equal(match('low salt no added salt',[low,noAdded]).exact.length,0);
 assert.deepEqual(broadeningChoices(interpretCraving('less oil')),[]);
});
test('missing unreviewed stale malformed foreign and future metadata fail closed, ordinary names still work',()=>{
 const good=reviewed({...veg,name:'Paneer'},{tasteTags:['sweet']});
 const edits=[null,{}, {...good.catalogMetadata,reviewStatus:'draft'},{...good.catalogMetadata,reviewedRevision:1},{...good.catalogMetadata,schemaVersion:2},{...good.catalogMetadata,productId:'different'},{...good.catalogMetadata,scope:{base:false,variantIds:[]}},{...good.catalogMetadata,discovery:{tasteTags:['uncontrolled']}}];
 for(const catalogMetadata of edits){const p={...good,catalogMetadata};assert.equal(match('meetha',[p]).exact.length,0);assert.equal(match('paneer',[p]).exact.length,1);}
});
test('verified variant scope filters before cheapest price, stock and budget; new sizes never inherit',()=>{
 const variant={id:'reviewed',name:'Large',price:160,isActive:true,isAvailable:true,stockQuantity:2};
 const product=reviewed({...veg,name:'Paneer',hasVariants:true,variants:[{...variant,id:'cheap',price:5,name:'Small'},variant]},{spiceLevel:'mild'},{},{base:false,variantIds:['reviewed']});
 assert.equal(match('mild paneer under 150',[product]).exact.length,0);
 const r=match('mild paneer under 170',[product]);assert.equal(r.exact[0].price,160);assert.deepEqual(r.exact[0].product.variants.map(v=>v.id),['reviewed']);
 assert.equal(match('mild paneer',[{...product,variants:product.variants.map(v=>v.id==='reviewed'?{...v,stockQuantity:0}:v)}]).exact.length,0);
 assert.equal(match('mild paneer',[{...product,catalogMetadata:{...product.catalogMetadata,scope:{base:true,variantIds:[]}}}]).exact.length,0);
 assert.equal(match('mild paneer',[{...product,offerPercentage:10}]).exact[0].price,150);
});
test('strict reviewed matching retains serviceability availability vegetarian and price boundaries',()=>{
 const good=reviewed({...veg,name:'Paneer'},{spiceLevel:'mild'});
 const products=[good,{...good,id:'outside',chefId:'outside'},{...good,id:'empty',stockQuantity:0},{...good,id:'closed',isAvailable:false},{...good,id:'nonveg',isVeg:false},{...good,id:'costly',price:151}].map(p=>({...p,catalogMetadata:{...p.catalogMetadata,productId:p.id}}));
 assert.deepEqual(match('veg mild paneer under 150',products).exact.map(r=>r.product.id),['veg']);
 assert.equal(match('mild paneer',[good],[{...chef,isCurrentlyOpen:false,fulfillmentMode:'instant'}]).exact.length,0);
 assert.deepEqual(match('mild chicken',[good]).alternatives,[]);
});

test('medical suitability and protein marketing never become verified recipe matches',()=>{
 const p=reviewed({...veg,name:'Diabetic safe heart healthy protein rich weight loss Paneer'}, {}, {lowSugar:'YES'});
 for(const text of ['diabetic safe','heart healthy','protein rich','weight loss','low sugar diabetic safe']){const result=match(text,[p]);assert.equal(result.exact.length,0,text);assert.equal(result.status,'unverified');assert.deepEqual(broadeningChoices(result.intent),[]);}
 assert.equal(match('namkeen',[reviewed(veg,{tasteTags:['savoury']})]).exact.length,1);
});

test('F03 relative preparation semantics stay equivalent across Hindi Hinglish English',()=>{
 const p=reviewed(veg,{}, {lowSalt:'YES',lowSugar:'YES',lowOil:'YES'});
 for(const [noun,queries] of [['salt',['kam namak','कम नमक','less salt']],['sugar',['kam chini','कम चीनी','less sugar']],['oil',['kam tel','कम तेल','less oil']]])for(const query of queries){const i=interpretCraving(query);assert.deepEqual(i.requirements,[{kind:'dietary',value:'less '+noun}]);assert.equal(match(query,[p]).exact.length,0);assert.deepEqual(broadeningChoices(i),[]);}
 for(const query of ['low salt','low sugar','low oil'])assert.equal(match(query,[p]).exact.length,1);
});

test('F04 unsupported health and allergy language cannot become name matches or be broadened away',()=>{
 for(const query of ['sugarless paneer','unsweetened paneer','salt-free paneer','oil-free paneer','fat-free paneer','gluten-free roti','dairy-free paneer','nut allergy','allergic to peanuts','lactose intolerance','diabetic friendly paneer']){const p=reviewed({...veg,name:query},{},{lowSugar:'YES',lowSalt:'YES',lowOil:'YES'});const result=match(query,[p]);assert.equal(result.exact.length,0,query);assert.deepEqual(broadeningChoices(result.intent),[],query);}
 assert.equal(match('paneer',[{...veg,name:'Paneer'}]).exact.length,1);
});

test('F14 unsupported requests are distinct from missing reviewed metadata',()=>{const {unsupportedCraving}=load('src/application/user/catalog/cravingRules.ts');for(const query of ['less oil','sugarless paneer','nut allergy','high protein'])assert.equal(unsupportedCraving(interpretCraving(query)),true);for(const query of ['low salt','no added sugar','vegan','mild paneer'])assert.equal(unsupportedCraving(interpretCraving(query)),false);});
test('F06 Product Detail keeps scoped variant and revision warnings without changing selection',()=>{const {cravingSelectionReview}=load('src/application/user/catalog/cravingHandoff.ts');const source=fs.readFileSync(path.resolve(__dirname,'../src/presentation/user/screens/CatalogScreens.tsx'),'utf8');assert.ok(source.includes('cravingSelectionReview(p,variantId,route.params.craving,product.isCached)'));const warn=(product,p,variantId,route)=>cravingSelectionReview(p,variantId,route.params.craving,product.isCached).requiresAcknowledgment;const p=reviewed({...veg,hasVariants:true},{spiceLevel:'mild'},{},{base:false,variantIds:['small']});const route={params:{craving:{revision:p.catalogMetadata.revision,variantIds:['small'],labels:['mild']}}};assert.equal(warn({isCached:false},p,'small',route),false);for(const id of ['large',''])assert.equal(warn({isCached:false},p,id,route),true);assert.equal(warn({isCached:true},p,'small',route),true);assert.equal(warn({isCached:false},{...p,catalogMetadata:{...p.catalogMetadata,revision:3,reviewedRevision:3}},'small',route),true);});


test('reported Hindi and Hinglish speech aliases preserve the same strict intent',()=>{
 for(const q of ['kuch khatta','कुछ खट्टा']){const i=interpretCraving(q);assert.deepEqual(i.groups,[]);assert.deepEqual(i.requirements,[{kind:'taste',value:'sour'}]);}
 for(const q of ['khuch meeth','kuch meetha','कुछ मीठा']){const i=interpretCraving(q);assert.deepEqual(i.groups,[]);assert.deepEqual(i.requirements,[{kind:'taste',value:'sweet'}]);}
 for(const q of ['chinees','chinese','चाइनीज','चाइनीज़','चाइनीस','चायनीस','चाइनीज़']){const i=interpretCraving(q);assert.deepEqual(i.groups,[]);assert.deepEqual(i.requirements,[{kind:'cuisine',value:'Indo-Chinese'}]);assert.equal(match(q).exact.length,0,'Cuisine still needs reviewed metadata');}
 for(const q of ['veg','वेज','वेजिटेरियन']){assert.equal(interpretCraving(q).diet,'veg');assert.deepEqual(match(q).exact.map(x=>x.product.id),[veg.id]);}
 for(const q of ['non veg','नॉन वेज','नॉनवेज']){assert.equal(interpretCraving(q).diet,'nonveg');assert.deepEqual(match(q).exact.map(x=>x.product.id),[chicken.id]);}
});
test('no sugar in English and Hindi asks for clarification and never becomes no-added sugar',()=>{
 for(const q of ['no sugar','नो शुगर','बिना चीनी']){const i=interpretCraving(q);assert.match(i.clarification,/natural sugar/);assert.equal(match(q).status,'clarify');assert.deepEqual(match(q).exact,[]);assert.deepEqual(broadeningChoices(i),[]);assert.ok(!i.requirements.some(r=>r.value==='no added sugar'));}
 const i=interpretCraving('नो एडेड शुगर');assert.deepEqual(i.groups,[]);assert.deepEqual(i.requirements,[{kind:'dietary',value:'no added sugar'}]);assert.equal(i.clarification,undefined);
 assert.equal(interpretCraving('नो एडेड शुगर under 120 veg').budget,120);assert.equal(interpretCraving('नो एडेड शुगर under 120 veg').diet,'veg');
});
test('cake in Hindi finds ordinary named cake without inventing dietary or taste facts',()=>{
 const cake={...veg,id:'cake',name:'Chocolate Truffle Cake'};assert.deepEqual(match('केक',[cake,chicken]).exact.map(x=>x.product.id),['cake']);assert.equal(match('kuch meetha',[cake]).exact.length,0);
});

test('Hindi Chinese voice spelling retains veg budget and reviewed-cuisine requirements',()=>{
 const i=interpretCraving('वेज चाइनीस under 180');assert.equal(i.diet,'veg');assert.equal(i.budget,180);assert.deepEqual(i.groups,[]);assert.deepEqual(i.requirements,[{kind:'cuisine',value:'Indo-Chinese'}]);
 const unreviewed={...veg,name:'Chinese Veg Hakka Noodles',description:'Indo-Chinese kitchen menu'};assert.equal(match(i.text,[unreviewed]).exact.length,0);
});

test('mic is not listening until the native ready event arrives',async()=>{const h=harness({deferStart:true});await h.session.retry('hi-IN');assert.equal(h.changes.at(-1).state,'STARTING');h.emit('start');assert.equal(h.changes.at(-1).state,'LISTENING');await h.session.cancel();});
test('Android error 13 explains missing Hindi pack without a false listening state',async()=>{const h=harness({deferStart:true});await h.session.retry('hi-IN');h.emit('error',{error:'language-not-supported',code:13});assert.equal(h.changes.at(-1).state,'RECOGNITION_FAILED');assert.match(h.changes.at(-1).message,/Hindi speech pack is not downloaded/);assert.ok(!h.changes.some(c=>c.state==='LISTENING'));assert.equal(h.submitted.length,0);await h.session.cancel();});
test('native startup timeout never claims the user stayed silent',async()=>{const h=harness({deferStart:true,timeouts:{speech:20,listen:10}});await h.session.retry('hi-IN');await new Promise(r=>setTimeout(r,25));assert.match(h.changes.at(-1).message,/did not become ready/);assert.equal(h.changes.at(-1).state,'RECOGNITION_FAILED');await h.session.cancel();});
test('late ready event after cancel cannot turn the mic green again',async()=>{const h=harness({deferStart:true});await h.session.retry('hi-IN');const ready=h.listeners.get('start');await h.session.cancel();const count=h.changes.length;ready();assert.equal(h.changes.length,count);});


test('final hypotheses preserve confidence, deduplicate, and carry selected locale',async()=>{const h=harness();await h.session.open('hi-IN',false);h.emit('languagedetection',{detectedLanguage:'en-IN',confidence:.8});h.emit('result',{isFinal:true,results:[{transcript:' Pioneer ',confidence:.35},{transcript:'Paneer',confidence:.61},{transcript:'Paneer',confidence:.5},{transcript:' ',confidence:1}]});assert.equal(h.submitted[0],'Pioneer');assert.deepEqual(h.attempts[0],{locale:'hi-IN',final:true,detectedLanguage:'en-IN',alternatives:[{transcript:'Pioneer',confidence:.35},{transcript:'Paneer',confidence:.61}]});await h.session.cancel();});
test('unknown and partial confidence never becomes fabricated certainty',async()=>{const h=harness();await h.session.open('en-IN',false);h.emit('result',{isFinal:false,results:[{transcript:'roti',confidence:0}]});h.emit('end');assert.equal(h.attempts[0].final,false);assert.deepEqual(h.attempts[0].alternatives,[{transcript:'roti'}]);await h.session.cancel();});
test('zero final confidence remains explicit low confidence',async()=>{const h=harness();await h.session.open('en-IN',false);h.emit('result',{isFinal:true,results:[{transcript:'roadie',confidence:0}]});assert.equal(h.attempts[0].alternatives[0].confidence,0);await h.session.cancel();});
test('tap finish asks native stop, waits for final alternatives, and submits once',async()=>{const h=harness({nativeStop:true});await h.session.open('hi-IN',false);h.emit('result',{isFinal:false,results:[{transcript:'roti'}]});h.session.finish();h.session.finish();assert.equal(h.calls.stopRecognition,1);assert.equal(h.submitted.length,0);assert.equal(h.changes.at(-1).state,'PROCESSING');const staleEnd=h.listeners.get('end');h.emit('result',{isFinal:true,results:[{transcript:'10 roti',confidence:.9},{transcript:'2 roti',confidence:.4}]});staleEnd();assert.deepEqual(h.submitted,['10 roti']);assert.equal(h.attempts[0].alternatives.length,2);assert.equal(h.listeners.size,0);await h.session.cancel();});
test('cancel during startup ignores both native ready and language callbacks',async()=>{const h=harness({deferStart:true});await h.session.open('hi-IN',false);const ready=h.listeners.get('start'),language=h.listeners.get('languagedetection');await h.session.cancel();const count=h.changes.length;ready();language({detectedLanguage:'en-IN',confidence:1});assert.equal(h.changes.length,count);assert.equal(h.submitted.length,0);});
test('catalog hints are read only at recognition start and optional failures cannot block mic',async()=>{let hints=['New catalog dish'];const h=harness({hints:()=>hints});await h.session.open('hi-IN',false);assert.deepEqual(h.calls.hints,['New catalog dish']);hints=['Another catalog dish'];await h.session.retry('hi-IN');assert.deepEqual(h.calls.hints,['Another catalog dish']);await h.session.cancel();const failed=harness({hints:()=>{throw Error('optional index');}});await failed.session.open('en-IN',false);assert.equal(failed.calls.start,1);assert.deepEqual(failed.calls.hints,[]);await failed.session.cancel();});


test('default open restores welcome then listens once after TTS',async()=>{const h=harness();await h.session.open('hi-IN');assert.equal(h.calls.speak,1);assert.equal(h.calls.start,0);assert.equal(h.changes.at(-1).state,'SPEAKING');const done=h.captureDone();done();done();await flush();assert.equal(h.calls.start,1);assert.equal(h.calls.permission,1);await h.session.cancel();});
test('greeting cancellation ignores late completion',async()=>{const h=harness();await h.session.open('hi-IN');const done=h.captureDone();await h.session.cancel();done();await flush();assert.equal(h.calls.start,0);assert.equal(h.listeners.size,0);});
test('TTS error still starts listening once',async()=>{const h=harness();await h.session.open('hi-IN');h.error();h.done();await flush();assert.equal(h.calls.start,1);await h.session.cancel();});
test('slow greeting has a bounded fallback to microphone',async()=>{const h=harness({timeouts:{speech:5,listen:1000}});await h.session.open('hi-IN');await new Promise(r=>setTimeout(r,20));assert.equal(h.calls.start,1);h.done();await flush();assert.equal(h.calls.start,1);await h.session.cancel();});
test('skip greeting starts microphone without repeating welcome',async()=>{const h=harness();await h.session.open('hi-IN');const done=h.captureDone();await h.session.retry('en-IN');done();await flush();assert.equal(h.calls.speak,1);assert.equal(h.calls.start,1);assert.equal(h.calls.language,'en-IN');await h.session.cancel();});
test('background during welcome cannot start listening later',async()=>{const h=harness();await h.session.open('hi-IN');const done=h.captureDone();h.session.appStateChanged('background');done();h.session.appStateChanged('active');await flush();assert.equal(h.calls.start,0);await h.session.cancel();});

test('normally ended interim preserves completion evidence without faking a final result',async()=>{const h=harness();await h.session.retry('hi-IN');h.emit('result',{isFinal:false,results:[{transcript:'रोटी है क्या',confidence:.9}]});h.emit('end');assert.equal(h.attempts[0].final,false);assert.equal(h.attempts[0].ended,true);await h.session.cancel();});
test('opening and cancelling idle session never aborts the native speech service',async()=>{const h=harness();await h.session.cancel();assert.equal(h.calls.abort,0);await h.session.open('hi-IN');assert.equal(h.calls.abort,0);await h.session.cancel();assert.equal(h.calls.start,0);assert.equal(h.calls.abort,0);});
test('listening reflects native readiness and tolerates delayed first speech',async()=>{const h=harness({deferStart:true});await h.session.retry('hi-IN');assert.equal(h.changes.at(-1).state,'STARTING');await new Promise(r=>setTimeout(r,10));assert.equal(h.submitted.length,0);h.emit('start');await new Promise(r=>setTimeout(r,10));assert.equal(h.changes.at(-1).state,'LISTENING');h.emit('result',{isFinal:true,results:[{transcript:'roti'}]});assert.equal(h.submitted.length,1);await h.session.cancel();});

test('a final result releases capture even before native end arrives',async()=>{const h=harness();await h.session.retry('hi-IN');const before=h.calls.abort;h.emit('result',{isFinal:true,results:[{transcript:'roti'}]});assert.equal(h.calls.abort,before+1);assert.deepEqual(h.submitted,['roti']);await h.session.cancel();assert.equal(h.calls.abort,before+1);});
