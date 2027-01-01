# Craving Buddy intelligence enhancement

## Decision

Keep the candidate local for review. The replayed strict failures were repaired and the known benchmark improved. The 50% fully correct milestone has not been reached. A fresh 2,000-request independently authored evaluation and device voice acceptance remain open. The existing QA Build 5 APK is the rollback reference. No new APK was built or installed as part of this enhancement.

## Protected baseline

- Worktree: `fix/qa-craving-intelligence`, based on `dba0896d619cfbde42c4a9c76a13e7ad4a872a7a` with the uncommitted Build 5 patch copied from `fix/qa-home-food-search`. The earlier worktree is intact. Evidence includes the baseline status, binary patch and hashes of baseline untracked files. The original Customer repository was not reset.
- Baseline: 2,065 tests passed, TypeScript and QA identity passed. The existing signed arm64 Build 5 is `com.anonymous.rotihaiuser.qa`, version code 5. SHA-256 `1A9489F4F39DE228D8B30A40EB94F1B0448FE184EDD336035874D91EB223035B`. Prior device evidence covers the Home layout and large orb. It does not cover microphone accuracy.
- 1,200-case baseline reproduced the Build 5 report. The 630-case historical independent replay used Build 5 as the new baseline, so its overall metrics differ slightly from the older 3.3.1 report. All nine strict failures still reproduced. The separately authored, previously consumed 900-case replay exposed one more strict failure.

## Architecture and review

Home and Explore → typed request or native speech → area catalog and reviewed vocabulary → local intent extraction → candidate retrieval → authoritative matching against current DTOs → existing result cards and product selection → existing cart and checkout. There is one Buddy engine. A second implementation or an LLM was not introduced.

| Component | Responsibility, contract and consumer | Confirmed behavior, limitations and change |
| --- | --- | --- |
| `DiscoveryScreen.tsx` | Area and catalog to Home and Explore. Opens Explore and renders Buddy at the bottom. | Restored layout, autofocus and dish ordering come from Build 5. Untouched. Risk is UI/navigation regression. Existing layout assertions remain in force. |
| `CravingBuddy.tsx` | Text or speech attempt to catalog search, presentation and product navigation. | Deduplicates requests and cancels stale work. Rotating orb, permissions, locale controls, result states and modal stay as in Build 5. Device speech quality remains unknown. |
| `CravingVoiceSession.ts` | Native voice adapter to cancellable state transitions and transcript hypotheses. | Generation checks prevent old callbacks from submitting. Long pauses, accent coverage and device noise require physical tests. Untouched. |
| `deviceVoice.ts` | Expo speech and platform recognition settings to the session. | English India/Hindi modes, up to three hypotheses, catalog hints and nonpersistent recording. Marathi recognition remains unvalidated. Untouched. |
| `cravingCatalog.ts` | Area/revision and a fetcher to a short-lived catalog snapshot for Buddy. | Coalesces requests and reuses fresh same-scope data for 15 seconds. Area change or invalidation cancels cache reuse. No request count or TTL changes. |
| `reviewedVocabularyLoader.ts` | Optional backend reviewed vocabulary to the catalog index. | Bounded fetch and fresh cache, with local fallback. Aliases require governed evidence. Untouched. |
| `hybridSearch.ts` | Query and catalog to intent, scope, match results and diagnostics. | Explicit variant scope now takes precedence over a false dish-list parse, and is carried through an approved retry without mutating the supplied intent. Existing input and result shapes remain compatible. |
| `languageRoles.ts` | Grounded clauses to availability cues, optional preferences and request framing. | Added bounded Hindi/Hinglish present order and kitchen supply grammar. Added opt-out flags for recovery of optional taste and catalog naming phrases. Unknown modifications and hard restriction wording remain eligible for clarification. |
| `explicitConstraints.ts` | Canonical query and identity offsets to price, diet, preparation and exclusions. | Existing offset masking and metadata gates remain. Price change integrates through its current parser. No changes to exclusions or recipe proof. |
| `priceConstraints.ts` | Money language to interval, evidence or conflict. | A customer may explicitly accept endpoints of an existing inclusive range. Missing bounds or contradictory explicit bounds still require clarification. Existing money matching remains in place. |
| `quantityConstraints.ts` | Catalog-anchored quantity and servings to a typed count and price basis. | Preserves unit versus total. Composite wording, per-person pricing and multi-dish quantity allocation still need dedicated work. Untouched. |
| `catalogIndex.ts` | Menu names, variants, kitchen/section names and reviewed aliases to identity spans. | A bounded exact adjacent label lookup scopes a single named product, including inactive labels as identity evidence only. Current selection still rejects inactive options. Other queries keep existing retrieval and ranking. |
| `candidateRetrieval.ts` | Indexed identities, filters and terms to candidate IDs for matching. | Exact, aliases and bounded recovery are retained. Sparse menus and weak cross-script matches remain real limits. Untouched. |
| `cravingRules.ts` | Intent and live DTOs to constraint-validated, ranked matches. | Matching enforces the selected variant IDs before testing current availability, price and recipe facts. No changes to checkout, GST or stock policy. |
| `searchPresentation.ts` | Search outcomes to customer-visible answer, correction or clarification. | Existing outcome copy and fallback behavior preserved. Some diagnostic labels disagree with evidence and need separate annotation review. |
| `cravingHandoff.ts` | Search recipe revision and variant evidence to product selection recheck. | Existing product flow revalidates relevant evidence. No new cart or checkout contract. Untouched. |
| `CatalogScreens.tsx` | Product, size selection, cart navigation and menu UI. | Product state and authoritative pricing remain in their existing flows. The new APK/device handoff has not been exercised. Untouched. |
| `useSearchAnalytics.ts`, `searchEvent.ts` | Consent/scoping and event metadata to the existing analytics queue and endpoint. | Existing privacy gate remains. Original and normalized query fields stay empty in events. No shadow upload, new logging or API calls. |

Additional dependencies traced include `conversationRoles.ts`, `dishNameSearch.ts`, `searchNormalization.ts`, `catalogPhonetics.ts`, `catalogMetadata.ts`, `discoveryAvailability.ts`, `menuRules.ts` and `useDiscovery.ts`. Their contracts and behavior were retained. No APIs, database tables, native requirements or infrastructure were added.

## Root causes and batch measurements

The 409 baseline unnecessary clarifications are recorded individually in the accompanying JSON, with language, failure family, case ID, wording and parser output. The largest groups were long context, recommendation provenance, bounded price, optional taste, new catalog identity and changed catalog title. Other clusters involved nested quantity/total phrases, variants and portions, negation or diet, uncertain spelling, category/kitchen references and absent evidence. Ranking cannot recover most of these because no valid intent reaches retrieval.

Some fixture labels also require separate review. For example, one explicit-portion family contains literal `undefined` in queries whose expected behavior assumes an actual size. No frozen expectations were changed. Missing reviewed recipe facts stay a data limitation; matching cannot infer them from a title.

| 1,200-case replay batch | Fully correct | Intent accuracy | Answerable hit | Recall@10 | Precision@5 | Unnecessary clarifications | Strict failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Protected Build 5 | 290 | 26.08% | 307/726 | 40.12% | 100% | 409 | 0 |
| Safety | 290 | 26.08% | 307/726 | 40.12% | 100% | 409 | 0 |
| Inclusive price bounds | 320 | 28.58% | 337/726 | 41.75% | 100% | 379 | 0 |
| Optional taste | 350 | 31.08% | 367/726 | 43.38% | 100% | 349 | 0 |
| Catalog title recovery | 387 | 34.17% | 404/726 | 45.39% | 100% | 312 | 0 |

The safety patch resolved five present-order failures and four sibling-variant failures on the 630-case corpus. The old 900-case “which kitchen can supply now” violation resolved as well. The final suite was 2,070/2,070, with five added regression tests and zero failures or skips. Baseline and successive verified full runs had 2,065, 2,067, 2,068, 2,069 and 2,070 tests. Existing expectations were preserved. TypeScript, QA identity and whitespace checks passed.

| Previously authored, consumed corpus | Fully correct before → after | Coverage before → after | Recall@10 | Precision@5 before → after | Strict failures |
| --- | ---: | ---: | ---: | ---: | ---: |
| 630 scenarios | 107 → 120 | 18.23% → 18.23% | 11.39% | 88.19% → 91.80% | 9 → 0 |
| 900 scenarios | 242 → 247 | 32.62% → 32.62% | 18.77% | 96.95% → 97.18% | 1 → 0 |

Case-by-case comparison found zero previously correct rows becoming incorrect on all three corpora. The 1,200 and 630 replays preserved the actual fields on previously correct rows. On the 900-case replay, 11 previously correct rows gained or changed internal intent annotations and four changed diagnostics. Product and kitchen result ordering stayed the same for previously correct rows in all three. No new hard violations were observed. This is limited to the replayed datasets.

| Language in the 1,200-case replay | Fully correct | Intent accuracy | Answerable coverage | Recall@10 |
| --- | ---: | ---: | ---: | ---: |
| English | 154/400 | 41.00% | 64.46% | 46.74% |
| Hindi | 107/400 | 27.25% | 45.45% | 40.39% |
| Hinglish | 126/400 | 34.25% | 57.02% | 49.02% |

Machine-readable results retain language and scenario groups, returned IDs, constraints, reason strings and latencies. Entity extraction is not independently scored by these harnesses, so constraint-extraction agreement is available separately and is not a substitute. Marathi and separately labeled mixed-language quality need a fresh sample. Recall@10 over all relevant products is mathematically capped at 70.36% on the 1,200 corpus, 72.13% on the 630 corpus and 67.51% on the 900 corpus. For a 95% target, use a capped relevant denominator, a separately defined task-success measure, or full-set recall where appropriate. Report the scoring definition before data is opened.

## Cost, performance and rollback

Serial host timing on the 630-case replay, baseline → candidate: p50 **3.08 → 3.29 ms**, p95 **13.55 → 13.14 ms**, p99 **20.06 → 22.15 ms**. One serial pair is indicative only. It excludes network catalog loading and native voice. The existing fresh catalog loader was not modified, and the existing catalog loading tests passed.

A QA build with `EXPO_PUBLIC_CRAVING_LANGUAGE_RECOVERY=0` disables optional taste and catalog-name recovery. Exact variant and current-availability enforcement and price-boundary validation remain active. Disabled-mode replays showed zero strict failures on both historical independent corpora and the 1,200-case replay; the latter returned to the price-batch result of 320 fully correct cases. This is a bundle-time control. Rebuild a signed QA update with a higher Android version code for an in-place rollback. The archived Build 5 itself predates these safety fixes and is for diagnosis or rollback reference, not the preferred safety-preserving update. Existing offline evaluators support shadow comparison without sending customer data.

No recurring service costs or new dependencies. Further local grammar and reviewed vocabulary have low infrastructure costs and the smallest integration risk, but accuracy gains did not transfer to the coverage scores of either consumed independent corpus. A local semantic ranker could help only after the intent is safe and candidate evidence exists, at added device latency/memory and evaluation cost. PostgreSQL search could improve catalog recall at larger scale, but requires an API/backend change and would not resolve intent, ASR or recipe evidence by itself. A structured LLM might help parse difficult requests if separately approved and measured, with privacy, latency, recurring cost and maintenance tradeoffs. It must never own catalog facts or checkout. No such design is approved or required for this candidate.

## Remaining release gates

- Future batches should isolate count/budget and variant-scope composition, novel multilingual or phonetic identity, and avoidable clarification. Per-person/scheduled ordering and price sorting need explicit contracts and representative fixtures before expanded behavior. The practical ceiling of the current engine has not been established.
- Fresh 2,000-request independently authored held-out study pending. Freeze source and catalog, separate authoring from tuning, deduplicate by semantic family and retain measured intent, entity, answer, precision, recall, correct/incorrect clarifications, safety and latency by language and complexity. Historical corpora are consumed and do not meet this criterion.
- A new QA APK needs a separate release gate. The physical checklist covers cold launch, Home Search/Explore and autofocus, original placement and rotation, text and microphone, retries/cancellation, English/Hindi/Hinglish transcript and result separately, variants, cart and checkout handoff. No field accuracy or physical acceptance is claimed for this candidate.
- **Production recommendation: NO-GO.** The independent coverage is low, the first 50% milestone is unmet and physical acceptance and the fresh benchmark remain pending.
