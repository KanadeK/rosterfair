import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const directories = ["bin", "scripts", "src", "test"];
const javascriptFiles = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await collect(target);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      javascriptFiles.push(target);
    }
  }
}

for (const directory of directories) {
  await collect(path.join(root, directory));
}

for (const file of javascriptFiles.sort()) {
  const check = spawnSync(process.execPath, ["--check", file], {
    cwd: root,
    encoding: "utf8",
    shell: false
  });
  if (check.status !== 0) {
    process.stderr.write(check.stderr || check.stdout);
    process.exit(check.status ?? 1);
  }
}

const jsonFiles = [
  "package.json",
  "package-lock.json",
  "schema/rosterfair.schema.json",
  "examples/classroom.json",
  "examples/impossible.json",
  "examples/volunteers.json",
  "examples/wedding.json",
  "examples/workshop.json"
];
for (const file of jsonFiles) {
  JSON.parse(await readFile(path.join(root, file), "utf8"));
}

process.stdout.write(
  `Source check passed: ${javascriptFiles.length} JavaScript files and ${jsonFiles.length} JSON files.\n`
);
