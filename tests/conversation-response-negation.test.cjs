const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(relative){const file=path.resolve(__dirname,'..',relative);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>name.startsWith('.')?load(path.relative(path.resolve(__dirname,'..'),path.resolve(path.dirname(file),name+'.ts'))):require(name),module,module.exports);return module.exports;}
const {searchFood}=load('src/application/user/catalog/hybridSearch.ts'),{conversationRoles}=load('src/application/user/catalog/conversationRoles.ts'),{buildCatalogIndex}=load('src/application/user/catalog/catalogIndex.ts');
const chefs=[{id:'a',name:'Copper Kitchen',isActive:true,isCurrentlyOpen:true},{id:'b',name:'Garden Kitchen',isActive:true,isCurrentlyOpen:true}];
const categories=[{id:'cake',name:'Cakes'},{id:'main',name:'Mains'}];
const base={categoryId:'cake',price:80,isVeg:true,isAvailable:true,stockQuantity:5,catalogMetadata:null};
const products=[{...base,id:'a-cake',chefId:'a',name:'Cocoa Cake'},{...base,id:'b-cake',chefId:'b',name:'Vanilla Cake',price:120,isVeg:false},{...base,id:'bread',chefId:'a',name:'Roti',categoryId:'main',price:10}];
const index=buildCatalogIndex(products,chefs,categories),run=q=>searchFood(q,products,chefs,categories),ids=r=>r.exact.map(x=>x.product.id).sort();
const positive=[
 ['नहीं मैं केक ऑर्डर करना चाहता हूं केक','मैं केक ऑर्डर करना चाहता हूं केक'],
 ['नहीं मुझे केक चाहिए','मुझे केक चाहिए'],
 ['नही मैं केक लेना चाहती हूं','मैं केक लेना चाहती हूं'],
 ['nahi mujhe cake chahiye','mujhe cake chahiye'],
 ['nahin main cake order karna chahta hu','main cake order karna chahta hu'],
 ['no I want cake','I want cake'],
 ['no we need cake','we need cake'],
 ['no I would like cake','I would like cake'],
 ['no, I want cake','I want cake'],
 ['नहीं, मुझे केक चाहिए','मुझे केक चाहिए'],
];
for(const [query,affirmative]of positive)test('reply negation preserves affirmative food request: '+query,async()=>{
 const roles=conversationRoles(query,index);assert.ok(roles.roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));assert.doesNotMatch(roles.text,/^(?:no|nahi|nahin|नहीं|नही)(?:\s|$)/u);
 const a=await run(query),b=await run(affirmative);assert.deepEqual(ids(a),ids(b));assert.deepEqual(a.intent.requirements,b.intent.requirements);assert.deepEqual(a.intent.excludedDishes,b.intent.excludedDishes);
});
test('reported Hindi device request returns all cake offerings',async()=>{const result=await run(positive[0][0]);assert.deepEqual(ids(result),['a-cake','b-cake']);assert.equal(result.intent.text,positive[0][0]);assert.equal(result.intent.requirements.length,0);});
for(const query of ['cake nahi chahiye','no I do not want cake',"no I don't want cake",'nahi mujhe cake nahi chahiye','नहीं मुझे केक नहीं चाहिए','नहीं मैं केक नहीं खाना चाहता','no cake','no I ate cake','no I want to cancel cake','no zorbly','nahi mujhe zorbly chahiye'])test('true negation or unsupported request is not removed: '+query,()=>{
 const r=conversationRoles(query,index);assert.ok(!r.roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));
});
for(const query of ['no I do not want cake','nahi mujhe cake nahi chahiye','नहीं मुझे केक नहीं चाहिए'])test('negative predicate cannot become a positive cake result: '+query,async()=>{const result=await run(query);assert.ok(!result.exact.some(x=>x.product.name.includes('Cake')));});
test('unknown food remains unresolved without a catalog anchor',async()=>{const result=await run('nahi mujhe zorbly chahiye');assert.equal(result.exact.length,0);});
test('explicit budget is preserved after reply negation',async()=>{const result=await run('no I want cake under 100');assert.equal(result.intent.budget,100);assert.deepEqual(ids(result),['a-cake']);});
test('explicit veg restriction is preserved after reply negation',async()=>{const result=await run('nahi mujhe only veg cake chahiye');assert.equal(result.intent.diet,'veg');assert.deepEqual(ids(result),['a-cake']);});
for(const query of ['no I want cake without onion under 100','nahi mujhe cake bina onion chahiye under 100','नहीं मुझे केक बिना प्याज चाहिए'])test('ingredient exclusions are retained: '+query,async()=>{const result=await run(query);assert.equal(result.exact.length,0);assert.ok(result.intent.requirements.some(r=>r.kind==='exclusion'));if(query.includes('100'))assert.equal(result.intent.budget,100);});
test('new catalog food works without a response sentence rule',()=>{const next=buildCatalogIndex([{...products[0],id:'new',name:'Nebula Millet Bowl'}],chefs,categories),result=conversationRoles('no I would like Nebula Millet Bowl',next);assert.ok(result.roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));assert.ok(result.text.includes('nebula millet bowl'));});
test('new catalog category can support an affirmative browse request',()=>{const next=buildCatalogIndex(products,chefs,[...categories,{id:'s',name:'Supper Plates'}]),result=conversationRoles('no I would like Supper Plates',next);assert.ok(result.roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));});

for(const query of ['no cake I want roti','nahi cake mujhe roti chahiye','नहीं केक मैं रोटी चाहता हूं'])test('a rejected food before the subject is never a response marker: '+query,()=>{const r=conversationRoles(query,index);assert.ok(!r.roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));});
test('affirmative predicate cleanup protects exact catalog phrase words',()=>{const next=buildCatalogIndex([{...products[0],id:'name',name:'ऑर्डर करना चाहता'}],chefs,categories),result=conversationRoles('नहीं मैं ऑर्डर करना चाहता',next);assert.ok(result.text.includes('ऑर्डर करना चाहता'));assert.ok(!result.roles.some(r=>r.reason==='affirmative first-person food-request predicate'));});
test('unrelated affirmative past/history words do not license response removal',()=>{for(const query of ['no I ordered cake','नहीं मैं केक खाता हूं','no I had cake','no I cancelled cake'])assert.ok(!conversationRoles(query,index).roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));});

test('an exact catalog identity beginning with a response marker is preserved',()=>{const next=buildCatalogIndex([{...products[0],id:'exact-name',name:'No I Want Cake'}],chefs,categories),result=conversationRoles('No I Want Cake',next);assert.equal(result.text,'no i want cake');assert.ok(!result.roles.some(r=>r.role==='discourse'&&/response negation/.test(r.reason)));});
