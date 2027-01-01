# Home search and Craving Buddy QA evaluation

Home links to the existing Explore search above promotional content. The
search field is focused on entry from Home. Matching dishes appear before
kitchen results. Craving Buddy keeps its original bottom placement, rotating
orb and existing catalog and product flow.

Craving Buddy now recognizes an explicit request to keep all named choices in
the results and requests asking which kitchen can supply a named dish now.
The availability check still uses the same kitchen, stock and variant rules.
Requests with unclear dietary, budget or quantity scope still clarify.

## Offline replay

The same 1,200 synthetic cases were replayed on QA base dba0896 and the
candidate. This corpus has been used previously, so it measures regression and
recovery on known cases. It does not measure fresh customer or voice accuracy.

| Metric | QA base | Candidate |
| --- | ---: | ---: |
| Answerable requests with a relevant result | 299 of 726 | 307 of 726 |
| Recall among the first ten results | 38.82% | 40.12% |
| Fully correct cases | 282 of 1,200 | 290 of 1,200 |
| Unnecessary requests for clarification | 417 | 409 |
| Hard constraint violations observed | 0 | 0 |

The remaining gaps include mixed-language phrasing, complex budgets and
variant intent. A fresh held-out corpus and physical phone voice-to-results
checks are required to measure generalization. No hosted or physical UI
verification was performed for this change.
