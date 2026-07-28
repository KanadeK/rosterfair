import test from "node:test";
import assert from "node:assert/strict";
import {
  ScenarioValidationError,
  constraintTypes,
  validateScenario
} from "../src/schema.js";
import { loadExample } from "./helpers.js";

test("normalizes names, defaults, and hard/soft metadata", () => {
  const scenario = validateScenario({
    participants: [{ id: "a" }, { id: "b" }],
    groups: [{ id: "g", capacity: 2 }],
    constraints: [
      { id: "pair", type: "together", members: ["a", "b"] },
      {
        id: "wish",
        type: "prefer-together",
        members: ["a", "b"],
        weight: 2
      }
    ]
  });
  assert.equal(scenario.version, 1);
  assert.equal(scenario.participants[0].name, "a");
  assert.equal(scenario.groups[0].name, "g");
  assert.equal(scenario.constraints[0].hard, true);
  assert.equal(scenario.constraints[1].hard, false);
  assert.equal(scenario.options.iterations, 12000);
});

test("all committed examples validate", () => {
  for (const name of [
    "classroom",
    "impossible",
    "volunteers",
    "wedding",
    "workshop"
  ]) {
    assert.doesNotThrow(() => loadExample(name));
  }
});

test("rejects duplicate participant ids and insufficient capacity", () => {
  assert.throws(
    () =>
      validateScenario({
        participants: [{ id: "same" }, { id: "same" }],
        groups: [{ id: "g", capacity: 1 }]
      }),
    (error) => {
      assert(error instanceof ScenarioValidationError);
      assert(error.issues.some((entry) => entry.message.includes("duplicates id")));
      assert(
        error.issues.some((entry) => entry.message.includes("total seats"))
      );
      return true;
    }
  );
});

test("rejects unknown references", () => {
  assert.throws(
    () =>
      validateScenario({
        participants: [{ id: "a" }],
        groups: [{ id: "g", capacity: 1 }],
        constraints: [
          { id: "lost", type: "fixed", member: "missing", group: "elsewhere" }
        ]
      }),
    (error) => {
      assert.equal(error.issues.length, 2);
      assert(error.issues.every((entry) => entry.message.includes("unknown")));
      return true;
    }
  );
});

test("requires numeric attributes used by balance", () => {
  assert.throws(
    () =>
      validateScenario({
        participants: [
          { id: "a", attributes: { score: "high" } },
          { id: "b", attributes: { score: 2 } }
        ],
        groups: [{ id: "g", capacity: 2 }],
        constraints: [
          { id: "balance", type: "balance", attribute: "score", weight: 1 }
        ]
      }),
    /validation failed/
  );
});

test("publishes the supported constraint vocabulary", () => {
  assert(constraintTypes.hard.includes("attribute-limit"));
  assert(constraintTypes.soft.includes("spread"));
  assert(!constraintTypes.soft.includes("fixed"));
});
