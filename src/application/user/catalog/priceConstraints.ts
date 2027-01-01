export type PriceConstraint={min?:number;max?:number;minInclusive?:boolean;maxInclusive?:boolean};
export function priceMatches(value:number,price?:PriceConstraint,budget?:number){
 if(!Number.isFinite(value)||value<0)return false;
 const paise=Math.round(value*100),min=price?.min===undefined?undefined:Math.round(price.min*100),max=price?.max===undefined?undefined:Math.round(price.max*100);
 return (min===undefined||paise>min||paise===min&&price?.minInclusive!==false)&&(max===undefined||paise<max||paise===max&&price?.maxInclusive!==false)&&(budget===undefined||paise<=Math.round(budget*100));
}
export function priceLabels(price?:PriceConstraint,budget?:number){
 if(!price)return budget===undefined?[]:['Up to ₹'+budget];
 if(price.min!==undefined&&price.min===price.max&&price.minInclusive!==false&&price.maxInclusive!==false)return ['Exactly ₹'+price.min];
 return [...(price.min===undefined?[]:[(price.minInclusive===false?'Above ₹':'From ₹')+price.min]),...(price.max===undefined?[]:[(price.maxInclusive===false?'Below ₹':'Up to ₹')+price.max])];
}
// Language normalization only. No dish names or customer sentences belong here.
export function normalizeMoneySyntax(source:string){
 let text=source.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c))).replace(/₹/g,' rs ').replace(/\brs\./g,'rs ').replace(/(?<=\d),(?=\d{3}(?:\D|$))/g,'').replace(/(\d+)\.(\d{1,2})(?!\d)/g,'$1p$2');
 text=text.replace(/(?<![\p{L}])(?:dedh|डेढ़)\s+(?:sau|सौ)/gu,'150').replace(/(?<![\p{L}])(?:dhai|ढाई)\s+(?:sau|सौ)/gu,'250');
 const numbers:Record<string,number>={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,ek:1,do:2,teen:3,char:4,paanch:5,panch:5,chhe:6,saat:7,aath:8,nau:9,das:10,bees:20,tees:30,chalis:40,pachas:50,pachaas:50,sath:60,sattar:70,assi:80,nabbe:90,'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'सात':7,'आठ':8,'नौ':9,'दस':10,'बीस':20,'तीस':30,'चालीस':40,'पचास':50,'साठ':60,'सत्तर':70,'अस्सी':80,'नब्बे':90};
 const words=Object.keys(numbers).sort((a,b)=>b.length-a.length).join('|'),hundred='hundred|sau|सौ',thousand='thousand|hazar|hazaar|हजार|हज़ार';
 const numeric=new RegExp('(?<![\\p{L}\\p{N}])(?:(?:'+words+')(?:[ -]+|$)|(?:'+hundred+'|'+thousand+')(?:[ -]+|$)|and\\s+)+','gu');
 text=text.replace(numeric,(phrase,offset)=>{
  const before=text.slice(Math.max(0,offset-45),offset),after=text.slice(offset+phrase.length,offset+phrase.length+45);
  if(!/(?:rs|rupees?|rup\w*|रुप\S*|under|below|above|over|least|most|than|between|budget|price|exactly)\s*$/u.test(before)&&!/^\s*(?:rs|rupees?|rup\w*|रुप\S*|se\s|से\s|tak\b|तक|ki\s+dish|की\s+डिश)/u.test(after))return phrase;
  const parts=phrase.trim().split(/[ -]+/);let total=0,group=0;
  for(const word of parts){if(word==='and')continue;if(new RegExp('^(?:'+hundred+')$').test(word))group=(group||1)*100;else if(new RegExp('^(?:'+thousand+')$').test(word)){total+=(group||1)*1000;group=0;}else group+=numbers[word]||0;}
  return String(total+group)+' ';
 });
 // A dash is a price range only with explicit money/budget context.
 if(/\b(?:rs|rupees?|rup\w*|budget|price)\b|रुप/u.test(text))text=text.replace(/(\d+(?:p\d{1,2})?)\s*[-–—]\s*(?:rs\s*)?(\d+(?:p\d{1,2})?)/g,'$1 to $2');
 text=text.replace(/(^|\s)-\s*(?=\d)/g,'$1negativeprice ').replace(/[$€£]/g,' unsupportedcurrency ');
 return text;
}
export function parsePriceConstraints(canonicalSource:string,identityRanges:{start:number;end:number}[]=[]){
 let remaining=canonicalSource,price:PriceConstraint|undefined,unresolved:string|undefined,conflict=false;
 const evidence:{start:number;end:number;text:string;kind:string;value:string}[]=[];
 // In a total-price clause, "all 4 ka total" counts items, not a ₹4 price.
 // Leave that span intact for quantityConstraints to compare to the dish count.
 const quantityReferences=[...canonicalSource.matchAll(/(?:^|\s)(?:all|saare|sare|sabhi|सारे|सभी)\s+(\d+|[\p{L}\p{M}]+)\s+(?:ka|ke|ki|का|के|की)\s+(?=(?:total|combined|kul|कुल)\s)/gu)]
  .map(m=>({start:m.index!,end:m.index!+m[0].length}));
 const n='(\\d+(?:p\\d{1,2})?)',unit='(?:rs|inr|rupees?|rupe|rupey|rupaye|rupay|rupaiye|rupiya|rupya|रुपये|रुपए|रुपया|रुपीस|रुपीज|रुपी|रूपये|रूपया)',u='(?:'+unit+'\\s*)?',money=u+n+'(?:\\s*'+unit+')?';
 const amount=(value:string)=>Number(value.replace('p','.'));
 const constrain=(next:PriceConstraint)=>{
  price??={};
  if(next.min!==undefined&&(price.min===undefined||next.min>price.min)){price.min=next.min;price.minInclusive=next.minInclusive!==false;}else if(next.min===price.min&&next.minInclusive===false)price.minInclusive=false;
  if(next.max!==undefined&&(price.max===undefined||next.max<price.max)){price.max=next.max;price.maxInclusive=next.maxInclusive!==false;}else if(next.max===price.max&&next.maxInclusive===false)price.maxInclusive=false;
 };
 const consume=(pattern:string,apply:(m:RegExpExecArray)=>{kind:string;value:string})=>{for(const m of remaining.matchAll(new RegExp('(?<![\\p{L}\\p{N}])(?:'+pattern+')(?![\\p{L}\\p{N}])','gu'))){if(identityRanges.some(r=>m.index!>=r.start&&m.index!+m[0].length<=r.end)||quantityReferences.some(r=>m.index!<r.end&&m.index!+m[0].length>r.start))continue;const fact=apply(m);evidence.push({start:m.index!,end:m.index!+m[0].length,text:m[0],...fact});remaining=remaining.slice(0,m.index!)+' '.repeat(m[0].length)+remaining.slice(m.index!+m[0].length);}};
 const max=(v:string,inclusive=true)=>{const value=amount(v);constrain({max:value,maxInclusive:inclusive});return {kind:'budgetMax',value:String(value)};};
 const min=(v:string,inclusive=true)=>{const value=amount(v);constrain({min:value,minInclusive:inclusive});return {kind:'priceMin',value:String(value)};};
 const exact=(v:string)=>{const value=amount(v);constrain({min:value,max:value});return {kind:'priceExact',value:String(value)};};
 consume('(?:negativeprice|unsupportedcurrency)\\s*'+money,m=>{unresolved='Please specify a nonnegative price in rupees.';return {kind:'unresolved',value:m[0]};});
 consume('not\\s+(?:under|below|over|above|less than|more than)\\s*'+money,m=>{unresolved='Please clarify the scope of the negated price requirement.';return {kind:'unresolved',value:m[0]};});
 consume('(?:around|approximately|approx|about|lagbhag|aas paas|as pas|करीब|लगभग|आस पास)\\s*'+money,m=>{unresolved='Please give an exact price or a minimum/maximum range.';return {kind:'unresolved',value:m[0]};});
 consume(money+'\\s*(?:(?:ke|के)\\s+)?(?:aas paas|as pas|around|आस पास)',m=>{unresolved='Please give an exact price or a minimum/maximum range.';return {kind:'unresolved',value:m[0]};});
 consume('(?:between|from)\\s+'+money+'\\s+(?:and|to)\\s+'+money,m=>{const a=amount(m[1]),b=amount(m[2]);if(a>b)conflict=true;constrain({min:a,max:b});return {kind:'priceRange',value:a+':'+b};});
 consume(money+'\\s+(?:se|to|से)\\s+'+money+'(?:\\s+(?:ke|के))?(?:\\s+(?:beech|bich|between|बीच))?',m=>{const a=amount(m[1]),b=amount(m[2]);if(a>b)conflict=true;constrain({min:a,max:b});return {kind:'priceRange',value:a+':'+b};});
 consume(money+'\\s*(?:se|ke|से|के)\\s*(?:kam|neeche|niche|कम|नीचे)\\s*(?:nahi|nahin|na|नहीं)',m=>min(m[1]));
 consume(money+'\\s*(?:se|ke|से|के)\\s*(?:zyada|jyada|jada|zada|zyaada|zda|upar|adhik|ज्यादा|ज़्यादा|ऊपर|अधिक)\\s*(?:nahi|nahin|na|नहीं)',m=>max(m[1]));
 consume('(?:less than|strictly below)\\s*'+money,m=>max(m[1],false));
 consume('(?:no more than|not more than|at most|maximum|max|ceiling|limit|cap|अधिकतम|बजट|up to|upto|under|below|within|andar|andhar|अंदर|अन्दर|बजट में|budget|nothing above|no higher than|not exceeding)(?:\\s+(?:of|is))?\\s*'+money,m=>max(m[1]));
 consume('(?:at least|minimum|min|starting from|not less than|no less than|kam se kam|कम से कम|न्यूनतम)\\s*'+money,m=>min(m[1]));
 consume('(?:more than|greater than|above|over)\\s*'+money,m=>min(m[1],false));
 consume(money+'\\s*(?:se|ke|से|के)\\s*(?:kam|neeche|niche|कम|नीचे)',m=>max(m[1],false));
 consume(money+'\\s*(?:ke andar|ke under|ke bhitar|se kam|tak|के अंदर|के भीतर|से कम|तक|or cheaper|or less|ya usse sasta)',m=>max(m[1]));
 consume(money+'\\s*(?:ya|or|या)\\s+(?:usse|us se|उससे|इससे)\\s+(?:zyada|jyada|zda|upar|more|above|ज्यादा|ज़्यादा|ऊपर)(?:\\s+(?:ki|ka|ke|की|का|के))?',m=>min(m[1]));
 consume(money+'\\s*(?:ya|or|या)\\s+(?:usse|us se|उससे|इससे)\\s+(?:kam|sasta|less|cheaper|कम|सस्ता)(?:\\s+(?:ki|ka|ke|की|का|के))?',m=>max(m[1]));
 consume(money+'\\s*(?:or more|or above|and above|ya zyada|ya jyada|या ज्यादा|या ज़्यादा)',m=>min(m[1]));
 consume(money+'\\s*(?:se|ke|से|के)\\s*(?:zyada|jyada|jada|zada|zyaada|zda|upar|adhik|ज्यादा|ज़्यादा|ऊपर|अधिक)',m=>min(m[1],false));
 // A boundary being allowed is not a demand for that exact price. Interpret
 // it only inside an already captured interval; an incompatible boundary is
 // contradictory rather than silently replacing the original requirement.
 const allowance=(v:string)=>{const value=amount(v);if(!price)unresolved='Which price range should include this amount?';else if(!priceMatches(value,price))conflict=true;return {kind:'priceAllowance',value:String(value)};};
 consume('(?:including|even)\\s+(?:(?:an?|the)\\s+)?(?:item\\s+)?(?:priced\\s+at\\s+)?(?:exactly\\s+)?'+money,m=>allowance(m[1]));
 consume('(?:exactly|ठीक)?\\s*'+money+'\\s*(?:(?:ki|ka|ke|waala|wala|की|का|के)\\s+)?(?:(?:dish|item|डिश|आइटम)\\s+)?(?:bhi\\s+chalega|bhi\\s+chalegi|भी\\s+चलेगी|भी\\s+चलेगा|is\\s+also\\s+allowed)',m=>allowance(m[1]));
 consume('(?:exactly|exact|precisely|priced at|price of|costing|barabar|ठीक|पूरे)\\s*'+money,m=>exact(m[1]));
 consume(money+'\\s*(?:ki|ka|ke|wala|wali|wale|की|का|के|वाली|वाले|वाला)',m=>exact(m[1]));
 consume(n+'\\s*'+unit+'\\s*(?:ki|ka|ke|wala|wali|wale|की|का|के|वाली|वाले|वाला)',m=>exact(m[1]));
 consume(money+'\\s*(?:per|prati|प्रति)\\s+(?:dish|plate|meal|item|डिश|प्लेट)',m=>exact(m[1]));
 consume(n+'\\s*'+unit+'\\s*(?:mein|me|में)',m=>max(m[1]));
 consume(unit+'\\s*'+n,m=>max(m[1]));
 consume(n+'\\s*'+unit,m=>max(m[1]));
 // Same-utterance reference: the alternative operator replaces an exact point with a half interval.
 const numericPrices=evidence.filter(e=>['budgetMax','priceExact','priceMin'].includes(e.kind));
 consume('(?:ya|or|और|या)\\s+(?:usse|us se|उससे|इससे)\\s+(zyada|jyada|zda|upar|more|above|ज्यादा|ज़्यादा|ऊपर|kam|sasta|less|cheaper|कम|सस्ता)',m=>{
  if(numericPrices.length!==1||numericPrices[0].kind!=='priceExact'&&!/^(?:rs|inr|rupees?|rupe|rupey|rupaye|rupay|rupaiye|rupiya|rupya|रुपये|रुपए|रुपया|रुपीस|रुपीज|रुपी|रूपये|रूपया)\s*\d|^\d+(?:p\d{1,2})?\s*(?:rs|inr|rupees?|rupe|rupey|rupaye|rupay|rupaiye|rupiya|rupya|रुपये|रुपए|रुपया|रुपीस|रुपीज|रुपी|रूपये|रूपया)$/.test(numericPrices[0].text)){unresolved='Which price should I compare with?';return {kind:'unresolved',value:m[0]};}
  const value=Number(numericPrices[0].value),lower=/^(?:kam|sasta|less|cheaper|कम|सस्ता)$/.test(m[1]);price=lower?{max:value,maxInclusive:true}:{min:value,minInclusive:true};return {kind:lower?'budgetMax':'priceMin',value:String(value)};
 });
 // An explicit endpoint allowance confirms an already parsed inclusive range.
 // Missing or exclusive bounds remain unresolved or contradictory.
 const endpoints=String.raw`(?:with\s+)?(?:both\s+(?:(?:price\s+)?endpoints?|boundary\s+prices?|limits?)\s+(?:(?:are\s+)?(?:allowed|included|acceptable)|(?:are\s+)?okay)|dono\s+(?:boundary\s+prices?|limits?|endpoints?)\s+(?:allowed\s+(?:hai|hain)|(?:bhi\s+)?chal(?:enge|egi|ega))|दोनों\s+(?:सीमाओं?\s+(?:की\s+)?कीमत(?:ें)?|सीमा\s+की\s+कीमत|कीमतें|सीमाएँ)\s+(?:भी\s+)?(?:स्वीकार(?:\s+है|\s+हैं)?|मान्य(?:\s+है|\s+हैं)?))`;
 consume(endpoints,m=>{
  if(price?.min===undefined||price.max===undefined)unresolved='Which price range should include both endpoints?';
  else if(price.minInclusive===false||price.maxInclusive===false)conflict=true;
  return {kind:'priceAllowance',value:m[0]};
 });
 if(/(?:usse|us se|उससे|इससे)\s+(?:zyada|jyada|zda|upar|more|kam|less|sasta|ज्यादा|ज़्यादा|ऊपर|कम)/u.test(remaining))unresolved='Which price should I compare with?';
 if(evidence.filter(e=>e.kind!=='unresolved').length>1&&/(?:^|\s)(?:or|ya|या)(?:\s|$)/u.test(remaining))unresolved='Please choose one price or a continuous price range.';
 if(price?.min!==undefined&&price.max!==undefined&&(price.min>price.max||price.min===price.max&&(price.minInclusive===false||price.maxInclusive===false)))conflict=true;
 return {remaining,price,evidence,conflict,unresolved,budget:price?.max};
}
