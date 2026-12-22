const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(file,mocks={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>mocks[n]||require(n),m,m.exports);return m.exports;}
test('order tap waits for navigation, retries transient errors, rejects foreign owner and avoids duplicate navigation',async()=>{
 const {createOrderNotificationTap}=load('src/core/notifications/orderNotificationTap.ts');let ready=false,fail=true,calls=0,opened=[];
 const tap=createOrderNotificationTap('owner',{ready:()=>ready,owns:async()=>{calls++;if(fail)throw Error('offline');return true;},open:id=>opened.push(id),clear:async()=>{},sync:async()=>{}}),data={orderId:'o',userId:'owner'};
 await tap('id',data);assert.equal(calls,0);ready=true;await assert.rejects(()=>tap('id',data),/offline/);fail=false;
 await Promise.all([tap('id',data),tap('id',data)]);await tap('id',data);await tap('other',{...data,userId:'other'});assert.deepEqual(opened,['o']);assert.equal(calls,2);
});
test('shared history merges backend identity once and preserves read/clear ownership',()=>{
 const {mergeNotificationHistory}=load('src/core/notifications/notificationHistory.ts',{'@react-native-async-storage/async-storage':{}});
 const n={id:'order:o:owner:PREPARING',orderId:'o',userId:'owner',title:'Preparing',message:'Food',createdAt:'2026-11-20T10:00:00Z',read:false};
 const result=mergeNotificationHistory('owner',[{...n,read:true}],[n,n,{...n,id:'order:x',userId:'other'}]);assert.equal(result.length,1);assert.equal(result[0].read,true);
 assert.equal(mergeNotificationHistory('owner',[],[n],Date.parse('2026-11-21')).length,0);
});
