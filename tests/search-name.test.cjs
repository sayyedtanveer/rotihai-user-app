const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(relative,override){
 const file=path.resolve(__dirname,'..',relative);if(!override&&cache.has(file))return cache.get(file).exports;
 const module={exports:{}};if(!override)cache.set(file,module);
 const code=ts.transpileModule(override||fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>name.startsWith('.')?load(path.relative(path.resolve(__dirname,'..'),path.resolve(path.dirname(file),name+'.ts'))):require(name),module,module.exports);
 return module.exports;
}
const {interpretCraving,matchCraving}=load('src/application/user/catalog/cravingRules.ts');
const {nameSimilarity,dishNameScore}=load('src/application/user/catalog/dishNameSearch.ts');
const {serviceableChefs}=load('src/core/location/discoveryRules.ts');
const chef={id:'kitchen',isActive:true,isCurrentlyOpen:true,servicePincodes:['400001']};
const base={description:'Paneer chicken biryani promotional text',chefId:chef.id,categoryId:'main',price:140,stockQuantity:5,isAvailable:true,isVeg:true,catalogMetadata:null};
const catalog=['Paneer Butter Masala','Chicken Butter Masala','Paneer Biryani','Chicken Biryani','Dal Tadka','Dal Makhani','Roti','Rice','Idli','Dosa','Rajma Chawal','Paneer Bhurji','Veg Hakka Noodles','Chocolate Cake','Chole Masala'].map((name,i)=>({...base,id:String(i),name,isVeg:!name.startsWith('Chicken')}));
const match=(q,products=catalog,threshold=.70,chefs=[chef])=>matchCraving(interpretCraving(q),products,chefs,[],{nameThreshold:threshold}).exact.map(r=>r.product.id);
const cases=[
 ['Paneer Butter Masala',['0']],['पनीर बटर मसाला',['0']],['mujhe paneer butter masala chahiye',['0']],
 ['panner buter masla',['0']],['paneer',['0','2','11']],['biryani',['2','3']],['biriyani',['2','3']],['बिरयानी',['2','3']],
 ['chiken biryani',['3']],['dal',['4','5']],['daal tadka',['4']],['दाल तड़का',['4']],['roti',['6']],['rice',['7','10']],
 ['idly',['8']],['डोसा',['9']],['rajma chawal',['10']],['पनीर भुर्जी',['11']],['veg noodles',['12']],['केक',['13']],
 ['paneer noodles',[]],['chicken bhurji',[]],['roti rice',[]],['paneer paneeraaa',['0','2','11']],
 ['veg chicken biryani',[]],['paneer under 139',[]],['vegan paneer',[]],['nut-free paneer',[]],['mild paneer',[]],
 ['panee butter masala',['0']],['paneer buttr masala',['0']],['paneer butter masalaa',['0']],['pizza',[]],['chole',['14']],['biryne',['2','3']],['pner',['0','2','11']]
];
// A repeated misspelled token must not reuse a single candidate token.
cases[23]=['paneer paneeraaa',[]];
test('NULL metadata diagnostic: exact names work; aliases and typos use name-only evidence',()=>{
 for(const [q,expected]of cases){assert.deepEqual([...match(q)].sort(),[...(q==='pner'?[]:expected)].sort(),q);}
 assert.equal(match('paneer',[{...base,id:'x',name:'Dal Tadka'}]).length,0,'description is not dish identity');
});
test('name similarity boundary and important identity tokens',()=>{
 assert.equal(nameSimilarity('abcdefghij','abcdefgxyz'),.7);
 assert.notEqual(dishNameScore([['abcdefghij']],'abcdefgxyz',undefined,.7),null);
 assert.equal(dishNameScore([['abcdefghij']],'abcdefgxyz',undefined,.75),null);
 for(const [q,n]of [['roti','rice'],['paneer','chicken'],['dal','dosa'],['paneer biryani','paneer bhurji']])assert.equal(dishNameScore(q.split(' ').map(x=>[x]),n),null);
 assert.throws(()=>dishNameScore([['paneer']],'paneer',undefined,NaN),RangeError);
});
test('fuzzy matching never overrides availability, stock, geography, diet or budget',()=>{
 const p=catalog[0];
 for(const change of [{stockQuantity:0},{isAvailable:false},{chefId:'outside'},{price:151},{isVeg:false}])assert.deepEqual(match('veg panner under 150',[{...p,...change}]),[]);
 const kitchens=serviceableChefs([chef],{pincode:'400002'});assert.deepEqual(match('panner',[p],.7,kitchens),[]);
 assert.deepEqual(match('panner',[p],.7,[{...chef,isActive:false}]),[]);
});
test('verified facts retain revision and variant scope with fuzzy identity',()=>{
 const p={...catalog[0],hasVariants:true,variants:[{id:'small',name:'Small',price:90,stockQuantity:2,isActive:true,isAvailable:true},{id:'large',name:'Large',price:160,stockQuantity:3,isActive:true,isAvailable:true}]};
 p.catalogMetadata={schemaVersion:1,revision:2,reviewedRevision:2,reviewStatus:'verified',productId:p.id,discovery:{spiceLevel:'mild'},defaultPreparation:{vegan:'UNKNOWN'},scope:{base:false,variantIds:['large']}};
 assert.deepEqual(match('mild panner under 150',[p]),[]);
 assert.deepEqual(match('mild panner under 170',[p]),[p.id]);
 assert.deepEqual(match('vegan panner',[p]),[]);
 assert.deepEqual(match('mild panner',[{...p,catalogMetadata:{...p.catalogMetadata,reviewedRevision:1}}]),[]);
 assert.deepEqual(match('panner',[{...p,catalogMetadata:null}]),[p.id]);
});
test('threshold comparison on synthetic production-shaped catalog',()=>{
 for(const threshold of [.65,.70,.75,.80]){
  let tp=0,fp=0,fn=0;const start=performance.now();
  for(const [q,expected]of cases){const actual=match(q,catalog,threshold);tp+=actual.filter(id=>expected.includes(id)).length;fp+=actual.filter(id=>!expected.includes(id)).length;fn+=expected.filter(id=>!actual.includes(id)).length;}
  console.log(JSON.stringify({threshold,tp,fp,fn,precision:tp/(tp+fp),recall:tp/(tp+fn),elapsedMs:performance.now()-start,queries:cases.length}));
  assert.equal(fp,0);
 }
});
test('local matching benchmark, no network or database',()=>{
 const products=Array.from({length:2220},(_,i)=>({...catalog[i%catalog.length],id:'synthetic-'+i}));
 const samples=[];for(let i=0;i<12;i++){const start=performance.now();match('panner butter masala',products);samples.push(performance.now()-start);}
 samples.sort((a,b)=>a-b);console.log(JSON.stringify({products:products.length,medianMs:samples[6],p95Ms:samples[11]}));
});




test('full canonical identity ranks ahead of longer names even when parser groups reorder',()=>{
 const exact={...catalog[0],price:150};
 const extra={...exact,id:'extra',name:'Special Paneer Butter Masala',price:10};
 assert.deepEqual(match('paneer butter masala',[extra,exact]),[exact.id,'extra']);
});
test('reconstructed pre-change matcher baseline against the same local catalog',()=>{
 const relative='src/application/user/catalog/cravingRules.ts';
 const source=fs.readFileSync(path.resolve(__dirname,'..',relative),'utf8').replace(/\r\n/g,'\n');
 const start=source.indexOf('  const identities='),end=source.indexOf('\n }\n result.exact.sort',start);
 assert.ok(start>0&&end>start);
 // Reconstructed block owns its inputs; production declarations may move as stages are improved.
 const original=`  const variants=original.variants?.filter(v=>v.isActive&&v.isAvailable&&(original.madeToOrder||v.stockQuantity>0)&&Number.isFinite(v.price)&&v.price>=0);
  if(original.hasVariants&&!variants?.length)continue;
  const raw=original.hasVariants?Math.min(...variants.map(v=>v.price)):original.price;
  if(!Number.isFinite(raw)||raw<0)continue;
  const price=discountedUnitPrice(raw,original.offerPercentage||0);
  const metadata=normalize([original.name,original.description,original.section,categories.find(c=>c.id===original.categoryId)?.name].filter(Boolean).join(' '));
  const hits=intent.groups.filter(group=>group.some(alias=>contains(metadata,alias))).length;
  if(hits!==intent.groups.length)continue;
  result.exact.push({product:original.hasVariants?{...original,variants}:original,chef,price,mode:effectiveFulfillmentMode(original,chef),score:hits});`;
 const baseline=load(relative,source.slice(0,start)+original+source.slice(end)).matchCraving;
 const products=Array.from({length:2220},(_,i)=>({...catalog[i%catalog.length],description:'Freshly cooked',id:'synthetic-'+i}));
 const intent=interpretCraving('paneer butter masala');
 const timings={};
 for(const [name,matcher]of [['baseline',baseline],['current',matchCraving]]){
  const samples=[];for(let i=0;i<12;i++){const start=performance.now();matcher(intent,products,[chef],[]);samples.push(performance.now()-start);}
  samples.sort((a,b)=>a-b);timings[name]={medianMs:samples[6],p95Ms:samples[11]};
 }
 console.log(JSON.stringify({comparison:'exact query, same parsed intent; original matching block reconstructed',products:products.length,...timings}));
 assert.equal(baseline(interpretCraving('panner'),[catalog[0]],[chef],[]).exact.length,0);
 assert.equal(matchCraving(interpretCraving('panner'),[catalog[0]],[chef],[]).exact.length,1);
});
