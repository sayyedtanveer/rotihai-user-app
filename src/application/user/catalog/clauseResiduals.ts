import {unresolvedFoodModifiers} from './foodVocabulary';
import {canonicalDishName} from './dishNameSearch';
import {requestInflection} from './searchNormalization';
export type ResidualContext={anchored:boolean;reference:boolean;constrained:boolean;browse?:boolean};
const requestVerbs=/^(?:named|labelled|titled|use|open|buy|offer|offered|orderable|ordered|ordering|choosing|choose|inspect|explore|make|give|look|देखने|देखनी|चुनने|उपलब्ध|मँगवानी|लेकर|शुरू|ban(?:ane|ti)|भेज|likh(?:a|na)|filed|point|hunt|hunting|listed|listing|listings|lists|include|includes|called|mean|meant|searched|searching|finish|complete|select|shopping|browse|pull|dekh(?:na|ne|te|u)|dekhu|khol(?:na|ne|u)?|dhoondh(?:na|ne)?|dhundh(?:na|ne)?|mangw(?:aate|ate|a|ana|ane)|loonga|बताइए|देखनी|दिख|दिखेगी|खोल|दीजिए|मँगाने|मँगवाने|लेनी|बेचने|रखने|जानना)$/;
const complements=new Set('taste spice level flavour flavor स्वाद तीखापन costing waala waale वाली overview प्लान दिन करना offerings whatever general things choosing before pura samajhna khaane dekhne the क्या चुनने लिए उपलब्ध चीजें चीज़ें beverages cheezein पेय पदार्थ लेते समय kiya inside strictly earlier few ought be aisa nazar aa pad achanak bhool specifically thing name plan fixed group option options category categories listing listings entries range section entry item items menu market bandobast zarurat zaroorat zaroori assurance mandatory restriction content applies pakka contain budget kharcha cap ceiling spend priced keep wallet fit bache lekin usse sasta saare saamne side choice choices select interest kitna talaash hoon samjhao apan payega padega mile ban ekdum set padi that इरादा इच्छा ज़रूरत तरीका तय किया सोची बाहर भोजन साथ वाली वाले एंट्री नाम सी होटलों सूची कैटेगरी विकल्प सेक्शन व्यंजन पकवान डिशेज़ बजट रखा होना'.split(' '));
// Budget/constraint discourse is removable only when an actual constraint was captured.
const constraintWords=new Set('taste spice level flavour flavor स्वाद तीखापन costing zaroori assurance mandatory restriction content applies pakka contain budget kharcha cap ceiling spend priced keep wallet fit bache lekin usse sasta बजट रखा'.split(' '));
for(const word of 'combined kul total कुल per prati प्रति firm requirement requirements condition conditions pakki shart शर्त शर्तों पक्की स्तर'.split(' ')){constraintWords.add(word);complements.add(word);}


export type ResidualRole='request-framing'|'meaningful-modifier'|'unknown';
const explicitMeaning=/\b(?:without|with|no|not|never|bina|nahi|only|must|sirf|allerg\w*|intoler\w*|diabet\w*|medical|doctor|vegan|under|above|budget|price|organic|healthy|fresh|light|low|less|more)\b|बिना|नहीं|मत|सिर्फ|केवल|एलर्जी|तेल|चीनी|नमक|कम|ज्यादा|\d/u;
// Relative pronouns and finite agreement carry reference, not culinary identity.
// They are consumed only after an independently recognized catalog/browse anchor.
const referenceGrammar=new Set('jis jiska jiski jiske uska uski uske usi usko usmein usme inmein jin jinko unki unke dono teeno honi hote waali whose whom which जिस जिसकी जिसका जिसके जिन्हें जिन उसकी उसका उसी उसको उसमें दोनों होनी होते वाली'.split(' '));
for(const word of 'catalog catalogue कैटलॉग आइटम ऑर्डर करने'.split(' '))complements.add(word);
const predicateGrammar=/^(?:(?:khol|khoj|nikaal|nikal|dhundh|dhoondh)(?:o|na|ne|iye|ie)?|dikha|dekh|dena|dijiye|dijie|dijiyega|doge|denge|sakte|sakti|sakta|mangwa|mangva)$/u;
const isFraming=(token:string,context:ResidualContext)=>requestVerbs.test(token)||requestInflection(token)||predicateGrammar.test(token)||referenceGrammar.has(token)||complements.has(token)&&(!constraintWords.has(token)||context.constrained);
/** This classifies explainable grammar only. Unknown content does not become
 * an engine miss merely because an otherwise clear dish name was recognized. */
export function classifyResidualRole(value:string,context:ResidualContext):ResidualRole{
 const tokens=canonicalDishName(value).split(' ').filter(Boolean);
 if(tokens.some(t=>unresolvedFoodModifiers.has(t))||explicitMeaning.test(value))return 'meaningful-modifier';
 if(tokens.length&&(context.anchored||context.browse||context.constrained)&&tokens.every(t=>isFraming(t,context)))return 'request-framing';
 return 'unknown';
}

/** Classify remaining tokens only after entity and explicit-constraint extraction.
 * This recognizes request predicates and their grammatical complements, never
 * arbitrary adjectives adjacent to a catalog name. */
export function clauseResiduals(text:string,context:ResidualContext){
 const tokens=canonicalDishName(text).split(' ').filter(Boolean),removed:{text:string;role:string}[]=[];
 if(!context.anchored&&!context.browse)return {text,removed};
 const remaining=tokens.filter(t=>{const safe=isFraming(t,context);if(safe){removed.push({text:t,role:context.constrained&&constraintWords.has(t)?'constraint-framing':context.reference?'reference-framing':'request-predicate'});return false;}return true;});
 return {text:remaining.join(' '),removed,unresolvedRole:classifyResidualRole(remaining.join(' '),context)};
}
