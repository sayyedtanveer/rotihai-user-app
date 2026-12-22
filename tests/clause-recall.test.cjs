const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function loader(baseline){const cache=new Map();return function load(relative){const file=path.resolve(root,relative);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);let source=file;if(baseline&&['cravingRules.ts','hybridSearch.ts','explicitConstraints.ts'].includes(path.basename(file)))source=path.join(baseline,path.basename(file));const code=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(name=>name.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(file),name+'.ts'))):require(name),module,module.exports);return module.exports;};}
const load=loader(process.env.CONVERSATIONAL_BASELINE),rules=load('src/application/user/catalog/cravingRules.ts'),hybrid=load('src/application/user/catalog/hybridSearch.ts');


const chefs=[{id:'a',name:'Marble Table',isActive:true,isCurrentlyOpen:true},{id:'b',name:'Cedar Terrace',isActive:true,isCurrentlyOpen:true},{id:'closed',name:'Closed Kitchen',isActive:true,isCurrentlyOpen:false}];
const categories=[{id:'meals',name:'Meals'},{id:'drink',name:'Cold Drinks'}];
const names=['Roti','Chicken Soup','Falooda','Paneer Butter Masala','Chicken Biryani','Chicken Tikka','Sweet Corn Soup','Harbor Millet Bowl'];
const products=chefs.flatMap(c=>names.map((name,i)=>({id:c.id+i,chefId:c.id,name,price:80+i*20,isVeg:![1,4,5].includes(i),isAvailable:true,stockQuantity:4,categoryId:i===2?'drink':'meals',catalogMetadata:null})));
products.push({...products[1],id:'sold',stockQuantity:0},{...products[1],id:'off',isAvailable:false},{...products[1],id:'area',chefId:'outside'});
const ids=r=>r.exact.map(x=>x.product.id).sort();
const run=q=>hybrid.searchFood(q,products,chefs,categories,{requireStock:true,requireRestaurantAvailable:true,requireProductAvailable:true});
const signature=r=>({intent:r.searchIntent,groups:r.intent.groups.flat().sort(),diet:r.intent.diet,budget:r.intent.budget,requirements:r.intent.requirements,excluded:r.intent.excludedDishes,status:r.status,products:ids(r),restaurants:r.restaurants.map(x=>x.chef.id).sort()});

const equivalences=[
 ['Chicken Soup','I got off the bus and could use Chicken Soup.'],
 ['Falooda','Mann badal gaya; ab Falooda mangwaate hain'],
 ['Roti','We returned from the station; could you show Roti?'],
 ['Chicken Soup','I arrived home; please open Chicken Soup listings.'],
 ['Cold Drinks','Could you open the Cold Drinks category?'],
 ['Marble Table','Open Marble Table listings please'],
 ['Harbor Millet Bowl','I came back; could use Harbor Millet Bowl'],
 ['non veg','Please list the nonvegetarian offerings'],
 ['non veg','maasahari dikhao'],
 ['Paneer Butter Masala','Paneer Butter Masala ki listing kholna']
];
for(const [base,q]of equivalences)test('P02 equivalence: '+q,async()=>assert.deepEqual(signature(await run(q)),signature(await run(base))));
for(const q of ['My limit is 120 rupees for Chicken Soup','Chicken Soup 120 रुपये के भीतर','Chicken Soup अधिकतम 120 रुपये','120 rupaye mein Chicken Soup','Nothing above 120 for Chicken Soup'])test('P02 maximum price: '+q,async()=>{const r=await run(q);assert.equal(r.intent.budget,120);assert.deepEqual(ids(r),['a1','b1']);});
for(const q of ['I cannot eat onion; Paneer Butter Masala','प्याज मत डालना Paneer Butter Masala','Don\'t show onion-containing Paneer Butter Masala','Paneer Butter Masala onion avoid karna','Paneer Butter Masala कांदा बिल्कुल न हो','An onion exclusion applies to Paneer Butter Masala','Paneer Butter Masala with zero onion content'])test('P02 exclusion meaning: '+q,async()=>{const r=await run(q);assert.equal(r.exact.length,0);assert.ok(r.intent.requirements.some(x=>x.kind==='exclusion'&&x.value==='onion'));assert.ok(!r.intent.requirements.some(x=>x.kind==='ingredient'&&x.value==='onion'));});
for(const q of ['I came back without onion; Chicken Soup','I got off the bus with a peanut allergy; Chicken Soup','Mann badal gaya; vegan Chicken Soup','I arrived home; Chicken Soup under 50','I returned from work; organic Chicken Soup','Could use smoked Chicken Soup','Open low sodium Chicken Soup listings','Cold Drinks chemical free','Chicken Soup no unknownnut','Chicken Soup not under 200','Chicken Soup not without onion'])test('P02 safety contrast: '+q,async()=>{const r=await run(q);assert.equal(r.exact.length,0);});
test('P02 optional metadata remains opt-in',async()=>{assert.deepEqual(ids(await run('Could use Paneer Butter Masala')),['a3','b3']);assert.equal((await run('Could use Paneer Butter Masala without onion')).status,'unverified');});
test('P02 live name and eligibility refresh',async()=>{const chef={...chefs[0],id:'fresh',name:'Orchid Courtyard'},product={...products[0],id:'fresh',chefId:'fresh',name:'Juniper Dumplings'};const query='I got off the train and could use Juniper Dumplings from Orchid Courtyard';assert.deepEqual((await hybrid.searchFood(query,[product],[chef],[])).exact.map(x=>x.product.id),['fresh']);product.isAvailable=false;const unavailable=await hybrid.searchFood(query,[product],[chef],[]);assert.equal(unavailable.exact.length,1);assert.equal(unavailable.exact[0].orderable,false);});

for(const modifier of ['organic','diabetic','renal','unsalted','halal','gluten free','no dairy'])test('P02 narrative trailing modifier retained: '+modifier,async()=>{const r=await run('I arrived home '+modifier+'; Chicken Soup');assert.equal(r.exact.length,0);});
