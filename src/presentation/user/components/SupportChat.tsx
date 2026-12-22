import React from 'react';
import {Alert,Keyboard,Linking,Pressable,Text} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import Svg,{Path} from 'react-native-svg';
import {useApi} from '../../../core/providers/CustomerProvider';
import type {PaymentSettings} from '../../../core/api/models';
import {openSupport} from '../../../application/user/payments/supportChat';
import {theme as t} from '../theme/theme';

export function SupportChat({label,orderId}:{label?:string;orderId?:string}){
 const settings=useApi<PaymentSettings>('/api/payment-settings'),focused=useIsFocused();
 const [typing,setTyping]=React.useState(Keyboard.isVisible());
 React.useEffect(()=>{
  const show=Keyboard.addListener('keyboardDidShow',()=>setTyping(true));
  const hide=Keyboard.addListener('keyboardDidHide',()=>setTyping(false));
  return ()=>{show.remove();hide.remove();};
 },[]);
 if(!focused||typing)return null;
 return <Pressable accessibilityRole="button" accessibilityLabel={label||'Chat with RotiHai on WhatsApp'}
  onPress={()=>void openSupport(url=>Linking.openURL(url),settings.data?.supportPhone,orderId).catch(()=>Alert.alert('WhatsApp unavailable','Unable to open support. Please try again later.'))}
  style={{alignSelf:label?'flex-end':'flex-start',marginLeft:label?0:12,marginVertical:3,minHeight:46,minWidth:46,borderRadius:23,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:7,backgroundColor:label?'transparent':'#128C58',elevation:label?0:3,shadowColor:'#123b25',shadowOffset:{width:0,height:2},shadowRadius:4,shadowOpacity:label?0:.16}}>
  <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M4.1 17.4A9.4 9.4 0 1 1 7 20.1L2.7 21.4Z" fill="none" stroke={label?'#128C58':'white'} strokeWidth={1.8}/><Path d="M8 6.8c-.6 0-1.5.9-1.5 2.2 0 2.8 4.9 7.9 8.4 7.9 1.2 0 2.3-.9 2.4-2l-2.8-1.5-1.2 1.2c-1.8-.8-3-2-3.9-3.6l1-1.3L9 6.8Z" fill={label?'#128C58':'white'}/></Svg>
  {label&&<Text style={{fontFamily:t.medium,color:'#146344',flexShrink:1}}>{label}</Text>}
 </Pressable>;
}
