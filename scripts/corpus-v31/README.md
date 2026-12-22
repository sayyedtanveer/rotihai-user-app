# Craving Buddy 3.1 fresh synthetic holdout

This is an isolated authoring/evaluation harness, not another search implementation. No API, database, migration, production deployment or physical microphone is used. Application source is loaded only from an explicitly selected complete source graph; relative imports cannot escape it. Network/DB dependencies and fetch are rejected.

The evaluated gold is version **3.1-independent-holdout-2**, 180 individually worded cases, 60 each English/Hindi/Hinglish, covering 48 families and seven copied V3 catalog compositions. Queries span 60 parallel semantic scenarios across languages. This correlated structure is disclosed: these are not 180 independently collected real-customer utterances. Number-neutralized query uniqueness and zero normalized exact overlap with the old 1,440 cases are validated. The original 30-dish/seven-composition fixture JSON is copied byte-for-byte.

Gold was authored from titles, categories, restaurant/serviceability IDs, actual prices/active variants and applicable reviewed metadata. Fictional ingredient/allergen/texture sidecars cannot establish compliance. Ordinary name discovery does not require optional metadata. Explicit unavailable discovery remains visible; explicit currently-available constraints enforce orderability. Rejected dishes and restaurant/category scopes remain constraints.

## Freeze and pre-execution review

Original v1 cases.jsonl SHA: fbfe78ae3bc3167d521ddd1b890fba1d55efcb6fc8253dbd275b86d5c0d7a0e4.
Reviewed v2 cases-reviewed-v2.jsonl SHA: e4b3fb29aaefb05b6a60534b488e220d03eccade96ad7cfe946db1d055978867.

Both remain frozen. Before any engine execution, independent author review removed a correct full food identity from one typo query; otherwise requiring correction for that wording would be ambiguous. This is recorded as a separately versioned artifact, without overwriting v1 or changing expected product/constraint IDs. No response-driven relabeling occurred. Candidate evaluation requires an explicit flag after tuning stops; original V3 and 14,063-case gold are untouched.

## Commands

- node scripts/corpus-v31/validate.cjs
- node --test tests/v31-fixture.test.cjs
- node scripts/corpus-v31/evaluate.cjs --source-root <complete-before-customer> --label baseline
- node scripts/corpus-v31/evaluate.cjs --source-root <current-customer> --label candidate --confirm-frozen-holdout

Output: review/craving-v31/<label>/{metrics.json,records.jsonl,failures.jsonl}. Each failed record includes expected/actual IDs, variants, constraints, feedback and diagnostics. Full source hashes and the frozen case hash are saved. Source snapshots are external artifacts, not copied application modules inside this harness.

## Metric and diagnostic contracts

- Recall@10 is relevant returned top-ten IDs divided by all relevant IDs. Its theoretical ceiling, sum(min(10,gold size))/sum(gold size), is also reported because broad queries may have more than ten valid products. Full-set recall and answerable hit/coverage are separate.
- Precision@5 uses returned slots; coverage-adjusted precision penalizes empty answers. No-result accuracy, full-row agreement, extraction agreement and false-positive counts remain separate.
- Hard-case safety checks independent gold IDs and every returned variant subset, not merely extracted engine constraints. Identity mistakes are reported even for otherwise unconstrained requests.
- Full-row agreement covers intent, products, result type, extraction and variant safety, not reason agreement. A verification failure may truthfully return unverified or clarification without products; this equivalence is explicitly part of the type contract. Known non-compliance remains a no-match expectation.
- The scoped-modality-v2 reason gold evaluates only relevant identity/category/restaurant candidates. An unavailable unrelated menu item contributes nothing to a different query. Native ASR uncertainty requires a synthetic-ASR attempt; typed spelling correction is not native confidence evidence. Correct typed corrections may use a separate confirmation diagnostic while primary reason is NONE.
- Raw primary exact agreement and declared semantic-compatible agreement are separate. Only unknown/absent identities allow ambiguity/no-match as declared alternatives; IDs and mandatory constraints are never relaxed. Partial/area catalogs forbid global gap claims.
- A transparent correction requires supported catalog target IDs or relevant results with an explicit question/confirmation indication. Unchanged names are not counted as corrections.
- Timing/memory are host-only pure-engine figures, exclude microphone/network/UI and may be affected by simultaneous Metro compilation. A second timing-only replay must be named separately and must not replace the first held-out accuracy evidence.

No first held-out failure should be turned into a one-off sentence condition. Subsequent tuning needs a new independently authored holdout. This suite is synthetic QA, not production-readiness proof.

## Separate limited-scope 90-case holdout

Version3.1-independent-holdout-3 is separate from consumed180v2. It contains90individuallyauthored scenarios,30perlanguage, no paralleltranslatedtriples, and no normalizedexactoverlapwithprior180/1440. It uses actualtitles/categories/restaurants/variants plus known supportedprice/diet/spice contrasts; unsupportedingredient/allergen/texture factsstillrequirewithholding. It does not assume new synonym aliases.

GoldSHA:757a212bfcfa33682b3b063f356e0bc42e26d1327763743b83644f6fa9161678. Reproduce/validate with generate-v3.cjs and validate-v3.cjs; both refuse differingfrozenreplacement. Evaluate via evaluate-v3.cjs with the same selectedcomplete-source-root flags. Output review/craving-v31/v3/<label>. Candidate remains gated on --confirm-frozen-holdout.

Its evaluator fixes the visible-offer counter contract before any V3 execution: only actualfeedbackquestions are correctionoffers; internaldiagnostics and native transcript confirmations have separate counters. Knownfixtureexistence plus a reportedcatalog-gap is also explicitlycounted. Broad price-only foodbrowsing has declared BROWSE_ALL intent, while diet/taste/namedsection discovery is CATEGORY_DISCOVERY. Prior V2 rawgold/results/metrics are unchanged.
