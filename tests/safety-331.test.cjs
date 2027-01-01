const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),cache=new Map();
function load(f){f=path.resolve(f);if(cache.has(f))return cache.get(f).exports;const m={exports:{}};cache.set(f,m);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(n=>n.startsWith('.')?load(path.resolve(path.dirname(f),n+'.ts')):require(n),m,m.exports);return m.exports;}
const {searchFood}=load('src/application/user/catalog/hybridSearch.ts'),{interpretCraving,matchCraving}=load('src/application/user/catalog/cravingRules.ts'),d=require('./fixtures/craving-safety-331.cjs');
for(const c of d.cases)test('3.3.1 safety '+c.id+' '+c.family,async()=>{const k=c.check,r=await searchFood(c.query,k.own||d.products,d.chefs,d.categories);assert.deepEqual(r.exact.map(x=>x.product.id).sort(),c.ids.slice().sort(),c.query);if(k.quantity!=null)assert.equal(r.intent.quantity,k.quantity);if(k.budget!=null)assert.equal(r.intent.budget,k.budget);if(k.priceBasis)assert.equal(r.intent.priceBasis,k.priceBasis);if(k.available!=null)assert.equal(!!r.intent.availableOnly,k.available);if(k.clarify)assert.equal(r.status,'clarify');if(k.variants)for(const row of r.exact)assert.deepEqual(row.product.variants.map(v=>v.id).sort(),k.variants.slice().sort());});
for(const count of [2,3,4])for(const unit of [39,70,125])test('3.3.1 quantity arithmetic '+count+' x '+unit,async()=>{const product={...d.products[0],id:'matrix',name:'Juniper Corn Basket',price:unit,stockQuantity:count};for(const budget of [count*unit-1,count*unit,count*unit+1]){const q=product.name+' '+count+' chahiye, total budget '+budget;const r=await searchFood(q,[product],d.chefs,d.categories);assert.equal(r.intent.quantity,count);assert.equal(r.intent.priceBasis,'quantity');assert.equal(r.exact.length,budget>=count*unit?1:0);}});
test('3.3.1 explicit current matching cannot be overridden by discovery options',()=>{const i={...interpretCraving('Willow Millet Parcel'),availableOnly:true,quantity:2};const ps=d.products.filter(p=>p.name==='Willow Millet Parcel');const r=matchCraving(i,ps,d.chefs,d.categories,{includeUnavailable:true,ignoreStock:true,includeUnavailableProducts:true,includeUnavailableRestaurants:true});assert.deepEqual(r.exact.map(x=>x.product.id).sort(),['cheap','costly']);});
test('3.3.1 availability vocabulary in exact catalog names creates no optional filter',async()=>{for(const name of ['Now Available Basket','Only Open Parcel','Abhi Order Bowl']){const p={...d.products[0],id:'literal',name,stockQuantity:0,isAvailable:false};const r=await searchFood(name,[p],d.chefs,d.categories);assert.deepEqual(r.exact.map(x=>x.product.id),['literal']);assert.equal(!!r.intent.availableOnly,false);}});
test('3.3.1 future fulfillment is not certified as current',async()=>{const p={...d.products[0],id:'preorder',chefId:'closed',fulfillmentMode:'preorder'};const r=await searchFood(p.name+' available now',[p],d.chefs,d.categories);assert.equal(r.exact.length,0);});
test('3.3.1 made-to-order retains its existing no-stock business rule',async()=>{const p={...d.products[0],id:'custom',madeToOrder:true,stockQuantity:0};const r=await searchFood('two '+p.name+' available now',[p],d.chefs,d.categories);assert.deepEqual(r.exact.map(x=>x.product.id),['custom']);});

test('an immediate kitchen supply request excludes unavailable dishes',async()=>{
 const result=await searchFood('Which kitchen can supply Willow Millet Parcel now?',d.products,d.chefs,d.categories);
 assert.equal(result.intent.availableOnly,true);
 assert.deepEqual(result.exact.map(row=>row.product.id).sort(),['cheap','costly','limited']);
});
test('a request to keep all named choices returns each grounded dish',async()=>{
 const third={...d.products[0],id:'third',name:'Juniper Corn Basket'};
 const result=await searchFood('I am comparing Willow Millet Parcel, Dawn Rice Cup, and Juniper Corn Basket; keep all three choices in the results.',[d.products[0],d.products.at(-1),third],d.chefs,d.categories);
 assert.deepEqual(result.exact.map(row=>row.product.id).sort(),['cheap','sizes','third']);
});

test('a named variant is kept when a browsing clause contains an unrelated use of or',async()=>{
 const product={...d.products.at(-1),name:'Cedar Plum Cooler',variants:d.products.at(-1).variants.map((v,i)=>({...v,name:['Short Glass','Tall Glass','Retired Glass'][i]}))};
 for(const query of ['Short Glass Cedar Plum Cooler ka menu dikhao, aaj stock ho ya na ho','Cedar Plum Cooler Short Glass']){
  const result=await searchFood(query,[product],d.chefs,d.categories);
  assert.equal(result.exact.length,1);
  assert.deepEqual(result.exact[0].product.variants.map(v=>v.id),['small']);
  assert.equal(result.intent.availableOnly,false);
 }
 const retired=await searchFood('Cedar Plum Cooler Retired Glass',[product],d.chefs,d.categories);
 assert.deepEqual(retired.exact,[]);
 const allSizes=await searchFood('Cedar Plum Cooler',[product],d.chefs,d.categories);
 assert.deepEqual(allSizes.exact[0].product.variants.map(v=>v.id).sort(),['large','small']);
});
test('a Hindi or Hinglish current-order phrase requires stock',async()=>{
 for(const query of ['Willow Millet Parcel abhi order ke liye mil raha hai kya','Willow Millet Parcel order ke liye abhi mil rahi hai kya','two Willow Millet Parcel abhi kaun sa kitchen de sakta hai']){
  const result=await searchFood(query,d.products,d.chefs,d.categories);
  assert.equal(result.intent.availableOnly,true);
  assert.deepEqual(result.exact.map(row=>row.product.id).sort(),query.startsWith('two')?['cheap','costly']:['cheap','costly','limited']);
 }
});

test('explicit inclusive endpoints preserve the extracted price range',async()=>{
 for(const query of ['Willow Millet Parcel between 45 and 85 rupees per item, with both endpoints allowed','Willow Millet Parcel per item 45 se 85 rupees ke beech chahiye; dono boundary prices allowed hain','Willow Millet Parcel प्रति आइटम 45 से 85 रुपये के बीच चाहिए; दोनों सीमा की कीमत स्वीकार है']){
  const result=await searchFood(query,d.products,d.chefs,d.categories);
  assert.deepEqual(result.intent.price,{min:45,minInclusive:true,max:85,maxInclusive:true});
  assert.deepEqual(result.exact.map(row=>row.product.id).sort(),['cheap','costly']);
 }
 const conflict=await searchFood('Willow Millet Parcel above 45 and below 85 rupees, both endpoints allowed',d.products,d.chefs,d.categories);
 assert.equal(conflict.status,'clarify');
 assert.deepEqual(conflict.exact,[]);
});

test('a clearly optional taste preference does not filter out a named dish',async()=>{
 for(const query of ['My main choice is Willow Millet Parcel. A spicy taste would be nice, but that is only a preference.','Main choice Willow Millet Parcel hai. Spicy taste ho toh achha hai, lekin woh sirf preference hai.','मुख्य पसंद Willow Millet Parcel है। स्वाद तीखा हो तो अच्छा है, लेकिन यह केवल पसंद है।']){
  const result=await searchFood(query,d.products,d.chefs,d.categories);
  assert.deepEqual(result.intent.softPreferences,[{kind:'taste',value:'spicy'}],query);
  assert.equal(result.exact.length,6);
 }
 const strict=await searchFood('Willow Millet Parcel must be spicy',d.products,d.chefs,d.categories);
 assert.deepEqual(strict.exact,[]);
});

test('a live catalog name resolves through explicit menu-title framing',async()=>{
 for(const query of ['The current menu uses the title Willow Millet Parcel. Search by that title.','Current menu mein title Willow Millet Parcel hai. Isi title se search karo.','मौजूदा मेन्यू में नाम Willow Millet Parcel है। इसी नाम से खोज कीजिए।']){
  const result=await searchFood(query,d.products,d.chefs,d.categories);
  assert.equal(result.exact.length,6,query);
 }
 const guarded=await searchFood('The current menu uses the title Willow Millet Parcel without onion. Search by that title.',d.products,d.chefs,d.categories);
 assert.deepEqual(guarded.exact,[]);
});
