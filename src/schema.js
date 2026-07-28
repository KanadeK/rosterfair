const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const HARD_TYPES = new Set([
  "together",
  "apart",
  "fixed",
  "allowed",
  "attribute-limit"
]);

const SOFT_TYPES = new Set([
  "prefer-together",
  "prefer-apart",
  "prefer-group",
  "balance",
  "spread"
]);

const ALL_TYPES = new Set([...HARD_TYPES, ...SOFT_TYPES]);

export class ScenarioValidationError extends Error {
  constructor(issues) {
    super(`Scenario validation failed with ${issues.length} issue(s)`);
    this.name = "ScenarioValidationError";
    this.issues = issues;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isScalar(value) {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function issue(issues, path, message) {
  issues.push({ path, message });
}

function validateId(value, path, issues) {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) {
    issue(
      issues,
      path,
      "must be an ASCII identifier beginning with a letter or digit and containing only letters, digits, ., _, or -"
    );
    return false;
  }
  return true;
}

function validateUniqueIds(items, path, issues) {
  const seen = new Set();
  for (let index = 0; index < items.length; index += 1) {
    const id = items[index]?.id;
    if (!validateId(id, `${path}[${index}].id`, issues)) {
      continue;
    }
    if (seen.has(id)) {
      issue(issues, `${path}[${index}].id`, `duplicates id "${id}"`);
    }
    seen.add(id);
  }
  return seen;
}

function validateMembers(value, path, participantIds, issues) {
  if (!Array.isArray(value) || value.length < 2) {
    issue(issues, path, "must contain at least two participant ids");
    return;
  }
  const seen = new Set();
  for (let index = 0; index < value.length; index += 1) {
    const member = value[index];
    if (typeof member !== "string" || !participantIds.has(member)) {
      issue(issues, `${path}[${index}]`, `references unknown participant "${member}"`);
    }
    if (seen.has(member)) {
      issue(issues, `${path}[${index}]`, `duplicates participant "${member}"`);
    }
    seen.add(member);
  }
}

function validateWeight(value, path, issues) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    issue(issues, path, "must be a finite number greater than 0");
  }
}

function validateConstraint(
  constraint,
  index,
  participantIds,
  groupIds,
  participants,
  issues
) {
  const path = `constraints[${index}]`;
  if (!isPlainObject(constraint)) {
    issue(issues, path, "must be an object");
    return;
  }
  if (!ALL_TYPES.has(constraint.type)) {
    issue(
      issues,
      `${path}.type`,
      `must be one of ${[...ALL_TYPES].sort().join(", ")}`
    );
    return;
  }
  if (HARD_TYPES.has(constraint.type) && constraint.hard === false) {
    issue(
      issues,
      `${path}.hard`,
      `cannot be false for ${constraint.type}; use the corresponding prefer-* constraint for a soft rule`
    );
  }
  if (SOFT_TYPES.has(constraint.type)) {
    validateWeight(constraint.weight ?? 1, `${path}.weight`, issues);
  }

  switch (constraint.type) {
    case "together":
    case "apart":
    case "prefer-together":
    case "prefer-apart":
      validateMembers(
        constraint.members,
        `${path}.members`,
        participantIds,
        issues
      );
      break;
    case "fixed":
      if (!participantIds.has(constraint.member)) {
        issue(
          issues,
          `${path}.member`,
          `references unknown participant "${constraint.member}"`
        );
      }
      if (!groupIds.has(constraint.group)) {
        issue(
          issues,
          `${path}.group`,
          `references unknown group "${constraint.group}"`
        );
      }
      break;
    case "allowed":
    case "prefer-group": {
      if (!participantIds.has(constraint.member)) {
        issue(
          issues,
          `${path}.member`,
          `references unknown participant "${constraint.member}"`
        );
      }
      if (!Array.isArray(constraint.groups) || constraint.groups.length === 0) {
        issue(issues, `${path}.groups`, "must contain at least one group id");
        break;
      }
      const seen = new Set();
      for (let groupIndex = 0; groupIndex < constraint.groups.length; groupIndex += 1) {
        const group = constraint.groups[groupIndex];
        if (!groupIds.has(group)) {
          issue(
            issues,
            `${path}.groups[${groupIndex}]`,
            `references unknown group "${group}"`
          );
        }
        if (seen.has(group)) {
          issue(
            issues,
            `${path}.groups[${groupIndex}]`,
            `duplicates group "${group}"`
          );
        }
        seen.add(group);
      }
      break;
    }
    case "attribute-limit": {
      if (typeof constraint.attribute !== "string" || !constraint.attribute) {
        issue(issues, `${path}.attribute`, "must be a non-empty string");
      }
      if (!isScalar(constraint.equals)) {
        issue(issues, `${path}.equals`, "must be a string, number, or boolean");
      }
      if (!Number.isInteger(constraint.max) || constraint.max < 0) {
        issue(issues, `${path}.max`, "must be a non-negative integer");
      }
      if (constraint.groups !== undefined) {
        if (!Array.isArray(constraint.groups) || constraint.groups.length === 0) {
          issue(issues, `${path}.groups`, "must contain at least one group id");
        } else {
          for (
            let groupIndex = 0;
            groupIndex < constraint.groups.length;
            groupIndex += 1
          ) {
            const group = constraint.groups[groupIndex];
            if (!groupIds.has(group)) {
              issue(
                issues,
                `${path}.groups[${groupIndex}]`,
                `references unknown group "${group}"`
              );
            }
          }
        }
      }
      break;
    }
    case "balance": {
      if (typeof constraint.attribute !== "string" || !constraint.attribute) {
        issue(issues, `${path}.attribute`, "must be a non-empty string");
        break;
      }
      for (let participantIndex = 0; participantIndex < participants.length; participantIndex += 1) {
        const value = participants[participantIndex].attributes?.[constraint.attribute];
        if (typeof value !== "number" || !Number.isFinite(value)) {
          issue(
            issues,
            `participants[${participantIndex}].attributes.${constraint.attribute}`,
            `must be a finite number because constraint "${constraint.id}" balances it`
          );
        }
      }
      break;
    }
    case "spread":
      if (typeof constraint.attribute !== "string" || !constraint.attribute) {
        issue(issues, `${path}.attribute`, "must be a non-empty string");
      }
      break;
    default:
      break;
  }
}

function normalizeScenario(raw) {
  const participants = raw.participants.map((participant) => ({
    id: participant.id,
    name: participant.name ?? participant.id,
    attributes: { ...(participant.attributes ?? {}) }
  }));
  const groups = raw.groups.map((group) => ({
    id: group.id,
    name: group.name ?? group.id,
    capacity: group.capacity,
    attributes: { ...(group.attributes ?? {}) }
  }));
  const constraints = (raw.constraints ?? []).map((constraint) => ({
    ...constraint,
    hard: HARD_TYPES.has(constraint.type),
    weight: SOFT_TYPES.has(constraint.type) ? (constraint.weight ?? 1) : undefined
  }));
  return {
    version: 1,
    name: raw.name ?? "Untitled RosterFair scenario",
    seed: String(raw.seed ?? "rosterfair"),
    rounds: raw.rounds ?? 1,
    participants,
    groups,
    constraints,
    history: (raw.history ?? []).map((round, index) => ({
      id: round.id ?? `history-${index + 1}`,
      groups: round.groups.map((members) => [...members])
    })),
    options: {
      iterations: raw.options?.iterations ?? 12000,
      maxSearchNodes: raw.options?.maxSearchNodes ?? 250000,
      repeatWeight: raw.options?.repeatWeight ?? 5
    }
  };
}

export function validateScenario(raw) {
  const issues = [];
  if (!isPlainObject(raw)) {
    throw new ScenarioValidationError([
      { path: "$", message: "must be a JSON object" }
    ]);
  }
  if (raw.version !== undefined && raw.version !== 1) {
    issue(issues, "version", "must be 1");
  }
  if (raw.name !== undefined && (typeof raw.name !== "string" || !raw.name.trim())) {
    issue(issues, "name", "must be a non-empty string");
  }
  if (!Array.isArray(raw.participants) || raw.participants.length === 0) {
    issue(issues, "participants", "must contain at least one participant");
  }
  if (!Array.isArray(raw.groups) || raw.groups.length === 0) {
    issue(issues, "groups", "must contain at least one group");
  }

  const participants = Array.isArray(raw.participants) ? raw.participants : [];
  const groups = Array.isArray(raw.groups) ? raw.groups : [];
  const participantIds = validateUniqueIds(participants, "participants", issues);
  const groupIds = validateUniqueIds(groups, "groups", issues);

  for (let index = 0; index < participants.length; index += 1) {
    const participant = participants[index];
    if (!isPlainObject(participant)) {
      issue(issues, `participants[${index}]`, "must be an object");
      continue;
    }
    if (
      participant.name !== undefined &&
      (typeof participant.name !== "string" || !participant.name.trim())
    ) {
      issue(issues, `participants[${index}].name`, "must be a non-empty string");
    }
    if (
      participant.attributes !== undefined &&
      !isPlainObject(participant.attributes)
    ) {
      issue(issues, `participants[${index}].attributes`, "must be an object");
    } else if (participant.attributes) {
      for (const [key, value] of Object.entries(participant.attributes)) {
        if (!isScalar(value)) {
          issue(
            issues,
            `participants[${index}].attributes.${key}`,
            "must be a string, number, or boolean"
          );
        }
      }
    }
  }

  let totalCapacity = 0;
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    if (!isPlainObject(group)) {
      issue(issues, `groups[${index}]`, "must be an object");
      continue;
    }
    if (!Number.isInteger(group.capacity) || group.capacity <= 0) {
      issue(issues, `groups[${index}].capacity`, "must be a positive integer");
    } else {
      totalCapacity += group.capacity;
    }
    if (
      group.name !== undefined &&
      (typeof group.name !== "string" || !group.name.trim())
    ) {
      issue(issues, `groups[${index}].name`, "must be a non-empty string");
    }
  }
  if (totalCapacity < participants.length) {
    issue(
      issues,
      "groups",
      `provide ${totalCapacity} total seats for ${participants.length} participants`
    );
  }

  const constraints = raw.constraints ?? [];
  if (!Array.isArray(constraints)) {
    issue(issues, "constraints", "must be an array");
  } else {
    validateUniqueIds(constraints, "constraints", issues);
    for (let index = 0; index < constraints.length; index += 1) {
      validateConstraint(
        constraints[index],
        index,
        participantIds,
        groupIds,
        participants,
        issues
      );
    }
  }

  if (raw.rounds !== undefined && (!Number.isInteger(raw.rounds) || raw.rounds <= 0 || raw.rounds > 100)) {
    issue(issues, "rounds", "must be an integer from 1 to 100");
  }

  if (raw.history !== undefined) {
    if (!Array.isArray(raw.history)) {
      issue(issues, "history", "must be an array");
    } else {
      for (let roundIndex = 0; roundIndex < raw.history.length; roundIndex += 1) {
        const round = raw.history[roundIndex];
        const path = `history[${roundIndex}]`;
        if (!isPlainObject(round) || !Array.isArray(round.groups)) {
          issue(issues, path, "must be an object with a groups array");
          continue;
        }
        const seen = new Set();
        for (let groupIndex = 0; groupIndex < round.groups.length; groupIndex += 1) {
          const members = round.groups[groupIndex];
          if (!Array.isArray(members)) {
            issue(issues, `${path}.groups[${groupIndex}]`, "must be an array");
            continue;
          }
          for (let memberIndex = 0; memberIndex < members.length; memberIndex += 1) {
            const member = members[memberIndex];
            if (!participantIds.has(member)) {
              issue(
                issues,
                `${path}.groups[${groupIndex}][${memberIndex}]`,
                `references unknown participant "${member}"`
              );
            }
            if (seen.has(member)) {
              issue(
                issues,
                `${path}.groups[${groupIndex}][${memberIndex}]`,
                `participant "${member}" appears more than once in this history round`
              );
            }
            seen.add(member);
          }
        }
      }
    }
  }

  if (raw.options !== undefined && !isPlainObject(raw.options)) {
    issue(issues, "options", "must be an object");
  } else if (raw.options) {
    const { iterations, maxSearchNodes, repeatWeight } = raw.options;
    if (
      iterations !== undefined &&
      (!Number.isInteger(iterations) || iterations < 0 || iterations > 1000000)
    ) {
      issue(issues, "options.iterations", "must be an integer from 0 to 1000000");
    }
    if (
      maxSearchNodes !== undefined &&
      (!Number.isInteger(maxSearchNodes) ||
        maxSearchNodes < 1 ||
        maxSearchNodes > 10000000)
    ) {
      issue(
        issues,
        "options.maxSearchNodes",
        "must be an integer from 1 to 10000000"
      );
    }
    if (
      repeatWeight !== undefined &&
      (typeof repeatWeight !== "number" ||
        !Number.isFinite(repeatWeight) ||
        repeatWeight < 0)
    ) {
      issue(issues, "options.repeatWeight", "must be a finite number at least 0");
    }
  }

  if (issues.length > 0) {
    throw new ScenarioValidationError(issues);
  }
  return normalizeScenario(raw);
}

export function isHardConstraint(constraint) {
  return HARD_TYPES.has(constraint.type);
}

export function isSoftConstraint(constraint) {
  return SOFT_TYPES.has(constraint.type);
}

export const constraintTypes = Object.freeze({
  hard: [...HARD_TYPES].sort(),
  soft: [...SOFT_TYPES].sort()
});
