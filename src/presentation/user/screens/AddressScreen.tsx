import {mapConfirmationState,mapPointKey} from '../../../core/location/mapConfirmation';
import {useReducedMotion} from '../hooks/useReducedMotion';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {Routes} from '../navigation/types';
import {useDeliveryArea,configuredDeliveryAreas,validatePincode} from '../../../core/location/DeliveryAreaProvider';
import {serviceableChefs,areasForPincode,type ConfiguredArea,validatedDeliveryFee} from '../../../core/location/discoveryRules';
import React,{useRef,useState} from 'react';
import {Text,View,ScrollView} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useCustomer} from '../../../core/providers/CustomerProvider';
import {searchDeliveryAddress,currentDeliveryLocation,reverseDeliveryPin} from '../../../core/location/customerLocation';
import type {Address,Chef} from '../../../core/api/models';
import {latestOrderAddress,readAddress,savedAddressFields,validateAddress,groupCart,lineTotal} from '../../../application/user/cart/cartRules';
import {useCart} from '../../../application/user/cart/CartProvider';
import {useAppNavigation} from '../navigation/types';
import {Page,Heading,Body,Button,Field,Card,ErrorView,ChoiceRow,Chip} from '../components/UI';
import {Icon} from '../components/BrandUI';
import {DeliveryMap} from '../components/DeliveryMap';
import {addressIdentity,reusableAddress,addressFieldErrors,validPoint,deliveryGpsPin} from '../../../core/location/addressRules';
import {theme as t} from '../theme/theme';
export function AddressScreen({route}:NativeStackScreenProps<Routes,'Address'>){
 const reducedMotion=useReducedMotion();
 const delivery=useDeliveryArea(),cart=useCart(),{user,token,request,deliveryAddress:deliverySaved,saveDeliveryAddress}=useCustomer(),nav=useAppNavigation(),insets=useSafeAreaInsets();
 const [recovered,setRecovered]=useState<{owner:string;pin:string;address:ReturnType<typeof latestOrderAddress>}|null>(null),[recoveryError,setRecoveryError]=useState<string|null>(null);
 const pin=delivery.area?.pincode||'',profileSaved=savedAddressFields(user),matchingProfile=profileSaved?.pincode===pin?profileSaved:null,saved=deliverySaved?{...deliverySaved,building:deliverySaved.building||matchingProfile?.building||'',street:deliverySaved.street||matchingProfile?.street||'',landmark:deliverySaved.landmark||matchingProfile?.landmark||''}:matchingProfile,historyAddress=recovered?.owner===user.id&&recovered.pin===pin?recovered.address:null,prefill=saved?.building&&saved?.street?saved:historyAddress||saved,same=prefill?.pincode===pin;
 const dirty=useRef(false),hydratedPin=useRef(pin);
 const [building,setBuilding]=useState(same?prefill?.building||'':''),[street,setStreet]=useState(same?prefill?.street||'':''),[area,setArea]=useState(same?prefill?.area||'':delivery.area?.area||''),[landmark,setLandmark]=useState(same?prefill?.landmark||'':'');
 const [options,setOptions]=useState<ConfiguredArea[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),lock=useRef(false),loadVersion=useRef(0);
 async function load(){const version=++loadVersion.current;setLoading(true);setOptions([]);setError(null);try{const rows=areasForPincode(await configuredDeliveryAreas(),pin);if(version!==loadVersion.current)return;setOptions(rows);setArea(current=>rows.some(r=>r.name===current)?current:rows[0]?.name||'');}catch(e){if(version===loadVersion.current)setError((e as Error).message);}finally{if(version===loadVersion.current)setLoading(false);}}
 React.useEffect(()=>{if(hydratedPin.current!==pin){dirty.current=false;hydratedPin.current=pin;setBuilding('');setStreet('');setLandmark('');}void load();return()=>{++loadVersion.current;};},[pin]);
 React.useEffect(()=>{let active=true;setRecoveryError(null);if(!token||!pin||(saved?.building&&saved?.street))return;void request<Parameters<typeof latestOrderAddress>[0]>('/api/user/orders',undefined,'GET',{'X-RotiHai-Require-Fresh':'1'}).then(records=>{if(active)setRecovered({owner:user.id,pin,address:latestOrderAddress(records,user.id,pin)});}).catch(()=>{if(active)setRecoveryError('Could not load your previous delivery address. You can enter it below.');});return()=>{active=false;};},[token,user.id,pin,saved?.building,saved?.street]);
 React.useEffect(()=>{if(dirty.current||prefill?.pincode!==pin)return;setBuilding(prefill.building);setStreet(prefill.street);setLandmark(prefill.landmark||'');setArea(current=>options.some(o=>o.name===prefill.area)?prefill.area:current);},[pin,prefill?.building,prefill?.street,prefill?.landmark,prefill?.area,options]);
 const identity=addressIdentity({building,street,area,city:delivery.area?.city||'Mumbai',pincode:pin}),identityRef=useRef(identity);identityRef.current=identity;
 const [point,setPoint]=useState<{latitude:number;longitude:number;identity:string;precision:string;selected?:boolean;accuracyMeters?:number}|null>(null),[mapReady,setMapReady]=useState(false),[mapVersion,setMapVersion]=useState(0);
 const reusable=reusableAddress(deliverySaved||readAddress(user),identity,pin);
 const candidate=point?.identity===identity?point:null;
 const group=groupCart(cart.items).find(g=>g.key===route.params?.checkoutCartKey);
 const reviewPoint=candidate||reusable,precision=candidate?.precision||reusable?.locationPrecision||'legacy';
 const reviewKey=reviewPoint&&validPoint(reviewPoint)?mapPointKey(reviewPoint,identity)+'|'+(route.params?.checkoutCartKey||'')+'|'+(group?.chefId||''):'';
 const [adjusting,setAdjusting]=useState(false),[checkVersion,setCheckVersion]=useState(0);
 const [coverage,setCoverage]=useState<{key:string;ok:boolean;reason:string}|null>(null);
 const [preview,setPreview]=useState<{key:string;label:string}|null>(null);
 const previews=useRef(new Map<string,string>());
 const fieldComplete=!!building.trim()&&!!street.trim()&&!!area;
 const checking=!!reviewKey&&coverage?.key!==reviewKey;
 const confirmation=mapConfirmationState({point:reviewPoint,mapReady,checking:loading||checking,busy,serviceable:coverage?.key===reviewKey?coverage.ok:null,serviceError:coverage?.key===reviewKey?coverage.reason:null,fieldsComplete:fieldComplete,pincodeValid:/^\d{6}$/.test(pin),areasAvailable:options.some(o=>o.name===area)});
 React.useEffect(()=>{
  if(!reviewKey||!reviewPoint||loading||!fieldComplete)return;
  let active=true;setCoverage(null);
  const timer=setTimeout(()=>{void request<Chef[]>('/api/chefs/by-location?latitude='+reviewPoint.latitude+'&longitude='+reviewPoint.longitude+'&pincode='+pin,undefined,'GET',{'X-RotiHai-Require-Fresh':'1'}).then(chefs=>{
   if(!active)return;const eligible=serviceableChefs(chefs,{...reviewPoint,pincode:pin,area,source:'address'}),ok=route.params?.checkoutCartKey?!!group&&eligible.some(c=>c.id===group.chefId):eligible.length>0;
   setCoverage({key:reviewKey,ok,reason:ok?'':group?'Your selected kitchen does not deliver to this pin. Adjust the location or choose another kitchen.':'Delivery is not available at this pin. Adjust the location or change your area.'});
  }).catch(()=>{if(active)setCoverage({key:reviewKey,ok:false,reason:'Delivery could not be checked. Check your connection and tap Check delivery again.'});});},350);
  return()=>{active=false;clearTimeout(timer);};
 },[reviewKey,loading,fieldComplete,checkVersion,request]);
 // A nearby map label is optional: never overwrite the customer's address fields.
 React.useEffect(()=>{
  if(!candidate?.selected||!reviewKey)return;let active=true;
  const cached=previews.current.get(reviewKey);if(cached!==undefined){setPreview({key:reviewKey,label:cached});return;}
  const timer=setTimeout(()=>{void reverseDeliveryPin(candidate).then(found=>[found.street,found.area,found.city,found.pincode].filter(Boolean).join(', ')).catch(()=>'').then(label=>{
   if(!active)return;if(previews.current.size>=20)previews.current.delete(previews.current.keys().next().value!);previews.current.set(reviewKey,label);setPreview({key:reviewKey,label});
  });},500);return()=>{active=false;clearTimeout(timer);};
 },[reviewKey,candidate?.selected]);
 function locationEdited(){dirty.current=true;setPoint(null);setMapReady(false);setAdjusting(false);}
 const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null),[touched,setTouched]=useState({building:false,street:false,area:false});
 const fields=addressFieldErrors({building,street,area});
 React.useEffect(()=>{if(candidate){const timer=setTimeout(()=>scroll.current?.scrollToEnd({animated:reducedMotion===false}),180);return()=>clearTimeout(timer);}},[candidate?.identity]);
 async function useGpsPin(){if(lock.current)return;lock.current=true;setBusy(true);setError(null);const requested=identity;try{
  const found=deliveryGpsPin(await currentDeliveryLocation(),pin);
  if(identityRef.current!==requested)return;
  setPoint({...found,identity:requested,precision:'gps',selected:false});setAdjusting(false);setMapReady(false);setMapVersion(n=>n+1);
 }catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 async function save(){if(lock.current)return;setTouched({building:true,street:true,area:true});if(Object.values(fields).some(Boolean)){setError('Complete the required address details below.');return;}lock.current=true;setBusy(true);setError(null);try{
  const validated=await validatePincode(pin),rows=areasForPincode(await configuredDeliveryAreas(),pin);
  if(!rows.some(r=>r.name===area))throw new Error('Choose an available delivery area.');
  if(!building.trim()||!street.trim())throw new Error('Enter your flat / house / building and street.');
  const requestedIdentity=identity;
  if(!candidate&&!reusable){
    const found=await searchDeliveryAddress([building,street,area,pin].join(', '),{building:building.trim(),street:street.trim(),area,pincode:pin,city:validated.city||'Mumbai'});
    if(identityRef.current===requestedIdentity){setPoint({...found,identity:requestedIdentity,precision:found.precision||'area'});setAdjusting(false);setMapReady(false);}return;
  }
  if(!confirmation.enabled)throw new Error(confirmation.reason);
  const selected=candidate||reusable!;
  const address:Address={latitude:selected.latitude,longitude:selected.longitude,building:building.trim(),street:street.trim(),area,city:validated.city||'Mumbai',pincode:pin,landmark:landmark.trim(),source:'address',locationConfirmed:true,locationSource:'customer_pin',locationPrecision:'customer_selected'};
  const invalid=validateAddress(address);if(invalid)throw new Error(invalid);
  const chefs=await request<Chef[]>('/api/chefs/by-location?latitude='+address.latitude+'&longitude='+address.longitude+'&pincode='+pin,undefined,'GET',{'X-RotiHai-Require-Fresh':'1'});
  const eligible=serviceableChefs(chefs,{...address,source:'address'});
  if(route.params?.checkoutCartKey&&!group)throw new Error('This basket changed. Return to your cart.');
  if(group?!eligible.some(c=>c.id===group.chefId):!eligible.length)throw new Error(group?'Your selected kitchen does not deliver to this address. Change your kitchen on Home.':'Delivery is not available to this address. Please check your street and area.');
  if(group)validatedDeliveryFee(await request('/api/calculate-delivery',{chefId:group.chefId,latitude:address.latitude,longitude:address.longitude,pincode:address.pincode,subtotal:group.items.reduce((n,i)=>n+lineTotal(i),0)}));
  if(identityRef.current!==requestedIdentity)throw new Error('Address changed. Please review your pin again.');
  await saveDeliveryAddress(address);
  if(route.params?.checkoutCartKey)nav.replace('Checkout',{cartKey:route.params.checkoutCartKey});else nav.goBack();
 }catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 return <View style={{flex:1,backgroundColor:t.bg}}><Page compact dense scrollRef={scroll}><Text style={{fontFamily:t.bold,fontSize:10,letterSpacing:1.4,color:t.primary}}>A LITTLE CLOSER TO HOME</Text><Heading>Where should we deliver?</Heading><Body muted>Add your address. If the shown pin is correct, just confirm it.</Body>
 <View style={{flexDirection:'row',gap:8}}>{['1 · Address details','2 · Confirm delivery pin'].map((label,index)=><View key={label} style={{flex:1,padding:10,borderRadius:12,backgroundColor:(candidate||reusable?index===1:index===0)?t.pale:t.surface,borderWidth:1,borderColor:t.border}}><Text style={{fontFamily:t.semibold,fontSize:11,color:t.primary}}>{label}</Text></View>)}</View>
 <Card><View style={{flexDirection:'row',alignItems:'center',gap:10}}><Icon name="pin" color={t.primary}/><View style={{flex:1}}><Text style={{fontFamily:t.medium,fontSize:11,color:t.muted}}>DELIVERY PINCODE</Text><Heading>{pin||'Choose a pincode first'}</Heading></View></View><Body muted>{area||delivery.area?.area} · Pincode selected on Home</Body><Button title="Change pincode on Home" secondary disabled={busy} onPress={()=>nav.navigate('Tabs',{screen:'Home'})}/></Card>
 <Card><Heading>Your address details</Heading><Text style={{fontFamily:t.font,fontSize:11,color:t.muted}}><Text style={{color:t.danger}}>*</Text> Required for delivery</Text>
 {historyAddress&&prefill===historyAddress&&<Body muted>Filled from your last order in {pin}. Please review before continuing.</Body>}{recoveryError&&<Body muted>{recoveryError}</Body>}
 <Field label="Flat / house / building" maxLength={500} required hint="Include your flat or house number and building name." error={touched.building?fields.building:undefined} placeholder="e.g. Flat 12, Rose Apartments" value={building} editable={!busy} onBlur={()=>setTouched(v=>({...v,building:true}))} onChangeText={value=>{locationEdited();setBuilding(value);}}/>
 <Field label="Street / road" maxLength={500} required hint="Street, road or colony name — separate from your building." error={touched.street?fields.street:undefined} placeholder="e.g. Station Road, LIG Colony" value={street} editable={!busy} onBlur={()=>setTouched(v=>({...v,street:true}))} onChangeText={value=>{locationEdited();setStreet(value);}}/>
 <Text style={{fontFamily:t.semibold,fontSize:12,color:t.ink}}>Area <Text style={{color:t.danger}}>*</Text></Text>{loading?<Body muted>Loading delivery areas…</Body>:<ChoiceRow>{options.map(o=><Chip key={o.id} title={o.name} selected={area===o.name} onPress={()=>{if(!busy){locationEdited();setTouched(v=>({...v,area:true}));setArea(o.name);}}}/>)}</ChoiceRow>}
 {touched.area&&!!fields.area&&<Text accessibilityRole="alert" style={{fontFamily:t.font,color:t.danger,fontSize:11}}>{fields.area}</Text>}
 {!loading&&!options.length&&<Body muted>No configured areas for this pincode. Change your pincode on Home.</Body>}
 <Field label="Landmark / floor instructions (optional)" maxLength={500} hint="Helps your delivery partner. Editing this keeps your saved pin." placeholder="e.g. 4th floor, entrance beside the pharmacy" value={landmark} editable={!busy} onChangeText={value=>{dirty.current=true;setLandmark(value);}}/></Card>
 {reviewPoint&&<Card><View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{width:30,height:30,borderRadius:10,backgroundColor:t.pale,alignItems:'center',justifyContent:'center'}}><Icon name="pin" color={t.primary} size={18}/></View><View style={{flex:1}}><Heading>Yahin delivery chahiye?</Heading><Text style={{fontFamily:t.font,fontSize:11,color:t.muted}}>Is this your delivery entrance?</Text></View></View>
 <DeliveryMap precision={precision} disabled={busy||!adjusting} key={mapVersion+identity} coordinate={reviewPoint} onReady={setMapReady} onChange={p=>{setPoint({...p,identity,precision:'customer_selected',selected:true});setError(null);}} height={220}/>
 <View style={{padding:10,borderRadius:10,backgroundColor:t.pale,gap:4}}><Text style={{fontFamily:t.semibold,fontSize:12,lineHeight:18,color:t.ink}}>{[building,street,area,pin].filter(Boolean).join(', ')}</Text>
 <Text style={{fontFamily:t.font,fontSize:11,lineHeight:17,color:t.muted}}>{candidate?.selected?'Pin adjusted by you':precision==='customer_selected'?'Your saved confirmed pin':precision==='rooftop'?'Suggested building location':'Approximate location — please check the pin'}{candidate?.accuracyMeters!=null?' · GPS accuracy about '+Math.round(candidate.accuracyMeters)+' m':''}</Text>
 {preview?.key===reviewKey&&!!preview.label&&<Text style={{fontFamily:t.font,fontSize:11,lineHeight:17,color:t.muted}}>Nearby map label: {preview.label}</Text>}
 </View>
 <Text accessibilityLiveRegion="polite" style={{fontFamily:t.medium,fontSize:12,lineHeight:18,color:t.primary}}>{adjusting?'Map par entrance tap karein, ya pin drag karein. Tap your entrance or drag the pin.':'Pin sahi hai? Seedha confirm karein. No map tap needed.'}</Text>
 <Button title={adjusting?'Done adjusting':'Adjust location / Pin badlein'} secondary disabled={busy||!mapReady} onPress={()=>setAdjusting(v=>!v)}/>
 <Button title="Use my current location" secondary disabled={busy} onPress={()=>void useGpsPin()}/>
 <Text style={{fontFamily:t.font,fontSize:11,lineHeight:17,color:t.muted}}>Use GPS only when you are at this delivery address. You can confirm the shown pin without moving it.</Text>
 <View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}><Button title="Reload map" secondary disabled={busy} onPress={()=>{setMapReady(false);setMapVersion(n=>n+1);}}/></View>{coverage?.key===reviewKey&&!coverage.ok&&<View style={{flex:1}}><Button title="Check delivery again" secondary disabled={busy} onPress={()=>setCheckVersion(v=>v+1)}/></View>}</View></Card>}
 <ErrorView error={error}/>{error&&<Button title="Reload delivery areas" secondary disabled={busy} onPress={()=>void load()}/>}<Body muted>{reviewPoint?'Your address is saved only after you confirm. Adjusting the pin will not change your building or street details.':'Next: review the suggested location on the map. Pin confirmation is required for a new address.'}</Body></Page>
 <View style={{paddingHorizontal:16,paddingTop:10,paddingBottom:Math.max(insets.bottom,12),gap:6,backgroundColor:t.surface,borderTopWidth:1,borderColor:t.border}}>
 {reviewPoint&&!!confirmation.reason&&<Text accessibilityLiveRegion="polite" style={{fontFamily:t.font,fontSize:11,lineHeight:16,color:t.muted}}>{confirmation.reason}</Text>}
 <Button title={busy?'Checking your address…':reviewPoint?'Yes, Deliver Here · यहीं डिलीवर करें':'Find my delivery pin'} disabled={reviewPoint?!confirmation.enabled:busy||loading||!pin||!area||!options.length} onPress={()=>void save()}/></View></View>;
}
