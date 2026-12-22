import type {DiscoveryResults} from './hybridSearch';
import type {SearchFeedback} from './searchFeedback';

export type SearchOutcome=Omit<SearchFeedback,'kind'>&{kind:SearchFeedback['kind']|'found'|'search-error'};

/** Preserve approved feedback when no completed-search context is available. */
export function presentSearchFeedback(feedback:SearchFeedback):SearchFeedback{
 return {...feedback};
}

export const searchErrorOutcome:SearchOutcome={
 kind:'search-error',
 text:'Abhi search complete nahi ho paayi. Neeche message dekhiye, phir dobara try karein.',
};

const sameWords=(a:string,b:string)=>a.normalize('NFKC').toLocaleLowerCase().replace(/[“”"'!?।.]/gu,'').trim().replace(/\s+/gu,' ')===b.normalize('NFKC').toLocaleLowerCase().replace(/[“”"'!?।.]/gu,'').trim().replace(/\s+/gu,' ');

/**
 * Presentation only: engine results, restrictions and analytics stay unchanged.
 * Select a completed outcome from structured evidence, never from food keywords.
 */
export function presentSearchOutcome(result:DiscoveryResults,feedback=result.feedback):SearchOutcome{
 const facts=result.observation?.diagnostics;
 if(result.exact.length){
  if(!result.exact.some(row=>row.orderable))return {
   kind:'unavailable',
   text:'Food mil gaya! Abhi order available nahi hai. Neeche dishes aur unka status dekh sakte hain.',
  };
  if(feedback?.kind==='suggestion'&&feedback.suggestion)return {
   ...feedback,
   text:'Related food options mile hain. '+suggestionAction(feedback),
  };
  if(feedback?.kind==='speech-uncertain')return {
   ...feedback,
   text:'Matching food options mile hain. Neeche naam check kar lijiye; galat ho toh dobara boliye ya type karein.',
  };
  if(result.intent.broadened)return {
   kind:'found',
   text:'Broader menu options mile hain. Yeh original request ke verified matches nahi hain. Neeche options dekhiye.',
  };
  return {
   kind:'found',
   text:result.totalProducts+' matching '+(result.totalProducts===1?'dish mili hai':'dishes mili hain')+'. Neeche options dekhiye.',
  };
 }
 if(feedback?.kind==='catalog-empty')return {
  ...feedback,
  text:'Is delivery area ka menu abhi nahi mila. Location check karein, dobara try karein ya saara menu dekhein.',
 };
 if(feedback?.kind==='unverified'||result.status==='unverified'||(facts?.stages.missingFactCount||0)>0)return {
  kind:'unverified',
  text:'Aapki requirements ke liye verified menu details nahi mili. Matching food confirm nahi kar paayi. Dobara boliye, type karein ya saara menu dekhein.',
 };
 // A native interim transcript echoed as a suggestion is not a catalog correction.
 // Do not offer a Try action that simply resubmits the identical incomplete request.
 if(feedback?.kind==='suggestion'&&feedback.suggestion&&sameWords(feedback.suggestion,result.intent.text))return {
  kind:facts?.recognition.uncertain?'speech-uncertain':'ambiguous',
  text:'Aapki poori request clear nahi hui. Matching food confirm nahi kar paayi. Dobara boliye, type karein ya saara menu dekhein.',
 };
 if(feedback?.kind==='suggestion'&&feedback.suggestion)return {...feedback,text:suggestionAction(feedback)};
 if(feedback?.kind==='ambiguous')return {
  ...feedback,
  text:'Food ya koi requirement clear nahi hui. Matching options confirm nahi kar paayi. Dobara boliye, type karein ya saara menu dekhein.',
 };
 if(feedback?.kind==='catalog-no-match')return {
  ...feedback,
  text:'Is search mein aapki requirements ka matching food nahi mila. Dobara search karein ya saara menu dekhein.',
 };
 if(feedback)return {...feedback};
 return {
  kind:'catalog-no-match',
  text:'Is search ka matching food confirm nahi kar paayi. Dobara boliye, type karein ya saara menu dekhein.',
 };
}
function suggestionAction(feedback:SearchFeedback){
 return 'Kya aap '+feedback.suggestion+' keh rahe hain? '+(feedback.retryQuery?'Neeche Try par tap karein, ya dobara boliye ya type karein.':'Food ka naam dobara boliye ya type karein.');
}
export function searchOutcomeTitle(outcome:SearchOutcome){
 const titles:Record<SearchOutcome['kind'],string>={
  found:'Food mil gaya',
  unavailable:'Food mila, abhi unavailable hai',
  unverified:'Requirement confirm nahi hui',
  ambiguous:'Request thodi clear karein',
  suggestion:'Kya aap yeh keh rahe hain?',
  'identity-unknown':'Food pehchaan nahi paayi',
  'catalog-no-match':'Matching food nahi mila',
  'catalog-empty':'Is area ka menu nahi mila',
  'speech-uncertain':'Baat saaf nahi hui',
  'search-error':'Search poori nahi hui',
 };
 return titles[outcome.kind];
}
