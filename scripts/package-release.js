import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  mkdir,
  readFile,
  rm,
  stat,
  writeFile
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderHtml } from "../src/report.js";
import { validateScenario } from "../src/schema.js";
import { solveScenario } from "../src/solver.js";
import { VERSION } from "../src/version.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseDirectory = path.join(root, "release");
if (path.dirname(releaseDirectory) !== root || path.basename(releaseDirectory) !== "release") {
  throw new Error(`Refusing to clean unexpected path: ${releaseDirectory}`);
}
await rm(releaseDirectory, { recursive: true, force: true });
await mkdir(releaseDirectory, { recursive: true });

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error("npm_execpath is missing; run this script through `npm run pack:release`");
}
const packed = spawnSync(
  process.execPath,
  [npmCli, "pack", "--pack-destination", releaseDirectory, "--json"],
  { cwd: root, encoding: "utf8", shell: false }
);
if (packed.status !== 0) {
  process.stderr.write(packed.stderr || packed.stdout);
  process.exit(packed.status ?? 1);
}
const packData = JSON.parse(packed.stdout);
const packageFile = packData[0].filename;

const demoRaw = JSON.parse(
  await readFile(path.join(root, "examples", "workshop.json"), "utf8")
);
const demoScenario = validateScenario(demoRaw);
const demoResult = solveScenario(demoScenario);
if (demoResult.status !== "solved") {
  throw new Error("Cannot package an unsolved demo");
}
const demoFile = `rosterfair-${VERSION}-demo.html`;
await writeFile(
  path.join(releaseDirectory, demoFile),
  renderHtml(demoResult, demoScenario),
  "utf8"
);

async function descriptor(file) {
  const target = path.join(releaseDirectory, file);
  const content = await readFile(target);
  return {
    file,
    bytes: (await stat(target)).size,
    sha256: createHash("sha256").update(content).digest("hex")
  };
}

const files = [await descriptor(packageFile), await descriptor(demoFile)];
const manifest = {
  project: "rosterfair",
  version: VERSION,
  node: ">=20",
  files
};
const manifestFile = "release-manifest.json";
await writeFile(
  path.join(releaseDirectory, manifestFile),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8"
);
files.push(await descriptor(manifestFile));
await writeFile(
  path.join(releaseDirectory, "SHA256SUMS.txt"),
  `${files.map((file) => `${file.sha256}  ${file.file}`).join("\n")}\n`,
  "utf8"
);

process.stdout.write(
  `Release package ready in ${releaseDirectory}\n${files
    .map((file) => `${file.sha256}  ${file.file}`)
    .join("\n")}\n`
);
