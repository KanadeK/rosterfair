import { findFeasibleAssignment } from "./solver.js";
import { isHardConstraint } from "./schema.js";

function withoutConstraint(scenario, constraintId) {
  return {
    ...scenario,
    constraints: scenario.constraints.filter(
      (constraint) => constraint.id !== constraintId
    )
  };
}

function suggestionFor(constraint) {
  switch (constraint.type) {
    case "together":
      return `Split together rule "${constraint.id}" or move the whole block to a larger allowed group.`;
    case "apart":
      return `Relax apart rule "${constraint.id}" or add another group.`;
    case "fixed":
      return `Move "${constraint.member}" from fixed group "${constraint.group}" or add capacity there.`;
    case "allowed":
      return `Add another allowed group to "${constraint.id}".`;
    case "attribute-limit":
      return `Raise the maximum in "${constraint.id}" or add a group outside its scope.`;
    default:
      return `Review hard rule "${constraint.id}".`;
  }
}

/**
 * Find an irreducible (not necessarily minimum-cardinality) set of hard rules.
 * Rules whose removal still leaves the scenario infeasible are discarded.
 */
export function findIrreducibleConflict(scenario) {
  let core = scenario.constraints.filter(isHardConstraint);
  const soft = scenario.constraints.filter(
    (constraint) => !isHardConstraint(constraint)
  );
  for (const candidate of [...core]) {
    const trial = {
      ...scenario,
      constraints: [
        ...core.filter((constraint) => constraint.id !== candidate.id),
        ...soft
      ]
    };
    const result = findFeasibleAssignment(trial, {
      seed: `${scenario.seed}:diagnose:${candidate.id}`,
      maxSearchNodes: Math.max(
        scenario.options.maxSearchNodes,
        Math.min(1000000, scenario.options.maxSearchNodes * 2)
      )
    });
    if (result.status === "infeasible") {
      core = core.filter((constraint) => constraint.id !== candidate.id);
    }
  }
  return core;
}

export function diagnoseScenario(scenario, solveResult = null) {
  const result =
    solveResult ??
    findFeasibleAssignment(scenario, {
      seed: `${scenario.seed}:diagnose`
    });
  if (result.status === "solved") {
    return {
      status: "feasible",
      summary: "All hard constraints can be satisfied.",
      conflicts: [],
      suggestions: []
    };
  }
  if (result.status === "search-limit") {
    return {
      status: "search-limit",
      summary: "The search limit was reached, so infeasibility was not proven.",
      conflicts: result.diagnostics,
      suggestions: [
        "Increase options.maxSearchNodes.",
        "Reduce broad apart sets or large together blocks.",
        "Run `rosterfair check` again with a larger search budget."
      ]
    };
  }
  const structural = result.diagnostics.filter(
    (diagnostic) => diagnostic.code !== "no_feasible_assignment"
  );
  if (structural.length > 0) {
    return {
      status: "infeasible",
      summary: `${structural.length} structural conflict(s) make the scenario impossible.`,
      conflicts: structural,
      suggestions: [
        ...new Set(structural.map((conflict) => conflict.suggestion).filter(Boolean))
      ]
    };
  }

  const core = findIrreducibleConflict(scenario);
  return {
    status: "infeasible",
    summary:
      core.length > 0
        ? `An irreducible set of ${core.length} hard rule(s) blocks every assignment.`
        : "Capacity or the interaction of built-in hard rules blocks every assignment.",
    conflicts: core.map((constraint) => ({
      code: "irreducible_hard_rule",
      constraint: constraint.id,
      type: constraint.type,
      message: `${constraint.id} (${constraint.type}) participates in the irreducible conflict set`
    })),
    suggestions:
      core.length > 0
        ? core.map(suggestionFor)
        : [
            "Increase group capacity.",
            "Widen allowed groups.",
            "Relax an apart or attribute-limit rule."
          ]
  };
}

export function testConstraintRemoval(scenario, constraintId) {
  return findFeasibleAssignment(withoutConstraint(scenario, constraintId), {
    seed: `${scenario.seed}:without:${constraintId}`
  });
}
