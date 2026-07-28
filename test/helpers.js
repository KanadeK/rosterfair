import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateScenario } from "../src/schema.js";

export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

export function loadExample(name) {
  const raw = JSON.parse(
    readFileSync(path.join(root, "examples", `${name}.json`), "utf8")
  );
  return validateScenario(raw);
}

export function groupOf(round, participantId) {
  return round.groups.find((group) =>
    group.members.some((member) => member.id === participantId)
  )?.id;
}
