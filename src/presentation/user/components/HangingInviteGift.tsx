import React,{useEffect,useRef,useState} from 'react';
import {Animated,AppState,Easing,Pressable,StyleSheet,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {theme as t} from '../theme/theme';
import {useIsFocused} from '@react-navigation/native';
import Svg,{Defs,LinearGradient,Stop,Path,Rect,Ellipse,G} from 'react-native-svg';
import {useReducedMotion} from '../hooks/useReducedMotion';

const TOOLTIP_SEEN_KEY='rotihai.home.invite-gift-tooltip-seen.v1';

/** Banner overlay shortcut: ribbon and box rotate together around the top anchor. */
export function HangingInviteGift({onPress}:{onPress:()=>void}){
 const swing=useRef(new Animated.Value(0)).current,reduced=useReducedMotion(),focused=useIsFocused();
 const sparkle=useRef(new Animated.Value(0)).current;
 const [foreground,setForeground]=useState(AppState.currentState==='active');
 const [tooltip,setTooltip]=useState(false),[seen,setSeen]=useState<'checking'|'unseen'|'seen'>('checking');
 const dismissed=useRef(false);
 useEffect(()=>{let alive=true;void AsyncStorage.getItem(TOOLTIP_SEEN_KEY).then(value=>{if(alive&&!dismissed.current)setSeen(value?'seen':'unseen');}).catch(()=>{if(alive&&!dismissed.current)setSeen('unseen');});return()=>{alive=false;};},[]);
 useEffect(()=>{
  if(seen!=='unseen'||!focused||!foreground||dismissed.current)return;
  setTooltip(true);setSeen('seen');
  void AsyncStorage.setItem(TOOLTIP_SEEN_KEY,'1').catch(()=>{});
 },[seen,focused,foreground]);
 useEffect(()=>{
  if(!tooltip)return;
  if(!focused||!foreground){setTooltip(false);return;}
  const timer=setTimeout(()=>setTooltip(false),3000);return()=>clearTimeout(timer);
 },[tooltip,focused,foreground]);
 const invite=()=>{dismissed.current=true;setTooltip(false);setSeen('seen');void AsyncStorage.setItem(TOOLTIP_SEEN_KEY,'1').catch(()=>{});onPress();};
 const id=React.useId().replace(/:/g,'');
 useEffect(()=>{const listener=AppState.addEventListener('change',state=>setForeground(state==='active'));return()=>listener.remove();},[]);
 useEffect(()=>{
  swing.setValue(0);sparkle.setValue(0);if(reduced!==false||!focused||!foreground)return;
  const motion=Animated.loop(Animated.sequence([
   Animated.timing(swing,{toValue:1,duration:1600,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false}),
   Animated.timing(swing,{toValue:-1,duration:3200,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false}),
   Animated.timing(swing,{toValue:0,duration:1600,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false}),
   ]));
  const twinkle=Animated.loop(Animated.sequence([
   Animated.timing(sparkle,{toValue:0,duration:2200,useNativeDriver:true,isInteraction:false}),
   Animated.timing(sparkle,{toValue:1,duration:550,easing:Easing.out(Easing.quad),useNativeDriver:true,isInteraction:false}),
   Animated.timing(sparkle,{toValue:0,duration:850,easing:Easing.in(Easing.quad),useNativeDriver:true,isInteraction:false}),
  ]));
  motion.start();twinkle.start();return()=>{motion.stop();twinkle.stop();swing.stopAnimation();sparkle.stopAnimation();};
 },[swing,sparkle,reduced,focused,foreground]);
 return <View style={styles.anchor}>
 {tooltip&&focused&&foreground&&<View pointerEvents="none" style={styles.tooltip} accessibilityLiveRegion="polite"><Text style={styles.tooltipText}>Invite friends &amp; earn rewards 🎁</Text></View>}
 <Pressable accessible accessibilityRole="button" accessibilityLabel="Invite and earn" accessibilityHint="Open your referral code and invitation rewards" onPress={invite} style={({pressed})=>[styles.touch,pressed&&{opacity:.75,backgroundColor:t.pale}]}>
  <Animated.View pointerEvents="none" style={{width:44,height:82,transformOrigin:'top center',transform:[{rotate:swing.interpolate({inputRange:[-1,1],outputRange:['-3deg','3deg']})}]}}>
   <Svg width={44} height={82} viewBox="0 0 44 82" accessible={false}>
    <Defs><LinearGradient id={'gift'+id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#f7a12f"/><Stop offset="1" stopColor="#b9511c"/></LinearGradient><LinearGradient id={'ribbon'+id} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#ffe0a1"/><Stop offset="1" stopColor="#eab65c"/></LinearGradient></Defs>
    <Path d="M22 0v44" stroke="#c48a42" strokeWidth={1.2}/><Path d="M19 1h6" stroke="#e8bf7d" strokeWidth={2} strokeLinecap="round"/>
    <G transform="translate(0 26)"><Ellipse cx={22} cy={51} rx={14} ry={2} fill="#894216" opacity={.09}/>
    <Rect x={8} y={28} width={28} height={21} rx={4} fill={'url(#gift'+id+')'}/>
    <Path d="M31 28h5v17q0 4-4 4h-1z" fill="#873713" opacity={.24}/>
    <Rect x={6} y={23} width={32} height={8} rx={2.5} fill="#de7823"/><Path d="M9 24h26" stroke="#ffc779" strokeWidth={1.2} strokeLinecap="round"/>
    <Path d="M22 23c-11 0-13-8-7-7 4 0 7 7 7 7s3-7 7-7c6-1 4 7-7 7" fill="none" stroke="#e9b45c" strokeWidth={2.5} strokeLinejoin="round"/>
    <Path d="M19 23h6v26h-6z" fill={'url(#ribbon'+id+')'}/><Path d="M10 34v10" stroke="#ffc16c" strokeWidth={1} opacity={.65}/>
    </G>
   </Svg>
   {reduced===false&&focused&&foreground&&<Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:'absolute',top:39,left:0,width:44,height:41,opacity:sparkle,transform:[{scale:sparkle.interpolate({inputRange:[0,1],outputRange:[.7,1.08]})}]}}>
    <Svg width={44} height={41} viewBox="0 0 44 41" accessible={false}>
     <Path d="M6 2l1.6 5.4L13 9l-5.4 1.6L6 16l-1.6-5.4L0 9l4.4-1.6z" fill="#f7ce70"/>
     <Path d="M38 22l1.3 4.7L44 28l-4.7 1.3L38 34l-1.3-4.7L32 28l4.7-1.3z" fill="#eab65c"/>
     <Path d="M30 2l.8 2.2L33 5l-2.2.8L30 8l-.8-2.2L27 5l2.2-.8z" fill="#fff3cf"/>
    </Svg>
   </Animated.View>}
  </Animated.View>
  <Text accessible={false} style={styles.label}>Tap to Earn</Text>
 </Pressable></View>;
}
const styles=StyleSheet.create({
 anchor:{position:'relative',alignSelf:'flex-start'},
 touch:{minWidth:80,minHeight:106,alignSelf:'flex-start',alignItems:'center',justifyContent:'flex-start',borderRadius:12,paddingHorizontal:4,paddingBottom:4},
 label:{fontFamily:t.semibold,fontSize:10,lineHeight:15,color:t.primary,backgroundColor:t.pale,borderWidth:1,borderColor:t.border,borderRadius:8,paddingHorizontal:7,paddingVertical:2,textAlign:'center'},
 tooltip:{position:'absolute',right:88,top:35,width:168,paddingHorizontal:11,paddingVertical:9,borderRadius:12,backgroundColor:t.surface,borderWidth:1,borderColor:t.border,elevation:2,shadowColor:t.ink,shadowOpacity:.08,shadowRadius:6,shadowOffset:{width:0,height:2}},
 tooltipText:{fontFamily:t.medium,fontSize:12,lineHeight:17,color:t.ink},
});
