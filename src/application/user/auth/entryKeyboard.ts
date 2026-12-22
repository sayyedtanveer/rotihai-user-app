type Box={y:number;height:number};
// Use measured window coordinates; keyboard and safe-area sizes vary by phone.
export function entryKeyboardScroll(field:Box,viewport:Box,keyboardTop:number|undefined,offset:number,gap=18){
 if(![field.y,field.height,viewport.y,viewport.height,offset].every(Number.isFinite)||viewport.height<=0)return Math.max(0,offset||0);
 const bottom=Math.min(viewport.y+viewport.height,keyboardTop&&keyboardTop>0?keyboardTop:Infinity)-gap;
 const top=viewport.y+gap;
 if(field.y+field.height>bottom)return Math.max(0,offset+field.y+field.height-bottom);
 if(field.y<top)return Math.max(0,offset+field.y-top);
 return Math.max(0,offset);
}
