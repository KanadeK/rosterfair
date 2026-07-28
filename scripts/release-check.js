import { readFile, readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VERSION } from "../src/version.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

function run(command, args) {
  return spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    shell: false
  });
}

const packageJson = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8")
);
const packageLock = JSON.parse(
  await readFile(path.join(root, "package-lock.json"), "utf8")
);
if (packageJson.version !== VERSION) {
  failures.push(
    `package.json version ${packageJson.version} does not match src/version.js ${VERSION}`
  );
}
if (packageLock.version !== VERSION) {
  failures.push(
    `package-lock.json version ${packageLock.version} does not match ${VERSION}`
  );
}

const requiredFiles = [
  ".github/workflows/ci.yml",
  "CHANGELOG.md",
  "CODE_OF_CONDUCT.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "README.md",
  "SECURITY.md",
  "docs/algorithm.md",
  "docs/schema.md",
  "docs/troubleshooting.md",
  "schema/rosterfair.schema.json"
];
for (const file of requiredFiles) {
  try {
    await readFile(path.join(root, file));
  } catch {
    failures.push(`required release file is missing: ${file}`);
  }
}

const secretPatterns = [
  { name: "private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "GitHub token", pattern: /\b(?:ghp|github_pat)_[A-Za-z0-9_]{20,}\b/ },
  { name: "OpenAI key", pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ }
];

const ignoredDirectories = new Set([".git", "node_modules", "release"]);
let scanned = 0;
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await scan(target);
      continue;
    }
    if (!entry.isFile()) continue;
    const content = await readFile(target);
    if (content.includes(0)) continue;
    const text = content.toString("utf8");
    scanned += 1;
    for (const secret of secretPatterns) {
      if (secret.pattern.test(text)) {
        failures.push(
          `${secret.name} pattern found in ${path.relative(root, target)}`
        );
      }
    }
  }
}
await scan(root);

const gitStatus = run("git", ["status", "--porcelain=v1"]);
if (gitStatus.status === 0 && gitStatus.stdout.trim()) {
  failures.push("git worktree is not clean");
}
const diffCheck = run("git", ["diff", "--check", "HEAD"]);
if (diffCheck.status === 0 && diffCheck.stdout.trim()) {
  failures.push(`git diff --check reported:\n${diffCheck.stdout.trim()}`);
}
const log = run("git", ["log", "--format=%B", "HEAD"]);
if (log.status === 0 && /Co-authored-by:/i.test(log.stdout)) {
  failures.push("git history contains Co-authored-by trailers");
}

if (failures.length > 0) {
  process.stderr.write(
    `Release preflight failed with ${failures.length} issue(s):\n${failures
      .map((failure) => `  - ${failure}`)
      .join("\n")}\n`
  );
  process.exit(1);
}
process.stdout.write(
  `Release preflight passed: version ${VERSION}, ${scanned} text files scanned, clean Git history/worktree, no co-author trailers.\n`
);
