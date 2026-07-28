import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { diagnoseScenario } from "./diagnose.js";
import { renderCsv, renderHtml, renderJson } from "./report.js";
import {
  ScenarioValidationError,
  validateScenario
} from "./schema.js";
import { findFeasibleAssignment, solveScenario } from "./solver.js";
import { VERSION } from "./version.js";

const HELP = `RosterFair ${VERSION}
Explainable, reproducible group and seating assignments.

Usage:
  rosterfair solve <scenario.json> [--rounds N] [--seed TEXT]
                    [--iterations N] [--max-search-nodes N]
                    [--format json|csv|html] [--out PATH]
  rosterfair check <scenario.json>
  rosterfair explain <scenario.json> [--json]
  rosterfair demo [wedding|classroom|workshop|volunteers] [--out PATH]
  rosterfair --version

Exit codes:
  0  success / feasible
  1  unexpected runtime or I/O failure
  2  invalid input or CLI usage
  3  hard constraints proven infeasible
  4  search budget exhausted; infeasibility was not proven
`;

function parseArguments(args) {
  const positional = [];
  const flags = new Map();
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (!value.startsWith("--")) {
      positional.push(value);
      continue;
    }
    const [rawName, inline] = value.slice(2).split("=", 2);
    if (inline !== undefined) {
      flags.set(rawName, inline);
      continue;
    }
    if (rawName === "json" || rawName === "help" || rawName === "version") {
      flags.set(rawName, true);
      continue;
    }
    const next = args[index + 1];
    if (next === undefined || next.startsWith("--")) {
      throw new Error(`--${rawName} requires a value`);
    }
    flags.set(rawName, next);
    index += 1;
  }
  return { positional, flags };
}

function positiveInteger(value, flag, { allowZero = false } = {}) {
  const number = Number(value);
  if (
    !Number.isInteger(number) ||
    (allowZero ? number < 0 : number <= 0)
  ) {
    throw new Error(
      `${flag} must be ${allowZero ? "a non-negative" : "a positive"} integer`
    );
  }
  return number;
}

async function loadScenario(file) {
  let raw;
  try {
    raw = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ScenarioValidationError([
        { path: "$", message: `invalid JSON: ${error.message}` }
      ]);
    }
    throw error;
  }
  return validateScenario(raw);
}

function inferFormat(outputPath, requested) {
  if (requested) {
    if (!["json", "csv", "html"].includes(requested)) {
      throw new Error("--format must be json, csv, or html");
    }
    return requested;
  }
  const extension = outputPath ? path.extname(outputPath).toLowerCase() : "";
  if (extension === ".csv") return "csv";
  if (extension === ".html" || extension === ".htm") return "html";
  return "json";
}

async function emit(content, outputPath, stdout) {
  if (!outputPath) {
    stdout.write(content);
    return;
  }
  const resolved = path.resolve(outputPath);
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, content, "utf8");
  stdout.write(`Wrote ${resolved}\n`);
}

function renderByFormat(format, result, scenario) {
  if (format === "csv") return renderCsv(result);
  if (format === "html") return renderHtml(result, scenario);
  return renderJson(result);
}

function printValidation(error, stderr) {
  stderr.write(`${error.message}\n`);
  for (const entry of error.issues) {
    stderr.write(`  - ${entry.path}: ${entry.message}\n`);
  }
}

function printDiagnosis(diagnosis, stream) {
  stream.write(`${diagnosis.summary}\n`);
  for (const conflict of diagnosis.conflicts) {
    stream.write(
      `  - [${conflict.code}] ${conflict.message ?? conflict.constraint}\n`
    );
  }
  if (diagnosis.suggestions.length > 0) {
    stream.write("Suggested repairs:\n");
    for (const suggestion of diagnosis.suggestions) {
      stream.write(`  - ${suggestion}\n`);
    }
  }
}

async function solveCommand(file, flags, io) {
  if (!file) throw new Error("solve requires a scenario JSON path");
  const scenario = await loadScenario(path.resolve(file));
  const rounds = flags.has("rounds")
    ? positiveInteger(flags.get("rounds"), "--rounds")
    : scenario.rounds;
  const iterations = flags.has("iterations")
    ? positiveInteger(flags.get("iterations"), "--iterations", {
        allowZero: true
      })
    : scenario.options.iterations;
  const maxSearchNodes = flags.has("max-search-nodes")
    ? positiveInteger(flags.get("max-search-nodes"), "--max-search-nodes")
    : scenario.options.maxSearchNodes;
  const seed = flags.get("seed") ?? scenario.seed;
  const outputPath = flags.get("out");
  const format = inferFormat(outputPath, flags.get("format"));
  const result = solveScenario(scenario, {
    rounds,
    seed,
    iterations,
    maxSearchNodes
  });
  await emit(renderByFormat(format, result, scenario), outputPath, io.stdout);
  if (result.status === "solved") return 0;
  const diagnosis = diagnoseScenario(scenario, result);
  printDiagnosis(diagnosis, io.stderr);
  return result.status === "search-limit" ? 4 : 3;
}

async function checkCommand(file, io) {
  if (!file) throw new Error("check requires a scenario JSON path");
  const scenario = await loadScenario(path.resolve(file));
  const result = findFeasibleAssignment(scenario);
  if (result.status === "solved") {
    io.stdout.write(
      `OK ${scenario.name}: ${scenario.participants.length} participants, ${scenario.groups.length} groups, ${scenario.constraints.length} rules; feasible in ${result.nodes} search nodes.\n`
    );
    return 0;
  }
  const diagnosis = diagnoseScenario(scenario, result);
  printDiagnosis(diagnosis, io.stderr);
  return result.status === "search-limit" ? 4 : 3;
}

async function explainCommand(file, flags, io) {
  if (!file) throw new Error("explain requires a scenario JSON path");
  const scenario = await loadScenario(path.resolve(file));
  const diagnosis = diagnoseScenario(scenario);
  if (flags.get("json")) {
    io.stdout.write(`${JSON.stringify(diagnosis, null, 2)}\n`);
  } else {
    printDiagnosis(diagnosis, io.stdout);
  }
  if (diagnosis.status === "feasible") return 0;
  return diagnosis.status === "search-limit" ? 4 : 3;
}

async function demoCommand(name, flags, io) {
  const demo = name ?? "workshop";
  if (!["wedding", "classroom", "workshop", "volunteers"].includes(demo)) {
    throw new Error(`unknown demo "${demo}"`);
  }
  const examplesDirectory = fileURLToPath(new URL("../examples/", import.meta.url));
  const scenario = await loadScenario(path.join(examplesDirectory, `${demo}.json`));
  const result = solveScenario(scenario);
  const outputPath = flags.get("out") ?? `${demo}-rosterfair-report.html`;
  await emit(renderHtml(result, scenario), outputPath, io.stdout);
  return result.status === "solved" ? 0 : 3;
}

export async function main(
  args,
  io = { stdout: process.stdout, stderr: process.stderr }
) {
  try {
    const { positional, flags } = parseArguments(args);
    if (
      flags.get("help") ||
      positional[0] === "help" ||
      args.length === 0
    ) {
      io.stdout.write(HELP);
      return 0;
    }
    if (flags.get("version") || positional[0] === "version") {
      io.stdout.write(`${VERSION}\n`);
      return 0;
    }
    const [command, target] = positional;
    switch (command) {
      case "solve":
        return await solveCommand(target, flags, io);
      case "check":
        return await checkCommand(target, io);
      case "explain":
        return await explainCommand(target, flags, io);
      case "demo":
        return await demoCommand(target, flags, io);
      default:
        throw new Error(`unknown command "${command}"\n\n${HELP}`);
    }
  } catch (error) {
    if (error instanceof ScenarioValidationError) {
      printValidation(error, io.stderr);
      return 2;
    }
    io.stderr.write(`${error.message}\n`);
    return error.code === "ENOENT" ? 2 : 1;
  }
}
