export function createOrderNotificationTap(owner:string,dependencies:{ready:()=>boolean;owns:(id:string)=>Promise<boolean>;open:(id:string|null)=>void;sync:()=>Promise<void>;clear:()=>Promise<void>}){
 const handled=new Set<string>(),inFlight=new Set<string>();
 return async(identifier:string,data:Record<string,unknown>)=>{
  if(data.userId!==owner||typeof data.orderId!=='string'||!data.orderId||!dependencies.ready()||handled.has(identifier)||inFlight.has(identifier))return;
  inFlight.add(identifier);
  try{
   const owned=await dependencies.owns(data.orderId);
   if(!dependencies.ready())return;
   dependencies.open(owned?data.orderId:null);handled.add(identifier);
   if(handled.size>100)handled.delete(handled.values().next().value!);
   await dependencies.clear();await dependencies.sync();
  }finally{inFlight.delete(identifier);}
 };
}
