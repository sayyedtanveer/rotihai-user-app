
'use strict';
// In-memory DTO-shaped mock only. Does NOT exercise a real backend, HTTP or DB.
const {composition}=require('./catalog.cjs');
const clone=v=>structuredClone(v);
function publicProduct(p){const keys=['id','name','description','chefId','categoryId','price','isVeg','isAvailable','stockQuantity','hasVariants','variants','catalogMetadata'];return Object.fromEntries(keys.filter(k=>p[k]!==undefined).map(k=>[k,clone(p[k]) ]));}
function createFixtureApi(name='base'){
 const catalog=composition(name);
 return {kind:'in-memory-fixture-api',databaseIntegration:'NOT TESTED',context:clone(catalog.context),request:async(path)=>{
  if(typeof path!=='string'||!path.startsWith('/api/'))throw Error('Only mock relative API paths are permitted');
  const clean=path.split('?')[0];
  if(clean==='/api/products')return {status:200,body:catalog.products.map(publicProduct)};
  if(clean==='/api/categories')return {status:200,body:clone(catalog.categories)};
  if(clean==='/api/chefs/by-location')return {status:200,body:clone(catalog.eligibleChefs)};
  if(clean.startsWith('/api/products/')){const p=catalog.products.find(p=>p.id===clean.slice('/api/products/'.length));return {status:p?200:404,body:p?publicProduct(p):{message:'Fictional QA product not found'}};}
  return {status:404,body:{message:'Unsupported mock route'}};
 }};
}
module.exports={createFixtureApi,publicProduct};
