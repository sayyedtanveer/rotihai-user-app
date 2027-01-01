const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),cache=new Map();
function load(f){f=path.resolve(f);if(cache.has(f))return cache.get(f).exports;const m={exports:{}};cache.set(f,m);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(n=>n.startsWith('.')?load(path.resolve(path.dirname(f),n+'.ts')):require(n),m,m.exports);return m.exports;}
const {searchFood}=load('src/application/user/catalog/hybridSearch.ts');
const {products,chefs,categories}=require('./fixtures/craving-safety-331.cjs');
const sizes=products.at(-1);
const run=q=>searchFood(q,products,chefs,categories);
test('plain wheat roti quantity and combined budget match in Hindi, Hinglish and English',async()=>{
 const plain={...products[0],name:'Gehu Roti (Plain)',price:14,madeToOrder:true};
 const jowar={...products[1],name:'Jowar Roti',price:20,madeToOrder:true};
 for(const query of ['मुझे दो सादी गेहूँ की रोटी दिखाओ, दोनों मिलाकर ढाई सौ रुपये तक','Plain gehu roti ke do pieces dikhao, dono mila ke 250 rupees tak','Show me two plain wheat rotis under 250 rupees total']){
  const result=await searchFood(query,[plain,jowar],chefs,categories);
  assert.equal(result.intent.quantity,2,query);
  assert.equal(result.intent.budget,250,query);
  assert.equal(result.intent.priceBasis,'quantity',query);
  assert.deepEqual(result.exact.map(row=>row.product.id),[plain.id],query);
 }
});

test('a misheard Jowar Roti asks for confirmation against the local menu',async()=>{
 const jowar={...products[0],name:'Jowar Roti',price:20,madeToOrder:true};
 const heard='जावा की रोटी है क्या';
 const speechAttempt={locale:'hi-IN',final:false,ended:true,alternatives:[{transcript:heard}]};
 const voice=await searchFood(heard,[jowar],chefs,categories,{speechAttempt});
 assert.deepEqual(voice.exact,[]);
 assert.equal(voice.feedback?.retryQuery,'ज्वार रोटी है क्या');
 assert.deepEqual((await searchFood(voice.feedback.retryQuery,[jowar],chefs,categories)).exact.map(row=>row.product.id),[jowar.id]);
 const typed=await searchFood(heard,[jowar],chefs,categories);
 assert.equal(typed.feedback?.retryQuery,undefined);
 const other={...jowar,name:'Whole Wheat Roti'};
 const unrelated=await searchFood(heard,[other],chefs,categories,{speechAttempt});
 assert.notEqual(unrelated.feedback?.retryQuery,'ज्वार रोटी है क्या');
 const distinct={...products[1],name:'जावा की रोटी',price:30,madeToOrder:true};
 const literal=await searchFood(heard,[jowar,distinct],chefs,categories,{speechAttempt});
 assert.deepEqual(literal.exact.map(row=>row.product.id),[distinct.id]);
});

test('asking which types of roti are on the menu returns the roti family',async()=>{
 const plain={...products[0],name:'Gehu Roti (Plain)',price:14};
 const jowar={...products[1],name:'Jowar Roti',price:20};
 const others={...products[2],name:'Large Puri',price:12};
 const hindi='कौन-कौन से टाइप की रोटी अपने पास';
 const speechAttempt={locale:'hi-IN',final:false,ended:true,alternatives:[{transcript:hindi},{transcript:'कौन कौन से प्रकार की रोटी अपने पास'}]};
 for(const query of [hindi,'Kaun kaun si type ki roti hai','Which kinds of roti do you have?']){
  const result=await searchFood(query,[plain,jowar,others],chefs,categories,query===hindi?{speechAttempt}:{});
  assert.deepEqual(new Set(result.exact.map(row=>row.product.id)),new Set([plain.id,jowar.id]),query);
 }
});
test('postposed Hindi and Hinglish variant with an explicit item count and food total',async()=>{
 for(const q of ['Dawn Rice Cup ka Large 2 items chahiye, kul budget 160 rupees','Dawn Rice Cup का Large दो आइटम चाहिए, कुल बजट 160 रुपये','2 units of Dawn Rice Cup Large, total budget 160 rupees']){
  const r=await run(q);
  assert.equal(r.intent.quantity,2,q);
  assert.equal(r.intent.priceBasis,'quantity',q);
  assert.equal(r.exact.length,1,JSON.stringify({q,intent:r.intent}));
  assert.deepEqual(r.exact[0].product.variants.map(v=>v.id),['large'],q);
  assert.equal(r.exact[0].quantityPrice,160,q);
  const below=await run(q.replace('160','159'));
  assert.equal(below.exact.length,0,q);
 }
});
test('a per-person limit and a conflicting repeated item count require clarification',async()=>{
 for(const q of ['two Willow Millet Parcel under 100 rupees per person','Willow Millet Parcel दो चाहिए, प्रति व्यक्ति बजट 100 रुपये','2 units of Willow Millet Parcel, total budget 120 rupees for all 3']){
  const r=await run(q);
  assert.equal(r.status,'clarify',q);
  assert.equal(r.exact.length,0,q);
  assert.match(r.intent.clarification,/total food budget|how many items/i,q);
 }
});
test('an inactive requested size never falls back to a different size',async()=>{
 const unavailable={...sizes,variants:sizes.variants.map(v=>v.id==='large'?{...v,isActive:false}:v)};
 const q='Dawn Rice Cup ka Large 2 items chahiye, kul budget 160 rupees';
 const r=await searchFood(q,[unavailable],chefs,categories);
 assert.equal(r.intent.quantity,2);
 assert.equal(r.exact.length,0);
});
test('Hindi size words resolve only against matching catalog size options',async()=>{
 const bowl={...sizes,variants:sizes.variants.map((v,i)=>({...v,name:['Half','Full','Retired'][i],stockQuantity:4}))};
 for(const q of ['Dawn Rice Cup ka aadha 2 items chahiye, kul budget 80 rupees','Dawn Rice Cup का पूरा दो आइटम चाहिए, कुल बजट 160 रुपये']){
  const r=await searchFood(q,[bowl],chefs,categories);
  assert.equal(r.intent.quantity,2,q);
  assert.deepEqual(r.exact[0]?.product.variants.map(v=>v.id),q.includes('aadha')?['small']:['large'],JSON.stringify({q,intent:r.intent}));
 }
 const literal={...bowl,variants:[...bowl.variants,{...bowl.variants[0],id:'literal',name:'Aadha',price:35}]};
 const r=await searchFood('Dawn Rice Cup Aadha',[literal],chefs,categories);
 assert.deepEqual(r.exact[0]?.product.variants.map(v=>v.id),['literal']);
});

test('a repeated Hindi or Hinglish budget count is not parsed as a second price',async()=>{
 for(const q of ['Willow Millet Parcel 2 items chahiye, saare 3 ka total budget 100 rupees','Willow Millet Parcel दो आइटम चाहिए, सभी 3 का कुल बजट 100 रुपये']){
  const r=await run(q);
  assert.equal(r.status,'clarify',q);
  assert.match(r.intent.clarification,/how many items/i,q);
  assert.deepEqual(r.exact,[]);
 }
 const same=await run('Willow Millet Parcel 2 items chahiye, saare 2 ka total budget 100 rupees');
 assert.equal(same.intent.quantity,2);
 assert.equal(same.intent.budget,100);
 assert.ok(same.exact.some(row=>row.product.id==='cheap'));
});

test('made-to-order food can match the requested quantity with zero stored inventory',async()=>{
 const chef=chefs[0];
 const product={...sizes,chefId:chef.id,madeToOrder:true,stockQuantity:0,variants:sizes.variants.map(v=>({...v,stockQuantity:0}))};
 const q='Dawn Rice Cup ka Large 3 items chahiye available now, kul budget 240 rupees';
 const r=await searchFood(q,[product],[chef],categories);
 assert.equal(r.intent.quantity,3);
 assert.deepEqual(r.exact[0]?.product.variants.map(v=>v.id),['large']);
 assert.equal(r.exact[0]?.orderable,true);
});

test('aggregate budget phrasing binds to an explicit food price across scripts',async()=>{
 const bowl={...sizes,madeToOrder:true,variants:sizes.variants.map((v,i)=>({...v,name:['Half','Full','Retired'][i]}))};
 for(const [q,budget,id] of [
  ['Dawn Rice Cup Half, four items please, altogether under 160 rupees',160,'small'],
  ['4 पीस Dawn Rice Cup आधा चाहिए, सभी मिलाकर 160 रुपये तक',160,'small'],
  ['char Dawn Rice Cup poora chahiye, saare milakar 320 rupees tak',320,'large'],
  ['Dawn Rice Cup Full ke 4 items chahiye, sab mila ke 320 ke andar',320,'large'],
 ]){
  const r=await searchFood(q,[bowl],chefs,categories);
  assert.equal(r.intent.priceBasis,'quantity',q);
  assert.equal(r.intent.quantity,4,q);
  assert.deepEqual(r.exact[0]?.product.variants.map(v=>v.id),[id],q);
  const over=await searchFood(q.replace(String(budget),String(budget-1)),[bowl],chefs,categories);
  assert.equal(over.exact.length,0,q);
 }
 for(const q of ['Dawn Rice Cup Half, sab milake 160 rupees tak','Dawn Rice Cup Half 4 items chahiye, dono milake 160 rupees tak','4 Dawn Rice Cup Half, sab mila ke 160 rupees per item']){
   const r=await searchFood(q,[bowl],chefs,categories);
   assert.equal(r.status,'clarify',q);
   assert.equal(r.exact.length,0,q);
 }
});

test('a fuzzy dish match cannot take over money-attached Hindi aggregation words',async()=>{
 const drink={...sizes,madeToOrder:true,variants:sizes.variants.map((v,i)=>({...v,name:['Half','Full','Old'][i]}))};
 const other={...products[0],id:'malabar',name:'Malabar Tamarind Bowl'};
 const result=await searchFood('4 पीस Dawn Rice Cup आधा चाहिए, सभी मिलाकर 160 रुपये तक',[drink,other],chefs,categories);
 assert.equal(result.intent.quantity,4);
 assert.deepEqual(result.exact.map(r=>r.product.id),['sizes']);
 assert.deepEqual(result.exact[0].product.variants.map(v=>v.id),['small']);
});
