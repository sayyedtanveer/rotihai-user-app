import {theme as t} from '../theme/theme';
import React, { useState } from 'react';
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps,
} from 'react-native';

import {SafeAreaProvider,SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {Brand} from '../components/BrandUI';
import {entryKeyboardScroll} from '../../../application/user/auth/entryKeyboard';
import {useReducedMotion} from '../hooks/useReducedMotion';

type EntryInputInstance=React.ComponentRef<typeof TextInput>;
type ActionState = { busy?: boolean; error?: string | null };
type EntryPageProps=React.PropsWithChildren<ActionState & {title:string;subtitle:string}>;
const EntryFocus=React.createContext<(input:EntryInputInstance|null)=>void>(()=>{});
function Page(props:EntryPageProps){return <SafeAreaProvider><SafeAreaView style={styles.page} edges={['top','bottom','left','right']}><EntryPage {...props}/></SafeAreaView></SafeAreaProvider>;}
function EntryPage({title,subtitle,children,busy,error}:EntryPageProps){
 const scroll=React.useRef<React.ComponentRef<typeof ScrollView>>(null),viewport=React.useRef<React.ComponentRef<typeof View>>(null),focused=React.useRef<EntryInputInstance|null>(null),offset=React.useRef(0),keyboardTop=React.useRef<number|undefined>(undefined),frame=React.useRef<number|null>(null);
 const [keyboardVisible,setKeyboardVisible]=useState(false),insets=useSafeAreaInsets(),reduced=useReducedMotion(),{width}=useWindowDimensions();
 const reveal=React.useCallback(()=>{
  if(frame.current!==null)cancelAnimationFrame(frame.current);
  frame.current=requestAnimationFrame(()=>{
   frame.current=null;const input=focused.current;
   viewport.current?.measureInWindow((_x,y,_w,height)=>{
    input?.measureInWindow((_ix,iy,_iw,ih)=>{
     if(focused.current!==input||!ih)return;
     const target=entryKeyboardScroll({y:iy,height:ih},{y,height},keyboardTop.current,offset.current);
     if(Math.abs(target-offset.current)>1)scroll.current?.scrollTo({y:target,animated:reduced===false});
    });
   });
  });
 },[reduced]);
 const focus=React.useCallback((input:EntryInputInstance|null)=>{focused.current=input;reveal();},[reveal]);
 React.useEffect(()=>{
  const show=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillShow':'keyboardDidShow',event=>{keyboardTop.current=event.endCoordinates.screenY;setKeyboardVisible(true);reveal();});
  const hide=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillHide':'keyboardDidHide',()=>{keyboardTop.current=undefined;setKeyboardVisible(false);});
  return()=>{show.remove();hide.remove();if(frame.current!==null)cancelAnimationFrame(frame.current);};
 },[reveal]);
 React.useEffect(()=>{if(keyboardVisible)reveal();},[keyboardVisible,width,reveal]);
 return <KeyboardAvoidingView style={styles.page} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={insets.top}>
  <View ref={viewport} style={styles.page} collapsable={false} onLayout={reveal}>
   <EntryFocus.Provider value={focus}><ScrollView ref={scroll} style={styles.page} contentContainerStyle={[styles.content,width<=360&&{paddingHorizontal:18},keyboardVisible&&styles.contentTyping]} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS==='ios'?'interactive':'on-drag'} automaticallyAdjustContentInsets={false} onContentSizeChange={reveal} onScroll={event=>{offset.current=event.nativeEvent.contentOffset.y;}} scrollEventThrottle={16}>
    <View style={[styles.brandRow,keyboardVisible&&{marginBottom:0}]}><Brand/>{keyboardVisible&&<Pressable accessibilityRole="button" accessibilityLabel="Hide keyboard" onPress={()=>Keyboard.dismiss()} style={styles.done}><Text style={styles.doneText}>Done</Text></Pressable>}</View>
    {!keyboardVisible&&<View style={styles.intro}><Text accessibilityRole="header" style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>}
    {children}
    {busy&&<ActivityIndicator accessibilityLabel="Please wait" color={t.primary}/>}
    {!!error&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
   </ScrollView></EntryFocus.Provider>
  </View>
 </KeyboardAvoidingView>;
}
const EntryInput=React.forwardRef<EntryInputInstance,TextInputProps>(function EntryInput({style,onFocus,onBlur,...props},forwarded){
 const local=React.useRef<EntryInputInstance>(null),focus=React.useContext(EntryFocus),[active,setActive]=useState(false);
 React.useImperativeHandle(forwarded,()=>local.current!);
 return <TextInput ref={local} {...props} style={[styles.input,style,active&&{borderColor:t.primary}]} selectionColor={t.primary} onFocus={event=>{setActive(true);focus(local.current);onFocus?.(event);}} onBlur={event=>{setActive(false);onBlur?.(event);}}/>;
});

function Button({ title, onPress, disabled = false, secondary = false }: {
  title: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress}
      style={({pressed})=>[styles.button,secondary&&styles.secondary,(disabled||pressed)&&styles.disabled]}>
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

export function LaunchScreen({ onContinue }: { onContinue: () => void }) {
  return (
    <Page title="Good food. Close to home." subtitle="Discover meals from kitchens around you.">
      <View style={styles.hero}><Text style={styles.heroText}>Fresh meals, made with care.</Text></View>
      <Button title="Get started" onPress={onContinue} />
    </Page>
  );
}

export function PhoneScreen({method,onSubmit,onGuest,onPrivacy,busy,error,provisional=false,initialPhone='',initialName=''}:ActionState&{
 method?:'whatsapp'|'default'|'paused';onSubmit:(phone:string,name?:string)=>void;onGuest?:(phone:string,name?:string)=>void;onPrivacy:()=>void;provisional?:boolean;initialPhone?:string;initialName?:string;
}){
 const [phone,setPhone]=useState(initialPhone),[name,setName]=useState(initialName),[mobileFocused,setMobileFocused]=useState(false),mobile=React.useRef<EntryInputInstance>(null);
 const valid=/^[6-9][0-9]{9}$/.test(phone);
 const submit=()=>{if(!valid||busy)return;Keyboard.dismiss();onSubmit(phone,name);};
 return <Page title="Good food starts here." subtitle={provisional?'Homestyle meals from nearby kitchens. Let’s get you started.':'Verify your mobile number to access your account.'} busy={busy} error={error}>
  <View style={styles.formCard}>
   <Text accessibilityRole="header" style={styles.formTitle}>{provisional?'Welcome to RotiHai':'Welcome back'}</Text>
   {provisional&&<View style={styles.field}><View style={styles.labelRow}><Text style={styles.label}>Your name</Text><Text style={styles.optional}>Optional</Text></View><EntryInput accessibilityLabel="Your name" value={name} onChangeText={setName} placeholder="What should we call you?" placeholderTextColor={t.muted} autoCapitalize="words" autoComplete="name" textContentType="name" maxLength={80} editable={!busy} returnKeyType="next" submitBehavior="submit" onSubmitEditing={()=>mobile.current?.focus()}/></View>}
   <View style={styles.field}><Text style={styles.label}>Mobile number</Text><View style={[styles.phoneRow,mobileFocused&&{borderColor:t.primary}]}><View style={styles.prefixWrap}><Text style={styles.prefix}>+91</Text></View><EntryInput ref={mobile} accessibilityLabel="Mobile number" accessibilityHint="Enter your 10-digit Indian mobile number" style={styles.phoneInput} value={phone} onChangeText={value=>setPhone(value.replace(/\D/g,'').slice(0,10))} placeholder="10-digit mobile number" placeholderTextColor={t.muted} keyboardType="phone-pad" maxLength={10} autoComplete="tel-national" textContentType="telephoneNumber" editable={!busy} returnKeyType="done" onSubmitEditing={()=>Keyboard.dismiss()} onFocus={()=>setMobileFocused(true)} onBlur={()=>setMobileFocused(false)}/></View></View>
   {provisional&&<Text style={styles.helper}>Ordered before? Use the same mobile number.</Text>}
    {method==='whatsapp' && <Text style={styles.channel}>We’ll send your code on WhatsApp.</Text>}
   {method==='paused' && <Text style={styles.error}>Sign-in codes are paused. Please try again later.</Text>}
   <Button title={method==='whatsapp'?'Send code on WhatsApp':'Send verification code'} disabled={!valid||busy||method==='paused'} onPress={submit}/>
   {onGuest&&<Button title="Continue as guest" secondary disabled={!valid||busy} onPress={()=>onGuest(phone,name)}/>}
  </View>
  <Pressable accessibilityRole="link" accessibilityLabel="Read our privacy policy" onPress={onPrivacy} disabled={busy} style={styles.privacy}><Text style={styles.helper}>Your privacy matters. <Text style={styles.privacyLink}>Read our policy</Text></Text></Pressable>
 </Page>;
}

export function OtpScreen({ phone, codeLength, resendInSeconds, onVerify, onResend, onChangePhone, busy, error, channel, onSms, unconfirmed }: ActionState & {
  channel?:'whatsapp'|'sms'|'default'; onSms?:()=>void; unconfirmed?:boolean;
  phone: string; codeLength: number; resendInSeconds: number;
  onVerify: (code: string) => void; onResend: () => void; onChangePhone: () => void;
}) {
  const [code, setCode] = useState('');
  return (
    <Page title={unconfirmed ? 'Try another code' : channel==='whatsapp' ? 'Check WhatsApp' : channel==='sms' ? 'Check your SMS' : 'Verify your number'}
      subtitle={unconfirmed ? 'We couldn’t confirm WhatsApp delivery to +91 '+phone+'. Request a new code to continue.' :
        'Enter the latest code sent to +91 ' + phone + '. It expires in 5 minutes.'} busy={busy} error={error}>
      {!unconfirmed && <><EntryInput accessibilityLabel="Verification code"
        value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, codeLength))}
        keyboardType="number-pad" maxLength={codeLength} textContentType="oneTimeCode"
        autoComplete={channel==='whatsapp' ? 'one-time-code' : 'sms-otp'} placeholder="Verification code" editable={!busy} />
      <Button title="Verify and continue" disabled={code.length !== codeLength || busy} onPress={() => onVerify(code)} /></>}
      {resendInSeconds > 0 ? <Text style={styles.channel}>
        {onSms ? 'Resend or switch to SMS in ' : 'Resend in '}{resendInSeconds}s
      </Text> : <>
        <Button title={channel==='default'||!channel ? 'Resend code' : 'Send another code on WhatsApp'} secondary disabled={busy} onPress={onResend} />
        {onSms && <Button title="Send code by SMS instead" secondary disabled={busy} onPress={onSms} />}
      </>}
      <Button title="Change mobile number" secondary disabled={busy} onPress={onChangePhone} />
    </Page>
  );
}

export function NameScreen({ onSubmit, busy, error }: ActionState & { onSubmit: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <Page title="Make yourself at home." subtitle="Tell us your name so we know who we’re cooking for." busy={busy} error={error}>
      <EntryInput accessibilityLabel="Your name" value={name} onChangeText={setName}
        placeholder="Your name" returnKeyType="done" onSubmitEditing={()=>Keyboard.dismiss()} autoComplete="name" autoCapitalize="words" maxLength={100} editable={!busy} />
      <Button title="Continue" disabled={name.trim().length < 2 || busy} onPress={() => {Keyboard.dismiss();onSubmit(name.trim());}} />
    </Page>
  );
}

export function LocationScreen({ onUseCurrentLocation, onChooseAddress, busy, error }: ActionState & {
  onUseCurrentLocation: () => void; onChooseAddress: () => void;
}) {
  return (
    <Page title="Where should we deliver?" subtitle="Use your current location or choose a delivery address to find kitchens nearby." busy={busy} error={error}>
      <Text style={styles.subtitle}>You can confirm the address before saving it and change it whenever you order.</Text>
      <Button title="Use my current location" onPress={onUseCurrentLocation} disabled={busy} />
      <Button title="Choose an address" onPress={onChooseAddress} secondary disabled={busy} />
    </Page>
  );
}

const styles=StyleSheet.create({
 channel:{fontFamily:t.medium,fontSize:14,lineHeight:20,color:'#17634d',textAlign:'center'},
 page:{flex:1,backgroundColor:t.bg},
 content:{flexGrow:1,paddingHorizontal:22,paddingTop:24,paddingBottom:24,gap:16,justifyContent:'center',width:'100%',maxWidth:460,alignSelf:'center'},
 contentTyping:{justifyContent:'flex-start',paddingTop:10,paddingBottom:24,gap:10},
 brandRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12,minHeight:44},
 intro:{gap:8},title:{color:t.ink,fontSize:27,lineHeight:34,letterSpacing:-.8,fontFamily:t.display},subtitle:{color:t.muted,fontFamily:t.font,fontSize:13,lineHeight:20},
 formCard:{padding:16,borderRadius:20,backgroundColor:'#fffdf9',borderWidth:1,borderColor:'#ecdfce',gap:14},formTitle:{fontFamily:t.bold,fontSize:17,lineHeight:24,color:t.ink},
 field:{gap:7},labelRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10},label:{color:t.ink,fontSize:12,lineHeight:18,fontFamily:t.semibold},optional:{fontFamily:t.font,fontSize:11,lineHeight:17,color:t.muted},
 input:{borderWidth:1,borderColor:t.inputBorder,backgroundColor:'#fff',borderRadius:12,paddingHorizontal:13,paddingVertical:12,fontFamily:t.font,fontSize:16,color:t.ink,minHeight:50},
 phoneRow:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:t.inputBorder,borderRadius:12,backgroundColor:'#fff',overflow:'hidden'},phoneInput:{flex:1,minWidth:0,borderWidth:0,borderRadius:0,paddingLeft:12},prefixWrap:{paddingHorizontal:12,borderRightWidth:1,borderColor:t.border},prefix:{fontFamily:t.semibold,fontSize:15,color:t.ink},
 helper:{fontFamily:t.font,fontSize:11,lineHeight:17,color:t.muted},privacy:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},privacyLink:{color:t.primary,fontFamily:t.semibold},
 button:{minHeight:50,borderRadius:12,backgroundColor:t.primary,padding:13,alignItems:'center',justifyContent:'center'},secondary:{backgroundColor:t.pale},buttonText:{color:'#fff',fontFamily:t.bold,fontSize:14,lineHeight:20,textAlign:'center'},secondaryText:{color:t.primary},disabled:{opacity:.45},
 done:{minHeight:44,minWidth:56,alignItems:'center',justifyContent:'center'},doneText:{fontFamily:t.semibold,color:t.primary,fontSize:13,lineHeight:20},
 error:{color:t.danger,fontFamily:t.font,fontSize:12,lineHeight:19},hero:{backgroundColor:t.pale,padding:22,borderRadius:20,marginVertical:12},heroText:{color:t.ink,fontSize:25,fontFamily:t.semibold,lineHeight:34},
});
