import React,{useEffect,useState} from 'react';
import {ActivityIndicator,AppState,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {shouldOfferNotificationIntro,shouldOfferOrderReminder} from '../../../core/notifications/notificationPreferences';
import {useNotificationPreferences} from '../hooks/NotificationPreferencesProvider';
import {useReducedMotion} from '../hooks/useReducedMotion';
import {theme as t} from '../theme/theme';
import {Icon} from './BrandUI';

function PermissionButton(){
 const {state,enable}=useNotificationPreferences();
 const label=state.busy?'Connecting…':state.permission==='denied'&&!state.canAskAgain?'Open settings':state.permission==='granted'?'Retry setup':'Allow notifications';
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:state.busy}} disabled={state.busy} onPress={()=>void enable()} style={({pressed})=>[s.primary,(pressed||state.busy)&&{opacity:.65}]}>
  {state.busy&&<ActivityIndicator size="small" color="white"/>}<Text style={s.primaryText}>{label}</Text>
 </Pressable>;
}

export function NotificationPermissionPrompt(){return <NotificationPermissionSheet focused={useIsFocused()}/>;}
export function EntryNotificationPermissionPrompt(){return <NotificationPermissionSheet entry/>;}
function NotificationPermissionSheet({entry=false,focused=true}:{entry?:boolean;focused?:boolean}){
 const {state,authenticated,dismissIntro,promptEnabled}=useNotificationPreferences(),insets=useSafeAreaInsets(),reduced=useReducedMotion();
 const [settled,setSettled]=useState(false),[foreground,setForeground]=useState(AppState.currentState==='active');
 useEffect(()=>{const sub=AppState.addEventListener('change',next=>setForeground(next==='active'));return()=>sub.remove();},[]);
 const eligible=promptEnabled!==false&&(authenticated||entry)&&focused&&foreground&&shouldOfferNotificationIntro(state,!entry);
 useEffect(()=>{setSettled(false);if(!eligible)return;const timer=setTimeout(()=>setSettled(true),700);return()=>clearTimeout(timer);},[eligible]);
 return <Modal visible={eligible&&settled} transparent animationType={reduced===false?'fade':'none'} statusBarTranslucent onRequestClose={()=>void dismissIntro()}>
  <View style={s.scrim}>
   <Pressable accessibilityRole="button" accessibilityLabel="Not now, continue browsing" onPress={()=>void dismissIntro()} style={StyleSheet.absoluteFill}/>
   <View accessibilityViewIsModal style={[s.sheet,{paddingBottom:Math.max(insets.bottom,16)+8}]}>
    <ScrollView bounces={false} contentContainerStyle={s.sheetContent}>
     <View style={s.headingRow}><View style={s.bell}><Icon name="bell" size={27} color={t.primary}/></View><Pressable accessibilityRole="button" accessibilityLabel="Not now, close notification prompt" onPress={()=>void dismissIntro()} style={s.close}><Icon name="close" size={19} color={t.muted}/></Pressable></View>
     <Text style={s.eyebrow}>KITCHEN TO DOORSTEP</Text>
     <Text accessibilityRole="header" style={s.sheetTitle}>Stay updated on your order</Text>
     <Text style={s.body}>Know when your food is being prepared, on the way, and delivered—even when RotiHai is closed.</Text>
     <View style={s.benefit}><Icon name="check" size={16} color={t.success}/><Text style={s.caption}>Change your choice anytime in notification settings.</Text></View>
     <PermissionButton/>
     <Pressable accessibilityRole="button" onPress={()=>void dismissIntro()} style={s.notNow}><Text style={s.secondaryText}>Not now</Text></Pressable>
    </ScrollView>
   </View>
  </View>
 </Modal>;
}

export function NotificationSettingsCard({compact=false}:{compact?:boolean}){
 const {state,authenticated,openSettings}=useNotificationPreferences();
 if(!authenticated)return null;
 const enabled=state.permission==='granted'&&state.registration==='ready';
 const title=!state.ready?'Checking notifications…':enabled?'Order alerts are on':state.permission==='granted'?'Finish setting up order alerts':'Order notifications';
 const subtitle=!state.ready?'Checking your phone’s permission.':enabled?'Kitchen and delivery updates are enabled. Sound follows your phone settings.':state.permission==='unavailable'?'Notifications are available in a configured Android or iOS app.':state.permission==='granted'?'Permission is allowed. Connect alerts to receive order updates.':state.permission==='denied'&&!state.canAskAgain?'Notifications are off on this phone. Enable them in phone settings.':'Get kitchen and delivery updates without opening the app.';
 if(compact&&enabled)return <View style={[s.card,{padding:10}]}><View style={s.row}><View style={[s.smallBell,{height:30,width:30,backgroundColor:'#edf7ef'}]}><Icon name="check" size={16} color={t.success}/></View><Text style={[s.title,{flex:1,fontSize:12}]}>Order alerts are on</Text><Pressable accessibilityRole="button" accessibilityLabel="Manage notification settings" onPress={()=>void openSettings()} style={[s.manage,{marginVertical:-8}]}><Text style={s.manageText}>Settings</Text><Icon name="chevron" size={13} color={t.primary}/></Pressable></View></View>;
 return <View style={s.card}>
  <View style={s.row}><View style={[s.smallBell,enabled&&{backgroundColor:'#edf7ef'}]}><Icon name={enabled?'check':'bell'} size={20} color={enabled?t.success:t.primary}/></View><View style={s.copy}><Text accessibilityRole="header" style={s.title}>{title}</Text><Text style={s.caption}>{subtitle}</Text></View></View>
  {!!state.error&&<Text accessibilityRole="alert" style={s.error}>{state.error}</Text>}
  {enabled?<Pressable accessibilityRole="button" onPress={()=>void openSettings().catch(()=>{})} style={s.manage}><Text style={s.manageText}>Manage in phone settings</Text><Icon name="chevron" size={15} color={t.primary}/></Pressable>:state.ready&&state.permission!=='unavailable'&&<PermissionButton/>}
 </View>;
}

export function NotificationSetupFeedback(){
 const {state,authenticated}=useNotificationPreferences();
 return authenticated&&state.introSeen&&state.error?<NotificationSettingsCard/>:null;
}

export function OrderNotificationReminder(){
 const {state,authenticated,dismissReminder}=useNotificationPreferences();
 if(!authenticated||!shouldOfferOrderReminder(state))return null;
 return <View style={s.card}>
  <View style={s.row}><View style={s.smallBell}><Icon name="bell" size={20} color={t.primary}/></View><View style={s.copy}><Text accessibilityRole="header" style={s.title}>Let delivery updates come to you</Text><Text style={s.caption}>Enable notifications to follow this order outside the app.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Dismiss order notification reminder" onPress={()=>void dismissReminder()} style={s.close}><Icon name="close" size={17} color={t.muted}/></Pressable></View>
  <PermissionButton/>
 </View>;
}
const s=StyleSheet.create({
 scrim:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(35,24,17,0.38)'},
 sheet:{width:'100%',maxWidth:480,maxHeight:'85%',alignSelf:'center',backgroundColor:'#fffcf7',borderTopLeftRadius:26,borderTopRightRadius:26,borderWidth:1,borderColor:t.border},
 sheetContent:{paddingHorizontal:22,paddingTop:18,gap:12},headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 bell:{width:54,height:54,borderRadius:18,backgroundColor:'#fff0d7',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#f1dcbd'},
 close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},eyebrow:{fontFamily:t.semibold,fontSize:10,lineHeight:15,letterSpacing:1.2,color:t.primary},
 sheetTitle:{fontFamily:t.display,fontSize:23,lineHeight:30,letterSpacing:-.55,color:t.ink},body:{fontFamily:t.font,fontSize:13,lineHeight:21,color:t.muted},
 benefit:{flexDirection:'row',gap:7,alignItems:'flex-start',paddingBottom:4},caption:{fontFamily:t.font,fontSize:12,lineHeight:18,color:t.muted,flexShrink:1},
 primary:{minHeight:48,borderRadius:13,backgroundColor:t.primary,paddingHorizontal:16,paddingVertical:12,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},
 primaryText:{fontFamily:t.semibold,fontSize:13,lineHeight:20,color:t.onPrimary,textAlign:'center'},notNow:{minHeight:44,alignItems:'center',justifyContent:'center'},secondaryText:{fontFamily:t.semibold,fontSize:13,lineHeight:20,color:t.muted},
 manage:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,alignSelf:'flex-start'},manageText:{fontFamily:t.semibold,fontSize:12,lineHeight:18,color:t.primary},
 card:{padding:14,gap:12,backgroundColor:'#fffdf9',borderWidth:1,borderColor:t.border,borderRadius:16},row:{flexDirection:'row',alignItems:'center',gap:10},copy:{flex:1,gap:4},title:{fontFamily:t.semibold,fontSize:13,lineHeight:19,color:t.ink},smallBell:{width:38,height:38,borderRadius:12,backgroundColor:t.pale,alignItems:'center',justifyContent:'center'},error:{fontFamily:t.font,fontSize:12,lineHeight:18,color:t.danger},
});
