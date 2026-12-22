import type {OrderMilestoneRecord} from '../../../application/user/orders/orderPresentation';
import {orderProgressStates} from '../../../application/user/orders/orderRules';
import React from 'react';
import {Text,View} from 'react-native';
import {theme as t} from '../theme/theme';
import {nice} from './UI';
export function OrderProgress({status,order}:{status:string;order?:OrderMilestoneRecord & {paymentStatus?:string}}){
 const rows=orderProgressStates(order??{status}),current=rows.findIndex(row=>row.current);
 if(current<0&&!['cancelled','rejected','expired'].includes(status))return <Text style={{fontFamily:t.semibold,color:t.ink}}>{nice(status)}</Text>;
 if(['cancelled','rejected','expired'].includes(status))return <View style={{padding:16,backgroundColor:'#fff4ee',borderRadius:13,gap:6}}><Text style={{fontFamily:t.bold,color:t.danger,fontSize:15}}>{nice(status)}</Text><Text style={{fontFamily:t.font,color:t.muted,fontSize:12,lineHeight:19}}>This order has ended. Contact support if you need help.</Text></View>;
 return <View>{rows.map(({key,label,complete,current:isCurrent},index)=><View key={key} style={{flexDirection:'row',gap:13,minHeight:index===rows.length-1?30:42}}><View style={{width:20,alignItems:'center'}}><View style={{width:16,height:16,borderRadius:8,borderWidth:2,borderColor:(complete||isCurrent)?t.primary:t.border,backgroundColor:complete&&!isCurrent?t.primary:isCurrent?t.pale:'white'}}/>{index<rows.length-1&&<View style={{flex:1,width:2,backgroundColor:complete&&rows[index+1]?.complete?t.primary:t.border,marginVertical:3}}/>}</View><Text accessibilityLabel={label+(isCurrent?" · current":complete?" · completed":" · pending")} style={{fontFamily:isCurrent?t.bold:t.font,fontSize:12,color:(complete||isCurrent)?t.ink:t.muted,paddingBottom:15}}>{label}</Text></View>)}</View>;
}
