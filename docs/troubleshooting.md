# Troubleshooting and repair flow

Start with the exit code. It is part of the public interface.

## Exit 2: input or usage error

Run:

```bash
rosterfair check scenario.json
```

Fix every reported path. Common causes:

- duplicate or invalid IDs;
- a constraint references a missing participant/group;
- total capacity is below participant count;
- `balance` points to a missing or non-numeric attribute;
- history lists one participant twice in one round;
- an option is outside its documented range.

The command reports all validation issues found in one pass.

## Exit 3: proven infeasible

Run:

```bash
rosterfair explain scenario.json
rosterfair explain scenario.json --json
```

Repair in this order:

1. Increase capacity if a together block or forced load cannot fit.
2. Widen intersecting `allowed` rules.
3. Move a `fixed` participant or their entire together block.
4. Split an `apart` set that requires more distinct groups than exist.
5. Raise or narrow an `attribute-limit`.
6. Change a hard social rule to `prefer-together` or `prefer-apart` when violation is acceptable.

Keep rule IDs descriptive; the conflict report uses them.

## Exit 4: search budget exhausted

This is not proof that the scenario is impossible.

First increase the budget:

```bash
rosterfair solve scenario.json --max-search-nodes 1000000
```

Then reduce the search space:

- add `allowed` rules for participants with known zones;
- avoid very large all-pairs `apart` lists;
- split independent events into separate scenarios;
- resolve obviously conflicting fixed/together rules before solving.

CI should treat exit `4` as a distinct failure, never rewrite it to exit `3`.

## A result is feasible but the score is disappointing

Increase soft iterations while keeping the seed:

```bash
rosterfair solve scenario.json --seed review-1 --iterations 100000
```

Inspect `score.components` in JSON. Change only the weight for the component that matters. Making every weight large changes nothing because only relative weights matter.

For multi-round schedules, imported history may make repeat penalties unavoidable. Compare `repeatedPairs`, `repeatedPairInstances`, and `pairUniverse`.

## Windows blocks `npm.ps1`

PowerShell execution policy can block the npm wrapper even when Node is installed. Use Command Prompt, call `npm.cmd`, or invoke npm through Node:

```powershell
node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" run verify
```

RosterFair itself can always be called with:

```powershell
node .\bin\rosterfair.js --help
```

## Registry or network is unavailable

RosterFair has zero runtime dependencies. From a source archive with `package-lock.json`, `npm ci` should not need third-party packages. The CLI also runs directly without installation:

```bash
node ./bin/rosterfair.js check examples/classroom.json
```

GitHub Actions and Release downloads still require network access; local success is not evidence that publication succeeded.

## Release asset verification

Download the archive and `SHA256SUMS.txt` into one directory.

Linux/macOS:

```bash
sha256sum -c SHA256SUMS.txt
```

PowerShell:

```powershell
Get-FileHash .\rosterfair-0.1.0.tgz -Algorithm SHA256
```

Compare the lowercase hash with the matching line in `SHA256SUMS.txt`, then install the local archive:

```bash
npm install -g ./rosterfair-0.1.0.tgz
rosterfair --version
```
