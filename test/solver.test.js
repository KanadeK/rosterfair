import test from "node:test";
import assert from "node:assert/strict";
import { validateScenario } from "../src/schema.js";
import {
  findFeasibleAssignment,
  solveScenario
} from "../src/solver.js";
import { groupOf, loadExample } from "./helpers.js";

test("solves the classroom example while respecting hard rules", () => {
  const scenario = loadExample("classroom");
  const result = solveScenario(scenario, { iterations: 4000 });
  assert.equal(result.status, "solved");
  const round = result.rounds[0];
  assert.equal(groupOf(round, "kai"), "front-left");
  assert(["front-left", "front-right"].includes(groupOf(round, "ben")));
  assert.notEqual(groupOf(round, "aisha"), groupOf(round, "dina"));
  assert.notEqual(groupOf(round, "gabe"), groupOf(round, "jules"));
  assert.equal(
    round.groups.reduce((total, group) => total + group.members.length, 0),
    scenario.participants.length
  );
});

test("keeps together blocks intact", () => {
  const result = solveScenario(loadExample("wedding"), { iterations: 3000 });
  assert.equal(result.status, "solved");
  const round = result.rounds[0];
  assert.equal(groupOf(round, "amy"), groupOf(round, "bo"));
  assert.equal(groupOf(round, "cleo"), groupOf(round, "dev"));
  assert.equal(groupOf(round, "elsa"), "cedar");
});

test("is byte-for-byte deterministic for a fixed seed and options", () => {
  const scenario = loadExample("workshop");
  const first = solveScenario(scenario, { rounds: 2, iterations: 2500 });
  const second = solveScenario(scenario, { rounds: 2, iterations: 2500 });
  assert.deepEqual(second, first);
});

test("multi-round pairing can avoid repeats when a zero-repeat schedule exists", () => {
  const scenario = validateScenario({
    name: "Six people, three pair rounds",
    seed: "round-robin",
    rounds: 3,
    participants: ["a", "b", "c", "d", "e", "f"].map((id) => ({ id })),
    groups: ["one", "two", "three"].map((id) => ({ id, capacity: 2 })),
    options: { iterations: 20000, repeatWeight: 20 }
  });
  const result = solveScenario(scenario);
  assert.equal(result.status, "solved");
  assert.equal(result.rounds.length, 3);
  assert.equal(result.metrics.repeatedPairs, 0);
});

test("history contributes to repeat-pair metrics and score", () => {
  const scenario = validateScenario({
    seed: "history",
    participants: [{ id: "a" }, { id: "b" }],
    groups: [{ id: "only", capacity: 2 }],
    history: [{ groups: [["a", "b"]] }],
    options: { iterations: 0, repeatWeight: 7 }
  });
  const result = solveScenario(scenario);
  assert.equal(result.rounds[0].metrics.repeatedPairs, 1);
  assert.equal(result.rounds[0].score.components.repeats, 7);
});

test("distinguishes search exhaustion from proven infeasibility", () => {
  const scenario = loadExample("classroom");
  const result = findFeasibleAssignment(scenario, { maxSearchNodes: 1 });
  assert.equal(result.status, "search-limit");
  assert.equal(result.limited, true);
});

test("proves a four-way apart rule cannot fit three groups", () => {
  const scenario = validateScenario({
    participants: ["a", "b", "c", "d"].map((id) => ({ id })),
    groups: ["one", "two", "three"].map((id) => ({ id, capacity: 4 })),
    constraints: [
      {
        id: "all-different",
        type: "apart",
        members: ["a", "b", "c", "d"]
      }
    ],
    options: { maxSearchNodes: 100000 }
  });
  const result = findFeasibleAssignment(scenario);
  assert.equal(result.status, "infeasible");
  assert.equal(result.limited, false);
});

test("zero optimization iterations still returns a verified feasible solution", () => {
  const result = solveScenario(loadExample("volunteers"), { iterations: 0 });
  assert.equal(result.status, "solved");
  assert.equal(result.rounds[0].groups.length, 3);
});
