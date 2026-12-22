import type {Category,Chef,Product} from './models';
export type CravingCatalog={chefs:Chef[];products:Product[];categories:Category[]};
export type CravingCatalogScope={areaKey:string;revision:string};
/** Session-only fresh-response cache. Never reuses disk/offline data or a different delivery area. */
export function createCravingCatalogLoader(fetchCatalog:()=>Promise<CravingCatalog>,now=Date.now,ttlMs=15000){
 let generation=0,saved:{key:string;data:CravingCatalog;expires:number}|undefined,flight:{key:string;promise:Promise<CravingCatalog>}|undefined;
 return {
  load(scope:CravingCatalogScope){
   const key=JSON.stringify([scope.areaKey,scope.revision]);
   if(saved?.key===key&&saved.expires>now())return Promise.resolve(saved.data);
   if(flight?.key===key)return flight.promise;
   const current=generation;
   const promise=Promise.resolve().then(fetchCatalog).then(data=>{
    if(!Array.isArray(data.chefs)||!Array.isArray(data.products)||!Array.isArray(data.categories))throw Error('Menus are still loading. Please retry.');
    if(current===generation)saved={key,data,expires:now()+ttlMs};
    return data;
   }).finally(()=>{if(flight?.promise===promise)flight=undefined;});
   flight={key,promise};return promise;
  },
  invalidate(){generation++;saved=undefined;flight=undefined;},
 };
}
