import {bindInvite,parseInvitation,forgetInvite} from '../../../application/user/cart/pendingInvite';
import {sharedUsbTestMode} from '../../../core/api/apiBase';
import {EntryNotificationPermissionPrompt} from '../components/NotificationPermission';
import {NotificationPreferencesProvider} from '../hooks/NotificationPreferencesProvider';
import {disableMobilePush,retryPendingPushCleanup} from '../../../core/notifications/mobilePush';
import {useQueryClient} from '@tanstack/react-query';
import {useReducedMotion} from '../hooks/useReducedMotion';
import {migrateGuestCheckout,migrateGuestSubscription} from '../../../core/storage/checkoutState';
import {provisionalContact} from '../../../core/storage/provisionalContact';
import {customerEntryScreen,isVerifiedProfile,normalizeProvisionalPhone,unexpiredCachedSession,verificationContact} from '../../../application/user/auth/entryRules';
import {otpOptions, requestCode, verifyCode, type Challenge, type Options} from '../../../application/user/auth/customerOtp';
import {useDeliveryArea} from '../../../core/location/DeliveryAreaProvider';
import {DeliveryAreaScreen} from '../screens/DeliveryAreaScreen';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import { StartupSplash } from '../screens/StartupSplash';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LaunchScreen, PhoneScreen, OtpScreen } from '../screens/OnboardingScreens';
import { CustomerNavigator } from './CustomerNavigator';
import { ApiError, customerApi, type Customer } from '../../../core/api/customerApi';
import { customerOtpDeviceHeaders, customerSession } from '../../../core/storage/customerSession';

type Step = 'restore' | 'launch' | 'phone' | 'otp' | 'location' | 'search' | 'confirm' | 'home';
export function UserAppNavigator() {
  const queryClient=useQueryClient();
  const [showSplash, setShowSplash] = useState(true);
  const reducedMotion=useReducedMotion(),splashStarted=useRef(Date.now());
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const delivery=useDeliveryArea();
  const [step, setStep] = useState<Step>('restore');
  const [destination,setDestination] = useState<any>();
  const [phone, setPhone] = useState('');
  const [entryOnly,setEntryOnly]=useState(false);
  const inviteOwner=useRef<string|undefined>(undefined);
  useEffect(()=>{
    const receive=(url:string|null)=>{
      const code=parseInvitation(url,process.env.EXPO_PUBLIC_WEB_BASE_URL,process.env.EXPO_PUBLIC_APP_ENV==='qa');
      if(code)void bindInvite(inviteOwner.current,code).catch(()=>setError('Invitation could not be saved. Enter the code at checkout.'));
    };
    void Linking.getInitialURL().then(url=>receive(url??null)).catch(()=>{});
    const sub=Linking.addEventListener('url',event=>receive(event.url));
    return ()=>sub.remove();
  },[]);
  const [token, setToken] = useState('');
  const [freshSignIn,setFreshSignIn]=useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Challenge>();
  const [options, setOptions] = useState<Options>();
  const onboardingName = useRef('');
  useEffect(() => {
    if (step !== 'phone') return;
    let active = true;
    setOptions(undefined);
    otpOptions(customerApi).then(value => { if (active) setOptions(value); })
      .catch(() => { if (active) setError('Could not check sign-in options. Tap Continue to retry.'); });
    return () => { active = false; };
  }, [step]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if(!showSplash||step==='restore'||!delivery.ready||reducedMotion===null)return;
    const timer=setTimeout(()=>{Animated.timing(splashOpacity,{toValue:0,duration:reducedMotion?0:800,useNativeDriver:true}).start(({finished})=>{if(finished)setShowSplash(false);});},reducedMotion?0:Math.max(0,2500-(Date.now()-splashStarted.current)));
    return()=>{clearTimeout(timer);splashOpacity.stopAnimation();};
  }, [showSplash,step,delivery.ready,reducedMotion,splashOpacity]);
  useEffect(()=>{void retryPendingPushCleanup().catch(()=>{});},[]);
  const loggingOut=useRef(false);
  const logout = useCallback(() => {
    if(loggingOut.current)return;
    loggingOut.current=true;
    void disableMobilePush(token).catch(()=>{});
    // Unmount private screens immediately; restart only after saved identity/area cleanup.
    inviteOwner.current=undefined;void forgetInvite().catch(()=>{});
    setFreshSignIn(false);setToken('');setPhone('');setEntryOnly(true);setDestination(undefined);setError(null);setStep('restore');
    delivery.reset();setChallenge(undefined);onboardingName.current='';
    splashStarted.current=Date.now();splashOpacity.setValue(1);setShowSplash(true);
    void (async()=>{
      try{
        await queryClient.cancelQueries({queryKey:['customer']});
        queryClient.removeQueries({queryKey:['customer']});
        await customerSession.clear();
      }catch{setError('Could not fully clear saved sign-in. Please restart and sign out again before sharing this device.');}
      finally{loggingOut.current=false;setStep('phone');}
    })();
  }, [queryClient,delivery.reset,splashOpacity,token]);
  const go = (next: Step) => { 

    setError(null); 
    if (next === 'home') {

    }
    setStep(next); 
  };
  const run = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(null);
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { pending.current = false; setBusy(false); }
  };
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    if(!delivery.ready)return;
    let cancelled = false;
    (async () => {
      try {
        const [saved,contact] = await Promise.all([customerSession.read(),provisionalContact.read()]);
        if(contact&&!cancelled)setPhone(contact);

        if (!saved) {
          if (!cancelled) { setEntryOnly(true); setStep(contact ? 'home' : 'phone'); }
          return;
        }
        const headers = unexpiredCachedSession(saved) ? undefined : {'X-RotiHai-Require-Fresh':'1'};
        const user = await customerApi<Customer>('/api/user/profile', undefined, saved, 'GET', headers);
        if (!isVerifiedProfile(user)) throw new ApiError(401, 'Please verify your mobile number.');
        if (cancelled) return;
        inviteOwner.current=user.id;await bindInvite(user.id).catch(()=>{});
        setToken(saved);
        try{const restoredPhone=normalizeProvisionalPhone(user.phone);setPhone(restoredPhone);void provisionalContact.save(restoredPhone).catch(()=>{});}catch{}
        // Home delivery selection is restored only after admin pincode validation.
        const nextStep = 'home';

        setStep(nextStep);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          await customerSession.forget().catch(() => {});
        }
        if (!cancelled) {
          setEntryOnly(true);
          setStep('phone');
          setError('Verify your mobile number to access your account, or continue as a guest.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [delivery.ready]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy||showSplash) return true;
      if(step==='phone'&&entryOnly)return false;
      const previous: Partial<Record<Step, Step>> = { phone: 'home', otp: 'phone', search: 'location', confirm: 'location' };
      if (previous[step]) { go(previous[step]!); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [step,busy,showSplash,entryOnly]);
  const sendCode = async (value:string, sms=false) => {
    const current = await otpOptions(customerApi);
    setOptions(current);
    if (!sms && current.preferred !== 'paused' && current.preferred !== options?.preferred) {
      throw new Error('Check the delivery method and tap the button again to confirm.');
    }
    const next = await requestCode(customerApi,value,current,await customerOtpDeviceHeaders(),challenge,sms);
    setChallenge(next);setPhone(next.phone);setNow(Date.now());go('otp');
  };
  const beginVerification = (target: any, contactPhone?: string) => void run(async () => {
    const savedPhone = await verificationContact([contactPhone, phone], () => provisionalContact.read());
    setEntryOnly(false);
    setDestination(target);
    onboardingName.current = await provisionalContact.readName();
    if (savedPhone) setPhone(savedPhone);
    go('phone');
  });
  const continueAsGuest = (value: string, name?: string) => void run(async () => {
    setPhone(await provisionalContact.save(value, name));
    setDestination(undefined);
    go('home');
  });
  const renderContent = () => {
    const entryScreen=customerEntryScreen(step,delivery.ready,!!delivery.area);
    if(entryScreen==='restore')return null;
    if(entryScreen==='location')return <DeliveryAreaScreen onboarding={step!=='home'} navigation={{goBack:()=>go(step==='home'?'home':'phone')}}/>;

    if (step === 'launch') return <LaunchScreen onContinue={() => go('phone')} />;
    if (step === 'phone') return <PhoneScreen provisional={entryOnly} initialPhone={phone} initialName={onboardingName.current}
      method={options?.preferred} busy={busy} error={error}
      onGuest={entryOnly ? continueAsGuest : undefined}
      onSubmit={(value,name)=>void run(async()=>{
        if(entryOnly) onboardingName.current=name?.trim() || '';
        if(challenge?.phone===value && challenge.resendAt>Date.now()){go('otp');return;}
        await sendCode(value);
      })} onPrivacy={() => {
      const base = process.env.EXPO_PUBLIC_WEB_BASE_URL;
      if (base?.startsWith('https://') && !base.includes('example.com')) {
        void Linking.openURL(base.replace(/\/$/, '') + '/privacy-policy').catch(() => setError('Unable to open privacy policy.'));
      } else setError('Privacy policy is currently unavailable.');
    }} />;
    if (step === 'otp' && challenge) return <OtpScreen key={challenge.challengeId} phone={challenge.phone}
      channel={challenge.channel} unconfirmed={challenge.unconfirmed} busy={busy} error={error} codeLength={challenge.codeLength}
      resendInSeconds={Math.max(0, Math.ceil((challenge.resendAt - now) / 1000))}
      onSms={challenge.smsFallback && options?.smsFallback ? () => void run(()=>sendCode(challenge.phone,true)) : undefined}
      onResend={() => void run(()=>sendCode(challenge.phone))} onChangePhone={() => go('phone')}
      onVerify={code => run(async () => {
        const session = await verifyCode(customerApi,challenge,code,await customerOtpDeviceHeaders(),onboardingName.current);
        const guestCart = sharedUsbTestMode ? null : await AsyncStorage.getItem('customer-cart:guest');
        if (guestCart && Array.isArray(JSON.parse(guestCart)) && JSON.parse(guestCart).length > 0) {
          // Guest basket replaces the device basket after explicit checkout login; never append quantities.
          await AsyncStorage.setItem('customer-cart:' + session.user.id, guestCart);
          await AsyncStorage.removeItem('customer-cart:guest');
        }
        if (!sharedUsbTestMode) await migrateGuestCheckout(session.user.id,destination?.name==='Checkout'?destination.params?.cartKey:undefined);
        if(!sharedUsbTestMode&&destination?.name==='Subscribe'&&destination.params?.planId)await migrateGuestSubscription(session.user.id,destination.params.planId);
        await provisionalContact.save(challenge.phone, session.user.name);
        await customerSession.save(session.accessToken);
        inviteOwner.current=session.user.id;await bindInvite(session.user.id).catch(()=>{});
        setChallenge(undefined);setFreshSignIn(true);setToken(session.accessToken);
        setEntryOnly(false);
        go('home');
      })} />;
    if (['location','search','confirm'].includes(step)) return <DeliveryAreaScreen navigation={{goBack:()=>go('home')}}/>;
    if(!delivery.area)return <DeliveryAreaScreen navigation={{goBack:()=>go('home')}}/>;
    return <CustomerNavigator token={token} notificationPromptEnabled={freshSignIn} onLogout={logout} destination={destination} onLogin={beginVerification} />;
  };

  return (
    <NotificationPreferencesProvider stage="entry"><SafeAreaProvider><View style={{ flex: 1 }}>
      {renderContent()}
      {!showSplash&&!token&&step!=='restore'&&<EntryNotificationPermissionPrompt/>}
      {showSplash && (
        <Animated.View 
          pointerEvents="auto" 
          style={[StyleSheet.absoluteFill, { opacity: splashOpacity, zIndex: 9999 }]}
        >
          <StartupSplash />
        </Animated.View>
      )}
    </View></SafeAreaProvider></NotificationPreferencesProvider>
  );
}
