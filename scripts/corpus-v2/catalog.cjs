const recipes = [
 ['wheat-roti','Wheat Roti','गेहूं रोटी','gehun roti','bread',20,true,'savoury','none','home-style'],
 ['jowar-roti','Jowar Roti','ज्वार रोटी','jowar roti','bread',25,true,'savoury','none','home-style'],
 ['bajra-roti','Bajra Roti','बाजरा रोटी','bajra roti','bread',25,true,'savoury','none','home-style'],
 ['plain-paratha','Plain Paratha','सादा पराठा','plain paratha','bread',45,true,'savoury','none','home-style'],
 ['aloo-paratha','Aloo Paratha','आलू पराठा','aloo paratha','bread',65,true,'savoury','mild','home-style'],
 ['paneer-paratha','Paneer Paratha','पनीर पराठा','paneer paratha','bread',85,true,'savoury','mild','home-style'],
 ['dal-tadka','Dal Tadka','दाल तड़का','dal tadka','main',110,true,'savoury','medium','home-style'],
 ['jeera-rice','Jeera Rice','जीरा चावल','jeera chawal','main',95,true,'savoury','none','home-style'],
 ['vegetable-biryani','Vegetable Biryani','वेजिटेबल बिरयानी','vegetable biryani','main',130,true,'spicy','hot','home-style'],
 ['chicken-biryani','Chicken Biryani','चिकन बिरयानी','chicken biryani','main',180,false,'spicy','hot','home-style'],
 ['chicken-soup','Chicken Soup','चिकन सूप','chicken soup','main',105,false,'savoury','mild','home-style'],
 ['tomato-soup','Tomato Soup','टमाटर सूप','tomato soup','main',85,true,'sour','mild','home-style'],
 ['palak-paneer','Palak Paneer','पालक पनीर','palak paneer','main',150,true,'savoury','mild','home-style'],
 ['bhindi-masala','Bhindi Masala','भिंडी मसाला','bhindi masala','main',125,true,'spicy','hot','home-style'],
 ['baingan-bharta','Baingan Bharta','बैंगन भरता','baingan bharta','main',125,true,'savoury','medium','home-style'],
 ['poha','Poha','पोहा','poha','breakfast',50,true,'savoury','mild','home-style'],
 ['upma','Upma','उपमा','upma','breakfast',55,true,'savoury','mild','home-style'],
 ['misal-pav','Misal Pav','मिसल पाव','misal pav','breakfast',80,true,'spicy','hot','street-style'],
 ['vada-pav','Vada Pav','वड़ा पाव','vada pav','snack',25,true,'spicy','medium','street-style'],
 ['gulab-jamun','Gulab Jamun','गुलाब जामुन','gulab jamun','dessert',60,true,'sweet','none','home-style'],
 ['kheer','Kheer','खीर','kheer','dessert',70,true,'sweet','none','home-style'],
 ['chocolate-cake','Chocolate Cake','चॉकलेट केक','chocolate cake','cakes',140,true,'sweet','none','home-style'],
 ['hakka-noodles','Hakka Noodles','हक्का नूडल्स','hakka noodles','chinese',125,true,'savoury','medium','street-style'],
 ['veg-manchurian','Veg Manchurian','वेज मंचूरियन','veg manchurian','chinese',135,true,'spicy','hot','street-style'],
];
const categories = [
 ['bread','Rotis & Breads','रोटी और ब्रेड','rotis'],['main','Meals','भोजन','meals'],['breakfast','Breakfast','नाश्ता','breakfast'],
 ['snack','Snacks','नाश्ता','snacks'],['dessert','Desserts','मिठाई','dessert'],['cakes','Cakes','केक','cake'],['chinese','Chinese','चाइनीस','chinese'],
].map(([id,name,hi,hinglish])=>({id,name,hi,hinglish}));
const chefs=[{id:'terrace',name:'Copper Terrace',isActive:true,isCurrentlyOpen:true,latitude:19.07,longitude:72.88,distanceFromUser:1},{id:'courtyard',name:'Blue Courtyard',isActive:true,isCurrentlyOpen:true,latitude:19.07,longitude:72.88,distanceFromUser:2},{id:'closed',name:'Evening Table',isActive:true,isCurrentlyOpen:false,latitude:19.07,longitude:72.88,distanceFromUser:3}];
const products=[],facts={};
for(const [i,r] of recipes.entries()){
 const [key,name,hi,hinglish,categoryId,price,isVeg,taste,spice,style]=r;
 for(const chefId of ['terrace','courtyard',...(i%4===0?['closed']:[])]){
  const id=chefId+'-'+key,verified=chefId==='terrace',amount=price+(chefId==='courtyard'?10:0);
  const variants=key==='aloo-paratha'||key==='chicken-soup'?[{id:id+'-s',name:'Regular',price:amount,isActive:true,isAvailable:true,stockQuantity:20},{id:id+'-l',name:'Large',price:amount+30,isActive:true,isAvailable:true,stockQuantity:20}]:undefined;
  const catalogMetadata=verified?{schemaVersion:1,revision:1,reviewedRevision:1,reviewStatus:'verified',productId:id,scope:{base:!variants,variantIds:variants?.map(v=>v.id)||[]},discovery:{tasteTags:[taste],spiceLevel:spice,foodStyle:style,dishType:categoryId==='breakfast'?'breakfast':categoryId==='dessert'||categoryId==='cakes'?'dessert':categoryId==='snack'?'snack':'main'},defaultPreparation:{noAddedSugar:i%3===0?'YES':'NO',lowSugar:i%4===0?'YES':'NO',lowSalt:i%4===1?'YES':'NO',noAddedOil:i%5===0?'YES':'NO',lowOil:i%4===2?'YES':'NO',vegan:isVeg&&![5,12,19,20,21].includes(i)?'YES':'NO'}}:null;
  products.push({id,chefId,name,description:'Synthetic QA product. Never publish or order.',price:amount,isVeg,isAvailable:chefId!=='courtyard'||i%7!==0,stockQuantity:chefId==='courtyard'&&i%6===0?0:20,categoryId,catalogMetadata,...(variants?{hasVariants:true,variants}:{}),offerPercentage:i%5===0?2:0});
  facts[id]={recipe:key,verified,taste,spice,style,dishType:catalogMetadata?.discovery.dishType,preparation:catalogMetadata?.defaultPreparation||{}};
 }
 // A product whose chef is absent from the returned serviceability scope must never be retrieved.
 products.push({id:'outside-'+key,chefId:'outside',name,description:'Out-of-area QA control',price,isVeg,isAvailable:true,stockQuantity:20,categoryId,catalogMetadata:null});
 facts['outside-'+key]={recipe:key,verified:false};
}
const foods=recipes.map(([id,en,hi,hinglish])=>({id,en,hi,hinglish,recipeIds:[id],canonical:en.toLowerCase()}));
foods.push(...[
 ['roti','Roti','रोटी','roti',['wheat-roti','jowar-roti','bajra-roti']],['paratha','Paratha','पराठा','paratha',['plain-paratha','aloo-paratha','paneer-paratha']],
 ['chicken','Chicken','चिकन','chicken',['chicken-biryani','chicken-soup']],['paneer','Paneer','पनीर','paneer',['paneer-paratha','palak-paneer']],
 ['biryani','Biryani','बिरयानी','biryani',['vegetable-biryani','chicken-biryani']],['soup','Soup','सूप','soup',['chicken-soup','tomato-soup']],
].map(([id,en,hi,hinglish,recipeIds])=>({id,en,hi,hinglish,recipeIds,canonical:en.toLowerCase()})));
function discountedPrices(p){return(p.hasVariants?p.variants.filter(v=>v.isActive).map(v=>v.price):[p.price]).map(n=>Math.round(Math.max(0,n-(p.offerPercentage||0))*100)/100);}
function expected(spec){
 if(spec.clarify||spec.unverified||spec.unknown)return [];
 return products.filter(p=>{
  const c=chefs.find(c=>c.id===p.chefId);if(!c)return false;
  const f=facts[p.id];
  if(spec.foods?.length&&!spec.foods.some(id=>foods.find(x=>x.id===id).recipeIds.includes(f.recipe)))return false;
  if(spec.rejected?.length&&spec.rejected.some(id=>foods.find(x=>x.id===id).recipeIds.includes(f.recipe)))return false;
  if(spec.categories?.length&&!spec.categories.includes(p.categoryId))return false;
  if(spec.restaurant&&spec.restaurant!==p.chefId)return false;
  if(spec.availableOnly&&(!p.isAvailable||!c.isActive||!c.isCurrentlyOpen||p.stockQuantity<=0))return false;
  if(spec.diet&&p.isVeg!==(spec.diet==='veg'))return false;
  if(spec.requirements?.some(r=>!f.verified||r.kind==='taste'&&f.taste!==r.value||r.kind==='spice'&&f.spice!==r.value||r.kind==='style'&&f.style!==r.value||r.kind==='dishType'&&f.dishType!==r.value||r.kind==='dietary'&&f.preparation[r.key]!=='YES'))return false;
  const pc=spec.price;if(pc&&!discountedPrices(p).some(unit=>{const price=pc.basis==='quantity'?unit*(spec.quantity||1):unit;return (pc.min===undefined||price>pc.min||price===pc.min&&pc.minInclusive!==false)&&(pc.max===undefined||price<pc.max||price===pc.max&&pc.maxInclusive!==false);} ))return false;
  return true;
 }).map(p=>p.id).sort();
}
module.exports={recipes,foods,categories,chefs,products,facts,expected};
