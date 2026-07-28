import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderCsv, renderHtml } from "../src/report.js";
import { validateScenario } from "../src/schema.js";
import { solveScenario } from "../src/solver.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const examples = ["classroom", "volunteers", "wedding", "workshop"];

for (const name of examples) {
  const raw = JSON.parse(
    await readFile(path.join(root, "examples", `${name}.json`), "utf8")
  );
  const scenario = validateScenario(raw);
  const result = solveScenario(scenario, {
    iterations: Math.min(scenario.options.iterations, 8000)
  });
  if (result.status !== "solved") {
    throw new Error(`${name} did not solve: ${JSON.stringify(result.diagnostics)}`);
  }
  const assigned = result.rounds[0].groups.reduce(
    (total, group) => total + group.members.length,
    0
  );
  if (assigned !== scenario.participants.length) {
    throw new Error(`${name} assigned ${assigned}/${scenario.participants.length}`);
  }
  if (!renderHtml(result, scenario).includes("<!doctype html>")) {
    throw new Error(`${name} HTML report was not generated`);
  }
  if (!renderCsv(result).startsWith("round,group_id")) {
    throw new Error(`${name} CSV report was not generated`);
  }
  process.stdout.write(
    `PASS ${name}: ${scenario.participants.length} people, ${result.rounds.length} round(s), score ${result.rounds.at(-1).score.total}\n`
  );
}

const impossibleRaw = JSON.parse(
  await readFile(path.join(root, "examples", "impossible.json"), "utf8")
);
const impossible = validateScenario(impossibleRaw);
const impossibleResult = solveScenario(impossible);
if (impossibleResult.status !== "infeasible") {
  throw new Error(`impossible example returned ${impossibleResult.status}`);
}
process.stdout.write(
  `PASS impossible: rejected with ${impossibleResult.diagnostics[0].code}\n`
);
