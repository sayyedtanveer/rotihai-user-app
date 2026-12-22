const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
function load(file,mocks={}){const abs=path.resolve(file),m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText)(n=>Object.hasOwn(mocks,n)?mocks[n]:n.startsWith('.')?load(path.resolve(path.dirname(abs),n)+'.ts',mocks):require(n),m,m.exports);return m.exports;}
const rules=load('src/application/user/payments/paymentRules.ts');
const receipt=(change={})=>({id:'old',kind:'order',amount:90,phase:'reported',createdAt:'2026-11-27T00:00:00Z',cartReleased:true,cartSignature:'basket',...change});
const order=(change={})=>({id:'old',userId:'u1',phone:'9876543210',status:'delivered',paymentStatus:'confirmed',...change});
function storage(saved,owner='u1'){const values=new Map([['rotihai.pending-payment.'+owner,structuredClone(saved)]]),writes=[];const privateJson={async readPrivateJson(k){return structuredClone(values.get(k)||null);},async writePrivateJson(k,v){values.set(k,structuredClone(v));writes.push(k);},async removePrivateJson(k){values.delete(k);}};return {payment:load('src/core/storage/pendingPayment.ts',{'./privateJson':privateJson}).pendingPayment,values,writes};}
for(const status of ['delivered','completed','cancelled','rejected','expired','failed','refunded'])test(status+' closes only the matching saved order receipt',()=>{const saved=receipt(),next=rules.reconcileSavedOrderPayment(saved,order({status}));assert.equal(next.phase,'closed');assert.equal(next.amount,90);assert.equal(next.cartReleased,true);assert.equal(saved.phase,'reported');assert.equal(rules.reconcileSavedOrderPayment(saved,order({id:'another',status})),saved);});
test('confirmed payment hides Resume while unpaid and subscription checkouts remain recoverable',()=>{for(const paymentStatus of ['paid','confirmed','verified','completed'])assert.equal(rules.reconcileSavedOrderPayment(receipt(),order({status:'confirmed',paymentStatus})).phase,'backend_recorded');const saved=receipt();assert.equal(rules.reconcileSavedOrderPayment(saved,order({status:'pending',paymentStatus:'pending'})),saved);const sub=receipt({kind:'subscription'});assert.equal(rules.reconcileSavedOrderPayment(sub,order()),sub);});
test('late completion cannot overwrite a newly saved checkout, in either write ordering',async()=>{for(const reverse of [false,true]){const s=storage(receipt()),newer=receipt({id:'new',phase:'ready'});const tasks=reverse?[()=>s.payment.save('u1',newer),()=>s.payment.reconcileOrder('u1',order())]:[()=>s.payment.reconcileOrder('u1',order()),()=>s.payment.save('u1',newer)];await Promise.all(tasks.map(f=>f()));assert.deepEqual(await s.payment.read('u1'),newer);}});
test('receipt reconciliation persists across reads and is isolated by account',async()=>{const s=storage(receipt());await s.payment.reconcileOrder('u1',order());assert.equal((await s.payment.read('u1')).phase,'closed');await s.payment.reconcileOrder('u2',order());assert.equal(await s.payment.read('u2'),null);assert.equal(s.writes.length,1);});
function home({saved=receipt(),active=null,detail=order(),failure=false,token='fixture-token',guest=false}={}){
 const s=storage(saved,guest?'guest':'u1'),state={record:{owner:guest?'guest':'u1',payment:saved},queryState:{data:undefined,isPending:true,error:null},requests:[],navigations:[]};let hook=0,query;
 const React={__esModule:true,createElement:(type,props,...children)=>({type,props:{...props,children}}),useCallback:f=>f,useEffect(){},useRef:v=>({current:v}),useState:()=>hook++===0?[state.record,v=>{state.record=typeof v==='function'?v(state.record):v;}]:[false,()=>{}]};React.default=React;
 const request=async p=>{state.requests.push(p);if(p==='/api/orders/active')return active?{order:active}:null;if(failure)throw Error('Synthetic unavailable');return detail;};
 const mod=load('src/presentation/user/components/SavedPaymentCard.tsx',{
  react:React,'react-native':{Animated:{},AppState:{},Easing:{},Keyboard:{},Pressable:'Pressable',Text:'Text',View:'View'},
  '@react-navigation/native':{useFocusEffect(){}},'@tanstack/react-query':{useQuery:o=>{query=o;return state.queryState;}},
  '../../../core/providers/CustomerProvider':{useCustomer:()=>({user:{id:guest?'guest':'u1',phone:'9876543210'},token:guest?'':token,request})},
  '../../../core/storage/pendingPayment':{pendingPayment:s.payment},
  '../../../application/user/payments/paymentRules':rules,
  '../../../application/user/orders/orderRules':load('src/application/user/orders/orderRules.ts'),
  '../navigation/types':{useAppNavigation:()=>({navigate:(...args)=>state.navigations.push(args)})},
  './UI':{currency:v=>'Rs '+v},'./BrandUI':{Icon:'Icon',StickyCartBar:'Cart'},
  '../../../application/user/cart/CartProvider':{useCart:()=>({items:[]})},
  '../../../application/user/cart/cartRules':{lineTotal:()=>0},'../theme/theme':{theme:{}},'../hooks/useReducedMotion':{useReducedMotion:()=>true}
 });
 const render=()=>{hook=0;return mod.SavedPaymentCard();};render();
 return {...state,state,storage:s,render,async run(){try{const data=await query.queryFn();state.queryState={data,isPending:false,error:null};}catch(error){state.queryState={data:undefined,isPending:false,error};}return render();}};
}
function text(v){if(v==null)return '';if(typeof v!=='object')return String(v);if(Array.isArray(v))return v.map(text).join(' ');return text(v.props?.children);}
function buttons(v,out=[]){if(!v||typeof v!=='object')return out;if(Array.isArray(v)){v.forEach(x=>buttons(x,out));return out;}if(v.type==='Pressable')out.push(v);buttons(v.props?.children,out);return out;}
test('Home cannot flash Resume before the saved order is checked',()=>{const h=home();assert.equal(h.render(),null);});
test('completed order with no active order never becomes a saved-payment bar',async()=>{const h=home();assert.equal(await h.run(),null);assert.equal(h.state.record.payment.phase,'closed');assert.equal((await h.storage.payment.read('u1')).phase,'closed');assert.deepEqual(h.state.requests,['/api/orders/active','/api/orders/old']);});
test('Home preserves active tracking while reconciling a different completed receipt',async()=>{const h=home({active:order({id:'active',status:'preparing'})});const tree=await h.run();assert.match(text(tree),/Chef is preparing/);assert.equal(h.state.record.payment.phase,'closed');});
test('active confirmed order remains trackable while its paid receipt cannot Resume',async()=>{const h=home({active:order({status:'confirmed'})});const tree=await h.run();assert.match(text(tree),/Order confirmed/);assert.doesNotMatch(text(tree),/Resume/);assert.equal(h.state.record.payment.phase,'backend_recorded');});
test('ordinary unpaid checkout retains Resume after authoritative verification',async()=>{const h=home({detail:order({status:'pending',paymentStatus:'pending'})});const tree=await h.run();assert.match(text(tree),/Checkout saved/);buttons(tree).find(v=>text(v).includes('Resume')).props.onPress();assert.equal(h.state.navigations[0][0],'Payment');});
test('failed status checks offer order details rather than an unverified payment screen',async()=>{const h=home({failure:true});const tree=await h.run();assert.match(text(tree),/check status/);buttons(tree)[0].props.onPress();assert.equal(h.state.navigations[0][0],'OrderDetails');});
test('wrong-account saved-order response cannot close or claim payment confirmation',async()=>{const h=home({detail:order({userId:'other'})});const tree=await h.run();assert.equal(h.state.record.payment.phase,'reported');assert.match(text(tree),/check status/);});
test('guest receipt must match the verified phone before Home reconciliation',async()=>{for(const phone of ['9876543210','9876543211']){const h=home({guest:true,saved:receipt({guestReceipt:{phone:'9876543210'}}),detail:order({phone,userId:undefined})});const tree=await h.run();if(phone==='9876543210'){assert.equal(tree,null);assert.equal(h.state.record.payment.phase,'closed');assert.equal((await h.storage.payment.read('guest')).phase,'closed');}else assert.equal(h.state.record.payment.phase,'reported');}});

test('completed tracking clears only the matching cached order for the same account',async()=>{
 const {clearCompletedActiveOrder}=load('src/application/user/orders/orderRules.ts'),other={id:'other',status:'preparing'},values=[{id:'old',status:'confirmed'},other,null],events=[];
 await clearCompletedActiveOrder({cancelQueries:async filter=>{assert.deepEqual(filter.queryKey,['customer','u1','/api/orders/active']);events.push('cancel');},setQueriesData(filter,update){events.push('clear');values.forEach((v,i)=>values[i]=update(v));},invalidateQueries:async filter=>{assert.equal(filter.refetchType,'none');events.push('stale');}},'u1',order());
 assert.deepEqual(events,['cancel','clear','stale']);assert.equal(values[0],null);assert.equal(values[1],other);assert.equal(values[2],null);
});
test('active orders never clear the tracking cache or cancel queries',async()=>{
 const {clearCompletedActiveOrder}=load('src/application/user/orders/orderRules.ts');const fail=()=>{throw Error('Unexpected cache mutation');};
 await clearCompletedActiveOrder({cancelQueries:fail,setQueriesData:fail,invalidateQueries:fail},'u1',order({status:'preparing'}));
});
test('stale active-order completion cannot overwrite terminal cleanup after query cancellation',async()=>{
 const {clearCompletedActiveOrder}=load('src/application/user/orders/orderRules.ts');let value={id:'old',status:'preparing'},release;const cancelled=new Promise(r=>release=r);
 const work=clearCompletedActiveOrder({cancelQueries:async()=>{await cancelled;value={id:'old',status:'confirmed'};},setQueriesData(filter,update){value=update(value);},invalidateQueries:async()=>{}},'u1',order());release();await work;assert.equal(value,null);
});
test('verified Order details wires terminal tracking-cache reconciliation before returning Home',()=>{assert.match(fs.readFileSync('src/presentation/user/screens/OrderScreens.tsx','utf8'),/clearCompletedActiveOrder\(client,user\.id,o\)/);});
