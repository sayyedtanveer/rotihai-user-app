const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function loader(baseline){const cache=new Map();return function load(relative){const file=path.resolve(root,relative);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);let source=file;if(baseline&&['cravingRules.ts','dishAliases.ts'].includes(path.basename(file)))source=path.join(baseline,'src/application/user/catalog',path.basename(file));const code=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(name=>name.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(file),name+'.ts'))):require(name),module,module.exports);return module.exports;};}
const load=loader(),rules=load('src/application/user/catalog/cravingRules.ts'),hybrid=load('src/application/user/catalog/hybridSearch.ts');

const chefs=[{id:'a',name:'Amber Table',isActive:true,isCurrentlyOpen:true},{id:'b',name:'River Kitchen',isActive:true,isCurrentlyOpen:true}];
const base={chefId:'a',price:120,stockQuantity:3,isAvailable:true,isVeg:false,categoryId:'festival',description:'',catalogMetadata:null};
const products=['Afghani Chicken Tikka','Anda Bhurji Pav','Kashmiri Dum Aloo','Malabar Fish Curry'].map((name,i)=>({...base,id:'p'+i,name}));
const categories=[{id:'festival',name:'Festival Specials'}];
const frames=[
 'bhai aaj kuch {dish} khane ka mann hai milega kya',
 'aaj kuch {dish} khane ka mood hai',
 'tumhare paas {dish} wagaira milta hai kya',
 'ek plate {dish} milega',
 'could you please show me {dish}',
 'i am really craving {dish} today',
 'please can i order {dish} tonight',
 'mujhe {dish} chahiye bhaiya',
 'hello do you have {dish} on your menu',
 '{dish} available hai kya aaj',
 'aapke paas {dish} hai kya',
 'yaar mereko {dish} khana hai',
 'show me your {dish} options please',
 'i would like {dish} please',
 'can you find {dish} for me',
 'aaj {dish} khane ka man hai',
 'kya mujhe {dish} mil sakta hai',
 'bhaiya {dish} dikhao please',
 'आज मुझे {dish} चाहिए',
 'क्या {dish} मिलेगा',
 '{dish} है क्या भाई',
 'तुम्हारे पास {dish} उपलब्ध है क्या',
 'मुझे आज {dish} खाना है',
 'please tell me do you have {dish}',
 'show {dish} under 150',
 '{dish} 150 ke andar milega kya',
 'within 150 can i get {dish}',
 'bhai {dish} १५० रुपये तक चाहिए',
 'mujhe {dish} under ₹150 chahiye',
 'aaj {dish} budget 150 please',
 'non veg {dish} dikhao',
 'show me nonveg {dish}',
 'bhai non veg mein {dish} chahiye',
 'which restaurant serves {dish}',
 '{dish} kis hotel mein milega',
 'kaunse kitchen mein {dish} available hai',
 '{dish} kidhar milegi',
 'where can i get {dish}',
 'किस होटल में {dish} मिलेगा',
 'please show restaurants serving {dish}',
 'hotel Amber Table mein {dish} milega',
 'Amber Table restaurant {dish} please',
 'which restaurant has {dish}',
 'i am looking for {dish}',
 'really would like some {dish} today',
 'please suggest {dish} options',
 'bhai {dish} khane ko milega kya',
 'mujhe aaj {dish} ki craving hai',
 'can i have {dish} please bhaiya',
 '{dish} please show me your options'
];
for(const [i,frame]of frames.entries())for(const p of products)test('sentence corpus '+i+' '+p.id,async()=>{
 const text=frame.replace('{dish}',p.name),result=await hybrid.searchFood(text,products,chefs,categories);
 assert.deepEqual(result.exact.map(r=>r.product.id),[p.id],text);
 if(text.includes('150')||text.includes('१५०'))assert.equal(result.intent.budget,150);
});
test('dynamic additions, edits, duplicate names and constraints need no source changes',async()=>{
 const mutable=[];const q='bhai aaj kuch Afghani Chicken Tikka khane ka mann hai milega kya';
 assert.equal((await hybrid.searchFood(q,mutable,chefs,[])).exact.length,0);
 mutable.push(products[0]);assert.equal((await hybrid.searchFood(q,mutable,chefs,[])).exact.length,1);
 mutable.push({...products[0],id:'new',chefId:'b'});assert.equal((await hybrid.searchFood(q,mutable,chefs,[])).totalRestaurants,2);
 mutable[0]={...mutable[0],isAvailable:false};assert.deepEqual((await hybrid.searchFood(q,mutable,chefs,[])).exact.map(r=>r.product.id),['new','p0']);
 mutable[1]={...mutable[1],stockQuantity:0};assert.equal((await hybrid.searchFood(q,mutable,chefs,[])).exact.length,2);
 const newChef={...chefs[0],id:'new-chef',name:'Freshly Opened Kitchen'};
 assert.equal((await hybrid.searchFood('Afghani Chicken Tikka',[{...products[0],chefId:newChef.id}],[newChef],[])).totalRestaurants,1);
 for(const q of ['veg Afghani Chicken Tikka','Afghani Chicken Tikka under 100','Afghani Chicken Tikka without onion','vegan Afghani Chicken Tikka'])assert.equal((await hybrid.searchFood(q,products,chefs,[])).exact.length,0,q);
});
test('current catalog category and named restaurant scope',async()=>{
 assert.equal((await hybrid.searchFood('Festival Specials please',products,chefs,categories)).totalProducts,4);
 assert.equal((await hybrid.searchFood('River Kitchen restaurant Afghani Chicken Tikka',products,chefs,categories)).totalProducts,0);
});
test('unknown modifiers clarify instead of dropping identity',async()=>{for(const text of ['smoked Afghani Chicken Tikka','Afghani Chicken Tikka jaisa','organic Anda Bhurji Pav']){const r=await hybrid.searchFood(text,products,chefs,[]);assert.equal(r.status,'clarify');assert.equal(r.exact.length,0);}});
test('holdout compositions',async()=>{for(const text of ['aaj please can i order Afghani Chicken Tikka under 150 bhai','क्या आज मुझे Anda Bhurji Pav मिलेगा please','tumhaare menu mein Kashmiri Dum Aloo dikhao yaar','Malabar Fish Curry kis kitchen mein mil sakta hai']){const r=await hybrid.searchFood(text,products,chefs,[]);assert.equal(r.exact.length,1,text);}});
test('2220-product index latency',async()=>{const many=Array.from({length:2220},(_,i)=>({...products[i%4],id:String(i)}));const timings=[];for(let i=0;i<20;i++){const t=performance.now();await hybrid.searchFood('bhai Afghani Chicken Tikka khane ka mood hai',many,chefs,[]);timings.push(performance.now()-t);}timings.sort((a,b)=>a-b);console.log(JSON.stringify({indexProducts:2220,p50Ms:timings[10],p95Ms:timings[19],heapBytes:process.memoryUsage().heapUsed}));});

test('renaming entities invalidates derived index and preserves repeated dish words',async()=>{
 const localChefs=[{...chefs[0],name:'Chicken Corner'}],localProducts=[{...products[0],name:'Chicken Soup'}];
 assert.equal((await hybrid.searchFood('Chicken Corner restaurant chicken soup',localProducts,localChefs,[])).exact.length,1);
 localProducts[0].name='Emerald Dumplings';assert.equal((await hybrid.searchFood('chicken soup',localProducts,localChefs,[])).exact.length,0);
 assert.equal((await hybrid.searchFood('Emerald Dumplings please',localProducts,localChefs,[])).exact.length,1);
 localChefs[0].name='New Table';assert.equal((await hybrid.searchFood('New Table restaurant Emerald Dumplings',localProducts,localChefs,[])).exact.length,1);
});
test('same-set before/after catalog extraction measurement',async()=>{
 if(!process.env.SENTENCE_BASELINE)return;
 const code=ts.transpileModule(fs.readFileSync(process.env.SENTENCE_BASELINE,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};new Function('require','module','exports',code)(name=>load('src/application/user/catalog/'+name.replace('./','')+'.ts'),module,module.exports);
 for(const [label,api]of [['before',module.exports],['after',hybrid]]){let correct=0,tp=0,fp=0,fn=0;const times=[];
 for(const frame of frames)for(const p of products){const start=performance.now();const result=await api.searchFood(frame.replace('{dish}',p.name),products,chefs,categories);times.push(performance.now()-start);const ids=result.exact.map(r=>r.product.id);if(ids.length===1&&ids[0]===p.id)correct++;tp+=ids.includes(p.id)?1:0;fn+=ids.includes(p.id)?0:1;fp+=ids.filter(id=>id!==p.id).length;}
 times.sort((a,b)=>a-b);console.log(JSON.stringify({evaluation:label,queries:200,correct,tp,fp,fn,recall:tp/200,falsePositiveRate:fp/600,p50Ms:times[100],p95Ms:times[190]}));}
});

test('catalog entity names never consume explicit constraints',async()=>{
 const p={...products[0],categoryId:'vegan'};
 const result=await hybrid.searchFood('vegan',[p],chefs,[{id:'vegan',name:'Vegan'}]);
 assert.equal(result.exact.length,0);assert.ok(result.intent.requirements.some(r=>r.value==='vegan'));
 const veg=await hybrid.searchFood('veg',[p],chefs,[{id:'vegan',name:'Veg'}]);assert.equal(veg.exact.length,0);assert.equal(veg.intent.diet,'veg');
});
