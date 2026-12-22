export async function openSupport(open:(url:string)=>Promise<unknown>,raw?:string,id?:string){
 const value=raw?.trim()||'';
 if(!/^\+?[\d ()-]+$/.test(value))throw new Error('Missing or invalid support number.');
 let phone=value.replace(/\D/g,'');
 if(phone.length===10)phone='91'+phone;
 if(!/^[1-9]\d{10,14}$/.test(phone))throw new Error('Invalid support number.');
 const text=encodeURIComponent(id?'Hi RotiHai, I need help with my order '+id+'.':'Hi! I need help with ordering from RotiHai.');
 try{await open('whatsapp://send?phone='+phone+'&text='+text);}catch{await open('https://wa.me/'+phone+'?text='+text);}
}
