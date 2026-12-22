/** Memory-only telemetry: 40 events, ten-minute TTL, three delivery attempts. */
export class SearchTelemetryQueue {
 private rows:{id:string;build:()=>unknown;payload?:unknown;at:number;attempts:number;next:number}[]=[];
 private seen=new Set<string>();private timer:ReturnType<typeof setTimeout>|undefined;private busy=false;private active=true;private disposed=false;
 constructor(private send:(event:unknown)=>Promise<void>,private connected:()=>Promise<boolean>,private now=Date.now,private schedule=(fn:()=>void,ms:number)=>setTimeout(fn,ms),private report:(status:string)=>void=()=>{}){}
 private note(status:string){try{this.report(status);}catch{}}
 enqueue(id:string,build:()=>unknown){try{if(this.disposed||this.seen.has(id))return;this.seen.add(id);if(this.seen.size>80)this.seen.delete(this.seen.values().next().value!);if(this.rows.length>=40)this.rows.shift();this.rows.push({id,build,at:this.now(),attempts:0,next:this.now()});this.note('queued');this.wake(50);}catch{}}
 foreground(active:boolean){this.active=active;if(!active){clearTimeout(this.timer);this.timer=undefined;}else this.wake(50);}
 private wake(ms:number){if(this.disposed||!this.active||this.timer)return;this.timer=this.schedule(()=>{this.timer=undefined;void this.flush();},ms);}
 async flush(){if(this.busy||!this.active||this.disposed)return;this.busy=true;
  try{this.rows=this.rows.filter(r=>this.now()-r.at<600000);const row=this.rows.find(r=>r.next<=this.now());if(!row)return;if(!await this.connected()){this.note('waiting for connection');return;}
   if(this.disposed||!this.active)return;
   try{row.attempts++;row.payload??=row.build();await this.send(row.payload);this.note('accepted by server');this.rows=this.rows.filter(r=>r!==row);}
   catch(e){const code=Number((e as any)?.status),reason=code?'HTTP '+code:(e instanceof Error?e.message:'delivery error');this.note((row.attempts>=3||code>=400&&code<500&&code!==429?'not delivered: ':'retrying: ')+reason);if(row.attempts>=3||(Number((e as any)?.status)>=400&&Number((e as any)?.status)<500&&Number((e as any)?.status)!==429))this.rows=this.rows.filter(r=>r!==row);else row.next=this.now()+Math.min(30000,2000*4**Math.max(0,row.attempts-1));}
  }catch{}finally{this.busy=false;if(this.rows.length)this.wake(2000);}}
 dispose(){this.disposed=true;clearTimeout(this.timer);this.rows=[];this.seen.clear();}
 get size(){return this.rows.length;}
}
