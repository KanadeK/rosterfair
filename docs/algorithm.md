# Algorithm and trust boundary

RosterFair is designed around one important distinction: **hard feasibility is a correctness question; preference quality is an optimization question**.

## 1. Normalize and validate

The validator rejects malformed JSON, duplicate IDs, unknown references, invalid capacities, non-scalar attributes, and non-numeric values used by `balance`. Validation errors use exit `2` and include a path for every issue found in one pass.

## 2. Collapse together blocks

Together constraints are processed with union–find. Each connected component becomes one assignment block. Fixed and allowed domains are intersected at block level.

This reveals several impossible cases without search:

- the same people are forced together and apart;
- a block has no allowed group;
- a block is larger than every allowed group;
- blocks forced into one group exceed capacity;
- a block alone exceeds an applicable attribute limit.

## 3. Find a hard-feasible assignment

RosterFair uses bounded depth-first backtracking with:

- minimum-remaining-values block selection;
- size and apart-degree tie breaking;
- lower-utilization group ordering;
- immediate checks for capacity, domains, apart edges, and attribute limits;
- a deterministic pseudo-random tie break derived from the scenario seed.

The solver returns one of three hard-search states:

| State | Meaning |
| --- | --- |
| `solved` | a complete assignment passed every hard check |
| `infeasible` | the entire bounded search space was exhausted |
| `search-limit` | the node budget ended first; no feasibility claim is made |

Every candidate accepted by later optimization is checked again by the same independent hard-rule evaluator.

## 4. Improve the soft score

Starting from a verified assignment, deterministic local search proposes block moves and swaps. Invalid proposals are discarded. Valid proposals are accepted when they improve the score or pass a cooling simulated-annealing probability.

The score is a non-negative penalty:

- `prefer-together`: number of extra groups used by the listed members;
- `prefer-apart`: collocated pair count;
- `prefer-group`: assignment outside the preferred set;
- `balance`: normalized deviation of group means from the global mean;
- `spread`: normalized category-count deviation from proportional distribution;
- `repeats`: previous meeting count multiplied by `repeatWeight`.

The seed, iteration count, and engine version are written to the result.

## 5. Generate multiple rounds

Rounds are solved sequentially. After each round, every within-group pair is added to the pair-count map. The next round therefore sees both imported history and every generated round.

This is a heuristic form of the social-group scheduling problem. A zero-repeat schedule is found when the search reaches one, but RosterFair does not claim to prove that the soft score is globally optimal.

## Conflict explanation

Structural conflicts are returned directly. For non-structural infeasibility, `rosterfair explain` performs deletion-based shrinking:

1. start with all hard rules;
2. remove one rule;
3. if the remaining scenario is still infeasible, that rule was not needed and stays removed;
4. repeat.

The result is an **irreducible conflict set**: removing any one retained rule makes the tested set feasible. It is not guaranteed to be the smallest possible conflict set by cardinality.

## Complexity

General constrained assignment is combinatorial. Backtracking can be exponential in the number of together blocks. `maxSearchNodes` exists so automation has a predictable failure state.

Soft optimization is approximately:

```text
iterations × (hard-check cost + score cost)
```

The included examples target dozens rather than thousands of participants. For large recurring schedules, increase budgets gradually and preserve the output seed.

## Guarantees and non-guarantees

RosterFair guarantees for a returned `solved` result:

- every participant appears exactly once per round;
- capacities and all supported hard constraints pass;
- the same seed/options/input produce the same serialized result;
- reported score components are calculated from the returned assignment.

RosterFair does not guarantee:

- a global soft-score optimum;
- that user-supplied rules are fair, ethical, lawful, or pedagogically sound;
- cryptographic randomness;
- secrecy of output files;
- a proof of infeasibility after exit `4`.
