# Craving Buddy quantity, budget and variants

## Customer QA Build 8

Build 8 adds support for combined budget wording such as `dono mila ke`, recognizes Hindi names for plain dishes, and returns menu choices for questions such as `कौन-कौन से टाइप की रोटी`. When the phone hears `जावा की रोटी`, Craving Buddy can offer the actual menu item Jowar Roti for confirmation. The budget note now explains whether the limit covers the requested quantity.

- Android QA package `com.anonymous.rotihaiuser.qa`, version `0.1.0`, version code `8`, arm64. Signed with the existing QA certificate and installed by USB on Samsung SM-A276B. APK SHA-256 `b38e8c857952a922b92396685e7c5dcf427caa16e88115fcdff2545a8e5006a4`.
- TypeScript and 2,081 automated tests passed. The same 2,000 synthetic cases revisited during remediation produced 2,000 expected outcomes, including 505 answerable requests and zero strict output violations. This replay measures the text matcher on known cases.
- On the phone, Hindi voice returned 58 dishes for `कुछ मीठा`. Hinglish voice returned six results for two plain wheat rotis, including ₹24 for two from Ghar Ka Zaika. Typed English returned 30 results for `Which kinds of roti do you have`. Spoken English and a spoken total-budget request still need verification on Build 8.
- The previous signed QA APK remains the rollback reference. Android upgrades preserve the package and signing identity. A tester who needs to downgrade the installed APK must first account for the loss of local QA app data when uninstalling.

The sections below document the earlier Build 5 candidate and evaluation.

## Final scope

Local Customer QA worktree `fix/qa-craving-intelligence` at `dba0896` plus the preserved earlier changes. This batch did not change Home, Explore, Craving Buddy placement or animation, voice, analytics, checkout or any API. The UI and core integration folders match the preserved baseline byte for byte. The existing matcher's inventory and availability code also matches that baseline. The interim requested-quantity inventory change was discarded after the owner clarified the made-to-order model.

For a made-to-order product, an empty inventory quantity does not prevent a match. Existing kitchen opening, product availability and active variant rules apply. The requested item quantity is used to calculate the food total where the user specified a total budget. It does not configure inventory or change a kitchen setting.

## Implementation

- `catalogIndex.ts` and `hybridSearch.ts`: bind an exact named variant through Hindi/Hinglish possessives, recognize common Half and Full size terms against the actual menu options, and keep a literal catalog size ahead of a translated alias. The resolved variant anchors adjacent counts. Variant selection stays part of speech-hypothesis and correction agreement.
- `quantityConstraints.ts`: interpret explicit units and distinguish per-item, food-total and per-person wording. Unresolved per-person budgets ask for a total or per-item budget. A repeated count in a total-price clause must agree with the dish count.
- `priceConstraints.ts`: keep the repeated quantity protected from the money parser, so a phrase such as “saare 5 ka total budget” cannot accidentally set a ₹5 price.
- `tests/craving-composed-quantity.test.cjs`: six added regression tests cover translated and literal variants, totals, incompatible counts, per-person clarification, inactive variants and made-to-order matching with zero stored units.

## Fresh made-to-order evaluation

Frozen source was saved before scoring. The corpus contains 2,000 distinct synthetic texts and distinct language/dish/variant/quantity/budget tuples, on one menu snapshot with 64 eligible made-to-order offerings plus out-of-area controls. The declarative oracle uses menu prices, current ordering availability and variant eligibility. It is separate from the search implementation. Case wording is generated from reusable grammar frames authored during this task. Results are **not an external, human-authored accuracy study** and do not measure microphone transcriptions. No corpus results were used to tune the frozen final candidate.

| Metric | Baseline | Candidate |
| --- | ---: | ---: |
| Fully correct, including correct clarifications and no matches | 1,210/2,000 (60.50%) | 1,839/2,000 (91.95%) |
| Intent agreement | 75.50% | 100.00% |
| Product identity reference identified | 100.00% | 100.00% |
| Answerable requests with a valid result | 154/505 (30.50%) | 399/505 (79.01%) |
| Precision@5 among returned variants | 77.00% | 100.00% |
| Recall@10 | 30.50% | 79.01% |
| Unnecessary clarifications | 351 | 106 |
| Appropriate clarifications | 876 | 997 |
| Strict output violations | 46 | 0 |
| Previously correct cases lost | — | 0 |
| Host engine p50 / p95 / p99 | 3.62 / 10.69 / 14.59 ms | 3.03 / 8.77 / 13.11 ms |

| Language | Fully correct baseline → candidate | Answerable hit baseline → candidate |
| --- | ---: | ---: |
| English | 266/400 → 373/400 | 59/96 → 79/96 |
| Hindi | 507/800 → 732/800 | 57/206 → 161/206 |
| Hinglish | 437/800 → 734/800 | 38/203 → 159/203 |

The total-budget family is the main gap: **174/335 fully correct** and **101/207 answerable**. The current-order and per-item families passed all 668 scenarios together. The aggregate score includes 997 intentionally ambiguous requests. Use the answerable rate alongside the aggregate to judge practical search quality. Host timing excludes fetching menus, voice and device rendering.

The earlier inventory-based probe is preserved as consumed debugging evidence. It is superseded by the final made-to-order study and was not used for the headline score. Its conflicting Hinglish count cases revealed a real money-parser bug which was then captured in an explicit development regression before the final study.

## Regression and release gate

- Existing 1,200-case text benchmark: same 387 fully correct cases, with constraint extraction improving from 83.92% to 86.33%.
- Historical 630/900 replays: 120 → 122 and 247 → 248 fully correct. Zero strict failures. All three historical replays preserved all previously correct cases and their ordered product, kitchen and variant results.
- Full Customer suite: 2,076 tests passed. TypeScript and QA identity checks passed.
- No push, deploy, APK rebuild or device test was performed. The existing Build 5 APK remains installed. Production recommendation remains NO-GO pending stronger total-budget coverage, independent language validation and actual voice QA.

Artifacts in the evidence folder include source hashes, fixture generator, separate scorer, corpus manifest, all 2,000 prompts, before/after raw results, and the regression log.
