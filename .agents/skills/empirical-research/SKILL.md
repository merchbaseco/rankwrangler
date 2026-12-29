---
name: empirical-research
description: Investigate a RankWrangler proposal, bug or performance claim with representative evidence before recommending a change.
---

# Empirical research

1. Name the seller task, the [goal](../project-goals/SKILL.md) and the [principle](../design-principles/SKILL.md)
   at risk. State what result would change your recommendation.
2. Trace the current behavior. Test the smallest change against that baseline on the same examples.
   For classification, check known positives and near misses against the Amazon Merch badge. For search,
   compare narrow and broad terms, selective filters and a second page under similar load.
3. Check the answer alongside the timing. Compare IDs and order, chart populations, data age and cost
   where relevant. Simulate failed refreshes and bad row estimates in local tests.
4. Report before and after, sample size, environment and uncertainty. Separate local evidence from
   production observations. Explain whether the benefit justifies the complexity.

Use the [latency guide](../../../docs/operations/latency.md) for benchmarks and the
[database rules](../../../docs/operations/database-queries.md) before production queries.
