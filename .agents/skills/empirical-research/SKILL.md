---
name: empirical-research
description: Investigate a RankWrangler proposal, bug or performance claim with representative evidence before recommending a change.
---

# Empirical research

Start with evidence already available. Stop when the decision is clear. For recurring questions,
build the check into the product or test suite. Follow the [repo rule](../../../AGENTS.md#follow-ups)
when verification really must wait.

1. Name the task, the [goal](../project-goals/SKILL.md) and the [principle](../design-principles/SKILL.md)
   at risk. State what result would change the decision.
2. Trace the user action. Check what the existing component or service already handles. Compare the
   smallest change on the same inputs and load. Time setup separately.
3. Check against a real listing or a full query where relevant. Try a case that could break the
   assumption, such as different filter populations, a failed refresh or a keyboard-only interaction.
4. Report what changed, where you checked it and what remains uncertain. Distinguish local tests
   from production measurements. Explain whether the gain justifies the complexity.

Use the [latency guide](../../../docs/operations/latency.md) for benchmarks and the
[database rules](../../../docs/operations/database-queries.md) before production queries.
