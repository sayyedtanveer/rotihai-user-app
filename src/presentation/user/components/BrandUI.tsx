import { activeProductOffer } from "../../../application/user/cart/cartRules";
import {HangingInviteGift} from './HangingInviteGift';
import {apiOrigin} from '../../../core/api/apiBase';
import {discountedUnitPrice} from '../../../application/user/cart/cartRules';
import {useFoodImage} from '../../../core/storage/foodImageCache';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg,{Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {brandLogo} from '../theme/brandAsset';
import {theme as t,bannerColor} from '../theme/theme';
import {Photo,currency,QuantityControl} from './UI';
import {isKitchenOrderable,kitchenStatus} from '../../../application/user/catalog/menuRules';
import type {Category,Chef,Product,Banner,Plan,ReferralSettings} from '../../../core/api/models';
export const food={hero:require('../../../../assets/brand/hero.png'),meals:require('../../../../assets/brand/meals.jpg')};
const paths={bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',calendar:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 18h2',home:'M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',explore:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M16 8l-2 6-6 2 2-6z',orders:'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 7h6 M9 11h6 M9 15h4',account:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-2a8 6 0 0 1 16 0v2',cart:'M5 7h14l1 14H4z M9 7V5a3 3 0 0 1 6 0v2',pin:'M12 22s8-8 8-13a8 8 0 0 0-16 0c0 5 8 13 8 13z M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6',arrow:'M5 12h14 M13 6l6 6-6 6',down:'M6 9l6 6 6-6',close:'M5 5l14 14 M19 5L5 19',menu:'M4 6h16 M4 12h16 M4 18h16',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',check:'M5 12l4 4L19 6',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',chevron:'M9 5l7 7-7 7',gift:'M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8C5 8 5 2 8 3c3 0 4 5 4 5s1-5 4-5c3-1 3 5-4 5',heart:'M12 21L3 12a5 5 0 0 1 9-7 5 5 0 0 1 9 7z'};
export type IconName=keyof typeof paths;
export function Icon({name,color=t.ink,size=22}:{name:IconName;color?:string;size?:number}){return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}><Path d={paths[name]} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"/></Svg>;}
export function Brand({compact=false}:{compact?:boolean}){return <View style={b.row} accessible accessibilityLabel="RotiHai"><Image source={brandLogo} style={{width:31,height:31,borderRadius:7}} resizeMode="contain" accessible={false}/>{!compact&&<View style={{gap:-2}}><Text maxFontSizeMultiplier={1.2} style={{fontFamily:t.display,color:t.primary,fontSize:20,letterSpacing:-0.8,lineHeight:24}}>RotiHai</Text><Text style={{fontFamily:t.semibold,color:t.muted,fontSize:10,letterSpacing:1.2,marginTop:-2}}>घर की रोटी</Text></View>}</View>;}
export function AppHeader({area,count,onLocation,onCart,onAccount}:{area:string;count:number;onLocation:()=>void;onCart:()=>void;onAccount:()=>void}){const {width,fontScale}=useWindowDimensions();return <View style={b.header}><Brand compact={width<360||fontScale>1.3}/><Pressable accessibilityRole="button" accessibilityLabel={'Change delivery area: '+area} onPress={onLocation} style={{flex:1,paddingLeft:8,gap:4,minHeight:44,justifyContent:'center'}}><Text style={b.eyebrowMuted}>DELIVER TO</Text><View style={b.row}><Text numberOfLines={2} style={{fontFamily:t.semibold,color:t.ink,fontSize:11,flexShrink:1}}>{area}</Text><Icon name="down" size={12} color={t.primary}/></View></Pressable><Pressable accessibilityRole="button" accessibilityLabel={'Cart, '+count+' items'} onPress={onCart} style={b.touch}><Icon name="cart"/>{count>0&&<View style={b.count}><Text style={{color:'white',fontFamily:t.bold,fontSize:9}}>{count}</Text></View>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={onAccount} style={b.touch}><Icon name="account"/></Pressable></View>;}
export function HeroBanner({onInvite}:{onInvite?:()=>void}){const {width}=useWindowDimensions();return <View style={{position:'relative'}}><View style={[b.hero,{height:width<=380?118:142,borderRadius:22,overflow:'hidden'}]}><Image source={food.hero} style={{position:'absolute',width:'100%',height:'100%'}} resizeMode="cover" accessible={false}/><Svg width="100%" height="100%" style={StyleSheet.absoluteFill} accessible={false}><Defs><LinearGradient id="heroShade" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#25170d" stopOpacity={.1}/><Stop offset="1" stopColor="#25170d" stopOpacity={.8}/></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#heroShade)"/></Svg><View style={[b.shade,{backgroundColor:'transparent'}]}><Text style={b.eyebrow}>FROM OUR KITCHENS, WITH LOVE</Text><Text maxFontSizeMultiplier={1.3} style={[b.heroTitle,width<=380&&{fontSize:26}]}>Apno Ka Swaad</Text><Text style={b.subtitle}>Ghar Ka Khana, Delivered Fresh</Text></View></View>{onInvite&&<View style={{position:'absolute',top:-14,right:8,zIndex:1}}><HangingInviteGift onPress={onInvite}/></View>}</View>;}
export function MealPlanBanner({onPress,banner,plan,referral,compact=false,offline=false,disabled=false}:{onPress:()=>void;banner?:Banner;plan?:Plan;referral?:ReferralSettings;compact?:boolean;offline?:boolean;disabled?:boolean}){
 const [size,setSize]=React.useState({width:0,height:0});const configured=!!banner;
 const title=referral?'Invite friends. Earn '+currency(referral.referrerBonus)+'.':banner?.title||plan?.name||'Your daily meals, sorted.';
 const description=referral?'On qualifying orders of '+currency(referral.minOrderAmount)+' or more.':banner?.subtitle||plan?.description||'Explore RotiHai meal plans.';
 const action=banner?.buttonText||(referral?'Invite now':plan?'View plans':'View offer');
 const textColor=configured||referral?'#ffffff':t.ink;
 const colors=configured?[bannerColor(banner!.gradientFrom),bannerColor(banner!.gradientVia),bannerColor(banner!.gradientTo)]:referral?['#a84d13','#b85e16','#bd721b']:['#fff8ea','#fff0d2','#f5dfb2'];
 return <Pressable accessibilityRole="button" accessibilityLabel={title+'. '+description+'. '+action} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} onLayout={e=>setSize({width:e.nativeEvent.layout.width,height:e.nativeEvent.layout.height})} style={[b.promo,compact&&{minHeight:0,padding:14,borderRadius:18}]}>
 <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill} accessible={false}><Defs><LinearGradient id="meal" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={colors[0]}/><Stop offset="50%" stopColor={colors[1]}/><Stop offset="1" stopColor={colors[2]}/></LinearGradient></Defs><Rect width={size.width} height={size.height} rx={18} fill="url(#meal)"/>{configured&&<Rect width={size.width} height={size.height} rx={18} fill="#000" opacity={.22}/>}</Svg>
 <View style={{flex:1,gap:compact?4:6}}>{!compact&&<Text style={{fontFamily:t.bold,color:textColor,fontSize:9,letterSpacing:1.1}}>{offline?'SAVED INFORMATION':configured?'FROM ROTIHAI':referral?'INVITE FRIENDS & EARN':'MEAL PLANS'}</Text>}<Text style={{fontFamily:t.display,fontSize:compact?16:18,lineHeight:compact?21:25,color:textColor}}>{title}</Text><Text numberOfLines={configured||referral?undefined:2} style={{fontFamily:t.font,fontSize:12,lineHeight:18,color:textColor}}>{description}</Text>{plan&&<Text style={{fontFamily:t.bold,fontSize:15,color:textColor}}>{offline?'Saved price · ':''}{currency(plan.price)} · {plan.frequency}</Text>}{!compact&&<Text style={{fontFamily:t.bold,color:textColor,fontSize:12,marginTop:3}}>{action} →</Text>}</View>
 {compact?<View style={{alignItems:'center',gap:6,maxWidth:88}}>{referral&&<Icon name="gift" size={26} color="#fff0c7"/>}<Text style={{fontFamily:t.bold,fontSize:11,color:textColor,textAlign:'center'}}>{action} →</Text></View>:referral?<View style={{width:48,height:58,borderRadius:16,backgroundColor:'#fff7e7',alignItems:'center',justifyContent:'center',transform:[{rotate:'8deg'}]}}><Icon name="gift" size={32} color={t.primary}/></View>:!configured&&<Image source={food.meals} accessibilityIgnoresInvertColors style={{width:60,height:60,borderRadius:30,borderWidth:2,borderColor:'#ffffff90'}}/>}
 </Pressable>;
}
export function CategoryCarousel({categories,selected,onSelect}:{categories:Category[];selected?:string;onSelect:(id?:string)=>void}){return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:15,paddingVertical:3}}><Pressable accessibilityRole="button" accessibilityState={{selected:!selected}} onPress={()=>onSelect()} style={b.category}><View style={[b.circle,{alignItems:'center',justifyContent:'center',backgroundColor:t.pale,borderColor:!selected?t.primary:t.border}]}><Icon name="explore" color={t.primary} size={27}/></View><Text style={b.categoryText}>All kitchens</Text></Pressable>{categories.map(c=><Pressable accessibilityRole="button" accessibilityState={{selected:selected===c.id}} accessibilityLabel={c.name} key={c.id} onPress={()=>onSelect(c.id===selected?undefined:c.id)} style={b.category}><View style={[b.circle,{borderColor:selected===c.id?t.primary:t.border,overflow:'hidden',backgroundColor:t.surface}]}>{c.image?<Photo uri={c.image} height={66}/>:<View style={{flex:1,alignItems:'center',justifyContent:'center'}}><Text style={{fontFamily:t.display,color:t.primary,fontSize:24}}>{c.name.slice(0,1)}</Text></View>}</View><Text style={[b.categoryText,selected===c.id&&{color:t.primary}]}>{c.name}</Text></Pressable>)}</ScrollView>;}
export function StatusPill({chef}:{chef:Chef}){const open=isKitchenOrderable(chef);return <View style={{alignSelf:'flex-start',flexDirection:'row',gap:5,alignItems:'center',paddingHorizontal:9,paddingVertical:5,borderRadius:7,backgroundColor:open?'#edf7ef':'#f4f1ed'}}><View style={{width:5,height:5,borderRadius:3,backgroundColor:open?t.success:t.muted}}/><Text style={{fontFamily:t.semibold,color:open?t.success:t.muted,fontSize:10}}>{kitchenStatus(chef)}</Text></View>;}
export function OfferPill({label}:{label:string}){
 return <View style={{alignSelf:'flex-start',maxWidth:'100%',borderRadius:8,backgroundColor:t.pale,paddingHorizontal:8,paddingVertical:4}}>
  <Text style={{fontFamily:t.semibold,color:t.primary,fontSize:11,lineHeight:16}}>{label}</Text>
 </View>;
}


/**
 * Format distance for display on kitchen cards.
 * CORRECTION 3: Zero distance IS VALID (distanceKm >= 0 allows zero)
 * CORRECTION 4: Never display fabricated/invalid distances
 */
function formatDistance(distanceKm: number | undefined | null): string {
  // CORRECTION 3: Validate distance is valid, finite, nonnegative number
  // Zero IS valid (distanceKm >= 0 allows zero)
  if (distanceKm == null || !Number.isFinite(distanceKm) || distanceKm < 0) {
    // CORRECTION 4: Never display fabricated/invalid distances
    return 'Distance unavailable';
  }

  // Format < 1 km as meters (e.g., 0 m, 300 m)
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m away`;
  }

  // Format >= 1 km with 1 decimal place
  return `${distanceKm.toFixed(1)} km away`;
}

export function KitchenCard({chef,count,onPress,categoryName,offerLabel,variant='compact'}:{chef:Chef;count:number;onPress:()=>void;categoryName?:string;offerLabel?:string;variant?:'featured'|'compact'}){
 const featured=variant==='featured';
 const [ribbon,setRibbon]=React.useState({width:0,height:0});
 const ribbonEnd=Math.max(0,ribbon.width-1);
 const ribbonBottom=ribbon.height-1;
 const ribbonMiddle=(ribbonBottom+5)/2;
 const rating=Number(chef.rating);
 return <View style={{borderRadius:22,backgroundColor:featured?'#f6dfba':t.surface,boxShadow:featured?'0px 7px 16px rgba(93,55,21,0.12)':'0px 3px 10px rgba(93,55,21,0.05)',paddingBottom:featured?4:0}}>
 <Pressable accessibilityRole="button" accessibilityLabel={'View menu, '+chef.name+' · '+kitchenStatus(chef)+(offerLabel?' · '+offerLabel:'')} onPress={onPress} style={({pressed})=>[b.card,{borderRadius:22,padding:featured?8:12,flexDirection:featured?'column':'row',gap:featured?0:12,overflow:'hidden'},pressed&&{opacity:.9}]}>
 <Photo uri={chef.image} height={featured?145:98} label={chef.name} style={featured?undefined:{width:88,borderRadius:14}}/>
 <View style={{flex:featured?undefined:1,padding:featured?9:0,gap:8}}>
 <View style={b.between}><Text numberOfLines={1} style={[b.kitchenName,{fontSize:featured?18:15}]}>{chef.name}</Text>{Number.isFinite(rating)&&rating>0&&<Text accessibilityLabel={'Rating '+rating} style={{fontFamily:t.semibold,color:t.success,fontSize:12}}>★ {rating.toFixed(1)}</Text>}</View>
 <Text numberOfLines={1} style={b.description}>{[categoryName,formatDistance(chef.distanceFromUser),count>0?count+' dishes':null].filter(Boolean).join(' · ')||'Explore the menu'}</Text>
 {featured&&<Text numberOfLines={1} style={b.description}>{chef.description||kitchenStatus(chef)}</Text>}
 {offerLabel&&<View style={{alignSelf:'flex-start',maxWidth:'100%',paddingLeft:11,paddingRight:24,paddingTop:10,paddingBottom:6}} onLayout={({nativeEvent:{layout:{width,height}}})=>setRibbon(previous=>previous.width===width&&previous.height===height?previous:{width,height})}>
  {ribbon.width>24&&<Svg width={ribbon.width} height={ribbon.height} style={StyleSheet.absoluteFill} accessible={false}>
   <Defs>
    <LinearGradient id="chefOfferGold" x1="0" y1="0" x2="1" y2="1">
     <Stop offset="0" stopColor="#E9AB3C"/>
     <Stop offset="38%" stopColor="#FFF0B4"/>
     <Stop offset="76%" stopColor="#F5CB68"/>
     <Stop offset="1" stopColor="#CF8B27"/>
    </LinearGradient>
   </Defs>
   <Path d="M0 5 L8 0 V5 Z" fill="#9F621A"/>
   <Path d={`M0 5 H${ribbonEnd} L${ribbonEnd-11} ${ribbonMiddle} L${ribbonEnd} ${ribbonBottom} H5 Q0 ${ribbonBottom} 0 ${ribbonBottom-5} Z`} fill="url(#chefOfferGold)"/>
   <Path d={`M${ribbonEnd-16} 5 H${ribbonEnd} L${ribbonEnd-11} ${ribbonMiddle} L${ribbonEnd} ${ribbonBottom} H${ribbonEnd-16} Z`} fill="#A26419" opacity={0.22}/>
   <Path d={`M8 7 H${ribbonEnd-17}`} stroke="#FFF8DB" strokeWidth={1} opacity={0.7}/>
  </Svg>}
  <Text style={{fontFamily:t.bold,color:'#4B2A0B',fontSize:11,lineHeight:16}}>{offerLabel}</Text>
 </View>}
 <View style={[b.between,{flexWrap:'wrap'}]}><StatusPill chef={chef}/><View style={{flexDirection:'row',alignItems:'center',gap:4,minHeight:32}}><Text style={{fontFamily:t.bold,fontSize:12,color:t.primary}}>View menu</Text><Icon name="arrow" size={15} color={t.primary}/></View></View>
 </View></Pressable></View>;
}
export function DishCard({product:p,onPress,onAdd,onMinus,quantity=0,disabled=false,compact=false}:{product:Product;onPress:()=>void;onAdd?:()=>void;onMinus?:()=>void;quantity?:number;disabled?:boolean;compact?:boolean}){
 const imageUri=useFoodImage(p.image);const [failed,setFailed]=React.useState(false);React.useEffect(()=>setFailed(false),[p.image,imageUri]);const hasPhoto=!!p.image?.trim()&&!failed;
 const base=apiOrigin(process.env.EXPO_PUBLIC_API_BASE_URL);
 const variants=p.variants?.filter(v=>v.isActive&&v.isAvailable&&(p.madeToOrder||v.stockQuantity>0))||[];
 const price=p.hasVariants&&variants.length?Math.min(...variants.map(v=>v.price)):p.price;
 const effective=discountedUnitPrice(price,p.offerPercentage||0);
 const addDisabled=disabled||!p.isAvailable;
 const offer=addDisabled?null:activeProductOffer(p.offer);
 const eligiblePrices=(p.hasVariants?variants.map(v=>discountedUnitPrice(v.price,p.offerPercentage||0)):[effective])
  .filter(regular=>offer && offer.promotionalPrice<regular);
 const offerText=offer && eligiblePrices.length
  ? `First ${offer.maxDiscountedQuantity} at ${currency(offer.promotionalPrice)} each${p.hasVariants && eligiblePrices.length < variants.length ? ' · select sizes' : ''}`
  : null;
 const regularAfter=eligiblePrices.length>0 && eligiblePrices.every(value=>value===eligiblePrices[0])
  ? currency(eligiblePrices[0]) : undefined;
 const offerDetails=offerText && <View style={{gap:2}}>
  <OfferPill label={offerText}/>
  <Text style={b.description}>{regularAfter ? `Then ${regularAfter} each` : 'Regular price varies by size'}</Text>
 </View>;
 if(compact)return <View style={b.compactDish}>
  <View style={{flex:1,gap:6}}>
   <Pressable accessibilityRole="button" accessibilityLabel={'View '+p.name} onPress={onPress} style={{minHeight:44,justifyContent:'center',gap:5}}>
    <View style={{flexDirection:'row',alignItems:'flex-start',gap:6}}><View accessible accessibilityLabel={p.isVeg?'Vegetarian':'Non vegetarian'} style={{marginTop:4,width:11,height:11,borderWidth:1,borderColor:p.isVeg?t.success:t.danger,padding:2}}><View style={{flex:1,borderRadius:4,backgroundColor:p.isVeg?t.success:t.danger}}/></View><Text style={b.compactDishName}>{p.name}</Text></View>
    <View style={b.row}><Text style={b.compactPrice}>{p.hasVariants?'From ':''}{currency(effective)}</Text>{!!p.offerPercentage&&<Text style={{fontFamily:t.font,color:t.muted,fontSize:11,textDecorationLine:'line-through'}}>{currency(price)}</Text>}</View>{offerDetails}
   </Pressable>
  </View>
  <View style={{alignItems:'center',gap:5}}>
   {hasPhoto&&<Pressable accessibilityRole="button" accessibilityLabel={'View '+p.name} onPress={onPress}><Image source={{uri:imageUri||p.image!}} onError={()=>setFailed(true)} style={{width:66,height:54,borderRadius:10}}/></Pressable>}
   {quantity>0&&onMinus&&(!p.hasVariants||variants.length===1)?<QuantityControl label={p.name} quantity={quantity} onMinus={onMinus} onPlus={onAdd||onPress} disabled={addDisabled}/>:<Pressable accessibilityRole="button" accessibilityLabel={(p.hasVariants?'Choose size for ':'Add ')+p.name} accessibilityState={{disabled:addDisabled}} disabled={addDisabled} onPress={onAdd||onPress} style={[b.compactAdd,addDisabled&&{opacity:.45}]}><Text style={{fontFamily:t.bold,fontSize:12,color:t.primary}}>ADD +</Text></Pressable>}
  </View>
 </View>;
 return <View style={b.dish}><View style={{flexDirection:'row',gap:16}}><Pressable accessibilityRole="button" accessibilityLabel={'View '+p.name} onPress={onPress} style={{flex:1,gap:8}}><View style={{alignSelf:'flex-start',width:13,height:13,borderWidth:1,borderColor:p.isVeg?t.success:t.danger,padding:3}}><View style={{flex:1,borderRadius:5,backgroundColor:p.isVeg?t.success:t.danger}}/></View><Text style={{fontFamily:t.bold,color:t.ink,fontSize:16,lineHeight:22}}>{p.name}</Text><View style={b.row}><Text style={{fontFamily:t.semibold,color:t.ink,fontSize:13}}>{p.hasVariants?'From ':''}{currency(effective)}</Text>{!!p.offerPercentage&&<Text style={{fontFamily:t.font,color:t.muted,fontSize:12,textDecorationLine:'line-through'}}>{currency(price)}</Text>}</View>{offerDetails}{!!p.description&&<Text style={b.description} numberOfLines={2}>{p.description}</Text>}{!p.isAvailable&&<Text style={{fontFamily:t.medium,color:t.muted,fontSize:11}}>Currently unavailable</Text>}</Pressable>{hasPhoto&&<Pressable accessibilityRole="button" accessibilityLabel={'View '+p.name} onPress={onPress}><Image source={{uri:imageUri||p.image!}} onError={()=>setFailed(true)} style={{width:106,height:101,borderRadius:15}}/></Pressable>}</View><View style={[b.between,{marginTop:12}]}><Text style={{fontFamily:t.font,fontSize:10,color:t.muted}}>{p.hasVariants?'Customisable sizes':p.section||''}</Text>{quantity>0&&onMinus&&(!p.hasVariants||variants.length===1)?<QuantityControl label={p.name} quantity={quantity} onMinus={onMinus} onPlus={onAdd||onPress} disabled={addDisabled}/>:<Pressable accessibilityRole="button" accessibilityLabel={(p.hasVariants?'Choose size for ':'Add ')+p.name} accessibilityState={{disabled:addDisabled}} disabled={addDisabled} onPress={onAdd||onPress} style={[b.add,addDisabled&&{opacity:.45}]}><Text style={{fontFamily:t.bold,fontSize:13,color:t.primary}}>ADD +</Text></Pressable>}</View></View>;
}
export function StickyCartBar({count,total,onPress}:{count:number;total:number;onPress:()=>void}){
 const [size,setSize]=React.useState({width:0,height:0}),id=React.useId().replace(/:/g,'');
 return <Pressable accessibilityRole="button" accessibilityLabel={'View cart, '+count+' items, '+currency(total)} onPress={onPress} onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(current=>current.width===width&&current.height===height?current:{width,height});}} style={b.cart}>
 <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill} accessible={false}><Defs><LinearGradient id={'cart'+id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#a85a17"/><Stop offset="55%" stopColor="#a34c17"/><Stop offset="1" stopColor="#783317"/></LinearGradient></Defs><Rect width="100%" height="100%" rx={15} fill={'url(#cart'+id+')'}/></Svg>
 <View style={{flexDirection:'row',alignItems:'center',gap:8,flex:1}}><Icon name="cart" color="white" size={19}/><Text style={{color:'white',fontFamily:t.semibold,fontSize:12,flexShrink:1}}>{count} {count===1?'item':'items'} · {currency(total)}</Text></View><View style={b.row}><Text style={{color:'white',fontFamily:t.bold,fontSize:12}}>View Cart</Text><Icon name="chevron" size={17} color="white"/></View></Pressable>;
}
export function LoadingSkeleton(){return <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading nearby kitchens" style={{gap:16}}>{[0,1].map(i=><View key={i} style={[b.card,{height:190,backgroundColor:'#f1ece6'}]}><View style={{height:116,backgroundColor:'#e9e1d7'}}/><View style={{height:11,width:'60%',margin:18,borderRadius:6,backgroundColor:'#dfd4c7'}}/></View>)}</View>;}
const b=StyleSheet.create({
 compactDish:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:12,paddingVertical:8,backgroundColor:'white'},compactDishName:{flex:1,fontFamily:t.semibold,color:t.ink,fontSize:14,lineHeight:20},compactPrice:{fontFamily:t.bold,color:t.ink,fontSize:13,lineHeight:19},compactAdd:{minHeight:44,minWidth:76,paddingHorizontal:10,borderRadius:10,borderWidth:1,borderColor:'#e5c5a3',backgroundColor:'#fff5e8',alignItems:'center',justifyContent:'center'},
 row:{flexDirection:'row',alignItems:'center',gap:7},header:{backgroundColor:t.bg,flexDirection:'row',alignItems:'center',gap:3,paddingHorizontal:16,paddingVertical:10,borderBottomWidth:1,borderColor:t.border},
 touch:{minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center'},count:{position:'absolute',right:0,top:0,backgroundColor:t.accent,borderRadius:9,minWidth:18,minHeight:18,paddingHorizontal:3,alignItems:'center',justifyContent:'center'},
 eyebrowMuted:{fontFamily:t.bold,color:t.muted,fontSize:8,letterSpacing:1.2},hero:{height:142},shade:{flex:1,borderRadius:22,backgroundColor:'#00000085',justifyContent:'flex-end',padding:22,gap:8},
 eyebrow:{fontFamily:t.semibold,color:'#ffd77a',fontSize:9,letterSpacing:1.4},heroTitle:{fontFamily:t.display,color:'white',fontSize:29,letterSpacing:-1,lineHeight:36},subtitle:{fontFamily:t.medium,color:'#ffda8a',fontSize:13},
 promo:{borderRadius:18,overflow:'hidden',padding:17,gap:10,flexDirection:'row',alignItems:'center',minHeight:119},category:{width:76,gap:8,alignItems:'center'},circle:{width:70,height:70,borderRadius:35,borderWidth:2},categoryText:{fontFamily:t.semibold,fontSize:11,lineHeight:15,textAlign:'center',color:t.ink},
 card:{backgroundColor:'white',borderRadius:19,borderWidth:1,borderColor:t.border,overflow:'hidden'},cardBody:{padding:16,gap:10},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},kitchenName:{flex:1,fontFamily:t.bold,fontSize:18,lineHeight:24,color:t.ink},description:{fontFamily:t.font,fontSize:12,color:t.muted,lineHeight:18},
 dish:{backgroundColor:'white',padding:17,borderBottomWidth:1,borderColor:t.border},add:{minHeight:48,minWidth:106,borderRadius:10,borderWidth:1,borderColor:'#e5c5a3',backgroundColor:'#fff5e8',alignItems:'center',justifyContent:'center',paddingHorizontal:12},
 cart:{marginHorizontal:14,marginBottom:8,minHeight:52,paddingHorizontal:14,paddingVertical:10,borderRadius:15,backgroundColor:t.primary,overflow:'hidden',boxShadow:'0px 3px 10px rgba(100,50,20,0.14)',flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
});
