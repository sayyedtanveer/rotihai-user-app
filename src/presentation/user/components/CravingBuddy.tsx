import {buddyAudioPreferences} from '../../../core/voice/audioPreferences';
import {buddySpeechResponse,defaultBuddyAudio} from '../../../core/voice/buddySpeech';
import {presentSearchFeedback,presentSearchOutcome,searchOutcomeTitle,searchErrorOutcome,type SearchOutcome} from '../../../application/user/catalog/searchPresentation';
import {buildCatalogIndex,catalogSpeechHints} from '../../../application/user/catalog/catalogIndex';
import {createReviewedVocabularyLoader} from '../../../core/api/reviewedVocabularyLoader';
import {validatedApiOrigin} from '../../../core/api/apiBase';
import {createCravingCatalogLoader} from '../../../core/api/cravingCatalog';
import {useSearchAnalytics} from '../hooks/useSearchAnalytics';
import {type AnalyticsAttempt} from '../../../core/analytics/searchEvent';
import {speechUncertain} from '../../../application/user/catalog/searchFeedback';
import {discoveryAvailability,CRAVING_SEARCH_VERSION} from '../../../application/user/catalog/discoveryAvailability';
import {searchFood,type DiscoveryResults,type SearchDiagnostic} from '../../../application/user/catalog/hybridSearch';
import {customerApi} from '../../../core/api/customerApi';
import type {Product,Chef,Category} from '../../../core/api/models';
import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Animated,AppState,Easing,KeyboardAvoidingView,Linking,Modal,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Defs,Path,RadialGradient,Stop} from 'react-native-svg';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {broadeningChoices,broadenCraving,type CravingMatches,type CravingIntent} from '../../../application/user/catalog/cravingRules';
import {CravingVoiceSession,type BuddyState,type SpeechAttempt} from '../../../core/voice/CravingVoiceSession';
import {deviceVoice,prepareDeviceSpeech} from '../../../core/voice/deviceVoice';
import type {VoiceSupport} from '../../../core/voice/speechProfile';
import {serviceableChefs} from '../../../core/location/discoveryRules';
import {useConnectivity} from '../../../core/api/connectivity';
import {isCachedDelivery} from '../../../core/api/offlineCache';
import {useDiscovery} from '../hooks/useDiscovery';
import {useAppNavigation} from '../navigation/types';
import {useReducedMotion} from '../hooks/useReducedMotion';
import {Body,Button,Chip,Empty,ErrorView,Field} from './UI';
import {DishCard,KitchenCard,Icon} from './BrandUI';
import {theme as t} from '../theme/theme';

export function CravingBuddy({discovery:d}:{discovery:ReturnType<typeof useDiscovery>}){
 const analytics=useSearchAnalytics(),analyticsRef=useRef(analytics);analyticsRef.current=analytics;
 const pendingAttempt=useRef<AnalyticsAttempt|null>(null),lastVoiceTranscript=useRef('');
 const finishAttempt=(info:Parameters<typeof analytics.submit>[1])=>{const a=pendingAttempt.current;pendingAttempt.current=null;if(a)analyticsRef.current.submit(a,{...info,durationMs:Date.now()-a.started});};
 const cancelAttempt=()=>{if(pendingAttempt.current)finishAttempt({outcome:'SEARCH_CANCELLED',durationMs:0});};
 const nav=useAppNavigation(),online=useConnectivity(),reducedMotion=useReducedMotion();
 const [open,setOpen]=useState(false),[state,setState]=useState<BuddyState>('IDLE'),[text,setText]=useState(''),[message,setMessage]=useState(''),[language,setLanguage]=useState('hi-IN');
 const [results,setResults]=useState<DiscoveryResults|null>(null),[error,setError]=useState<string|null>(null);
 const [visibleCount,setVisibleCount]=useState(12);
 const [diagnostic,setDiagnostic]=useState<SearchDiagnostic|null>(null);
 const [voiceResponses,setVoiceResponses]=useState(defaultBuddyAudio.readResults),[responseStatus,setResponseStatus]=useState('');
 const [assistantVoice,setAssistantVoice]=useState(defaultBuddyAudio.assistantVoice);
 const audioRef=useRef({...defaultBuddyAudio});audioRef.current={assistantVoice,readResults:voiceResponses};
 const audioLoaded=useRef(false),audioRevision=useRef(0),audioHydration=useRef<Promise<void>|null>(null),audioMounted=useRef(true);
 const hydrateAudio=()=>{if(audioHydration.current)return audioHydration.current;const revision=audioRevision.current;
  audioHydration.current=buddyAudioPreferences.read().then(preferences=>{if(audioMounted.current&&revision===audioRevision.current){audioRef.current=preferences;setAssistantVoice(preferences.assistantVoice);setVoiceResponses(preferences.readResults);}audioLoaded.current=true;});return audioHydration.current;};
 const [feedback,setFeedback]=useState<SearchOutcome|null>(null);
 const intentAbort=useRef<AbortController|null>(null);
 const [typing,setTyping]=useState(false),[support,setSupport]=useState<VoiceSupport|null>(null),[voiceHint,setVoiceHint]=useState('');
 const session=useRef<CravingVoiceSession|null>(null),active=useRef(false),requestId=useRef(0);
 const current=useRef({d,online});current.current={d,online};
 const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
 const vocabularyLoader=useRef<ReturnType<typeof createReviewedVocabularyLoader>|null>(null);
 if(!vocabularyLoader.current)vocabularyLoader.current=createReviewedVocabularyLoader(async signal=>{const base=validatedApiOrigin(process.env.EXPO_PUBLIC_API_BASE_URL,__DEV__);const response=await fetch(base+'/api/craving-analytics/vocabulary',{signal,headers:{Accept:'application/json'}});if(!response.ok)throw Error('Optional vocabulary unavailable');return response.json();});
 const catalogLoader=useRef<ReturnType<typeof createCravingCatalogLoader>|null>(null);
 if(!catalogLoader.current)catalogLoader.current=createCravingCatalogLoader(async()=>{
  const area=current.current.d.area;if(!area)throw Error('Choose your delivery location to find real nearby food.');
  const paths=[`/api/chefs/by-location?latitude=${area.latitude}&longitude=${area.longitude}&pincode=${area.pincode}`,'/api/products?includeUnavailable=true','/api/categories'];
  const fresh=<T,>(path:string)=>customerApi<T>(path,undefined,undefined,'GET',{'X-RotiHai-Require-Fresh':'1'},{timeoutMs:7000});
  const [chefs,products,categories]=await Promise.all([fresh<Chef[]>(paths[0]),fresh<Product[]>(paths[1]),fresh<Category[]>(paths[2])]);
  if(!current.current.online||paths.some(path=>isCachedDelivery(path)))throw Error('Current menus are unavailable. Reconnect and try again.');
  return {chefs,products,categories};
 });
 const catalogScope=()=>{const catalog=current.current.d;return {areaKey:catalog.area?`${catalog.area.latitude}:${catalog.area.longitude}:${catalog.area.pincode}`:'',revision:`${catalog.chefs.dataUpdatedAt}:${catalog.products.dataUpdatedAt}:${catalog.categories.dataUpdatedAt}`};};
 const search=useRef<(value:string,approvedIntent?:CravingIntent,source?:'TEXT'|'VOICE',speechAttempt?:SpeechAttempt)=>void>(()=>{});
 useEffect(()=>{audioMounted.current=true;prepareDeviceSpeech();void hydrateAudio();return()=>{audioMounted.current=false;};},[]);
 const close=React.useCallback(()=>{
  cancelAttempt();catalogLoader.current?.invalidate();intentAbort.current?.abort();active.current=false;++requestId.current;void session.current?.cancel();session.current=null;setOpen(false);
 },[]);
 useFocusEffect(React.useCallback(()=>()=>close(),[close]));
 const areaKey=d.area?`${d.area.latitude}:${d.area.longitude}:${d.area.pincode}`:'';
 useEffect(()=>{close();},[areaKey,close]);
 // Android permission activities may report background. Delegate the audio
 // transition to the session; leaving the app pauses voice, not the sheet.
 useEffect(()=>{const listener=AppState.addEventListener('change',next=>{if(next!=='active')catalogLoader.current?.invalidate();if(active.current)session.current?.appStateChanged(next);});return()=>{listener.remove();intentAbort.current?.abort();active.current=false;++requestId.current;void session.current?.cancel();};},[]);

 search.current=(value,approvedIntent,source='TEXT',speechAttempt)=>{
  const query=value.trim();if(!query||!active.current)return;
  cancelAttempt();pendingAttempt.current=analyticsRef.current.beginAttempt(value,source);
  intentAbort.current?.abort();intentAbort.current=new AbortController();setDiagnostic(null);setVisibleCount(12);setFeedback(null);setResponseStatus('');
  const signal=intentAbort.current.signal;
  const id=++requestId.current;
  void session.current?.cancel();scroll.current?.scrollTo({y:0,animated:false});setText(query);setMessage('');setError(null);setResults(null);setState('MATCHING');
  void (async()=>{
   const {d:catalog,online:connected}=current.current;
   if(!catalog.area)throw Error('Choose your delivery location to find real nearby food.');
   if(!connected)throw Error('Connect to the internet to check current menus and availability.');
   const data=await catalogLoader.current!.load(catalogScope());
   if(!active.current||id!==requestId.current||signal.aborted)return;
   if(!current.current.online)throw Error('Current menus are unavailable. Reconnect and try again.');
   const kitchens=serviceableChefs(data.chefs,catalog.area);
   const engineStarted=Date.now();
   const matched=await searchFood(query,data.products,kitchens,data.categories,{approvedIntent,speechAttempt,signal,vocabulary:vocabularyLoader.current!.current(),catalogContext:{completeness:'unknown',scope:'area',revision:catalogScope().revision,fresh:true},development:__DEV__,recognizerLocale:language,diagnostic:setDiagnostic});
   if(!active.current||id!==requestId.current)return;
   const statusFeedback=presentSearchOutcome(matched,matched.feedback?presentSearchFeedback(matched.feedback):undefined);
   setResults(matched);setFeedback(statusFeedback||null);setState('RESULTS');
   finishAttempt({result:matched,durationMs:0,engineDurationMs:Date.now()-engineStarted,restaurantIds:kitchens.map(c=>c.id)});
   const response=buddySpeechResponse({...matched,feedback:statusFeedback},audioRef.current);
   if(response)void session.current?.respond(response.text,id,true,status=>{if(active.current&&id===requestId.current)setResponseStatus(status);});
  })().catch(e=>{if(active.current&&id===requestId.current){setError(e instanceof Error?e.message:'Unable to search menus. Please retry.');setFeedback({...searchErrorOutcome});setState('IDLE');finishAttempt({outcome:'SEARCH_ERROR',durationMs:0});const response=buddySpeechResponse({feedback:searchErrorOutcome,totalProducts:0,totalRestaurants:0},audioRef.current);if(response)void session.current?.respond(response.text,id,true,status=>{if(active.current&&id===requestId.current)setResponseStatus(status);});}});
 };
 const launch=async()=>{
  analyticsRef.current.refresh();
  if(current.current.online)void vocabularyLoader.current?.refresh();
  if(active.current)return;
  lastVoiceTranscript.current='';active.current=true;const launchGeneration=++requestId.current;
  if(current.current.online&&current.current.d.area)void catalogLoader.current!.load(catalogScope()).catch(()=>{});setOpen(true);setText('');setError(null);setMessage('');setResults(null);setTyping(false);setVoiceHint('');setSupport(null);setFeedback(null);setResponseStatus('');
  try{
   if(!audioLoaded.current){setState('IDLE');setMessage('Getting your voice settings ready…');await hydrateAudio();if(!active.current||launchGeneration!==requestId.current)return;}
   const device=deviceVoice(hint=>{if(active.current)setVoiceHint(hint);});setSupport(device.support);
   if(device.support.kind!=='ready')setTyping(true);
   session.current=new CravingVoiceSession(device.port,(next,note,transcript)=>{
    if(!active.current)return;setState(next);setMessage(note||'');if(transcript!==undefined){lastVoiceTranscript.current=transcript;setText(transcript);}
   },(value,attempt)=>search.current(value,undefined,'VOICE',attempt),undefined,()=>{
    if(!active.current)return;const a=analyticsRef.current.beginAttempt(lastVoiceTranscript.current,'VOICE');analyticsRef.current.submit(a,{outcome:'CLARIFICATION_REQUIRED',durationMs:0,speechUncertain:true});const id=++requestId.current;const statusFeedback=presentSearchFeedback(speechUncertain);setFeedback(statusFeedback);setMessage(statusFeedback.text);
    void session.current?.respond(statusFeedback.text,id,audioRef.current.assistantVoice,status=>{if(active.current&&id===requestId.current)setResponseStatus(status);});
   },()=>{
    const catalog=current.current.d;
    if(!catalog.area||!current.current.online)return [];
    return catalogSpeechHints(buildCatalogIndex(catalog.products.data||[],serviceableChefs(catalog.chefs.data||[],catalog.area),catalog.categories.data||[],vocabularyLoader.current?.current()));
   });
   void session.current.open(language,audioRef.current.assistantVoice);
  }catch{setState('RECOGNITION_FAILED');setMessage('Voice search could not start. Retry microphone.');}
 };
 const toggleAssistantVoice=()=>{
  const enabled=!audioRef.current.assistantVoice;audioRef.current={...audioRef.current,assistantVoice:enabled};setAssistantVoice(enabled);++audioRevision.current;void buddyAudioPreferences.save(audioRef.current).catch(()=>{});
  if(!enabled){
   // Muting a welcome skips to voice input; muting output never cancels live ASR.
   if(state==='SPEAKING')void session.current?.retry(language);
   else if(!['LISTENING','FINALIZING','STARTING','PERMISSION'].includes(state))void session.current?.cancel();
   setResponseStatus('');
  }
 };
 const toggleReadAloud=()=>{const enabled=!audioRef.current.readResults;audioRef.current={...audioRef.current,readResults:enabled};setVoiceResponses(enabled);++audioRevision.current;void buddyAudioPreferences.save(audioRef.current).catch(()=>{});if(!enabled&&results&&(!feedback||feedback.kind==='found')){void session.current?.cancel();setResponseStatus('');}};
 const browseFood=()=>{close();nav.navigate('Catalog',{title:'All food'});};
 const playResponse=()=>{if(!results)return;const response=buddySpeechResponse({...results,feedback:feedback||undefined},audioRef.current,true);if(response){const id=++requestId.current;void session.current?.respond(response.text,id,true,status=>{if(active.current&&id===requestId.current)setResponseStatus(status);});}};
 const retry=()=>{
  cancelAttempt();lastVoiceTranscript.current='';
  intentAbort.current?.abort();++requestId.current;setResults(null);setError(null);setMessage('');setFeedback(null);setResponseStatus('');
  if(session.current)void session.current.retry(language);
  else setMessage('Voice is unavailable in this build. Type your craving below.');
 };
 const edit=()=>{
  cancelAttempt();
  intentAbort.current?.abort();void session.current?.cancel();++requestId.current;setState('IDLE');setResults(null);setError(null);setMessage('');setFeedback(null);setResponseStatus('');
 };
 useEffect(()=>{if(!online)catalogLoader.current?.invalidate();},[online]);
 const rows=(results?.exact||[]).slice(0,visibleCount);
 const recipeRequirements=results?.intent.requirements.filter(r=>!(r.kind==='taste'&&r.value===results.intent.discoveryTaste?.value))||[];
 const restaurantResults=results?.searchIntent==='RESTAURANT_DISCOVERY'||results?.searchIntent==='RESTAURANT_BY_DISH';
 const micReady=support?.kind==='ready',busy=state==='FINALIZING'||state==='PROCESSING'||state==='MATCHING';
 const stopListening=()=>session.current?.finish();
 const starting=state==='STARTING'||state==='PERMISSION';
 const languageFault=/speech pack|speech service.*language|speech language settings/i.test(message);
 const micLabel=starting?'Cancel microphone startup':state==='LISTENING'?'Finish speaking':state==='SPEAKING'?'Skip greeting and start microphone':'Start microphone';
 const title=state==='SPEAKING'?'Aaj kya khaane ka mann hai?':state==='PERMISSION'?'Microphone access':starting?'Mic taiyaar ho raha hai…':state==='LISTENING'?'Sun rahe hain…':state==='FINALIZING'?'Aapki baat poori kar rahe hain…':state==='PROCESSING'?'Speech process ho rahi hai…':state==='MATCHING'?'Available food dhoondh rahe hain…':state==='PERMISSION_DENIED'?'Microphone permission needed':state==='RECOGNITION_FAILED'?'Dobara bolkar search karein':'Bolkar apni craving batao';
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel="Open Craving Buddy. Tell us what you feel like eating." onPress={launch} style={({pressed})=>[s.entry,pressed&&{opacity:.8}]}>
   <VoiceOrb size={48} state="IDLE" active={false} spin/>
   <View style={{flex:1,gap:4}}><Text style={s.name}>Craving Buddy <Text style={{color:t.primary}}>✦</Text></Text><Text style={s.caption}>Mann ki craving, bolo na.</Text></View><View style={s.entryMic}><MicGlyph size={19}/></View>
  </Pressable>
  <Modal visible={open} transparent animationType={reducedMotion===false?'slide':'none'} onRequestClose={close}>
   <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS==='ios'?'padding':undefined}>
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close Craving Buddy" onPress={close}/>
    <SafeAreaView edges={['bottom']} style={s.sheet} accessibilityViewIsModal>
     <View style={s.handle}/>
     <View style={s.header}><View style={{flex:1,gap:3}}>{!results&&<Text style={s.eyebrow}>VOICE FOOD SEARCH</Text>}<Text style={s.name}>Craving Buddy</Text></View><Pressable style={s.close} accessibilityRole="button" accessibilityLabel="Close Craving Buddy" onPress={close}><Icon name="close" size={20}/></Pressable></View>
     <View style={{paddingHorizontal:20,paddingBottom:8}}>{analytics.enabled?<Chip title={analytics.consented?'Share search analytics: On':'Share search analytics: Off'} selected={analytics.consented} onPress={analytics.toggle}/>:<Text style={s.smallPrint}>{analytics.status==='loading'?'Checking search-sharing settings…':'Search sharing is currently unavailable.'}</Text>}{__DEV__&&process.env.EXPO_PUBLIC_CRAVING_DIAGNOSTICS==='1'&&analytics.consented&&<Text style={s.smallPrint}>Analytics delivery: {analytics.delivery}</Text>}</View>
     <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content,!!results&&s.resultsContent]}>
      {!!error&&<View style={{gap:8}}>{feedback&&<Body>{feedback.text}</Body>}<ErrorView error={error}/><Button title="Retry search" secondary onPress={()=>search.current(text)}/><Button title="Browse All Food" secondary onPress={browseFood}/></View>}
      {!results&&<>
       <View style={s.hero}>
        <VoiceOrb size={typing?60:98} state={state} active={open}/>
        <View accessibilityLiveRegion="polite" style={{gap:9,alignItems:'center'}}>
         <Text style={s.stateLabel}>{state==='PERMISSION'?'MICROPHONE PERMISSION':state==='LISTENING'?'LISTENING':starting?'CONNECTING MICROPHONE':state==='FINALIZING'?'FINISHING SPEECH':state==='PROCESSING'?'PROCESSING SPEECH':state==='MATCHING'?'MATCHING FOOD':state==='SPEAKING'?'WELCOME':state==='PERMISSION_DENIED'?'PERMISSION DENIED':state==='RECOGNITION_FAILED'?'RECOGNITION FAILED':'VOICE SEARCH'}</Text>
         <Text style={s.heroTitle}>{title}</Text>
         <Text style={[s.caption,{textAlign:'center'}]}>{state==='LISTENING'?'Aaraam se boliye · Hindi, English or Hinglish':state==='SPEAKING'?'Greeting skip karne ke liye mic tap karein.':starting?'Speak when the microphone turns green.':busy?'Searching current menus near your delivery location.':'Dish, category, budget — bolkar search karein.'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={micLabel} accessibilityState={{disabled:!micReady||busy,busy}} disabled={!micReady||busy} onPress={()=>starting?edit():state==='LISTENING'?stopListening():retry()} style={({pressed})=>[s.micButton,state==='LISTENING'&&{backgroundColor:t.success},(!micReady||busy)&&{opacity:.55},pressed&&{transform:[{scale:.96}]}]}>
         {busy||starting?<ActivityIndicator color="white"/>:state==='LISTENING'?<View style={s.stopIcon}/>:<MicGlyph size={27}/>}
        </Pressable>
        <Text style={s.micHint}>{support&&support.kind!=='ready'?'Voice needs the RotiHai app':state==='LISTENING'?'Take your time · tap when you’re done':state==='SPEAKING'?'Tap to skip greeting':starting?'Tap to cancel startup':busy?'One little moment…':'Tap to talk · no holding needed'}</Text>
       </View>
       {!!text&&!typing&&<View style={s.transcript}><Text style={s.eyebrow}>RECOGNIZED SPEECH</Text><Text style={s.transcriptText}>{text}</Text></View>}
       {support&&support.kind!=='ready'&&<View style={s.notice}><Text style={s.noticeTitle}>{support.kind==='expo-go'?'You’re previewing in Expo Go':'Let’s get your microphone ready'}</Text><Text style={s.caption}>{support.message}</Text></View>}
       {!!message&&!feedback&&message!==support?.message&&<Text accessibilityLiveRegion="polite" style={s.feedback}>{message}</Text>}
       {/denied|microphone access/i.test(message)&&!languageFault&&support?.kind==='ready'&&<Button title="Open app settings" secondary onPress={()=>void Linking.openSettings().catch(()=>setError('Open RotiHai’s microphone and speech permissions in your phone settings.'))}/>}
       {languageFault&&<View style={{gap:8}}><Button title="Speech language settings" secondary onPress={()=>{if(Platform.OS==='android')void Linking.sendIntent('android.settings.VOICE_INPUT_SETTINGS').catch(()=>setError('Open phone Settings, search Voice input, then download the speech language.'));else void Linking.openSettings().catch(()=>{});}}/><Button title="Type Food Name" secondary onPress={()=>{edit();setTyping(true);}}/>{language==='hi-IN'&&<Button title="Try English" secondary onPress={()=>{edit();setLanguage('en-IN');setMessage('English selected. Tap the microphone when you are ready.');}}/>}</View>}
       {!typing&&!busy&&<View style={s.examples}><Text style={s.eyebrow}>A LITTLE INSPIRATION</Text><View style={s.exampleRow}>{['Kuch meetha','Veg ghar ka khana','Chicken under ₹150'].map(example=><Pressable accessibilityRole="button" key={example} onPress={()=>search.current(example)} style={s.example}><Text style={s.exampleText}>{example} ↗</Text></Pressable>)}</View></View>}
       <View style={s.languageRow}>{[['hi-IN','हिंदी / Hinglish'],['en-IN','English']].map(([key,label])=><Chip key={key} title={label} selected={language===key} onPress={()=>{edit();setLanguage(key);setMessage('Tap the mic to speak in '+(key==='hi-IN'?'Hindi or Hinglish':'English')+'.');}}/>)}</View>
       {!typing?<Pressable accessibilityRole="button" accessibilityLabel="Type instead" onPress={()=>{edit();setTyping(true);}} style={s.optionalText}><Text style={s.optionalTextLabel}>Type instead</Text></Pressable>:<View style={{gap:12}}><Field label="Your craving" value={text} onFocus={edit} onChangeText={value=>{edit();setText(value);}} maxLength={1000} multiline placeholder="Thoda spicy, kuch meetha, ya ghar ka khana…"/><Button title="Find food" disabled={!text.trim()||busy} onPress={()=>search.current(text)}/></View>}
       {!!voiceHint&&<Text style={s.smallPrint}>{voiceHint}</Text>}
       <Text style={s.smallPrint}>Submitted searches can help improve discovery. Search analytics is optional; audio is never stored.</Text>
       <Text style={s.smallPrint}>Only listens while you’re here. Audio isn’t saved or sent to RotiHai; your phone’s speech service may use the internet.</Text>
      </>}
      <Chip title={assistantVoice?'Assistant voice: On':'Assistant voice: Muted'} selected={assistantVoice} onPress={toggleAssistantVoice}/>
      <Text style={s.smallPrint}>Assistant voice gives greetings and short search updates. Read aloud adds the result summary.</Text>
      <>{!results&&<Chip title={voiceResponses?'Read results aloud: On':'Read results aloud: Off'} selected={voiceResponses} onPress={toggleReadAloud}/>}</>
      {!results&&feedback&&!error&&<View style={{gap:10}}><Body>{feedback.text}</Body><Button title="Retry Voice Search" secondary disabled={!micReady} onPress={()=>{setTyping(false);retry();}}/><Button title="Type Food Name" secondary onPress={()=>{edit();setTyping(true);}}/><Button title="Browse All Food" secondary onPress={browseFood}/></View>}

      {__DEV__&&process.env.EXPO_PUBLIC_CRAVING_DIAGNOSTICS==='1'&&diagnostic&&<Body muted>{JSON.stringify(diagnostic)}</Body>}
      {!d.area&&<Button title="Choose delivery location" secondary onPress={()=>{close();nav.navigate('DeliveryArea');}}/>}
      {__DEV__&&process.env.EXPO_PUBLIC_CRAVING_DIAGNOSTICS==='1'&&<Text style={s.smallPrint}>Search build: {CRAVING_SEARCH_VERSION}</Text>}
      {results&&<>
       <View style={s.resultHeader}><View style={{flex:1,gap:4}}><Text style={s.resultsTitle}>{rows.length?`${results.totalProducts} ${results.totalProducts===1?'dish':'dishes'} · ${results.totalRestaurants} ${results.totalRestaurants===1?'restaurant':'restaurants'}`:feedback?searchOutcomeTitle(feedback):'Let’s find your craving'}</Text><Text style={s.queryText}>“{results.observation?.romanQuery||text}”</Text>{results.observation?.romanQuery&&results.observation.romanQuery!==text&&<Text style={s.resultCaption}>Heard: {text}</Text>}{results.intent.labels.length>0&&<Text style={s.resultCaption}>{results.intent.labels.join(' · ')}</Text>}{!!results.intent.softPreferences?.length&&<Text style={s.resultCaption}>Preferences: {results.intent.softPreferences.map(r=>r.value).join(' · ')} · when supported</Text>}</View></View>
       {!!results.intent.broadened&&<Body muted>{results.intent.broadened}. These are broader menu results, not verified matches for the original craving.</Body>}
       <View style={s.resultActions}><Pressable accessibilityRole="button" accessibilityLabel="Type Food Name" onPress={()=>{edit();setTyping(true);}} style={s.resultAction}><Icon name="search" size={16} color={t.primary}/><Text style={s.resultActionText}>Edit search</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Retry Voice Search" accessibilityState={{disabled:!micReady}} disabled={!micReady} onPress={()=>{setTyping(false);retry();}} style={[s.resultAction,!micReady&&{opacity:.45}]}><View style={s.actionMic}><MicGlyph size={13}/></View><Text style={s.resultActionText}>Speak again</Text></Pressable><Pressable accessibilityRole="switch" accessibilityLabel="Voice responses" accessibilityState={{checked:voiceResponses}} onPress={toggleReadAloud} style={[s.voiceToggle,voiceResponses&&s.voiceToggleOn]}><Text style={s.resultActionText}>{voiceResponses?'Read aloud on':'Read aloud off'}</Text></Pressable></View>
       {results.intent.warnings.map(warning=><Body key={warning} muted>{warning}</Body>)}
       {!rows.length&&<Empty title={feedback?searchOutcomeTitle(feedback):'Ek baar phir try karein?'} subtitle={feedback?.text||results.intent.clarification||'Food ka naam dobara bolenge ya type karenge?'}/>}
       {rows.length>0&&feedback&&<Body>{feedback.text}</Body>}
       {!rows.length&&<><Button title="Browse All Food" secondary onPress={browseFood}/><Text style={s.smallPrint}>Saara menu alag se khulega; yeh aapki search requirements verify nahi karta.</Text></>}
       {rows.length>0&&<Pressable accessibilityRole="button" accessibilityLabel="Read search summary" disabled={!assistantVoice} onPress={playResponse} style={[s.resultAction,!assistantVoice&&{opacity:.45}]}><Text style={s.resultActionText}>Hear summary</Text></Pressable>}
       {feedback?.suggestion&&feedback.retryQuery&&<Pressable accessibilityRole="button" accessibilityLabel={'Try '+feedback.suggestion} style={s.correctionChip} onPress={()=>search.current(feedback.retryQuery!,undefined,'TEXT')}><Text style={s.correctionLabel}>{'Try “'+feedback.suggestion+'”'}</Text></Pressable>}
       {__DEV__&&!!responseStatus&&<Text style={s.smallPrint}>Voice reply: {responseStatus}</Text>}
       {!rows.length&&broadeningChoices(results.intent).length>0&&<View style={{gap:10}}><Body>Search broaden karein? Budget, dietary flag and delivery location will stay the same.</Body>{broadeningChoices(results.intent).map(choice=><Button key={choice.id} title={choice.label} secondary onPress={()=>{const broader=broadenCraving(results.intent,choice.id);if(broader)search.current(text,broader);}}/>)}</View>}
       {rows.length>0&&results.intent.discoveryTaste&&<Body muted>Aapke menu se dessert aur sweet options.</Body>}
       {rows.length>0&&recipeRequirements.length>0&&!results.intent.broadened&&<Body muted>Reviewed recipe details match these preferences. For variant dishes, verification covers only the sizes shown below.</Body>}
       {restaurantResults?results.restaurants.slice(0,visibleCount).map(({chef,matches})=><View key={chef.id}><KitchenCard chef={chef} count={matches.length} onPress={()=>{close();nav.navigate('Catalog',{chefId:chef.id,title:chef.name});}}/><Body muted>{matches.slice(0,3).map(m=>m.product.name).join(', ')}</Body></View>):rows.map(({product,chef,orderable,quantityPrice})=><View key={product.id} style={s.foodResult}>
        <Pressable accessibilityRole="button" accessibilityLabel={'View menu from '+chef.name} onPress={()=>{close();nav.navigate('Catalog',{chefId:chef.id,title:chef.name});}} style={({pressed})=>[s.restaurantHeader,pressed&&{opacity:.75}]}>
         <View style={s.restaurantAvatar}><Text style={s.restaurantInitial}>{chef.name.trim().slice(0,1).toLocaleUpperCase()}</Text></View>
         <Text style={s.restaurantName}>{chef.name}</Text>{chef.distanceFromUser!=null&&Number.isFinite(chef.distanceFromUser)&&<Text style={s.restaurantDistance}>{chef.distanceFromUser.toFixed(1)} km</Text>}
         <Icon name="chevron" size={18} color={t.primary}/>
        </Pressable>
        <View style={s.availabilityRow}>{discoveryAvailability(product,chef,orderable).map(label=><View key={label} style={[s.availabilityBadge,label==='Available'?s.availableBadge:s.unavailableBadge]}><View style={[s.statusDot,{backgroundColor:label==='Available'?t.success:'#94612b'}]}/><Text style={[s.availabilityText,{color:label==='Available'?t.success:'#805021'}]}>{label}</Text></View>)}</View>{recipeRequirements.length>0&&product.hasVariants&&<Body muted>Verified sizes: {product.variants?.map(v=>v.displayName||v.name).join(', ')}. Choose one of these sizes on the dish page.</Body>}{results.intent.quantity&&<Body muted>{results.intent.quantity} items · food total ₹{quantityPrice?.toFixed(2)} before fees</Body>}<DishCard compact product={product} disabled={!orderable} onPress={()=>{close();nav.navigate('Product',{id:product.id,...(recipeRequirements.length&&product.catalogMetadata?{craving:{revision:product.catalogMetadata.revision,variantIds:product.variants?.map(v=>v.id)||[],labels:results.intent.labels}}:{})});}}/></View>)}
       <Body muted>{results.totalProducts} matching dishes across {results.totalRestaurants} kitchens</Body>
       {visibleCount<(restaurantResults?results.totalRestaurants:results.totalProducts)&&<Button title="Show more" secondary onPress={()=>setVisibleCount(n=>n+12)}/>}
       <Text style={s.smallPrint}>{results.intent.priceBasis==='quantity'?'Your budget covers the requested quantity.':'Budgets are per item unless you specify a total.'} Delivery and checkout fees are separate. Check taste, spice, cuisine and dietary preparation with the kitchen. Open a dish to choose a size and add it to your cart.</Text>
      </>}
     </ScrollView>
    </SafeAreaView>
   </KeyboardAvoidingView>
  </Modal>
 </>;
}

function MicGlyph({size=24}:{size?:number}){return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24"><Path d="M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M8 22h8" fill="none" stroke="white" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/></Svg>;}
function VoiceOrb({size,state,active,spin=false}:{size:number;state:BuddyState;active:boolean;spin?:boolean}){
 const pulse=useRef(new Animated.Value(0)).current,turn=useRef(new Animated.Value(0)).current,breathe=useRef(new Animated.Value(0)).current,reduced=useReducedMotion(),id=React.useId().replace(/:/g,'');
 const animated=active&&reduced===false&&['SPEAKING','STARTING','LISTENING','PROCESSING','MATCHING'].includes(state);
 useEffect(()=>{pulse.setValue(0);if(!animated)return;const loop=Animated.loop(Animated.sequence([Animated.timing(pulse,{toValue:1,duration:state==='LISTENING'?650:1100,useNativeDriver:true,isInteraction:false}),Animated.timing(pulse,{toValue:0,duration:state==='LISTENING'?650:1100,useNativeDriver:true,isInteraction:false})]));loop.start();return()=>{loop.stop();pulse.stopAnimation();};},[animated,state,pulse]);
 // Siri-like idle orb: the coloured swirls revolve continuously while the glow breathes.
 const spinning=spin&&reduced===false,glow=spinning?breathe:pulse;
 useEffect(()=>{turn.setValue(0);breathe.setValue(0);if(!spinning)return;const revolve=Animated.loop(Animated.timing(turn,{toValue:1,duration:9000,easing:Easing.linear,useNativeDriver:true,isInteraction:false})),breathing=Animated.loop(Animated.sequence([Animated.timing(breathe,{toValue:1,duration:2200,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false}),Animated.timing(breathe,{toValue:0,duration:2200,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false})]));revolve.start();breathing.start();return()=>{revolve.stop();breathing.stop();turn.stopAnimation();breathe.stopAnimation();};},[spinning,turn,breathe]);
 return <View accessible={false} style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
  <Animated.View style={{position:'absolute',width:size*.94,height:size*.94,borderRadius:size,backgroundColor:state==='LISTENING'?'#9bdad4':'#f5cbe5',opacity:glow.interpolate({inputRange:[0,1],outputRange:spinning?[.22,.46]:[.16,.4]}),transform:[{scale:glow.interpolate({inputRange:[0,1],outputRange:spinning?[1,1.14]:[1,1.13]})}]}}/>
  <Animated.View style={{width:size*.88,height:size*.88,transform:spinning?[{scale:breathe.interpolate({inputRange:[0,1],outputRange:[1,1.06]})},{rotate:turn.interpolate({inputRange:[0,1],outputRange:['0deg','360deg']})}]:[{scale:pulse.interpolate({inputRange:[0,1],outputRange:[.96,1.03]})},{rotate:pulse.interpolate({inputRange:[0,1],outputRange:['-12deg','12deg']})}]}}>
   <Svg width="100%" height="100%" viewBox="0 0 120 120"><Defs><RadialGradient id={'orb'+id} cx="36%" cy="28%" r="80%"><Stop offset="0" stopColor="#ffeeb0"/><Stop offset="0.38" stopColor="#ffad63"/><Stop offset="0.72" stopColor="#ed76a7"/><Stop offset="1" stopColor="#8b75d9"/></RadialGradient><RadialGradient id={'light'+id} cx="50%" cy="45%" r="65%"><Stop offset="0" stopColor="#fff" stopOpacity=".85"/><Stop offset="1" stopColor="#fff" stopOpacity="0"/></RadialGradient></Defs><Circle cx="60" cy="60" r="55" fill={'url(#orb'+id+')'}/><Circle cx="45" cy="38" r="29" fill={'url(#light'+id+')'}/><Path d="M22 70C34 32 43 95 59 57S85 38 99 58 M24 60C40 89 49 29 65 66S85 65 98 47" fill="none" stroke="#fff" strokeWidth="3.4" strokeOpacity=".85" strokeLinecap="round"/><Circle cx="40" cy="25" r="6" fill="white" opacity=".45"/></Svg>
  </Animated.View>
 </View>;
}
const s=StyleSheet.create({
 entry:{flexDirection:'row',alignItems:'center',gap:8,padding:8,borderRadius:20,backgroundColor:'rgba(255,250,244,0.80)',borderWidth:1,borderColor:'#ead6c1'},
 entryMic:{width:39,height:39,borderRadius:20,backgroundColor:t.primary,alignItems:'center',justifyContent:'center'},
 name:{fontFamily:t.bold,fontSize:18,letterSpacing:-.45,color:t.ink},caption:{fontFamily:t.font,fontSize:12,lineHeight:19,color:t.muted},
 backdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'#22182c88'},sheet:{height:'92%',maxHeight:'94%',backgroundColor:'#fffbf7',borderTopLeftRadius:32,borderTopRightRadius:32,overflow:'hidden'},
 handle:{width:38,height:4,borderRadius:3,backgroundColor:'#d6c5bb',alignSelf:'center',marginTop:10},header:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:22,paddingTop:16,paddingBottom:12},
 close:{width:44,height:44,borderRadius:22,backgroundColor:'#f4ede7',alignItems:'center',justifyContent:'center'},content:{paddingHorizontal:20,paddingTop:8,paddingBottom:26,gap:17},resultsContent:{paddingHorizontal:14,paddingTop:0,paddingBottom:20,gap:10},
 eyebrow:{fontFamily:t.semibold,fontSize:9,lineHeight:14,letterSpacing:1.1,color:t.muted},hero:{alignItems:'center',gap:12,paddingTop:4,paddingBottom:4},
 stateLabel:{fontFamily:t.bold,fontSize:9,lineHeight:14,letterSpacing:1.4,color:t.primary,textAlign:'center'},heroTitle:{fontFamily:t.bold,fontSize:22,lineHeight:30,letterSpacing:-.7,color:t.ink,textAlign:'center'},
 micButton:{width:66,height:66,borderRadius:33,backgroundColor:t.primary,alignItems:'center',justifyContent:'center',marginTop:3},stopIcon:{width:19,height:19,borderRadius:5,backgroundColor:'white'},micHint:{fontFamily:t.medium,fontSize:11,lineHeight:17,color:t.muted,textAlign:'center'},
 languageRow:{flexDirection:'row',justifyContent:'center',gap:8,flexWrap:'wrap'},notice:{borderWidth:1,borderColor:'#ead4ba',borderRadius:17,padding:14,gap:7,backgroundColor:'#fff4e5'},noticeTitle:{fontFamily:t.semibold,fontSize:13,color:t.ink},
 correctionChip:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:12,paddingVertical:8,borderWidth:1,borderColor:'#e8d6c3',backgroundColor:'#fff3e3',borderRadius:12},correctionLabel:{fontFamily:t.medium,fontSize:12,lineHeight:18,color:t.primary},
 optionalText:{minHeight:44,alignItems:'center',justifyContent:'center',alignSelf:'center',paddingHorizontal:18},optionalTextLabel:{fontFamily:t.medium,fontSize:12,color:t.primary},
 feedback:{fontFamily:t.medium,fontSize:12,lineHeight:19,color:t.primary,textAlign:'center'},transcript:{padding:16,borderRadius:18,backgroundColor:'#f4eee8',gap:9},transcriptText:{fontFamily:t.medium,fontSize:16,lineHeight:24,color:t.ink},
 examples:{gap:11},exampleRow:{flexDirection:'row',gap:8,flexWrap:'wrap'},example:{paddingHorizontal:13,paddingVertical:12,minHeight:44,borderRadius:16,borderWidth:1,borderColor:t.border,backgroundColor:'white'},exampleText:{fontFamily:t.medium,fontSize:12,color:t.ink},
 smallPrint:{fontFamily:t.font,fontSize:10,lineHeight:17,color:t.muted,textAlign:'center'},resultHeader:{paddingHorizontal:2,paddingTop:2,paddingBottom:0},
 resultsTitle:{fontFamily:t.bold,fontSize:15,lineHeight:21,letterSpacing:-.3,color:t.ink},resultCaption:{fontFamily:t.font,fontSize:11,lineHeight:16,color:t.muted},queryText:{fontFamily:t.medium,fontSize:12,lineHeight:18,color:t.muted},
 resultActions:{flexDirection:'row',flexWrap:'wrap',gap:6},resultAction:{flexGrow:1,flexBasis:100,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,minHeight:44,paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:'#e8d6c3',borderRadius:11,backgroundColor:'#fffaf4'},resultActionText:{fontFamily:t.semibold,fontSize:11,lineHeight:16,color:t.primary,flexShrink:1},actionMic:{width:20,height:20,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:t.primary},voiceToggle:{minHeight:44,paddingHorizontal:9,justifyContent:'center',borderWidth:1,borderColor:t.border,borderRadius:11},voiceToggleOn:{backgroundColor:'#fff0dc',borderColor:'#e8d6c3'},
 foodResult:{borderRadius:15,backgroundColor:'white',borderWidth:1,borderColor:'#e9dfd3',overflow:'hidden'},
 restaurantHeader:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:11,paddingVertical:7,minHeight:44,backgroundColor:'#fff3e3',borderBottomWidth:1,borderColor:'#f0e0cd'},restaurantAvatar:{width:24,height:24,borderRadius:8,backgroundColor:'#643d24',alignItems:'center',justifyContent:'center'},restaurantInitial:{fontFamily:t.bold,fontSize:13,color:'#ffe3b9'},restaurantName:{flex:1,fontFamily:t.bold,fontSize:12,lineHeight:17,color:'#643d24'},restaurantDistance:{fontFamily:t.font,fontSize:10,lineHeight:15,color:t.muted},
 availabilityRow:{paddingHorizontal:12,paddingTop:5,flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5},availabilityBadge:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:6,paddingVertical:2,borderRadius:6},availableBadge:{backgroundColor:'#edf7ef'},unavailableBadge:{backgroundColor:'#fbf0df'},statusDot:{width:4,height:4,borderRadius:2},availabilityText:{fontFamily:t.medium,fontSize:10,lineHeight:14},
});
