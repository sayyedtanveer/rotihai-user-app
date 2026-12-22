const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function loader(baseline){const cache=new Map();return function load(relative){const file=path.resolve(root,relative);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);let source=file;if(baseline&&['cravingRules.ts','dishAliases.ts'].includes(path.basename(file)))source=path.join(baseline,'src/application/user/catalog',path.basename(file));const code=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(name=>name.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(file),name+'.ts'))):require(name),module,module.exports);return module.exports;};}
const load=loader(),rules=load('src/application/user/catalog/cravingRules.ts'),hybrid=load('src/application/user/catalog/hybridSearch.ts');

const chefs=Array.from({length:5},(_,i)=>({id:'c'+i,name:'Kitchen '+i,isActive:true,isCurrentlyOpen:true,distanceFromUser:i}));
const products=chefs.flatMap((c,i)=>Array.from({length:15},(_,j)=>({id:c.id+'-'+j,chefId:c.id,name:j%2?'Chicken Soup':'Roti',isVeg:j%2===0,price:80+i*10,stockQuantity:3,isAvailable:true,categoryId:'food',description:'',catalogMetadata:null})));
const examples=[['roti','DISH_SEARCH',true],['non veg mein kya hai','CATEGORY_DISCOVERY',false],['non veg restaurants dikhao','RESTAURANT_DISCOVERY',false],['chicken soup kis hotel mein milega','RESTAURANT_BY_DISH',false],['show me food options','BROWSE_ALL',null]];
const prefixes=['','bhai ','please ','mujhe ','yaar ','hello ','bhaiya ','aaj '];
const suffixes=['',' hai kya',' chahiye',' please',' milega kya'];
for(const [query,intent,veg]of examples)for(const prefix of prefixes)for(const suffix of suffixes)test('marketplace corpus: '+prefix+query+suffix,async()=>{
 const result=await hybrid.searchFood(prefix+query+suffix,products,chefs,[]);
 assert.equal(result.searchIntent,intent);assert.equal(result.totalRestaurants,5);assert.equal(new Set(result.exact.slice(0,5).map(r=>r.chef.id)).size,5);
 assert.equal(result.totalProducts,veg===null?75:veg?40:35);if(veg!==null)assert.ok(result.exact.every(r=>r.product.isVeg===veg));
 assert.equal(new Set(result.exact.map(r=>r.product.id)).size,result.totalProducts);
});
for(const q of ['which restaurant serves chicken soup','roti kidhar milegi','किस होटल में चिकन सूप मिलेगा','where can i get chicken soup'])test('holdout '+q,async()=>{const result=await hybrid.searchFood(q,products,chefs,[]);assert.equal(result.searchIntent,'RESTAURANT_BY_DISH');assert.equal(result.totalRestaurants,5);});
test('discovery includes closed kitchens and zero stock while preserving product availability diet budget and ingredients',async()=>{
 const changed=products.map(p=>({...p,isAvailable:p.chefId!=='c0',stockQuantity:p.chefId==='c1'?0:3}));
 const result=await hybrid.searchFood('chicken soup restaurant under 110',changed,chefs.map(c=>c.id==='c2'?{...c,isCurrentlyOpen:false}:c),[]);
 assert.deepEqual(result.restaurants.map(r=>r.chef.id),['c3','c0','c1','c2']);
 assert.equal((await hybrid.searchFood('gehu ki roti milegi kya',products,chefs,[])).exact.length,0);
 assert.equal((await hybrid.searchFood('something like that one',products,chefs,[])).searchIntent,'CLARIFICATION_REQUIRED');
});
test('marketplace latency and counts',async()=>{const samples=[];for(let i=0;i<50;i++){const start=performance.now();await hybrid.searchFood('non veg mein kya hai',products,chefs,[]);samples.push(performance.now()-start);}samples.sort((a,b)=>a-b);console.log(JSON.stringify({products:75,restaurants:5,p50Ms:samples[25],p95Ms:samples[47]}));});
