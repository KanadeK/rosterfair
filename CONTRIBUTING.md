# Contributing

Thanks for helping RosterFair make difficult assignments more transparent.

## Before opening a change

For a new constraint type, open an issue describing:

- the real setting it solves;
- whether it is hard or soft;
- a smallest feasible example;
- a smallest impossible example;
- how the score or conflict should be explained.

Avoid domain-specific fields in the core schema when the same behavior can be expressed with attributes and reusable constraints.

## Local gate

Node.js 20 or newer is required. There are no runtime or development dependencies.

```bash
npm ci
npm run verify
npm run test:coverage
npm run pack:release
```

Every behavior change needs:

- a deterministic unit test;
- a failure-path test when validation or feasibility can fail;
- updated JSON Schema and schema documentation;
- an example only when it adds a genuinely different setting.

Do not weaken tests, skip failures, or replace the solver with fixed fixture output.

## Pull requests

Keep commits focused. The pull request should explain the behavior, why it is reusable, the validation commands, and any compatibility change. Do not include private rosters, real student records, health information, access tokens, generated release archives, or co-author trailers.

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
