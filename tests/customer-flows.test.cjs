const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const testStorage=new Map();const nativeMocks={'@react-native-async-storage/async-storage':{__esModule:true,default:{getItem:async key=>testStorage.get(key)||null,setItem:async(key,value)=>testStorage.set(key,value),removeItem:async key=>testStorage.delete(key)}},'expo-secure-store':{getItemAsync:async key=>testStorage.get(key)||null,setItemAsync:async(key,value)=>testStorage.set(key,value),deleteItemAsync:async key=>testStorage.delete(key)},'expo-network':{getNetworkStateAsync:async()=>({isConnected:true,isInternetReachable:true}),addNetworkStateListener:()=>({remove(){}})}};
const cache = new Map();
function load(relative) {
  const file = path.resolve(__dirname, '..', relative);
  if (cache.has(file)) return cache.get(file).exports;
  const module = {exports: {}}; cache.set(file, module);
  const source = ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('require','module','exports',source)(name => nativeMocks[name] || (name.startsWith('.') ? load(path.relative(path.resolve(__dirname,'..'),path.resolve(path.dirname(file),name+'.ts'))) : require(name)),module,module.exports);
  return module.exports;
}
const rules=load('src/application/user/cart/cartRules.ts');
const {validateFreshItem,slotTiming}=load('src/application/user/cart/checkoutRules.ts');
const {restoreCartItems}=load('src/application/user/cart/restoreCart.ts');
const {validPauseDates}=load('src/application/user/cart/dateRules.ts');
const item={key:'p:base',id:'p',name:'Roti',price:10,quantity:3,chefId:'c',chefName:'Kitchen',categoryId:'r',categoryName:'Rotis',effectiveMode:'instant',stockQuantity:10};
const product={...item,isAvailable:true};
test('baskets stay separated by kitchen and category',()=>assert.equal(rules.groupCart([item,{...item,chefId:'d'},{...item,categoryId:'other'}]).length,3));
test('mixed instant/preorder basket rejected',()=>assert.throws(()=>rules.assertCanAdd([item],{...item,key:'q',effectiveMode:'preorder'})));
test('fractional or excessive quantities rejected',()=>{assert.throws(()=>rules.assertCanAdd([],{...item,quantity:1.5}));assert.throws(()=>rules.assertCanAdd([item],{...item,quantity:8}));});
test('promotion caps discounted quantity',()=>assert.equal(rules.lineTotal({...item,offer:{promotionalPrice:5,maxDiscountedQuantity:2}}),20));
test('expired promotion is not billed',()=>assert.equal(rules.lineTotal({...item,offer:{promotionalPrice:5,maxDiscountedQuantity:3,validUntil:'2000-01-01'}}),30));
test('fee above 200 is preserved until configured waiver',()=>{const c={platformFeeEnabled:true,platformFeeWaiverThreshold:500,platformFeeAbove200:9};assert.equal(rules.platformFee(300,c),9);assert.equal(rules.platformFee(500,c),0);});
test('fresh offer expiry or changed discount blocks checkout',()=>assert.throws(()=>validateFreshItem({...item,offer:{promotionalPrice:5,maxDiscountedQuantity:3}},product,null)));
test('fresh promotion quantity limit blocks checkout',()=>assert.throws(()=>validateFreshItem(item,product,{promotionalPrice:10,maxDiscountedQuantity:1,maxOrderQuantity:2})));
test('removed variant blocks checkout',()=>assert.throws(()=>validateFreshItem({...item,variantId:'gone'},{...product,hasVariants:true,variants:[]},null)));
test('stock and menu movement block checkout',()=>{assert.throws(()=>validateFreshItem(item,{...product,stockQuantity:1},null));assert.throws(()=>validateFreshItem(item,{...product,chefId:'other'},null));});
test('unchanged current item passes',()=>assert.doesNotThrow(()=>validateFreshItem(item,product,null)));
test('slot cutoff uses Indian timezone irrespective of device timezone',()=>{const r=slotTiming({id:'s',startTime:'12:00',endTime:'13:00',cutoffHoursBefore:2},'2026-11-14',Date.parse('2026-11-14T05:00:00Z'));assert.equal(r.late,true);assert.equal(r.ended,false);assert.equal(r.cutoff,Date.parse('2026-11-14T04:30:00Z'));});
test('past slots cannot be selected',()=>assert.equal(slotTiming({id:'s',startTime:'12:00'},'2026-11-14',Date.parse('2026-11-14T07:00:00Z')).ended,true));
test('impossible and past pause dates rejected',()=>{assert.equal(validPauseDates('2026-02-30','2026-03-05','2026-02-01'),false);assert.equal(validPauseDates('2026-02-01','2026-02-02','2026-02-02'),false);assert.equal(validPauseDates('2028-02-29','2028-03-01','2028-02-28'),true);});
test('onboarding structured address survives saved profile parsing',()=>{const a=rules.readAddress({latitude:'19.1',longitude:'72.9',address:JSON.stringify({houseNumber:'1',street:'Road',area:'Area',city:'Mumbai',pincode:'400001'})});assert.equal(a.building,'1');assert.equal(rules.validateAddress(a),null);assert.equal(a.latitude,19.1);});
function mockRequest(overrides={}) {return async url=>{if(url==='/api/categories')return[{id:'r',name:'Rotis'}];if(url==='/api/products/p')return{...product,price:12,...overrides};if(url.endsWith('/offer'))return{offer:null};if(url==='/api/chefs/c')return{id:'c',name:'Kitchen'};throw new Error(url);};}
test('saved basket restoration fetches current prices without placing an order',async()=>{const restored=await restoreCartItems({chefId:'c',items:[item]},mockRequest());assert.equal(restored[0].price,12);assert.equal(restored[0].quantity,3);});
test('unavailable saved dishes fail restoration',async()=>assert.rejects(()=>restoreCartItems({items:[item]},mockRequest({isAvailable:false}))));
test('malformed saved quantity fails restoration',async()=>assert.rejects(()=>restoreCartItems({items:[{...item,quantity:-1}]},mockRequest())));
const {customerApi,ApiError}=load('src/core/api/customerApi.ts');
test('API handles empty success and non-JSON service errors',async()=>{
 const oldFetch=global.fetch,oldBase=process.env.EXPO_PUBLIC_API_BASE_URL;
 process.env.EXPO_PUBLIC_API_BASE_URL='https://api.test.invalid';
 try {
  global.fetch=async()=>({ok:true,status:204,text:async()=>''});assert.equal(await customerApi('/test'),null);
  global.fetch=async()=>({ok:false,status:503,text:async()=>'<html>Unavailable</html>'});await assert.rejects(()=>customerApi('/test'),e=>e instanceof ApiError&&e.status===503);
 }finally{global.fetch=oldFetch;if(oldBase===undefined)delete process.env.EXPO_PUBLIC_API_BASE_URL;else process.env.EXPO_PUBLIC_API_BASE_URL=oldBase;}
});

const {validArea,serviceableChefs}=load('src/core/location/discoveryRules.ts');
test('delivery area rejects malformed pincodes and invalid coordinates',()=>{
 const a={latitude:19.1,longitude:72.9,pincode:'400070',area:'Kurla',source:'pincode'};
 assert.equal(validArea(a),true);assert.equal(validArea({...a,pincode:'000'}),false);assert.equal(validArea({...a,latitude:NaN}),false);assert.equal(validArea({...a,longitude:181}),false);
});
test('location discovery retains inactive kitchens but respects explicit service restrictions',()=>{
 const a={latitude:19.1,longitude:72.9,pincode:'400070',area:'Kurla',source:'pincode'};
 const rows=[{id:'open',isActive:true},{id:'inactive',isActive:false},{id:'restricted',isActive:true,servicePincodes:['400001']},{id:'matching',isActive:true,servicePincodes:['400070']}];
 assert.deepEqual(serviceableChefs(rows,a).map(c=>c.id),['open','inactive','matching']);
});

const {groupMenu,matchesCategory,isKitchenOrderable,cartItemIssue}=load('src/application/user/catalog/menuRules.ts');
test('inactive kitchen remains visible in its category even without menu products',()=>{const c={id:'closed',categoryId:'quick',isActive:false};assert.equal(matchesCategory(c,[],'quick'),true);assert.equal(isKitchenOrderable(c),false);});
test('web menu sections retain food type and combo labels, order and Others fallback',()=>{const p=[{id:'a',name:'Z',section:'Combo Deals',sectionOrder:10,sortOrder:2},{id:'b',name:'B',section:'Momos',sectionOrder:0,sortOrder:1},{id:'c',name:'A',section:'Combo Deals',sectionOrder:10,sortOrder:0},{id:'d',name:'Unsectioned'}];const g=groupMenu(p);assert.deepEqual(g.map(s=>s.title),['Momos','Combo Deals','Others']);assert.deepEqual(g[1].data.map(p=>p.id),['c','a']);});
test('menu grouping preserves separate category sections with identical names',()=>{const g=groupMenu([{id:'a',name:'A',categoryId:'r',section:'Specials'},{id:'b',name:'B',categoryId:'s',section:'Specials'}],[{id:'r',name:'Rotis'},{id:'s',name:'Snacks'}],true);assert.equal(g.length,2);assert.notEqual(g[0].key,g[1].key);});
test('cart availability blocks inactive kitchen and removed or unavailable variant',()=>{const c={id:'c',isActive:true,isCurrentlyOpen:true};assert.equal(cartItemIssue(item,[product],[c]),null);assert.match(cartItemIssue(item,[product],[{...c,isActive:false}]),/unavailable/);assert.match(cartItemIssue({...item,variantId:'gone'},[{...product,hasVariants:true,variants:[]}],[c]),/size/);});

const content=load('src/application/user/catalog/contentRules.ts'),subscriptionRules=load('src/application/user/subscriptions/subscriptionRules.ts'),{rotiOrderingBlocked,assertRotiOrderingAllowed}=load('src/application/user/cart/checkoutRules.ts'),{verifyCheckoutCoupon}=load('src/application/user/cart/couponRules.ts');
const promo={id:'b',title:'Admin title',subtitle:'Admin terms',buttonText:'Browse plans',gradientFrom:'orange-600',gradientVia:'amber-600',gradientTo:'yellow-600',actionType:'subscription',isActive:true,displayOrder:2};
test('admin banners keep actual content, display ordering and deactivation',()=>{const input=[promo,{...promo,id:'first',displayOrder:0},{...promo,id:'off',isActive:false}];assert.deepEqual(content.activeBanners(input).map(b=>b.id),['first','b']);assert.equal(content.activeBanners([{...promo,title:'Updated title',subtitle:'Updated terms'}])[0].subtitle,'Updated terms');assert.equal(input[0].id,'b');assert.deepEqual(content.activeBanners([{...promo,isActive:false}]),[]);});
test('admin banner destinations reuse subscription/category routes and supported web links',()=>{assert.deepEqual(content.bannerAction(promo),{kind:'subscriptions'});assert.deepEqual(content.bannerAction({...promo,actionType:'category',actionValue:'food'}),{kind:'category',id:'food'});assert.deepEqual(content.bannerAction({...promo,actionType:'url',actionValue:'/invite'},'https://web.test.invalid'),{kind:'url',url:'https://web.test.invalid/invite'});assert.equal(content.bannerAction({...promo,actionType:'url',actionValue:'javascript:alert(1)'}),null);assert.equal(content.bannerAction({...promo,actionType:'category',actionValue:''}),null);});
test('admin subscription section ordering, category boundaries and prices are preserved',()=>{const base={id:'p',categoryId:'r',name:'Plan',description:'Actual plan terms',frequency:'weekly',price:701,deliveryDays:['monday'],items:[],sectionName:'Meals',isActive:true};const groups=content.groupPlans([{...base,sectionOrder:5},{...base,id:'other',categoryId:'d',price:333,sectionOrder:1},{...base,id:'off',isActive:false}],[{id:'r',name:'Rotis'},{id:'d',name:'Dinner'}]);assert.deepEqual(groups.map(g=>g.category),['Dinner','Rotis']);assert.equal(groups[0].plans[0].price,333);assert.equal(groups[1].plans[0].description,'Actual plan terms');});
test('referral earnings use the real totalEarnings contract and zero rewards are never replaced by defaults',()=>{assert.equal(content.referralEarnings({totalEarnings:127,totalEarned:5}),127);assert.equal(content.referralEarnings({totalEarnings:0}),0);assert.equal(content.referralEarnings({}),null);assert.doesNotMatch(content.referralShareMessage('CODE',{referredBonus:0}),/50|₹/);assert.match(content.referralShareMessage('CODE',{referredBonus:17}),/₹17/);});
test('roti order gating uses admin server flags rather than an invented client time window',()=>{const rules={isActive:true,isInBlockedPeriod:false,isPastLastOrderTime:false,blockMessage:'Admin configured message'};assert.equal(rotiOrderingBlocked(rules,true),false);assert.equal(rotiOrderingBlocked({...rules,isInBlockedPeriod:true},true),true);assert.equal(rotiOrderingBlocked({...rules,isPastLastOrderTime:true},true),false);assert.equal(rotiOrderingBlocked({...rules,isActive:false,isInBlockedPeriod:true},true),false);assert.equal(rotiOrderingBlocked({...rules,isInBlockedPeriod:true},false),false);assert.throws(()=>assertRotiOrderingAllowed({...rules,isInBlockedPeriod:true}),/Admin configured message/);assert.throws(()=>assertRotiOrderingAllowed(null),/could not be loaded/);});
test('coupon value is the server amount and backend eligibility errors pass through',async()=>{const calls=[];const result=await verifyCheckoutCoupon(async(url,body)=>{calls.push([url,body]);return {code:'SAVE',discountAmount:23,discountType:'fixed'};},' save ',250);assert.equal(result.discountAmount,23);assert.deepEqual(calls,[['/api/coupons/verify',{code:'SAVE',orderAmount:250}]]);await assert.rejects(()=>verifyCheckoutCoupon(async()=>{throw Error('Coupon has expired');},'OLD',250),/expired/);await assert.rejects(()=>verifyCheckoutCoupon(async()=>({code:'BAD',discountAmount:NaN}),'BAD',250),/could not be verified/);});
test('custom plan estimate follows the existing weekly/monthly contract with the current admin price',()=>{assert.equal(subscriptionRules.customPlanEstimate(3,'weekly',9),189);assert.equal(subscriptionRules.customPlanEstimate(3,'monthly',11),990);for(const [n,d,p]of [[0,'weekly',9],[1.5,'weekly',9],[3,'yearly',9],[3,'weekly',0]])assert.throws(()=>subscriptionRules.customPlanEstimate(n,d,p));assert.equal(subscriptionRules.activeCustomRequest([{status:'paid'}]).status,'paid');assert.equal(subscriptionRules.activeCustomRequest([{status:'converted'}]),undefined);assert.match(subscriptionRules.customStatusLabel('paid'),/awaiting activation/);});
test('slot requirements follow the selected plan category and metadata',()=>{assert.equal(subscriptionRules.planRequiresSlot({categoryId:'r'},[{id:'r',name:'Rotis'}]),true);assert.equal(subscriptionRules.planRequiresSlot({categoryId:'d'},[{id:'d',name:'Dinner'}]),false);assert.equal(subscriptionRules.planRequiresSlot({categoryId:'d'},[{id:'d',name:'Dinner',requiresDeliverySlot:true}]),true);});
test('ambiguous subscription matching never reuses the original renewal record',()=>{const attempt={kind:'renewal',planId:'p',originalId:'old',createdAt:'2026-11-14T10:00:00Z'};const records=[{id:'old',planId:'p',createdAt:attempt.createdAt},{id:'new',planId:'p',createdAt:attempt.createdAt},{id:'too-old',planId:'p',createdAt:'2026-11-01T10:00:00Z'}];assert.deepEqual(subscriptionRules.matchingCreatedPlans(attempt,records).map(s=>s.id),['new']);assert.equal(subscriptionRules.matchingCreatedPlans(attempt,[...records,{...records[1],id:'second'}]).length,2);});
test('one product-to-cart converter preserves variant stock, fulfillment and authentic missing images',()=>{const {cartItemFromProduct}=load('src/application/user/catalog/menuRules.ts');const p={id:'p',name:'Roti',categoryId:'r',chefId:'c',price:12,stockQuantity:8,isAvailable:true,fulfillmentMode:'inherit',image:null};const base=cartItemFromProduct(p,{id:'c',name:'Kitchen',fulfillmentMode:'preorder'},{id:'r',name:'Rotis'});assert.equal(base.effectiveMode,'preorder');assert.equal(base.image,null);const variant=cartItemFromProduct(p,{id:'c',name:'Kitchen'},{id:'r',name:'Rotis'},{variant:{id:'large',name:'Large',price:20,stockQuantity:2},quantity:2,offer:{promotionalPrice:1}});assert.equal(variant.key,'p:large');assert.equal(variant.price,20);assert.equal(variant.stockQuantity,2);assert.equal(variant.offer,null);});

test('order progress handles real chef/delivery states, completed alias and unknown statuses',()=>{const {orderStage,endedOrder}=load('src/application/user/orders/orderRules.ts');assert.ok(orderStage('accepted_by_chef')>orderStage('confirmed'));assert.ok(orderStage('accepted_by_delivery')>orderStage('prepared'));assert.equal(orderStage('completed'),orderStage('delivered'));assert.equal(orderStage('new_server_state'),-1);assert.equal(endedOrder('completed'),true);assert.equal(endedOrder('preparing'),false);});
test('provisional contact never unlocks orders and a different authenticated owner is rejected',()=>{const {orderForCustomer}=load('src/application/user/orders/orderRules.ts');const order={id:'o',userId:'owner-a',phone:'9876543210'};assert.equal(orderForCustomer(order,{id:'guest',phone:order.phone}),false);assert.equal(orderForCustomer(order,{id:'owner-b',phone:order.phone}),false);assert.equal(orderForCustomer(order,{id:'owner-a',phone:order.phone}),true);assert.equal(orderForCustomer({...order,userId:null},{id:'owner-a',phone:'+91 98765 43210'}),true);assert.equal(orderForCustomer({...order,userId:null},{id:'owner-a',phone:'9000000000'}),false);});
test('reorder rejects inactive vendors and vendors outside the selected serviceable area',async()=>{const source=mockRequest();await assert.rejects(()=>restoreCartItems({chefId:'c',items:[item]},async url=>url==='/api/chefs/c'?{id:'c',name:'Kitchen',isActive:false}:source(url)),/not accepting/);await assert.rejects(()=>restoreCartItems({chefId:'c',items:[item]},source,{serviceableChefIds:['another']}),/selected location/);});

test('ordinary checkout items never call the absent optional offer endpoint',async()=>{
 const {currentProductOffer}=load('src/application/user/cart/checkoutRules.ts');let calls=0;
 assert.equal(await currentProductOffer(async()=>{calls++;throw Error('Must not call');},{id:'regular'}),null);
 assert.equal(calls,0);
 const offer={promotionalPrice:80,maxDiscountedQuantity:2,isActive:true};
 assert.deepEqual(await currentProductOffer(async()=>{throw Error('Must not call');},{id:'inline',offer},offer),offer);
});
test('missing offer route removes stale promotion eligibility rather than bypassing current price checks',async()=>{
 const {currentProductOffer,validateFreshItem}=load('src/application/user/cart/checkoutRules.ts');
 const offer={promotionalPrice:80,maxDiscountedQuantity:2,isActive:true};
 const p={id:'p',name:'Dish',chefId:'c',categoryId:'cat',price:100,isAvailable:true,stockQuantity:10};
 const item={...p,key:'p:',quantity:1,offer};
 const fresh=await currentProductOffer(async()=>{throw Object.assign(Error('API endpoint not found'),{status:404});},p,offer);
 assert.equal(fresh,null);assert.throws(()=>validateFreshItem(item,p,fresh),/new price or offer/);
 await assert.rejects(()=>currentProductOffer(async()=>{throw Object.assign(Error('Service unavailable'),{status:503});},p,offer),/Service unavailable/);
});

test('featured category follows admin displayOrder rather than category name or response order',()=>{
 const categories=[{id:'snacks',name:'Home Meals',displayOrder:4},{id:'daily',name:'Renamed category',displayOrder:1},{id:'other',name:'Other'}];
 assert.deepEqual(content.orderedCategories(categories).map(c=>c.id),['daily','snacks','other']);assert.equal(categories[0].id,'snacks');
});

test('delivery address refuses missing pricing settings and outside-zone zero fees',()=>{
 const {validatedDeliveryFee}=load('src/core/location/discoveryRules.ts');
 for(const deliveryRangeName of ['Outside delivery zone','No delivery settings configured','No active delivery settings'])assert.throws(()=>validatedDeliveryFee({deliveryFee:0,deliveryRangeName}));
 for(const deliveryFee of [undefined,null,'',-1,'invalid',Infinity])assert.throws(()=>validatedDeliveryFee({deliveryFee}));
 assert.equal(validatedDeliveryFee({deliveryFee:'35',freeDeliveryEligible:false}),35);
 assert.equal(validatedDeliveryFee({deliveryFee:35,freeDeliveryEligible:true}),0);
});

test('pincode choices use only active admin areas with an exact configured pincode',()=>{
 const {areasForPincode}=load('src/core/location/discoveryRules.ts');
 const rows=[{id:'west',name:'Kurla West',pincodes:['400070'],isActive:true},{id:'east',name:'Kurla East',pincodes:['400024'],isActive:true},{id:'off',name:'Disabled',pincodes:['400070'],isActive:false}];
 assert.deepEqual(areasForPincode(rows,'400070').map(a=>a.id),['west']);
 assert.deepEqual(areasForPincode(rows,'999999'),[]);assert.deepEqual(areasForPincode(rows,'40007'),[]);
});

test('existing profile text prefills without coordinates but cannot become a checkout location',()=>{
 const user={address:JSON.stringify({building:'Flat 12',street:'Station Road',area:'Kurla West',pincode:400070})};
 assert.equal(rules.savedAddressFields(user).street,'Station Road');assert.equal(rules.savedAddressFields(user).pincode,'400070');assert.equal(rules.readAddress(user),null);
 assert.equal(rules.savedAddressFields({address:JSON.stringify({addressBuilding:'House 4',addressStreet:'Road 2',addressPincode:'400070'})}).street,'Road 2');
 assert.equal(rules.savedAddressFields({address:'Legacy address'}).building,'Legacy address');
});

test('address recovery uses latest structured order for exact owner and selected pincode',()=>{
 const base={userId:'mine',addressPincode:'400070',addressBuilding:'Flat 1',addressStreet:'Road A',createdAt:'2026-01-01'};
 const found=rules.latestOrderAddress([base,{...base,addressBuilding:'New flat',createdAt:'2026-02-01'},{...base,userId:'other',createdAt:'2026-03-01'},{...base,addressPincode:'400024',createdAt:'2026-04-01'}],'mine','400070');
 assert.equal(found.building,'New flat');assert.equal(found.street,'Road A');
 assert.equal(rules.latestOrderAddress([{...base,userId:null}],'mine','400070'),null);
 assert.equal(rules.latestOrderAddress([{...base,addressStreet:''}],'mine','400070'),null);
});

test('billing distance follows admin estimate and rejects missing distances',()=>{
 assert.equal(rules.billingDistance(2,{roadDistanceMultiplier:'1.8'}),3.6);
 assert.equal(rules.billingDistance(2,{enableRoadDistanceMultiplier:false}),2);
 assert.equal(rules.billingDistance(2,{}),3);assert.equal(rules.billingDistance(null,{}),null);assert.equal(rules.billingDistance(-1,{}),null);
});
test('Platform Fee tiers follow admin settings at boundaries',()=>{
 const c={platformFeeEnabled:true,platformFeeBelow100:12,platformFeeBelow200:7,platformFeeAbove200:4,platformFeeWaiverThreshold:300};
 assert.equal(rules.platformFee(99,c),12);assert.equal(rules.platformFee(100,c),7);assert.equal(rules.platformFee(200,c),4);assert.equal(rules.platformFee(300,c),0);assert.equal(rules.platformFee(50,{...c,platformFeeEnabled:false}),0);
});

const quoteRules=load('src/application/user/cart/billingQuote.ts');
const fixtureQuote={quoteId:'fixture',expiresAt:'2099-01-01T00:00:00Z',bill:{subtotalPaise:20000,deliveryFeePaise:2000,platformFeePaise:400,discountPaise:1000,walletCreditPaise:5000,bonusCreditPaise:0,payablePaise:16400},distance:{method:'haversine_multiplier',billingDistanceKm:1.8},delivery:{}};
test('mobile renders an authoritative bill without repricing it',()=>{assert.equal(quoteRules.validateBillingQuote(fixtureQuote).bill.payablePaise,16400);});
test('mobile blocks malformed and non-reconciling backend bills',()=>{assert.throws(()=>quoteRules.validateBillingQuote({...fixtureQuote,bill:{...fixtureQuote.bill,payablePaise:1}}));assert.throws(()=>quoteRules.validateBillingQuote({...fixtureQuote,bill:{...fixtureQuote.bill,deliveryFeePaise:-1}}));});
test('mobile requires review for repriced bills and changed pricing distance',()=>{assert.doesNotThrow(()=>quoteRules.assertReviewedBill(fixtureQuote,{...fixtureQuote,quoteId:'new'}));assert.throws(()=>quoteRules.assertReviewedBill(fixtureQuote,{...fixtureQuote,bill:{...fixtureQuote.bill,payablePaise:17000}}));assert.throws(()=>quoteRules.assertReviewedBill(fixtureQuote,{...fixtureQuote,distance:{...fixtureQuote.distance,billingDistanceKm:2}}));});

test('mobile accepts unchanged bill and distance after JSON object keys are reordered',()=>{
 const reordered={...fixtureQuote,bill:Object.fromEntries(Object.entries(fixtureQuote.bill).reverse()),distance:Object.fromEntries(Object.entries(fixtureQuote.distance).reverse())};
 assert.doesNotThrow(()=>quoteRules.assertReviewedBill(fixtureQuote,reordered));
});

test('existing offer field stores direct rupees per product or bundle',()=>{
 assert.equal(rules.discountedUnitPrice(11,1),10);
 assert.equal(rules.lineTotal({...item,price:11,quantity:10,offerPercentage:1}),100);
 assert.equal(rules.lineTotal({...item,price:110,quantity:2,offerPercentage:5}),210);
 assert.equal(rules.discountedUnitPrice(11,0),11);
 assert.equal(rules.discountedUnitPrice(11,100),0);
});
const apiBase=load('src/core/api/apiBase.ts');
test('local test API accepts an api suffix without doubling the request prefix',()=>{
 assert.equal(apiBase.validatedApiOrigin('http://localhost:5173/api',true)+'/api/orders','http://localhost:5173/api/orders');
 assert.equal(apiBase.apiOrigin('https://rotihai.example/api/'),'https://rotihai.example');
 assert.throws(()=>apiBase.validatedApiOrigin('http://localhost:5173/api',false));
 assert.throws(()=>apiBase.validatedApiOrigin('http://remote.example.net/api',true));
});

test('new admin rupee discount invalidates a stale mobile basket price',()=>{
 const discounted={...item,price:11,quantity:1,offerPercentage:1};
 const freshProduct={...product,price:11,offerPercentage:2};
 assert.throws(()=>validateFreshItem(discounted,freshProduct,null),/new price or offer/);
});

test('Expo Wi-Fi development permits private LAN APIs and production still requires HTTPS',()=>{
 for(const address of ['192.168.0.150','10.0.0.5','172.16.1.2','172.31.1.2']){
  assert.equal(apiBase.validatedApiOrigin('http://'+address+':5173/api',true),'http://'+address+':5173');
  assert.throws(()=>apiBase.validatedApiOrigin('http://'+address+':5173/api',false));
 }
 for(const address of ['8.8.8.8','172.32.1.2','192.168.1.999','192.168.0.150.example.net'])assert.throws(()=>apiBase.validatedApiOrigin('http://'+address+':5173/api',true));
});

const scheduleRules=load('src/application/user/cart/checkoutRules.ts');
test('regular Deliver now omits all slot and date fields even when a future date was restored',()=>{
 assert.deepEqual(scheduleRules.selectedDeliverySchedule(false,'','2026-11-19',[],'preorder-lunch'),{});
});
test('an optional selected slot uses its actual admin times and can be cleared back to regular delivery',()=>{
 const slots=[{id:'fixture',startTime:'18:30',endTime:'19:30',capacity:4,currentOrders:1,isActive:true}];
 assert.deepEqual(scheduleRules.selectedDeliverySchedule(false,'fixture','2026-11-19',slots,''),{deliverySlotId:'fixture',deliveryDate:'2026-11-19',deliveryTime:'18:30'});
 assert.deepEqual(scheduleRules.selectedDeliverySchedule(false,'','2026-11-19',slots,''),{});
 assert.throws(()=>scheduleRules.selectedDeliverySchedule(false,'fixture','2026-11-19',[{...slots[0],currentOrders:4}],''),/unavailable/);
 assert.throws(()=>scheduleRules.selectedDeliverySchedule(false,'fixture','2026-11-19',[{...slots[0],isActive:false}],''),/unavailable/);
});
test('preorders retain a required meal and date with the refreshed configured delivery time',()=>{
 assert.throws(()=>scheduleRules.selectedDeliverySchedule(true,'','2026-11-19',[],'','18:00'),/meal time/);
 assert.throws(()=>scheduleRules.selectedDeliverySchedule(true,'','',[],'preorder-dinner','18:00'),/date/);
 assert.deepEqual(scheduleRules.selectedDeliverySchedule(true,'','2026-11-19',[],'preorder-dinner','18:45'),{deliverySlotId:'preorder-dinner',deliveryDate:'2026-11-19',deliveryTime:'18:45'});
});
test('schedule display formats admin times and capacity without invented availability',()=>{
 assert.equal(scheduleRules.formatScheduleTime('00:15'),'12:15 AM');assert.equal(scheduleRules.formatScheduleTime('12:30'),'12:30 PM');assert.equal(scheduleRules.formatScheduleTime('18:45'),'6:45 PM');
 assert.equal(scheduleRules.slotHasCapacity({capacity:0,currentOrders:0}),false);assert.equal(scheduleRules.slotHasCapacity({}),true);
});

test('schedule keeps meaningful admin labels without repeating a time-only label',()=>{
 assert.equal(scheduleRules.scheduleSlotLabel({label:'9:00 AM - 11:00 AM'}),'');assert.equal(scheduleRules.scheduleSlotLabel({label:'Breakfast delivery'}),'Breakfast delivery');
});

test('checkout referral uses the existing validation contract without calculating a discount',async()=>{
 const {verifyCheckoutReferral}=load('src/application/user/cart/couponRules.ts');let captured;
 const result=await verifyCheckoutReferral(async(path,body)=>{captured={path,body};return {valid:true,message:'Pending eligibility'};},' abc ',120);
 assert.deepEqual(captured,{path:'/api/referral/validate',body:{referralCode:'ABC',orderAmount:120}});assert.equal(result.code,'ABC');assert.equal(result.discountAmount,undefined);
 await assert.rejects(()=>verifyCheckoutReferral(async()=>({valid:false,message:'Expired code'}),'ABC',120),/Expired code/);
 await assert.rejects(()=>verifyCheckoutReferral(async()=>({}),'ABC',120),/unavailable/);
});

test('subscription pause supports an omitted resume date without inventing a future date',()=>{
 const {subscriptionPauseRequest}=load('src/application/user/cart/dateRules.ts');
 assert.deepEqual(subscriptionPauseRequest('2026-11-20','','2026-11-19'),{pauseStartDate:'2026-11-20'});
 assert.deepEqual(subscriptionPauseRequest('2026-11-20','2026-11-22','2026-11-19'),{pauseStartDate:'2026-11-20',pauseResumeDate:'2026-11-22'});
 for(const [start,resume] of [['2026-11-18',''],['2026-02-30',''],['2026-11-20','2026-11-20'],['2026-11-20','invalid']])assert.throws(()=>subscriptionPauseRequest(start,resume,'2026-11-19'),/valid pause date/);
});

test('mobile basket splits ₹1 and ₹5 tiers across sizes of the same product',()=>{
 for (const [promotionalPrice, expected] of [[1,35],[5,55]]) {
  const offer={id:'offer',promotionalPrice,maxDiscountedQuantity:5,maxOrderQuantity:10};
  const lines=rules.cartLinePrices([{...item, key:'p:a', quantity:4, offer},{...item,key:'p:b',quantity:4,offer}]);
  assert.equal(lines.reduce((sum,line)=>sum+line.total,0),expected);
  assert.equal(lines[1].label, '1 × ₹'+promotionalPrice+' + 3 × ₹10');
  assert.throws(()=>rules.assertCanAdd([{...item,quantity:8,offer}],{...item,key:'p:b',quantity:3,offer}));
 }
});
test('checkout requires review of a changed promotion even at the same payable total',()=>{
 const {assertReviewedBill}=load('src/application/user/cart/billingQuote.ts');
 const quote={bill:{payablePaise:3500},distance:{billingDistanceKm:2},items:[{promotion:{offerId:'a'}}]};
 assert.throws(()=>assertReviewedBill(quote,{...quote,items:[{promotion:{offerId:'b'}}]}),/bill changed/);
});

test('discount allowance of five leaves the sixth unit available at its regular price', () => {
  const offer = { promotionalPrice: 5, maxDiscountedQuantity: 5 };
  const line = { ...item, price: 11, quantity: 5, offer };
  assert.doesNotThrow(() => rules.assertCanAdd([line], { ...line, quantity: 1 }));
  assert.equal(rules.lineTotal({ ...line, quantity: 6 }), 36);
  assert.throws(() => rules.assertCanAdd([line], { ...line, quantity: 1, offer: { ...offer, maxOrderQuantity: 5 } }), /limit of 5 per order/);
});
test('made-to-order products accept zero physical stock while tracked products and caps stay enforced', () => {
  const zero = { ...item, stockQuantity: 0, quantity: 6 };
  assert.throws(() => rules.assertCanAdd([], zero), /Only 0 available/);
  const madeToOrder = { ...zero, madeToOrder: true, offer: { promotionalPrice: 5, maxDiscountedQuantity: 5 } };
  assert.doesNotThrow(() => rules.assertCanAdd([], madeToOrder));
  assert.equal(rules.lineTotal(madeToOrder), 35);
  assert.throws(() => rules.assertCanAdd([], { ...madeToOrder, offer: { ...madeToOrder.offer, maxOrderQuantity: 5 } }), /limit of 5/);
  assert.throws(() => validateFreshItem(madeToOrder, { ...product, madeToOrder: true, isAvailable: false }, null));
});

const gstLine={charge:'food',gstPaise:1000,cgstPaise:500,sgstPaise:500,utgstPaise:0,igstPaise:0,inclusive:false};
const gst={version:1,gstPaise:1000,additionalPaise:1000,includedPaise:0,lines:[gstLine]};
test('exclusive and included tax reconcile only with the reviewed server amounts',()=>{
 const quoted={...fixtureQuote,bill:{...fixtureQuote.bill,gstAdditionalPaise:1000,payablePaise:17400},tax:gst};
 assert.equal(quoteRules.validateBillingQuote(quoted).bill.payablePaise,17400);
 assert.throws(()=>quoteRules.validateBillingQuote({...fixtureQuote,tax:gst}));
 assert.throws(()=>quoteRules.validateBillingQuote({...quoted,tax:{...gst,lines:[{...gstLine,cgstPaise:0}]}}));
 const inclusive={...fixtureQuote,tax:{...gst,additionalPaise:0,includedPaise:1000,lines:[{...gstLine,inclusive:true}]}};
 assert.equal(quoteRules.validateBillingQuote(inclusive).bill.payablePaise,16400);
 assert.throws(()=>quoteRules.assertReviewedBill(inclusive,fixtureQuote));
});
test('409 fee estimate cannot become the payable quote',()=>{
 const estimate={subtotalPaise:20000,deliveryFeePaise:3000,discountPaise:0,platformFeePaise:0,foodTax:gst};
 assert.ok(quoteRules.feeEstimate({estimate,status:409,code:'GST_CONFIGURATION_REQUIRED'}));
 assert.equal(quoteRules.feeEstimate({estimate,status:500}),undefined);
 assert.throws(()=>quoteRules.validateBillingQuote({...fixtureQuote,estimate}));
});

test('cart and receipt disclose only additional GST with one row per component',()=>{
 const {customerTaxDisclosure: display}=load('src/core/api/customerTaxDisclosure.ts');
 const included={...gstLine,inclusive:true};
 assert.equal(display({...gst,additionalPaise:0,lines:[included]}),undefined);
 const mixed=display({...gst,gstPaise:2540,includedPaise:1000,additionalPaise:1540,
   lines:[included,{...gstLine,rateBps:500},{...gstLine,rateBps:1800,cgstPaise:270,sgstPaise:270,gstPaise:540}]});
 assert.equal(mixed.additionalPaise,1540);
 assert.deepEqual(mixed.additional.map(x=>[x.label,x.paise]),[['CGST',770],['SGST',770]]);
 assert.deepEqual(display({...gst,lines:[{...gstLine,rateBps:500}]}).additional.map(x=>x.label),['CGST (2.5%)','SGST (2.5%)']);
 assert.equal(display({...gst,lines:[{...gstLine,cgstPaise:undefined}]}).additional[0].label,'Food GST');
});

test('invitation survives login, transfer, logout and a second account without overwriting',async()=>{
 const invite=load('src/application/user/cart/pendingInvite.ts');
 assert.equal(invite.parseInvitation('https://other.invalid/?ref=abc','https://qa.example'),'');
 assert.equal(invite.parseInvitation('rotihai-customer-qa://invite?ref=abc',undefined,true),'ABC');
 const code=invite.parseInvitation('https://qa.example/?ref=test','https://qa.example');
 await invite.bindInvite(undefined,code);
 await invite.bindInvite('buyer');
 await invite.bindInvite('buyer','SECOND');
 assert.equal(await invite.readInvite('buyer'),'TEST');
 assert.equal(await invite.readInvite(),null);
 assert.equal(await invite.readInvite('other'),null);
 await invite.forgetInvite('buyer');
 assert.equal(await invite.readInvite('buyer'),null);
});
test('zero savings cannot be shown as applied',async()=>{
 await assert.rejects(load('src/application/user/cart/couponRules.ts').verifyCheckoutCoupon(async()=>({code:'TEST',discountAmount:0}),'TEST',0));
});
