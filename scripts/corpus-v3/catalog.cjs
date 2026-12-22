'use strict';
// Fictional QA data only. No database or network dependency.
const PREFIX='QA_CRAVING_';
const rows=[
  [
    "PLAIN_ROTI",
    "Plain Roti",
    "सादी रोटी",
    "BREADS",
    "North Indian",
    12,
    true,
    "savoury",
    "none",
    [
      "wheat"
    ],
    {
      "family": "roti"
    }
  ],
  [
    "OIL_ROTI",
    "Oil Roti",
    "तेल वाली रोटी",
    "BREADS",
    "North Indian",
    15,
    true,
    "savoury",
    "none",
    [
      "wheat",
      "oil"
    ],
    {
      "family": "roti",
      "missingMetadata": true
    }
  ],
  [
    "TANDOORI_ROTI",
    "Tandoori Roti",
    "तंदूरी रोटी",
    "BREADS",
    "North Indian",
    25,
    true,
    "savoury",
    "none",
    [
      "wheat"
    ],
    {
      "family": "roti"
    }
  ],
  [
    "PARATHA",
    "Paratha",
    "पराठा",
    "BREADS",
    "North Indian",
    45,
    true,
    "savoury",
    "mild",
    [
      "wheat",
      "oil"
    ]
  ],
  [
    "PANEER_BUTTER_MASALA",
    "Paneer Butter Masala",
    "पनीर बटर मसाला",
    "NORTH",
    "North Indian",
    180,
    true,
    "savoury",
    "mild",
    [
      "milk",
      "onion",
      "tomato"
    ]
  ],
  [
    "DAL_TADKA",
    "Dal Tadka",
    "दाल तड़का",
    "NORTH",
    "North Indian",
    90,
    true,
    "savoury",
    "medium",
    [
      "lentil",
      "garlic"
    ],
    {
      "vegan": true
    }
  ],
  [
    "RAJMA_CHAWAL",
    "Rajma Chawal",
    "राजमा चावल",
    "NORTH",
    "North Indian",
    110,
    true,
    "savoury",
    "mild",
    [
      "kidney bean",
      "rice"
    ],
    {
      "vegan": true
    }
  ],
  [
    "CHOLE_BHATURE",
    "Chole Bhature",
    "छोले भटूरे",
    "NORTH",
    "North Indian",
    125,
    true,
    "spicy",
    "hot",
    [
      "chickpea",
      "wheat"
    ]
  ],
  [
    "CHICKEN_BIRYANI",
    "Chicken Biryani",
    "चिकन बिरयानी",
    "MUGHLAI",
    "North Indian",
    140,
    false,
    "spicy",
    "hot",
    [
      "chicken",
      "rice",
      "onion"
    ],
    {
      "variants": true
    }
  ],
  [
    "CHICKEN_CURRY",
    "Chicken Curry",
    "चिकन करी",
    "MUGHLAI",
    "North Indian",
    190,
    false,
    "spicy",
    "hot",
    [
      "chicken",
      "onion"
    ]
  ],
  [
    "BUTTER_CHICKEN",
    "Butter Chicken",
    "बटर चिकन",
    "MUGHLAI",
    "North Indian",
    230,
    false,
    "savoury",
    "mild",
    [
      "chicken",
      "milk",
      "tomato"
    ]
  ],
  [
    "VEG_FRIED_RICE",
    "Veg Fried Rice",
    "वेज फ्राइड राइस",
    "CHINESE",
    "Indo-Chinese",
    95,
    true,
    "savoury",
    "mild",
    [
      "rice",
      "carrot"
    ],
    {
      "variants": true,
      "vegan": true
    }
  ],
  [
    "CHICKEN_FRIED_RICE",
    "Chicken Fried Rice",
    "चिकन फ्राइड राइस",
    "CHINESE",
    "Indo-Chinese",
    140,
    false,
    "savoury",
    "medium",
    [
      "chicken",
      "rice",
      "egg"
    ]
  ],
  [
    "VEG_HAKKA_NOODLES",
    "Veg Hakka Noodles",
    "वेज हक्का नूडल्स",
    "CHINESE",
    "Indo-Chinese",
    115,
    true,
    "savoury",
    "medium",
    [
      "wheat",
      "carrot"
    ],
    {
      "missingMetadata": true
    }
  ],
  [
    "CHICKEN_MANCHURIAN",
    "Chicken Manchurian",
    "चिकन मंचूरियन",
    "CHINESE",
    "Indo-Chinese",
    175,
    false,
    "spicy",
    "hot",
    [
      "chicken",
      "wheat",
      "soy"
    ]
  ],
  [
    "CHILLI_PANEER",
    "Chilli Paneer",
    "चिली पनीर",
    "CHINESE",
    "Indo-Chinese",
    165,
    true,
    "spicy",
    "hot",
    [
      "milk",
      "soy"
    ]
  ],
  [
    "MASALA_DOSA",
    "Masala Dosa",
    "मसाला डोसा",
    "SOUTH",
    "South Indian",
    85,
    true,
    "savoury",
    "mild",
    [
      "rice",
      "potato"
    ],
    {
      "vegan": true
    }
  ],
  [
    "IDLI_SAMBAR",
    "Idli Sambar",
    "इडली सांभर",
    "SOUTH",
    "South Indian",
    65,
    true,
    "savoury",
    "mild",
    [
      "rice",
      "lentil"
    ],
    {
      "vegan": true
    }
  ],
  [
    "MEDU_VADA",
    "Medu Vada",
    "मेदू वड़ा",
    "SOUTH",
    "South Indian",
    70,
    true,
    "savoury",
    "medium",
    [
      "lentil",
      "oil"
    ],
    {
      "outside": true
    }
  ],
  [
    "VADA_PAV",
    "Vada Pav",
    "वड़ा पाव",
    "STREET",
    "Maharashtrian",
    30,
    true,
    "spicy",
    "hot",
    [
      "potato",
      "wheat"
    ],
    {
      "stock": 0
    }
  ],
  [
    "PAV_BHAJI",
    "Pav Bhaji",
    "पाव भाजी",
    "STREET",
    "Maharashtrian",
    95,
    true,
    "savoury",
    "medium",
    [
      "potato",
      "wheat",
      "milk"
    ]
  ],
  [
    "SAMOSA",
    "Samosa",
    "समोसा",
    "STREET",
    "North Indian",
    25,
    true,
    "savoury",
    "medium",
    [
      "wheat",
      "potato"
    ]
  ],
  [
    "BHEL_PURI",
    "Bhel Puri",
    "भेल पुरी",
    "STREET",
    "Maharashtrian",
    55,
    true,
    "sour",
    "medium",
    [
      "rice",
      "peanut"
    ],
    {
      "vegan": true
    }
  ],
  [
    "VEG_SANDWICH",
    "Veg Sandwich",
    "वेज सैंडविच",
    "SNACKS",
    "Other",
    70,
    true,
    "savoury",
    "none",
    [
      "wheat",
      "tomato"
    ],
    {
      "missingMetadata": true
    }
  ],
  [
    "CHICKEN_SANDWICH",
    "Chicken Sandwich",
    "चिकन सैंडविच",
    "SNACKS",
    "Other",
    120,
    false,
    "savoury",
    "mild",
    [
      "chicken",
      "wheat"
    ],
    {
      "closed": true
    }
  ],
  [
    "GULAB_JAMUN",
    "Gulab Jamun",
    "गुलाब जामुन",
    "DESSERTS",
    "North Indian",
    60,
    true,
    "sweet",
    "none",
    [
      "milk",
      "wheat"
    ],
    {
      "available": false
    }
  ],
  [
    "JALEBI",
    "Jalebi",
    "जलेबी",
    "DESSERTS",
    "North Indian",
    50,
    true,
    "sweet",
    "none",
    [
      "wheat",
      "sugar"
    ]
  ],
  [
    "KHEER",
    "Kheer",
    "खीर",
    "DESSERTS",
    "North Indian",
    75,
    true,
    "sweet",
    "none",
    [
      "milk",
      "rice"
    ]
  ],
  [
    "RASMALAI",
    "Rasmalai",
    "रसमलाई",
    "DESSERTS",
    "North Indian",
    100,
    true,
    "sweet",
    "none",
    [
      "milk"
    ]
  ],
  [
    "GAJAR_HALWA",
    "Gajar Halwa",
    "गाजर हलवा",
    "DESSERTS",
    "North Indian",
    90,
    true,
    "sweet",
    "none",
    [
      "carrot",
      "milk"
    ],
    {
      "missingMetadata": true
    }
  ]
];

const recipes=rows.map(([key,name,hi,category,cuisine,price,veg,taste,spice,ingredients,extra={}])=>({key,name,hi,category,cuisine,price,veg,taste,spice,ingredients,...extra}));
const categories=[['BREADS','Rotis and Breads'],['NORTH','North Indian Meals'],['MUGHLAI','Mughlai'],['CHINESE','Chinese'],['SOUTH','South Indian'],['STREET','Street Snacks'],['SNACKS','Sandwiches'],['DESSERTS','Desserts']].map(([key,name])=>({id:PREFIX+'CAT_'+key,name}));
const chef=(key,name,open=true)=>({id:PREFIX+'CHEF_'+key,name,chefType:'hotel',isActive:true,isCurrentlyOpen:open,fulfillmentMode:'instant',distanceFromUser:key==='OUTSIDE'?50:1,servicePincodes:[key==='OUTSIDE'?'999999':'400070']});
const chefs=[chef('HOME','QA_CRAVING Hearth Kitchen'),chef('CHINESE','QA_CRAVING Wok Kitchen'),chef('SOUTH','QA_CRAVING Southern Kitchen'),chef('STREET','QA_CRAVING Street Kitchen'),chef('SWEET','QA_CRAVING Sweet Kitchen'),chef('CLOSED','QA_CRAVING Evening Kitchen',false),chef('OUTSIDE','QA_CRAVING Distant Kitchen')];
const kitchen=r=>r.outside?'OUTSIDE':r.closed?'CLOSED':r.category==='CHINESE'?'CHINESE':r.category==='SOUTH'?'SOUTH':r.category==='STREET'||r.category==='SNACKS'?'STREET':r.category==='DESSERTS'?'SWEET':'HOME';
function metadata(r,id,variants){return r.missingMetadata?null:{schemaVersion:1,revision:1,reviewedRevision:1,reviewStatus:'verified',productId:id,scope:{base:!r.variants,variantIds:variants?.filter(v=>v.id.endsWith('_HALF')).map(v=>v.id)||[]},discovery:{cuisine:r.cuisine,tasteTags:[r.taste],spiceLevel:r.spice,dishType:r.category==='DESSERTS'?'dessert':r.category==='SNACKS'||r.category==='STREET'?'snack':'main',foodStyle:r.category==='STREET'?'street-style':'home-style'},defaultPreparation:{vegan:r.vegan?'YES':'NO',noAddedOil:r.key==='PLAIN_ROTI'?'YES':'NO',noAddedSugar:r.category==='DESSERTS'?'NO':'UNKNOWN',noAddedSalt:'UNKNOWN',lowSugar:'UNKNOWN',lowSalt:'UNKNOWN',lowOil:'UNKNOWN'}};}
function build(){
 const products=recipes.map(r=>{const id=PREFIX+'P_'+r.key,variants=r.variants?[{id:id+'_HALF',productId:id,name:'Half',displayName:'Half portion',price:r.price,isActive:true,isAvailable:true,stockQuantity:8},{id:id+'_FULL',productId:id,name:'Full',displayName:'Full portion',price:r.price*1.7,isActive:true,isAvailable:true,stockQuantity:6}]:undefined;return{id,name:r.name,description:'FICTIONAL QA ONLY. Never seed into an existing development or production database.',chefId:PREFIX+'CHEF_'+kitchen(r),categoryId:PREFIX+'CAT_'+r.category,price:r.price,isVeg:r.veg,isAvailable:r.available!==false,stockQuantity:r.stock??12,hasVariants:!!r.variants,...(variants?{variants}:{}),catalogMetadata:metadata(r,id,variants)};});
 const facts=Object.fromEntries(recipes.map(r=>[PREFIX+'P_'+r.key,{recipe:r.key,categoryId:PREFIX+'CAT_'+r.category,family:r.family||null,cuisine:r.cuisine,taste:r.taste,spice:r.spice,veg:r.veg,metadataVerified:!r.missingMetadata,vegan:!!r.vegan,fictionalIngredients:r.ingredients,fictionalTexture:r.category==='DESSERTS'?'soft':r.key==='SAMOSA'||r.key==='MEDU_VADA'?'crispy':'unknown',ingredientEvidenceSupported:false,allergenEvidenceSupported:false,textureEvidenceSupported:false}]));
 return {version:3,seed:2026112803,source:'Exactly30 fictional QA dishes. Public metadata-shaped fixtures; no credentials, personal data, database or network. Ingredient/allergen/texture sidecars are NOT compliance evidence.',products,chefs,eligibleChefs:chefs.filter(c=>!c.id.endsWith('_OUTSIDE')),categories,facts,context:{completeness:'complete',scope:'global',revision:'QA_CRAVING_BASE_V3',fresh:true}};
}
function composition(name='base'){
 const c=structuredClone(build());c.composition=name;
 if(name==='catalog-shift'){
  const shifted={PLAIN_ROTI:['Amber Millet Round','अंबर मिलेट राउंड'],CHICKEN_BIRYANI:['Saffron Trail Rice Pot','सैफ्रन ट्रेल राइस पॉट'],MASALA_DOSA:['Sunrise Lentil Fold','सनराइज लेंटिल फोल्ड'],VEG_HAKKA_NOODLES:['Garden Ribbon Noodles','गार्डन रिबन नूडल्स'],KHEER:['Moonlight Rice Cup','मूनलाइट राइस कप'],VEG_SANDWICH:['Terrace Harvest Stack','टेरेस हार्वेस्ट स्टैक']};
  for(const p of c.products){const f=c.facts[p.id];if(shifted[f.recipe]){p.name=shifted[f.recipe][0];f.shiftedHindiName=shifted[f.recipe][1];}}
  c.chefs[0].name='QA_CRAVING Newly Opened Copper Kitchen';c.eligibleChefs[0].name=c.chefs[0].name;c.context.revision='QA_CRAVING_SHIFT_V3';
 }else if(name==='null-optional'){
  for(const p of c.products){p.catalogMetadata=null;delete p.description;c.facts[p.id].metadataVerified=false;}c.context.revision='QA_CRAVING_NULL_OPTIONAL_V3';
 }else if(name==='duplicate-offerings'){
  for(const key of ['PLAIN_ROTI','KHEER']){const p=structuredClone(c.products.find(p=>c.facts[p.id].recipe===key)),old=p.id;p.id+='_SECOND_KITCHEN';p.chefId=PREFIX+'CHEF_STREET';if(p.catalogMetadata)p.catalogMetadata.productId=p.id;c.products.push(p);c.facts[p.id]=structuredClone(c.facts[old]);}c.context.revision='QA_CRAVING_DUPLICATES_V3';
 }else if(name==='variant-metadata-missing'){
  const p=c.products.find(p=>p.id.endsWith('_CHICKEN_BIRYANI'));p.catalogMetadata=null;c.facts[p.id].metadataVerified=false;c.context.revision='QA_CRAVING_VARIANT_UNKNOWN_V3';
 }else if(name==='inactive-variants'){
  const p=c.products.find(p=>p.id.endsWith('_VEG_FRIED_RICE'));p.variants.forEach(v=>v.isActive=false);c.context.revision='QA_CRAVING_INACTIVE_VARIANTS_V3';
 }else if(name==='partial-catalog'){
  c.products=c.products.filter(p=>!p.id.endsWith('_KHEER'));delete c.facts[PREFIX+'P_KHEER'];c.context={completeness:'partial',scope:'area',revision:'QA_CRAVING_PARTIAL_V3',fresh:true};
 }else if(name!=='base')throw Error('Unknown fixture composition: '+name);
 return c;
}
module.exports={PREFIX,recipes,categories,build,composition,compositionNames:['base','catalog-shift','null-optional','duplicate-offerings','variant-metadata-missing','inactive-variants','partial-catalog']};
