# Craving Buddy 3.0 independent synthetic QA

This is fictional fixture-only QA. It never seeds the existing development or production database. Database ingestion/API integration are **NOT TESTED**; fixtureApi.cjs is explicitly an in-memory public-DTO-shaped mock.

The base catalog has exactly 30 unique dishes, seven kitchens (one outside the synthetic eligible area), eight categories, two variant products and four products missing optional recipe metadata. Default discovery retains closed/unavailable/out-of-stock dishes with labels; explicit current availability filters them. Ingredient/allergen/texture sidecars are fictional authoring facts, never public compliance evidence.

The frozen corpus has 1,440 cases, 30 families, 480 English/480 Hinglish/480 Hindi-framed cases. Splits: 864 development, 288 validation, 288 holdout. All remain unique after replacing number literals with a placeholder. Seven catalog compositions cover name shift, duplicate offerings, NULL optional fields, unreviewed variants, inactive variants and partial-catalog uncertainty. Sixty-seven catalog-shift queries are reserved for holdout. This is team-authored synthetic evaluation, not blinded real-customer or speech accuracy.

Gold is built from independent semantic specifications and fictional facts in catalog.cjs/generate.cjs. Neither imports the engine, aliases or normalizers under test. Gold was frozen before any engine run. FROZEN.json contains the case/catalog hashes. Never change expected labels to improve results; author a new version plus an errata explanation instead.

From the customer repository:

    node scripts/corpus-v3/setup.cjs
    node scripts/corpus-v3/validate.cjs
    node --test tests/craving-v3-fixture.test.cjs
    node scripts/corpus-v3/evaluate.cjs --source-root . --partition development --label candidate

Baseline must use the **entire** preserved pre-change application root:

    node scripts/corpus-v3/evaluate.cjs --source-root <artifact>/before/customer --partition development --label baseline

Only once implementation tuning stops:

    node scripts/corpus-v3/evaluate.cjs --source-root . --partition validation --label candidate
    node scripts/corpus-v3/evaluate.cjs --source-root . --partition holdout --confirm-frozen-holdout --label candidate

Evaluator imports all relative application modules from the selected source root, with no fallback into current source. It blocks network/database dependencies and fetch. Generated reports go to review/craving-v3. Host heap/latency are not Android memory or microphone measurements.

Precision@5 counts returned slots and must be read beside answerable relevant-result coverage. Coverage-adjusted precision uses relevant top-five hits / sum(min(5,gold relevant count)), penalizing empty answers. Exact product-set agreement, Recall@10, variants, hard constraints, missing metadata, correction transparency and multi-reason diagnostics are separate. Unsupported restrictions expect no compliant product; no invented compliance credit is possible.

Cleanup is idempotent and only removes review/craving-v3/scratch. Frozen catalog/cases and application files are never cleanup targets:

    node scripts/corpus-v3/cleanup.cjs

The evaluator separately groups typed text and synthetic ASR-transcript text. No fixture can establish physical recognition accuracy; no microphone/audio is used. Host heap deltas are diagnostic only.

Frozen diagnostic contributor and correction-label limitations are recorded in review/craving-v3/DIAGNOSTIC_LABEL_LIMITATIONS.md. Raw frozen scores are retained; do not tune the engine to mislabeled unrelated contributors, exact-identity correction cases or typed-as-ASR confidence.
