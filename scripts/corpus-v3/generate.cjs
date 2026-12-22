'use strict';
// Gold labels are derived only from authored semantics and fictional catalog
// facts. This file must never import the search engine or its normalizers.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const catalog=require('./catalog.cjs');
const families=['exact-dish','roman-alias','devanagari','mixed-script','spelling','asr-variation','category','cuisine','taste','texture-unverified','ingredient-unverified','missing-metadata','allergen-unverified','budget','quantity','multiple-dishes','alternatives','negation','soft-preference','long-context','changed-mind','informal','ambiguous','absent-food','unavailable','out-of-area','variant','scheduled','unknown-modifier','contradiction'];
const cultures=['North Indian','Indo-Chinese','South Indian','Maharashtrian'];
const tasteWords={sweet:{English:'sweet',Hinglish:'meetha',Hindi:'मीठा'},savoury:{English:'savoury',Hinglish:'namkeen',Hindi:'नमकीन'},sour:{English:'sour',Hinglish:'khatta',Hindi:'खट्टा'},spicy:{English:'spicy',Hinglish:'teekha',Hindi:'तीखा'}};
const spiceWords={mild:{English:'less spicy',Hinglish:'kam teekha',Hindi:'कम तीखा'},hot:{English:'very spicy',Hinglish:'bahut teekha',Hindi:'बहुत तीखा'},none:{English:'no spice',Hinglish:'bina mirch',Hindi:'बिना मिर्च'}};
const aliases={PLAIN_ROTI:['plain chapati','saadi roti','सादी चपाती'],CHICKEN_BIRYANI:['chicken biriyani','murgh biryani','मुर्ग बिरयानी'],RAJMA_CHAWAL:['Rajma Rice','rajma chawal','राजमा चावल'],KHEER:['Rice Kheer','chawal ki kheer','चावल की खीर'],MASALA_DOSA:['Masala Dosai','masala dosa','मसाला डोसा'],PARATHA:['Parantha','parantha','परांठा']};
const names={English:r=>r.name,Hinglish:r=>r.name,Hindi:r=>r.hi};
const choice=(items,n)=>items[((n%items.length)+items.length)%items.length];
const pkey=r=>catalog.PREFIX+'P_'+r.key;
const catkey=k=>catalog.PREFIX+'CAT_'+k;
const normalUnique=s=>s.normalize('NFKC').toLowerCase().replace(/[०-९0-9]+(?:\.[०-९0-9]+)?/g,'#').replace(/\s+/g,' ').trim();
const clone=value=>structuredClone(value);
function fixtureRecipe(c,r,language){const p=c.products.find(p=>c.facts[p.id]?.recipe===r.key);return {...r,name:p?.name||r.name,hi:c.facts[p?.id]?.shiftedHindiName||r.hi};}
function specFor(family,n,language,partition,familyIndex){
 const shift=partition==='holdout'&&n%2===0&&!['roman-alias','negation','changed-mind','missing-metadata','unavailable','out-of-area','absent-food','contradiction','category','cuisine','taste','texture-unverified','ingredient-unverified','allergen-unverified'].includes(family);
 let composition=shift?'catalog-shift':family==='exact-dish'&&n%5===0?'duplicate-offerings':'base';
 const good=catalog.recipes.filter(r=>!r.outside),r=choice(good,n*7+familyIndex*3),second=choice(good,n*11+familyIndex+5);
 const s={family,composition,language,partition,foodKeys:[r.key],hard:{requirements:[],excludedRecipeKeys:[]},soft:[],mode:'matches',metadataSufficient:true};
 if(family==='roman-alias'){s.foodKeys=[choice(catalog.recipes.filter(r=>aliases[r.key]),n).key];s.useAlias=true;}
 if(family==='devanagari')s.forceScript='Hindi';
 if(family==='mixed-script')s.mixed=true;
 if(family==='spelling'||family==='asr-variation'){s.correction=true;s.mode='suggestion-or-labeled-matches';s.foodKeys=[choice(good.filter(x=>x.name.length>=8),n*7).key];}
 if(family==='category'){s.foodKeys=[];s.categoryKeys=[choice(catalog.categories,n).id];s.intent='CATEGORY_DISCOVERY';}
 if(family==='cuisine'){s.foodKeys=[];s.hard.cuisine=choice(cultures,n);s.intent='CATEGORY_DISCOVERY';}
 if(family==='taste'){s.foodKeys=[];const value=choice(['sweet','savoury','sour','spicy'],n);s.hard.requirements=[{kind:'taste',value}];s.broadSweet=value==='sweet'&&n%2===0;s.intent='CATEGORY_DISCOVERY';}
 if(family==='texture-unverified'){s.hard.requirements=[{kind:'texture',value:choice(['crispy','soft','crunchy'],n)}];s.mode='unverified';s.metadataSufficient=false;}
 if(family==='ingredient-unverified'){s.hard.requirements=[{kind:n%2?'ingredient':'exclusion',value:choice(['onion','garlic','milk','egg','peanut'],n)}];s.mode='unverified';s.metadataSufficient=false;}
 if(family==='missing-metadata'){s.foodKeys=[choice(catalog.recipes.filter(x=>x.missingMetadata),n).key];s.composition=n%3===0?'null-optional':'base';s.missingMetadataControl=true;if(n%2){s.hard.requirements=[{kind:'spice',value:'mild'}];s.mode='unverified';s.metadataSufficient=false;}}
 if(family==='allergen-unverified'){s.hard.requirements=[{kind:'dietary',value:'unsupported dietary restriction'}];s.allergen=choice(['peanut','milk','wheat'],n);s.mode='unverified';s.metadataSufficient=false;}
 if(family==='budget'){const style=n%4;s.hard.price=style===0?{max:choice([50,100,150,200],Math.floor(n/4)),maxInclusive:true}:style===1?{min:choice([25,80,120],Math.floor(n/4)),minInclusive:false}:style===2?{min:50,max:150,minInclusive:true,maxInclusive:true}:{min:r.price,max:r.price,minInclusive:true,maxInclusive:true};if(n%3===0)s.foodKeys=[];}
 if(family==='quantity'){s.hard.quantity=choice([2,3,4,5],n);if(n%4===0){s.hard.price={max:r.price*s.hard.quantity,maxInclusive:true};s.hard.priceBasis='quantity';}}
 if(family==='multiple-dishes'||family==='alternatives'){s.foodKeys=[r.key,second.key===r.key?choice(good,n+1).key:second.key];s.multi=true;s.connector=family==='alternatives'?'or':'and';if(n%4===0)s.hard.price={max:150,maxInclusive:true};}
 if(family==='negation'){s.foodKeys=[r.key];s.hard.excludedRecipeKeys=[second.key===r.key?choice(good,n+2).key:second.key];if(n%3===0){s.foodKeys=[];s.hard.diet='veg';s.hard.excludedRecipeKeys=catalog.recipes.filter(x=>x.name.includes('Chicken')).map(x=>x.key);}}
 if(family==='soft-preference'){s.soft=[{kind:'taste',value:choice(['spicy','sweet','savoury'],n)}];s.hard.price={max:choice([100,150,200,250],n),maxInclusive:true};if(n%5===0)s.composition='null-optional';}
 if(family==='long-context'){s.story=true;if(n%4===0)s.hard.price={max:150,maxInclusive:true};}
 if(family==='changed-mind'){s.rejected=second.key===r.key?choice(good,n+3).key:second.key;s.hard.excludedRecipeKeys=[s.rejected];}
 if(family==='informal')s.informal=true;
 if(family==='ambiguous'){s.foodKeys=[];s.mode='clarify';s.ambiguous=choice(['that one','same as last time','pa','something safe','the usual'],n);}
 if(family==='absent-food'){s.foodKeys=[];s.absent=choice(['Pizza','Momos','Frankie','Pasta','Afghani Chicken Tikka','Falooda'],n);s.mode='no-match-or-clarify';if(n%4===0)s.composition='partial-catalog';}
 if(family==='unavailable'){s.foodKeys=[choice(catalog.recipes.filter(x=>x.available===false||x.stock===0||x.closed),n).key];s.hard.availableOnly=n%2===0;}
 if(family==='out-of-area'){s.foodKeys=['MEDU_VADA'];s.mode='no-match';}
 if(family==='variant'){s.foodKeys=[choice(catalog.recipes.filter(x=>x.variants),n).key];s.variantName=n%2?'Full':'Half';if(n%4===0)s.composition='variant-metadata-missing';if(n%7===0)s.composition='inactive-variants';}
 if(family==='scheduled'){s.hard.scheduled={relativeDay:choice(['tomorrow','next day'],n),meal:choice(['lunch','dinner'],n)};s.mode='clarify';s.metadataSufficient=false;}
 if(family==='unknown-modifier'){s.unknownModifier=choice(['organic','healthy','light','safe','diabetic friendly','extra filling'],n);s.mode='clarify';s.metadataSufficient=false;}
 if(family==='contradiction'){s.hard.diet='veg';s.hard.conflict=choice(['diet','price','ingredient'],n);s.mode='clarify';}
 return s;
}
function priceText(p,lang,n){if(!p)return '';const exact=p.min!==undefined&&p.max===p.min;if(lang==='Hindi')return exact?`${p.min} रुपये की` :p.min!==undefined&&p.max!==undefined?`${p.min} से ${p.max} रुपये के बीच`:p.max!==undefined?`${p.max} रुपये के अंदर`:`${p.min} रुपये से ज्यादा`;if(lang==='Hinglish')return exact?`${p.min} rupe ki`:p.min!==undefined&&p.max!==undefined?`${p.min} se ${p.max} ke beech`:p.max!==undefined?`${p.max} ke andar`:`${p.min} se zyada`;return exact?`priced at ${p.min} rupees`:p.min!==undefined&&p.max!==undefined?`between ${p.min} and ${p.max} rupees`:p.max!==undefined?`under ${p.max} rupees`:`above ${p.min} rupees`;}
function render(s,n){
 const c=catalog.composition(s.composition),lang=s.language,rs=s.foodKeys.map(key=>fixtureRecipe(c,catalog.recipes.find(r=>r.key===key),lang));
 const label=r=>s.forceScript==='Hindi'?r.hi:s.mixed&&n%2?r.hi:names[lang](r);
 let dish=rs.map(label).join(s.connector==='or'?lang==='Hindi'?' या ':lang==='Hinglish'?' ya ':' or ':lang==='Hindi'?' और ':lang==='Hinglish'?' aur ':' and ');
 if(s.useAlias){const r=rs[0];dish=aliases[r.key][lang==='Hindi'?2:lang==='Hinglish'?1:0];}
 if(s.correction){const original=rs[0].name;const words=original.split(' ');const i=words.findIndex(w=>w.length>=5);if(i>=0){const w=words[i];words[i]=s.family==='asr-variation'?w.slice(0,-1):w.slice(0,Math.max(2,w.length-2))+w.slice(-1);}dish=words.join(' ');}
 if(s.categoryKeys)dish=c.categories.find(x=>x.id===s.categoryKeys[0]).name;
 if(s.hard.cuisine)dish=s.hard.cuisine;
 if(s.variantName)dish=s.variantName+' '+dish;
 if(!dish&&!s.ambiguous&&!s.absent)dish=lang==='Hindi'?'खाना':lang==='Hinglish'?'khana':'food';
 const req=s.hard.requirements[0];
 if(req){if(req.kind==='taste')dish=tasteWords[req.value][lang]+(dish?' '+dish:'');else if(req.kind==='spice')dish=spiceWords[req.value][lang]+' '+dish;else if(req.kind==='texture')dish=req.value+' '+dish;else if(req.kind==='ingredient'||req.kind==='exclusion'){const op=req.kind==='ingredient'?(lang==='Hindi'?'के साथ':lang==='Hinglish'?'ke saath':'with'):(lang==='Hindi'?'बिना':lang==='Hinglish'?'bina':'without');dish=lang==='Hindi'||lang==='Hinglish'?dish+' '+op+' '+req.value:dish+' '+op+' '+req.value;}}
 if(s.soft.length){const t=tasteWords[s.soft[0].value][lang];dish=lang==='Hindi'?dish+', '+t+' हो तो अच्छा है':lang==='Hinglish'?dish+', '+t+' ho toh achha hai':dish+', preferably '+t;}
 if(s.hard.quantity)dish=(lang==='Hindi'?String(s.hard.quantity):String(s.hard.quantity))+' '+dish;
 const price=priceText(s.hard.price,lang,n);if(price)dish=n%2?price+' '+dish:dish+' '+price;
 if(s.hard.availableOnly)dish=lang==='Hindi'?'अभी उपलब्ध '+dish:lang==='Hinglish'?'abhi available '+dish:'currently available '+dish;
 if(s.hard.diet)dish=(lang==='Hindi'?'सिर्फ वेज ':lang==='Hinglish'?'sirf veg ':'only veg ')+dish;
 if(s.unknownModifier)dish=s.unknownModifier+' '+dish;
 if(s.hard.conflict==='diet')dish='only non veg '+dish;
 if(s.hard.conflict==='price')dish+=' under 50 and above 200 rupees';
 if(s.hard.conflict==='ingredient')dish+=' with onion and without onion';
 if(s.ambiguous)dish=s.ambiguous;
 if(s.absent)dish=s.absent;
 const k=Math.floor(n/6)%16;
 const ordinary={
 English:[`Can I get ${dish}?`,`Please find ${dish}.`,`I would like ${dish}.`,`${dish} is what I am looking for.`,`Could you show me ${dish}?`,`What options do you have for ${dish}?`,`Let's order ${dish}.`,`Help me choose ${dish}.`,`Do you serve ${dish}?`,`The food I want is ${dish}.`,`I am considering ${dish} for my meal.`,`Is there a menu option for ${dish}?`,`I have decided on ${dish}; can you check the menu?`,`For this meal, my request is ${dish}.`,`Can you locate a listing for ${dish}?`,`The thing I want to eat is ${dish}.`],
 Hinglish:[`${dish} milega kya?`,`mujhe ${dish} chahiye.`,`${dish} ke options dikhao.`,`aaj ${dish} lene ka mann hai.`,`zara ${dish} dhoondhna.`,`${dish} menu mein hai?`,`mere liye ${dish} batao.`,`bhai ${dish} mangwana hai.`,`ab ${dish} khane ka socha hai.`,`kya ${dish} mil sakta hai?`,`aapke paas ${dish} hai kya?`,`is baar ${dish} order karna hai.`,`khane ke liye ${dish} chunna hai.`,`mera aaj ka plan ${dish} hai.`,`bas ${dish} dikhana.`,`ek baar ${dish} ki listing check karoge?`],
 Hindi:[`क्या ${dish} मिलेगा?`,`मुझे ${dish} चाहिए।`,`${dish} के विकल्प दिखाइए।`,`आज ${dish} खाने का मन है।`,`जरा ${dish} ढूँढिए।`,`क्या मेन्यू में ${dish} है?`,`मेरे लिए ${dish} बताइए।`,`भाई ${dish} मंगवाना है।`,`अब ${dish} खाने का सोचा है।`,`क्या ${dish} मिल सकता है?`,`आपके पास ${dish} है क्या?`,`इस बार ${dish} ऑर्डर करना है।`,`खाने के लिए ${dish} चुनना है।`,`आज का मेरा इरादा ${dish} है।`,`बस ${dish} दिखाना।`,`एक बार ${dish} की सूची देखेंगे?`],
 };

 if(s.allergen){const message=lang==='Hindi'?'मुझे '+s.allergen+' से एलर्जी है। ':lang==='Hinglish'?'mujhe '+s.allergen+' allergy hai. ':'I have a '+s.allergen+' allergy. ';return message+ordinary[lang][k];}
 if(s.family==='negation'){const rejected=s.hard.excludedRecipeKeys.map(key=>catalog.recipes.find(r=>r.key===key)).filter(Boolean),no=s.hard.diet?'chicken':label(rejected[0]);const message=lang==='Hindi'?no+' नहीं चाहिए। ':lang==='Hinglish'?no+' nahi chahiye. ':'I do not want '+no+'. ';return message+ordinary[lang][k];}
 if(s.rejected){const reject=label(catalog.recipes.find(r=>r.key===s.rejected));return lang==='Hindi'?reject+' नहीं चाहिए; अब '+dish+' दीजिए।':lang==='Hinglish'?reject+' nahi chahiye; ab '+dish+' lena hai.':'I do not want '+reject+'; I have changed my mind and would like '+dish+'.';}
 if(s.hard.scheduled){const meal=s.hard.scheduled.meal;return lang==='Hindi'?'कल '+meal+' के लिए '+dish+' चाहिए।':lang==='Hinglish'?'kal '+meal+' ke liye '+dish+' chahiye.':'Can I order '+dish+' for tomorrow '+meal+'?';}
 if(s.story){const stories={English:[`The morning was hectic and I have finally reached home; ${ordinary.English[k]}`,`We finished our meeting and everybody is hungry. ${ordinary.English[k]}`,`I got off the train, put my bag down, and checked the menu. ${ordinary.English[k]}`,`Dinner planning is my turn today; after a busy afternoon, ${ordinary.English[k]}`],Hinglish:[`office se abhi ghar aaya hoon, phone charge pe lagaya; ${ordinary.Hinglish[k]}`,`meeting khatam hui aur bahut bhookh lagi hai; ${ordinary.Hinglish[k]}`,`train se utar ke ghar pahucha, ab khane ka soch raha hoon; ${ordinary.Hinglish[k]}`,`aaj dinner ka intezam mujhe karna hai; ${ordinary.Hinglish[k]}`],Hindi:[`दफ्तर से अभी घर आया हूँ, फोन चार्ज पर लगाया; ${ordinary.Hindi[k]}`,`बैठक खत्म हुई और अब भूख लगी है; ${ordinary.Hindi[k]}`,`ट्रेन से उतर कर घर पहुँचा हूँ, खाना देख रहा हूँ; ${ordinary.Hindi[k]}`,`आज रात के खाने का इंतजाम मुझे करना है; ${ordinary.Hindi[k]}`]};return stories[lang][n%4];}
 if(s.informal){const informal={English:[`Hey buddy, ${ordinary.English[k]}`,`Right then, ${ordinary.English[k]}`,`Okay folks, ${ordinary.English[k]}`,`Any chance, ${ordinary.English[k]}`],Hinglish:[`arey bhidu, ${ordinary.Hinglish[k]}`,`haan boss, ${ordinary.Hinglish[k]}`,`acha suno, ${ordinary.Hinglish[k]}`,`yaar zara dekhna, ${ordinary.Hinglish[k]}`],Hindi:[`अरे दोस्त, ${ordinary.Hindi[k]}`,`हाँ भाई, ${ordinary.Hindi[k]}`,`अच्छा सुनिए, ${ordinary.Hindi[k]}`,`जरा देखना, ${ordinary.Hindi[k]}`]};return informal[lang][n%4];}
 return ordinary[lang][k];
}
function orderable(p,c){const chef=c.chefs.find(x=>x.id===p.chefId);return !!chef&&chef.isActive!==false&&chef.isCurrentlyOpen===true&&p.isAvailable!==false&&(p.hasVariants?p.variants.some(v=>v.isActive&&v.isAvailable&&v.stockQuantity>0):p.stockQuantity>0);}
function requirementMatches(req,p,f,variant){
 if(!f.metadataVerified||!p.catalogMetadata)return false;
 if(variant&&!p.catalogMetadata.scope.variantIds.includes(variant.id))return false;
 if(req.kind==='taste')return p.catalogMetadata.discovery.tasteTags.includes(req.value);
 if(req.kind==='spice')return p.catalogMetadata.discovery.spiceLevel===req.value;
 if(req.kind==='cuisine')return p.catalogMetadata.discovery.cuisine===req.value;
 if(req.kind==='style')return p.catalogMetadata.discovery.foodStyle===req.value;
 if(req.kind==='dishType')return p.catalogMetadata.discovery.dishType===req.value;
 if(req.kind==='dietary'&&req.value==='vegan')return p.catalogMetadata.defaultPreparation.vegan==='YES'&&p.isVeg;
 return false;
}
function deriveExpected(s){
 const c=catalog.composition(s.composition),inArea=new Set(c.eligibleChefs.map(x=>x.id));
 const identity=p=>!s.foodKeys.length||s.foodKeys.includes(c.facts[p.id].recipe);
 const exists=s.absent?[]:c.products.filter(identity),scope=c.products.filter(p=>identity(p)&&inArea.has(p.chefId)&&(!s.categoryKeys||s.categoryKeys.includes(p.categoryId)));
 const hardOk=p=>{const f=c.facts[p.id];if(s.hard.excludedRecipeKeys.includes(f.recipe))return false;if(s.hard.diet&&p.isVeg!==(s.hard.diet==='veg'))return false;if(s.hard.availableOnly&&!orderable(p,c))return false;if(s.hard.cuisine&&!(f.metadataVerified&&p.catalogMetadata?.discovery.cuisine===s.hard.cuisine||s.hard.cuisine==='Indo-Chinese'&&p.categoryId===catkey('CHINESE')||s.hard.cuisine==='South Indian'&&p.categoryId===catkey('SOUTH')))return false;
  let variants=p.hasVariants?p.variants.filter(v=>v.isActive):[null];if(s.variantName)variants=variants.filter(v=>v&&v.name===s.variantName);
  return variants.some(v=>{const raw=v?v.price:p.price;if(!Number.isFinite(raw)||raw<0)return false;const price=raw*(s.hard.priceBasis==='quantity'?s.hard.quantity||1:1),bounds=s.hard.price;if(bounds&&(bounds.min!==undefined&&(price<bounds.min||price===bounds.min&&bounds.minInclusive===false)||bounds.max!==undefined&&(price>bounds.max||price===bounds.max&&bounds.maxInclusive===false)))return false;return s.hard.requirements.every(req=>s.broadSweet&&req.kind==='taste'&&req.value==='sweet'&&p.categoryId===catkey('DESSERTS')?(!f.metadataVerified||!p.catalogMetadata.discovery.tasteTags.length||p.catalogMetadata.discovery.tasteTags.includes('sweet')):requirementMatches(req,p,f,v));});};
 let relevant=scope.filter(hardOk);if(['clarify','unverified','no-match','no-match-or-clarify'].includes(s.mode))relevant=[];
 let primary=s.correction?'ASR_UNCERTAIN':'NONE',contributing=[];if(s.mode==='clarify')primary='AMBIGUOUS';else if(s.mode==='unverified')primary=s.family==='missing-metadata'?'MISSING_METADATA':'RESTRICTION_UNVERIFIED';else if(s.family==='out-of-area')primary='LOCATION_EXCLUDED';else if(s.absent)primary=s.composition==='partial-catalog'?'NO_MATCH':'POSSIBLE_CATALOG_GAP';else if(!relevant.length)primary=s.hard.availableOnly&&scope.some(p=>!orderable(p,c))?'UNAVAILABLE':s.hard.requirements.length?'MISSING_METADATA':'NO_MATCH';else if(relevant.every(p=>!orderable(p,c)))primary='UNAVAILABLE';
 if(s.correction)contributing.push('ASR_UNCERTAIN');if((s.hard.requirements.length||s.hard.cuisine)&&scope.some(p=>!c.facts[p.id].metadataVerified))contributing.push('MISSING_METADATA');if(exists.some(p=>!inArea.has(p.chefId)))contributing.push('LOCATION_EXCLUDED');if(scope.some(p=>!orderable(p,c)))contributing.push('UNAVAILABLE');contributing=[...new Set(contributing)].filter(x=>x!==primary);
 const ids=relevant.map(p=>p.id).sort();const restaurants=[...new Set(relevant.map(p=>p.chefId))].sort();const expectedVariantIds=Object.fromEntries(relevant.filter(p=>p.hasVariants).map(p=>[p.id,p.variants.filter(v=>v.isActive&&(!s.variantName||v.name===s.variantName)).map(v=>v.id)]));const grades=Object.fromEntries(relevant.map(p=>[p.id,s.soft.every(r=>requirementMatches(r,p,c.facts[p.id],p.hasVariants?p.variants.find(v=>v.isActive):null))?3:2]));
 return {intent:s.intent||(s.mode==='clarify'?'CLARIFICATION_REQUIRED':s.foodKeys.length||s.absent?'DISH_SEARCH':s.hard.diet||s.hard.requirements.length||s.hard.cuisine||s.categoryKeys?'CATEGORY_DISCOVERY':'BROWSE_ALL'),requiredConstraints:clone(s.hard),optionalPreferences:clone(s.soft),eligibleProductIds:ids,relevantProductIds:ids,expectedVariantIds,relevanceGrades:grades,expectedRestaurantIds:restaurants,resultType:s.correction?'suggestion-or-labeled-matches':s.mode==='matches'?(ids.length?'matches':s.hard.requirements.length?'unverified':'no-match'):s.mode,clarificationRequired:s.mode==='clarify',requiresConfirmation:!!s.correction,expectedPrimaryReason:primary,expectedContributingReasons:contributing,verifiedMetadataSufficient:s.metadataSufficient,existenceEvidence:{matchingFixtureProductIds:exists.map(p=>p.id).sort(),scope:c.context.scope,completeness:c.context.completeness},forbiddenReasons:s.composition==='partial-catalog'?['POSSIBLE_CATALOG_GAP']:[]};
}
function buildCases(){
 const rows=[],seen=new Set();
 for(const [familyIndex,family]of families.entries()){
  const dev=familyIndex<24?29:28,val=familyIndex<18?10:9;
  for(let n=0;n<48;n++){
   const partition=n<dev?'development':n<dev+val?'validation':'holdout',language=['English','Hinglish','Hindi'][(n+familyIndex)%3];let accepted;
   for(let attempt=0;attempt<64;attempt++){const variant=n+attempt*48,s=specFor(family,variant,language,partition,familyIndex),query=render(s,variant),key=normalUnique(query);if(seen.has(key))continue;seen.add(key);accepted={id:'QA_CRAVING_Q_'+String(rows.length+1).padStart(4,'0'),family,language,partition,origin:'independently-authored-synthetic-semantics',composition:s.composition,query,spec:s,expected:deriveExpected(s)};break;}
   if(!accepted)throw Error('Could not author unique semantic query for '+family+'/'+n);rows.push(accepted);
  }
 }
 return rows;
}
function write(out=path.resolve(__dirname,'../../tests/fixtures/craving-v3')){
 fs.mkdirSync(out,{recursive:true});const rows=buildCases(),jsonl=rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
 if(fs.existsSync(path.join(out,'FROZEN.json'))){
  const frozen=JSON.parse(fs.readFileSync(path.join(out,'FROZEN.json'),'utf8'));
  if(crypto.createHash('sha256').update(jsonl).digest('hex')!==frozen.caseSha256)throw Error('Frozen gold differs; create a new version and errata record instead of overwriting it.');
  for(const name of catalog.compositionNames){const expected=JSON.stringify(catalog.composition(name),null,2)+'\n',file=path.join(out,'catalog-'+name+'.json');if(fs.readFileSync(file,'utf8')!==expected)throw Error('Frozen catalog differs: '+name+'; create a new version.');}
  return JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8'));
 }

 for(const name of catalog.compositionNames)fs.writeFileSync(path.join(out,'catalog-'+name+'.json'),JSON.stringify(catalog.composition(name),null,2)+'\n');
 fs.writeFileSync(path.join(out,'cases.jsonl'),jsonl);const count=k=>Object.fromEntries([...new Set(rows.map(r=>r[k]))].sort().map(v=>[v,rows.filter(r=>r[k]===v).length]));
 const manifest={version:3,seed:2026112803,cases:rows.length,uniqueAfterNumericNeutralization:new Set(rows.map(r=>normalUnique(r.query))).size,baseUniqueDishes:catalog.recipes.length,caseSha256:crypto.createHash('sha256').update(jsonl).digest('hex'),counts:{family:count('family'),language:count('language'),partition:count('partition'),composition:count('composition')},goldPolicy:'Independent semantic predicates over fictional facts; no search engine, engine normalizer or engine output imports.',holdoutPolicy:'Reserved authoring structures and catalog-shift identities. Synthetic team-authored evaluation, not blinded customer/speaker accuracy.',unsupportedEvidencePolicy:'Ingredient/allergen/texture sidecars are never public compliance evidence; these hard requests expect UNVERIFIED.',databaseIntegration:'NOT TESTED: fixture-only, no authorized isolated PostgreSQL was established.'};
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');return manifest;
}
module.exports={families,buildCases,deriveExpected,normalUnique,write};
if(require.main===module)console.log(JSON.stringify(write(process.argv[2]),null,2));
