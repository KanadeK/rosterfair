import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { root } from "./helpers.js";

const cli = path.join(root, "bin", "rosterfair.js");

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: "utf8",
    shell: false
  });
}

test("help and version are executable", () => {
  const help = run(["--help"]);
  assert.equal(help.status, 0);
  assert(help.stdout.includes("Exit codes:"));
  const version = run(["--version"]);
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), "0.1.0");
});

test("check returns zero for a feasible example", () => {
  const result = run(["check", "examples/classroom.json"]);
  assert.equal(result.status, 0, result.stderr);
  assert(result.stdout.startsWith("OK Riverside classroom tables"));
});

test("explain returns exit 3 and a repair for proven infeasibility", () => {
  const result = run(["explain", "examples/impossible.json"]);
  assert.equal(result.status, 3);
  assert(result.stdout.includes("structural conflict"));
  assert(result.stdout.includes("Suggested repairs"));
});

test("solve emits machine-readable JSON", () => {
  const result = run([
    "solve",
    "examples/volunteers.json",
    "--iterations",
    "0",
    "--format",
    "json"
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, "solved");
});

test("malformed JSON returns validation exit 2", () => {
  const temporary = mkdtempSync(path.join(os.tmpdir(), "rosterfair-test-"));
  const file = path.join(temporary, "broken.json");
  writeFileSync(file, "{not-json", "utf8");
  try {
    const result = run(["check", file]);
    assert.equal(result.status, 2);
    assert(result.stderr.includes("invalid JSON"));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test("unknown commands return usage exit 1 without a stack trace", () => {
  const result = run(["frobnicate"]);
  assert.equal(result.status, 1);
  assert(result.stderr.includes("unknown command"));
  assert(!result.stderr.includes("at main"));
});
