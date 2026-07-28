import { expandAssignment, makePairKey } from "./model.js";

function pairwiseMembers(members, callback) {
  for (let left = 0; left < members.length; left += 1) {
    for (let right = left + 1; right < members.length; right += 1) {
      callback(members[left], members[right]);
    }
  }
}

export function historyPairCounts(scenario) {
  const counts = new Map();
  for (const round of scenario.history) {
    for (const members of round.groups) {
      pairwiseMembers(members, (left, right) => {
        const key = makePairKey(left, right);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      });
    }
  }
  return counts;
}

export function scoreAssignment(model, assignment, priorPairCounts) {
  const { scenario } = model;
  const participantGroups = expandAssignment(model, assignment);
  const groupMembers = scenario.groups.map(() => []);
  for (let participantIndex = 0; participantIndex < participantGroups.length; participantIndex += 1) {
    groupMembers[participantGroups[participantIndex]].push(participantIndex);
  }

  const components = {
    preferTogether: 0,
    preferApart: 0,
    preferGroup: 0,
    balance: 0,
    spread: 0,
    repeats: 0
  };

  for (const constraint of scenario.constraints) {
    switch (constraint.type) {
      case "prefer-together": {
        const groups = new Set(
          constraint.members.map(
            (member) =>
              participantGroups[model.participantIndexById.get(member)]
          )
        );
        components.preferTogether += (groups.size - 1) * constraint.weight;
        break;
      }
      case "prefer-apart": {
        pairwiseMembers(constraint.members, (left, right) => {
          const leftGroup =
            participantGroups[model.participantIndexById.get(left)];
          const rightGroup =
            participantGroups[model.participantIndexById.get(right)];
          if (leftGroup === rightGroup) {
            components.preferApart += constraint.weight;
          }
        });
        break;
      }
      case "prefer-group": {
        const groupIndex =
          participantGroups[model.participantIndexById.get(constraint.member)];
        const accepted = new Set(
          constraint.groups.map((group) => model.groupIndexById.get(group))
        );
        if (!accepted.has(groupIndex)) {
          components.preferGroup += constraint.weight;
        }
        break;
      }
      case "balance": {
        const values = scenario.participants.map(
          (participant) => participant.attributes[constraint.attribute]
        );
        const globalMean =
          values.reduce((total, value) => total + value, 0) / values.length;
        const range = Math.max(...values) - Math.min(...values);
        if (range > 0) {
          const normalizedDeviation = groupMembers.reduce(
            (total, members) => {
              if (members.length === 0) {
                return total;
              }
              const mean =
                members.reduce(
                  (sum, participantIndex) => sum + values[participantIndex],
                  0
                ) / members.length;
              return total + Math.abs(mean - globalMean) / range;
            },
            0
          );
          components.balance +=
            (normalizedDeviation / scenario.groups.length) * constraint.weight;
        }
        break;
      }
      case "spread": {
        const categoryTotals = new Map();
        for (const participant of scenario.participants) {
          const category = String(
            participant.attributes[constraint.attribute] ?? "(missing)"
          );
          categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + 1);
        }
        let deviation = 0;
        for (let groupIndex = 0; groupIndex < groupMembers.length; groupIndex += 1) {
          const counts = new Map();
          for (const participantIndex of groupMembers[groupIndex]) {
            const category = String(
              scenario.participants[participantIndex].attributes[
                constraint.attribute
              ] ?? "(missing)"
            );
            counts.set(category, (counts.get(category) ?? 0) + 1);
          }
          for (const [category, total] of categoryTotals) {
            const expected =
              (total * groupMembers[groupIndex].length) /
              scenario.participants.length;
            deviation += Math.abs((counts.get(category) ?? 0) - expected);
          }
        }
        components.spread +=
          (deviation / Math.max(1, scenario.participants.length * 2)) *
          constraint.weight;
        break;
      }
      default:
        break;
    }
  }

  let repeatedPairs = 0;
  let repeatedPairInstances = 0;
  for (const members of groupMembers) {
    pairwiseMembers(members, (leftIndex, rightIndex) => {
      const key = makePairKey(
        scenario.participants[leftIndex].id,
        scenario.participants[rightIndex].id
      );
      const previous = priorPairCounts.get(key) ?? 0;
      if (previous > 0) {
        repeatedPairs += 1;
        repeatedPairInstances += previous;
        components.repeats += previous * scenario.options.repeatWeight;
      }
    });
  }

  const total = Object.values(components).reduce(
    (sum, component) => sum + component,
    0
  );
  return {
    total,
    components,
    repeatedPairs,
    repeatedPairInstances
  };
}
