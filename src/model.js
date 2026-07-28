class UnionFind {
  constructor(size) {
    this.parent = Array.from({ length: size }, (_, index) => index);
    this.rank = Array(size).fill(0);
  }

  find(value) {
    if (this.parent[value] !== value) {
      this.parent[value] = this.find(this.parent[value]);
    }
    return this.parent[value];
  }

  union(left, right) {
    let leftRoot = this.find(left);
    let rightRoot = this.find(right);
    if (leftRoot === rightRoot) {
      return;
    }
    if (this.rank[leftRoot] < this.rank[rightRoot]) {
      [leftRoot, rightRoot] = [rightRoot, leftRoot];
    }
    this.parent[rightRoot] = leftRoot;
    if (this.rank[leftRoot] === this.rank[rightRoot]) {
      this.rank[leftRoot] += 1;
    }
  }
}

function pairKey(left, right) {
  return left < right ? `${left}\u0000${right}` : `${right}\u0000${left}`;
}

function intersect(left, right) {
  return new Set([...left].filter((value) => right.has(value)));
}

export function buildModel(scenario) {
  const participantIndexById = new Map(
    scenario.participants.map((participant, index) => [participant.id, index])
  );
  const groupIndexById = new Map(
    scenario.groups.map((group, index) => [group.id, index])
  );
  const unionFind = new UnionFind(scenario.participants.length);

  for (const constraint of scenario.constraints) {
    if (constraint.type !== "together") {
      continue;
    }
    const [first, ...rest] = constraint.members;
    const firstIndex = participantIndexById.get(first);
    for (const member of rest) {
      unionFind.union(firstIndex, participantIndexById.get(member));
    }
  }

  const membersByRoot = new Map();
  for (let participantIndex = 0; participantIndex < scenario.participants.length; participantIndex += 1) {
    const root = unionFind.find(participantIndex);
    const members = membersByRoot.get(root) ?? [];
    members.push(participantIndex);
    membersByRoot.set(root, members);
  }

  const blocks = [...membersByRoot.values()]
    .map((members) => ({
      members: [...members].sort(
        (left, right) =>
          scenario.participants[left].id.localeCompare(
            scenario.participants[right].id
          )
      ),
      size: members.length
    }))
    .sort((left, right) => {
      const leftId = scenario.participants[left.members[0]].id;
      const rightId = scenario.participants[right.members[0]].id;
      return leftId.localeCompare(rightId);
    })
    .map((block, index) => ({ ...block, id: `block-${index + 1}` }));

  const participantBlock = Array(scenario.participants.length).fill(-1);
  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
    for (const participantIndex of blocks[blockIndex].members) {
      participantBlock[participantIndex] = blockIndex;
    }
  }

  const allGroups = new Set(scenario.groups.map((_, index) => index));
  const domains = blocks.map(() => new Set(allGroups));
  const domainConstraintIds = blocks.map(() => []);

  for (const constraint of scenario.constraints) {
    if (constraint.type !== "fixed" && constraint.type !== "allowed") {
      continue;
    }
    const participantIndex = participantIndexById.get(constraint.member);
    const blockIndex = participantBlock[participantIndex];
    const allowed =
      constraint.type === "fixed"
        ? new Set([groupIndexById.get(constraint.group)])
        : new Set(constraint.groups.map((group) => groupIndexById.get(group)));
    domains[blockIndex] = intersect(domains[blockIndex], allowed);
    domainConstraintIds[blockIndex].push(constraint.id);
  }

  const apart = blocks.map(() => new Set());
  const apartConstraintIds = new Map();
  const sameBlockApart = [];
  for (const constraint of scenario.constraints) {
    if (constraint.type !== "apart") {
      continue;
    }
    for (let leftIndex = 0; leftIndex < constraint.members.length; leftIndex += 1) {
      for (
        let rightIndex = leftIndex + 1;
        rightIndex < constraint.members.length;
        rightIndex += 1
      ) {
        const leftParticipant = participantIndexById.get(
          constraint.members[leftIndex]
        );
        const rightParticipant = participantIndexById.get(
          constraint.members[rightIndex]
        );
        const leftBlock = participantBlock[leftParticipant];
        const rightBlock = participantBlock[rightParticipant];
        if (leftBlock === rightBlock) {
          sameBlockApart.push({
            constraintId: constraint.id,
            blockIndex: leftBlock,
            members: [
              constraint.members[leftIndex],
              constraint.members[rightIndex]
            ]
          });
          continue;
        }
        apart[leftBlock].add(rightBlock);
        apart[rightBlock].add(leftBlock);
        const key = pairKey(leftBlock, rightBlock);
        const ids = apartConstraintIds.get(key) ?? [];
        ids.push(constraint.id);
        apartConstraintIds.set(key, ids);
      }
    }
  }

  const limits = scenario.constraints
    .filter((constraint) => constraint.type === "attribute-limit")
    .map((constraint) => {
      const applicableGroups = new Set(
        (constraint.groups ?? scenario.groups.map((group) => group.id)).map(
          (group) => groupIndexById.get(group)
        )
      );
      const contributions = blocks.map((block) =>
        block.members.reduce((total, participantIndex) => {
          const value =
            scenario.participants[participantIndex].attributes[
              constraint.attribute
            ];
          return total + (value === constraint.equals ? 1 : 0);
        }, 0)
      );
      return { constraint, applicableGroups, contributions };
    });

  return {
    scenario,
    participantIndexById,
    groupIndexById,
    participantBlock,
    blocks,
    domains,
    domainConstraintIds,
    apart,
    apartConstraintIds,
    sameBlockApart,
    limits
  };
}

export function expandAssignment(model, assignment) {
  const participantGroups = Array(model.scenario.participants.length).fill(-1);
  for (let blockIndex = 0; blockIndex < model.blocks.length; blockIndex += 1) {
    for (const participantIndex of model.blocks[blockIndex].members) {
      participantGroups[participantIndex] = assignment[blockIndex];
    }
  }
  return participantGroups;
}

export function groupsFromAssignment(model, assignment) {
  const participantGroups = expandAssignment(model, assignment);
  return model.scenario.groups.map((group, groupIndex) => ({
    id: group.id,
    name: group.name,
    capacity: group.capacity,
    members: model.scenario.participants
      .filter((_, participantIndex) => participantGroups[participantIndex] === groupIndex)
      .map((participant) => ({
        id: participant.id,
        name: participant.name,
        attributes: { ...participant.attributes }
      }))
  }));
}

export function hardViolations(model, assignment) {
  const violations = [];
  const groupLoads = Array(model.scenario.groups.length).fill(0);

  for (let blockIndex = 0; blockIndex < model.blocks.length; blockIndex += 1) {
    const groupIndex = assignment[blockIndex];
    if (!Number.isInteger(groupIndex) || !model.scenario.groups[groupIndex]) {
      violations.push({
        code: "unassigned",
        block: model.blocks[blockIndex].id,
        message: `${model.blocks[blockIndex].id} has no valid group`
      });
      continue;
    }
    if (!model.domains[blockIndex].has(groupIndex)) {
      violations.push({
        code: "domain",
        block: model.blocks[blockIndex].id,
        constraints: model.domainConstraintIds[blockIndex],
        message: `${model.blocks[blockIndex].id} is assigned outside its allowed groups`
      });
    }
    groupLoads[groupIndex] += model.blocks[blockIndex].size;
  }

  for (let groupIndex = 0; groupIndex < model.scenario.groups.length; groupIndex += 1) {
    if (groupLoads[groupIndex] > model.scenario.groups[groupIndex].capacity) {
      violations.push({
        code: "capacity",
        group: model.scenario.groups[groupIndex].id,
        message: `${model.scenario.groups[groupIndex].id} has ${groupLoads[groupIndex]} people but capacity ${model.scenario.groups[groupIndex].capacity}`
      });
    }
  }

  for (let leftBlock = 0; leftBlock < model.blocks.length; leftBlock += 1) {
    for (const rightBlock of model.apart[leftBlock]) {
      if (
        leftBlock < rightBlock &&
        assignment[leftBlock] === assignment[rightBlock]
      ) {
        violations.push({
          code: "apart",
          constraints:
            model.apartConstraintIds.get(pairKey(leftBlock, rightBlock)) ?? [],
          message: `${model.blocks[leftBlock].id} and ${model.blocks[rightBlock].id} must be apart`
        });
      }
    }
  }

  for (const limit of model.limits) {
    const counts = Array(model.scenario.groups.length).fill(0);
    for (let blockIndex = 0; blockIndex < model.blocks.length; blockIndex += 1) {
      const groupIndex = assignment[blockIndex];
      if (Number.isInteger(groupIndex)) {
        counts[groupIndex] += limit.contributions[blockIndex];
      }
    }
    for (const groupIndex of limit.applicableGroups) {
      if (counts[groupIndex] > limit.constraint.max) {
        violations.push({
          code: "attribute-limit",
          constraint: limit.constraint.id,
          group: model.scenario.groups[groupIndex].id,
          message: `${limit.constraint.id} allows at most ${limit.constraint.max} matching participants in ${model.scenario.groups[groupIndex].id}, found ${counts[groupIndex]}`
        });
      }
    }
  }

  for (const conflict of model.sameBlockApart) {
    violations.push({
      code: "together-apart",
      constraint: conflict.constraintId,
      members: conflict.members,
      message: `${conflict.members.join(" and ")} are forced together and apart`
    });
  }
  return violations;
}

export function structuralConflicts(model) {
  const conflicts = [];
  if (model.sameBlockApart.length > 0) {
    for (const conflict of model.sameBlockApart) {
      conflicts.push({
        code: "together_apart_conflict",
        constraints: [conflict.constraintId],
        members: conflict.members,
        message: `${conflict.members.join(" and ")} belong to one together block but are also constrained apart`,
        suggestion: "Remove or soften either the together rule or the apart rule."
      });
    }
  }

  for (let blockIndex = 0; blockIndex < model.blocks.length; blockIndex += 1) {
    const domain = model.domains[blockIndex];
    const memberIds = model.blocks[blockIndex].members.map(
      (participantIndex) => model.scenario.participants[participantIndex].id
    );
    if (domain.size === 0) {
      conflicts.push({
        code: "empty_domain",
        constraints: model.domainConstraintIds[blockIndex],
        members: memberIds,
        message: `${memberIds.join(", ")} have no group allowed by all fixed/allowed rules`,
        suggestion: "Widen an allowed rule or remove one conflicting fixed assignment."
      });
      continue;
    }
    const maximumCapacity = Math.max(
      ...[...domain].map(
        (groupIndex) => model.scenario.groups[groupIndex].capacity
      )
    );
    if (model.blocks[blockIndex].size > maximumCapacity) {
      conflicts.push({
        code: "together_block_too_large",
        constraints: model.domainConstraintIds[blockIndex],
        members: memberIds,
        message: `Together block of ${model.blocks[blockIndex].size} people cannot fit its largest allowed group (${maximumCapacity})`,
        suggestion: "Increase an allowed group capacity or split the together rule."
      });
    }
  }

  for (let groupIndex = 0; groupIndex < model.scenario.groups.length; groupIndex += 1) {
    const forcedBlocks = model.blocks
      .map((block, blockIndex) => ({ block, blockIndex }))
      .filter(({ blockIndex }) => {
        const domain = model.domains[blockIndex];
        return domain.size === 1 && domain.has(groupIndex);
      });
    const forcedLoad = forcedBlocks.reduce(
      (total, { block }) => total + block.size,
      0
    );
    const group = model.scenario.groups[groupIndex];
    if (forcedLoad > group.capacity) {
      conflicts.push({
        code: "forced_capacity_overflow",
        constraints: [
          ...new Set(
            forcedBlocks.flatMap(
              ({ blockIndex }) => model.domainConstraintIds[blockIndex]
            )
          )
        ],
        group: group.id,
        message: `${forcedLoad} people are forced into ${group.id}, which has capacity ${group.capacity}`,
        suggestion: "Move one fixed participant, widen an allowed rule, or increase capacity."
      });
    }
  }

  for (const limit of model.limits) {
    for (let blockIndex = 0; blockIndex < model.blocks.length; blockIndex += 1) {
      const contribution = limit.contributions[blockIndex];
      if (contribution <= limit.constraint.max) {
        continue;
      }
      const domain = model.domains[blockIndex];
      if (
        domain.size > 0 &&
        [...domain].every((groupIndex) => limit.applicableGroups.has(groupIndex))
      ) {
        conflicts.push({
          code: "together_block_exceeds_attribute_limit",
          constraints: [limit.constraint.id],
          members: model.blocks[blockIndex].members.map(
            (participantIndex) => model.scenario.participants[participantIndex].id
          ),
          message: `A together block contributes ${contribution} matches to ${limit.constraint.id}, whose maximum is ${limit.constraint.max}`,
          suggestion: "Split the together block or raise the attribute limit."
        });
      }
    }
  }

  return conflicts;
}

export function assignmentPairKeys(model, assignment) {
  const groups = groupsFromAssignment(model, assignment);
  const keys = [];
  for (const group of groups) {
    for (let left = 0; left < group.members.length; left += 1) {
      for (let right = left + 1; right < group.members.length; right += 1) {
        keys.push(pairKey(group.members[left].id, group.members[right].id));
      }
    }
  }
  return keys;
}

export function makePairKey(left, right) {
  return pairKey(left, right);
}
