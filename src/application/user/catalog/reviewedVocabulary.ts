export type ReviewedVocabulary={version:string;aliases:{term:string;kind:'product'|'category'|'restaurant';targetIds:string[]}[]};
export const builtinVocabulary:ReviewedVocabulary={version:'builtin',aliases:[]};
/** Lexical aliases are never recipe/eligibility evidence. Reject operators,
 * personal-data patterns and ambiguous short labels before indexing. */
export function validateReviewedVocabulary(input:unknown):ReviewedVocabulary|undefined{
 if(!input||typeof input!=='object'||Array.isArray(input))return;const v=input as ReviewedVocabulary;
 if(typeof v.version!=='string'||!/^[a-zA-Z0-9_.-]{1,80}$/.test(v.version)||!Array.isArray(v.aliases)||v.aliases.length>200)return;
 const seen=new Set<string>();const aliases:ReviewedVocabulary['aliases']=[];
 for(const a of v.aliases){if(!a||typeof a.term!=='string'||a.term.length<3||a.term.length>80||!['product','category','restaurant'].includes(a.kind)||!Array.isArray(a.targetIds)||!a.targetIds.length||a.targetIds.length>20||a.targetIds.some(id=>typeof id!=='string'||!/^[\w.-]{1,128}$/.test(id)))return;
  const term=a.term.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
  if(!/^[\p{L}\p{M} ]+$/u.test(term)||/\b(?:no|not|without|with|only|bina|nahi|nahin|under|above|below|over|allergy|allergen|safe|free|low|sugar|salt|oil|healthy|vegan|veg|nonveg|otp|password|address|phone)\b|बिना|नहीं|केवल|सिर्फ|एलर्जी|पासवर्ड|पता/u.test(term)||seen.has(term))return;
  seen.add(term);aliases.push({term,kind:a.kind,targetIds:[...new Set(a.targetIds)]});
 }
 return {version:v.version,aliases};
}
