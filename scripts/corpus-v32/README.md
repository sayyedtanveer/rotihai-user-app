# Craving Buddy3.2 independent synthetic QA

1200 labeled scenarios:120 newly authored languageframes (40semanticfamilies x3languages) with10verifiedfixturebindings each;1090uniquequerystrings. These are synthetic combinations, not1200 independentlycollectedcustomerutterances. Wordings came from the independentQAauthor; catalogoraclecompletedbyrootwhenagentbecameunavailable. Noappenginewasimportedbygenerator/oracle, noengineoutputsusedasgold. RootreadEnglishframeinventorybeforefreeze; therefore this is a frozen untouched evaluation partition, not a separately staffed external blind audit.

720development/240validation/240holdout. Entiresemanticfamilies are disjoint acrosspartitions; translatedversionsstaytogether. Hashassignedbeforeexecution. Original30dishfixture reused;52contentaddressedsnapshots include NULLfacts,inactivevariants,newproducts/newrestaurants/renamedidentities. Ingredient/allergen/texturefacts remainUNKNOWN; fictionalsidecarsnevercertifythem. Dynamicaddedproducts carryNULLoptionalmetadata.

FrozenSHA d2cc76ba05abb7336f0e645c8b0d37746822c6c0b1063aecb792099c1113b210. Generatorrefusesoverwrite. ValidationchecksIDs/eligibility/variantactivestatus/partitions/unknownfacts. Repeatedqueriesacrossdifferentcatalogsnapshots arecatalogshiftcontrols; do notcountasindependentlanguageframes.

Commands:
- node scripts/corpus-v32/validate.cjs
- node --test tests/v32-fixture.test.cjs
- node scripts/corpus-v32/evaluate.cjs --source-root <completebeforegraph> --partition development --label baseline-development
- node scripts/corpus-v32/evaluate.cjs --source-root <currentgraph> --partition development --label candidate-development
- node scripts/corpus-v32/evaluate.cjs --source-root <currentgraph> --partition holdout --label candidate-holdout --confirm-frozen-holdout

Evaluator adapts the independentlystored selector/constraint data to the existing metriccontract in memory, never rewritesgold. It loadsonecompleteapplicationgraph, blocksnetwork/databaseimports/fetch, and reportscoverage,rawRecall10anditsmathematicalceiling,fullsetrecall,P5,FP,variant/hardsafety,clarification,diagnostics,visiblecorrectionvsinternalflags,latency. Baseline/finalcasehashesmustmatch. Validation/holdoutrunonlyaftertuningstops; postholdoutcodechangesrequireexplicitdisclosureandarenotafreshblindrun. Keepalloldcorporaandfirstoutputs.

The constraints/intent agreement and diagnosticgold are authoredexpectations; disagreementdoesnotaloneproveproductunsafety. FailedrowsretainexpectedandactualIDs,variants,scope,feedback,reasons. No real API,existingdatabase,migration,SQLseed,paidLLM,conversationmemory orproductiondeployment is involved.
