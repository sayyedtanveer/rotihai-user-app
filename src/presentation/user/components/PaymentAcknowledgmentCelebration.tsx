import React,{useEffect,useRef,useState} from 'react';
import {Animated,Easing,StyleSheet,Text,View} from 'react-native';
import {Icon} from './BrandUI';
import {useReducedMotion} from '../hooks/useReducedMotion';
import {theme as t} from '../theme/theme';
const pieces=Array.from({length:16},(_,i)=>({x:Math.cos(i*Math.PI/8)*110,y:Math.sin(i*Math.PI/8)*55-12,color:['#df7330','#e9b644','#a94f2c','#f4d586'][i%4],turn:(i%2?-1:1)*(70+i*11)}));
export function PaymentAcknowledgmentCelebration({active,onComplete}:{active:boolean;onComplete:()=>void}){
 const reduced=useReducedMotion(),played=useRef(false),progress=useRef(new Animated.Value(0)).current;
 const [visible,setVisible]=useState(active),complete=useRef(onComplete);complete.current=onComplete;
 useEffect(()=>{
  if(!active||reduced===null)return;
  if(played.current){setVisible(false);complete.current();return;}
  played.current=true;setVisible(true);
  const animation=reduced?undefined:Animated.timing(progress,{toValue:1,duration:950,easing:Easing.out(Easing.cubic),useNativeDriver:true});
  animation?.start();
  const timer=setTimeout(()=>{setVisible(false);complete.current();},2600);
  return()=>{clearTimeout(timer);animation?.stop();};
 },[active,reduced,progress]);
 if(!active||!visible)return null;
 return <View testID="payment-acknowledgment-celebration" accessible accessibilityLiveRegion="polite" accessibilityLabel="Payment acknowledgment saved. Awaiting RotiHai verification." pointerEvents="none" style={s.banner}>
  {reduced===false&&<View accessible={false} style={StyleSheet.absoluteFill}>
   {pieces.map((piece,i)=><Animated.View key={i} style={[s.piece,{
    backgroundColor:piece.color,width:i%3===0?4:6,height:i%3===0?9:5,
    opacity:progress.interpolate({inputRange:[0,.08,.65,1],outputRange:[0,1,1,0]}),
    transform:[
     {translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,piece.x]})},
     {translateY:progress.interpolate({inputRange:[0,1],outputRange:[0,piece.y]})},
     {rotate:progress.interpolate({inputRange:[0,1],outputRange:['0deg',piece.turn+'deg']})}
    ]
   }]} />)}
  </View>}
  <View style={s.check}><Icon name="check" color="#4b744c" size={20}/></View>
  <View style={s.copy}><Text style={s.title}>Acknowledgment saved</Text><Text style={s.caption}>Awaiting RotiHai payment verification.</Text></View>
 </View>;
}
const s=StyleSheet.create({
 banner:{position:'relative',overflow:'hidden',flexDirection:'row',alignItems:'center',gap:11,padding:14,minHeight:78,borderRadius:16,backgroundColor:'#f0f6e9',borderWidth:1,borderColor:'#d7e4c8'},
 check:{width:37,height:37,borderRadius:13,backgroundColor:'#e1ecd4',alignItems:'center',justifyContent:'center'},
 copy:{flex:1,gap:3},title:{fontFamily:t.semibold,fontSize:14,lineHeight:21,color:'#39563a'},caption:{fontFamily:t.font,fontSize:11,lineHeight:17,color:'#61735b'},
 piece:{position:'absolute',left:'50%',top:'60%',borderRadius:2}
});
