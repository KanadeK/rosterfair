import { buildModel, groupsFromAssignment, hardViolations, assignmentPairKeys, structuralConflicts } from "./model.js";
import { createRandom } from "./random.js";
import { historyPairCounts, scoreAssignment } from "./score.js";
import { VERSION } from "./version.js";

function placementChoices(model, blockIndex, assignment, groupLoads, limitLoads) {
  const choices = [];
  for (const groupIndex of model.domains[blockIndex]) {
    const group = model.scenario.groups[groupIndex];
    if (groupLoads[groupIndex] + model.blocks[blockIndex].size > group.capacity) {
      continue;
    }
    let apartConflict = false;
    for (const otherBlock of model.apart[blockIndex]) {
      if (assignment[otherBlock] === groupIndex) {
        apartConflict = true;
        break;
      }
    }
    if (apartConflict) {
      continue;
    }
    let limitConflict = false;
    for (let limitIndex = 0; limitIndex < model.limits.length; limitIndex += 1) {
      const limit = model.limits[limitIndex];
      if (
        limit.applicableGroups.has(groupIndex) &&
        limitLoads[limitIndex][groupIndex] +
          limit.contributions[blockIndex] >
          limit.constraint.max
      ) {
        limitConflict = true;
        break;
      }
    }
    if (!limitConflict) {
      choices.push(groupIndex);
    }
  }
  return choices;
}

function chooseBlock(model, assignment, groupLoads, limitLoads) {
  let selected = null;
  for (let blockIndex = 0; blockIndex < model.blocks.length; blockIndex += 1) {
    if (assignment[blockIndex] !== -1) {
      continue;
    }
    const choices = placementChoices(
      model,
      blockIndex,
      assignment,
      groupLoads,
      limitLoads
    );
    const candidate = {
      blockIndex,
      choices,
      domainSize: choices.length,
      size: model.blocks[blockIndex].size,
      degree: model.apart[blockIndex].size
    };
    if (
      selected === null ||
      candidate.domainSize < selected.domainSize ||
      (candidate.domainSize === selected.domainSize &&
        candidate.size > selected.size) ||
      (candidate.domainSize === selected.domainSize &&
        candidate.size === selected.size &&
        candidate.degree > selected.degree)
    ) {
      selected = candidate;
    }
  }
  return selected;
}

function applyPlacement(model, blockIndex, groupIndex, delta, groupLoads, limitLoads) {
  groupLoads[groupIndex] += model.blocks[blockIndex].size * delta;
  for (let limitIndex = 0; limitIndex < model.limits.length; limitIndex += 1) {
    limitLoads[limitIndex][groupIndex] +=
      model.limits[limitIndex].contributions[blockIndex] * delta;
  }
}

export function findFeasibleAssignment(
  scenario,
  {
    seed = scenario.seed,
    maxSearchNodes = scenario.options.maxSearchNodes
  } = {}
) {
  const model = buildModel(scenario);
  const conflicts = structuralConflicts(model);
  if (conflicts.length > 0) {
    return {
      status: "infeasible",
      model,
      assignment: null,
      nodes: 0,
      limited: false,
      diagnostics: conflicts
    };
  }

  const random = createRandom(`${seed}:feasible`);
  const assignment = Array(model.blocks.length).fill(-1);
  const groupLoads = Array(scenario.groups.length).fill(0);
  const limitLoads = model.limits.map(() => Array(scenario.groups.length).fill(0));
  let nodes = 0;
  let limited = false;

  function search(remaining) {
    if (remaining === 0) {
      return true;
    }
    if (nodes >= maxSearchNodes) {
      limited = true;
      return false;
    }
    const selected = chooseBlock(model, assignment, groupLoads, limitLoads);
    if (!selected || selected.choices.length === 0) {
      return false;
    }
    const tieBreak = new Map(
      random.shuffle(selected.choices).map((groupIndex, index) => [
        groupIndex,
        index
      ])
    );
    selected.choices.sort((left, right) => {
      const leftUtilization =
        groupLoads[left] / scenario.groups[left].capacity;
      const rightUtilization =
        groupLoads[right] / scenario.groups[right].capacity;
      return (
        leftUtilization - rightUtilization ||
        tieBreak.get(left) - tieBreak.get(right)
      );
    });

    for (const groupIndex of selected.choices) {
      nodes += 1;
      assignment[selected.blockIndex] = groupIndex;
      applyPlacement(
        model,
        selected.blockIndex,
        groupIndex,
        1,
        groupLoads,
        limitLoads
      );
      if (search(remaining - 1)) {
        return true;
      }
      applyPlacement(
        model,
        selected.blockIndex,
        groupIndex,
        -1,
        groupLoads,
        limitLoads
      );
      assignment[selected.blockIndex] = -1;
      if (limited) {
        return false;
      }
    }
    return false;
  }

  const solved = search(model.blocks.length);
  return {
    status: solved ? "solved" : limited ? "search-limit" : "infeasible",
    model,
    assignment: solved ? [...assignment] : null,
    nodes,
    limited,
    diagnostics: solved
      ? []
      : [
          {
            code: limited ? "search_limit" : "no_feasible_assignment",
            message: limited
              ? `Search reached maxSearchNodes=${maxSearchNodes} before proving feasibility`
              : "No assignment satisfies every hard constraint",
            suggestion: limited
              ? "Increase options.maxSearchNodes or simplify the hard constraints."
              : "Run `rosterfair explain` to isolate the smallest conflicting hard-rule set."
          }
        ]
  };
}

function optimizeAssignment(
  model,
  initialAssignment,
  priorPairCounts,
  { seed, iterations }
) {
  if (iterations <= 0 || model.blocks.length < 2) {
    return {
      assignment: [...initialAssignment],
      score: scoreAssignment(model, initialAssignment, priorPairCounts)
    };
  }
  const random = createRandom(`${seed}:optimize`);
  let current = [...initialAssignment];
  let currentScore = scoreAssignment(model, current, priorPairCounts);
  let best = [...current];
  let bestScore = currentScore;

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const candidate = [...current];
    const leftBlock = random.integer(candidate.length);
    if (random.next() < 0.55) {
      candidate[leftBlock] = random.integer(model.scenario.groups.length);
    } else {
      let rightBlock = random.integer(candidate.length);
      if (rightBlock === leftBlock) {
        rightBlock = (rightBlock + 1) % candidate.length;
      }
      [candidate[leftBlock], candidate[rightBlock]] = [
        candidate[rightBlock],
        candidate[leftBlock]
      ];
    }
    if (hardViolations(model, candidate).length > 0) {
      continue;
    }
    const candidateScore = scoreAssignment(model, candidate, priorPairCounts);
    const delta = candidateScore.total - currentScore.total;
    const progress = iteration / Math.max(1, iterations - 1);
    const temperature =
      Math.max(0.002, 1 - progress) *
      Math.max(0.25, currentScore.total * 0.08 + 0.25);
    if (delta <= 0 || random.next() < Math.exp(-delta / temperature)) {
      current = candidate;
      currentScore = candidateScore;
    }
    if (candidateScore.total < bestScore.total - 1e-12) {
      best = [...candidate];
      bestScore = candidateScore;
    }
    if (bestScore.total === 0) {
      break;
    }
  }
  return { assignment: best, score: bestScore };
}

function addPairsToHistory(model, assignment, pairCounts) {
  for (const key of assignmentPairKeys(model, assignment)) {
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
  }
}

function roundResult(model, assignment, score, round, seed, searchNodes) {
  return {
    round,
    seed,
    score: {
      total: Number(score.total.toFixed(6)),
      components: Object.fromEntries(
        Object.entries(score.components).map(([key, value]) => [
          key,
          Number(value.toFixed(6))
        ])
      )
    },
    metrics: {
      repeatedPairs: score.repeatedPairs,
      repeatedPairInstances: score.repeatedPairInstances,
      searchNodes
    },
    groups: groupsFromAssignment(model, assignment)
  };
}

export function solveScenario(
  scenario,
  {
    rounds = scenario.rounds,
    seed = scenario.seed,
    iterations = scenario.options.iterations,
    maxSearchNodes = scenario.options.maxSearchNodes
  } = {}
) {
  const priorPairCounts = historyPairCounts(scenario);
  const results = [];
  let totalRepeatedPairs = 0;
  let totalRepeatedPairInstances = 0;
  let totalSearchNodes = 0;

  for (let round = 1; round <= rounds; round += 1) {
    const roundSeed = `${seed}:${round}`;
    const feasible = findFeasibleAssignment(scenario, {
      seed: roundSeed,
      maxSearchNodes
    });
    totalSearchNodes += feasible.nodes;
    if (feasible.status !== "solved") {
      return {
        schemaVersion: 1,
        engine: { name: "rosterfair", version: VERSION },
        scenario: { name: scenario.name, seed: String(seed) },
        status: feasible.status,
        completedRounds: results.length,
        rounds: results,
        diagnostics: feasible.diagnostics,
        metrics: { totalSearchNodes }
      };
    }
    const optimized = optimizeAssignment(
      feasible.model,
      feasible.assignment,
      priorPairCounts,
      { seed: roundSeed, iterations }
    );
    const result = roundResult(
      feasible.model,
      optimized.assignment,
      optimized.score,
      round,
      roundSeed,
      feasible.nodes
    );
    results.push(result);
    totalRepeatedPairs += optimized.score.repeatedPairs;
    totalRepeatedPairInstances += optimized.score.repeatedPairInstances;
    addPairsToHistory(feasible.model, optimized.assignment, priorPairCounts);
  }

  const pairUniverse =
    (scenario.participants.length * (scenario.participants.length - 1)) / 2;
  return {
    schemaVersion: 1,
    engine: { name: "rosterfair", version: VERSION },
    scenario: { name: scenario.name, seed: String(seed) },
    status: "solved",
    rounds: results,
    diagnostics: [],
    metrics: {
      generatedRounds: results.length,
      repeatedPairs: totalRepeatedPairs,
      repeatedPairInstances: totalRepeatedPairInstances,
      distinctPairingsSeen: priorPairCounts.size,
      pairUniverse,
      totalSearchNodes
    }
  };
}
