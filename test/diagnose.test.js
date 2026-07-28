import test from "node:test";
import assert from "node:assert/strict";
import {
  diagnoseScenario,
  findIrreducibleConflict,
  testConstraintRemoval
} from "../src/diagnose.js";
import { validateScenario } from "../src/schema.js";
import { loadExample } from "./helpers.js";

test("explains an oversized together block before search", () => {
  const diagnosis = diagnoseScenario(loadExample("impossible"));
  assert.equal(diagnosis.status, "infeasible");
  assert(
    diagnosis.conflicts.some(
      (conflict) => conflict.code === "together_block_too_large"
    )
  );
  assert(diagnosis.suggestions.some((value) => value.includes("capacity")));
});

test("detects a direct together/apart contradiction", () => {
  const scenario = validateScenario({
    participants: [{ id: "a" }, { id: "b" }],
    groups: [
      { id: "one", capacity: 1 },
      { id: "two", capacity: 1 }
    ],
    constraints: [
      { id: "join", type: "together", members: ["a", "b"] },
      { id: "split", type: "apart", members: ["a", "b"] }
    ]
  });
  const diagnosis = diagnoseScenario(scenario);
  assert.equal(diagnosis.conflicts[0].code, "together_apart_conflict");
  assert.deepEqual(diagnosis.conflicts[0].members, ["a", "b"]);
});

test("finds the hard rule responsible for a non-structural conflict", () => {
  const scenario = validateScenario({
    participants: ["a", "b", "c", "d"].map((id) => ({ id })),
    groups: ["one", "two", "three"].map((id) => ({ id, capacity: 4 })),
    constraints: [
      {
        id: "all-different",
        type: "apart",
        members: ["a", "b", "c", "d"]
      },
      {
        id: "harmless",
        type: "prefer-together",
        members: ["a", "b"],
        weight: 1
      }
    ]
  });
  const core = findIrreducibleConflict(scenario);
  assert.deepEqual(core.map((constraint) => constraint.id), ["all-different"]);
  assert.equal(testConstraintRemoval(scenario, "all-different").status, "solved");
});

test("reports a feasible scenario without invented warnings", () => {
  const diagnosis = diagnoseScenario(loadExample("classroom"));
  assert.equal(diagnosis.status, "feasible");
  assert.deepEqual(diagnosis.conflicts, []);
  assert.deepEqual(diagnosis.suggestions, []);
});
