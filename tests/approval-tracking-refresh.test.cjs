const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { QueryClient, QueryObserver } = require('@tanstack/react-query');
const source = fs.readFileSync('src/core/notifications/refreshCustomerOrder.ts','utf8');
const mod = {exports:{}};
new Function('exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports);
const {refreshCustomerOrder}=mod.exports;

test('foreground approval refreshes the open matching order and verification without a socket event',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{gcTime:Infinity,retry:false}}});
  const detail=['customer','owner','/api/orders/order-1'];
  const payment=['customer','owner','/api/payments/verification-status/order-1'];
  const other=['customer','owner','/api/orders/order-2'];
  client.setQueryData(other,{status:'pending'});
  client.setQueryData(detail,{status:'pending'});
  let finishOld,reads=0;
  const old=new Promise(resolve=>{finishOld=resolve});
  const orderObserver=new QueryObserver(client,{queryKey:detail,queryFn:()=>++reads===1?old:Promise.resolve({status:'confirmed'})});
  const paymentObserver=new QueryObserver(client,{queryKey:payment,queryFn:async()=>({outcome:'confirmed'})});
  const stops=[orderObserver.subscribe(()=>{}),paymentObserver.subscribe(()=>{})];
  try {
    await refreshCustomerOrder(client,'owner',{userId:'other',orderId:'order-1'});
    assert.equal(reads,1);
    await refreshCustomerOrder(client,'owner',{userId:'owner',orderId:'order-1'});
    finishOld({status:'pending'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(reads,2);
    assert.equal(client.getQueryData(detail).status,'confirmed');
    assert.equal(client.getQueryData(payment).outcome,'confirmed');
    assert.equal(client.getQueryState(other).isInvalidated,false);
  } finally {stops.forEach(stop=>stop());client.clear();}
});
