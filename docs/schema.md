# Scenario schema

RosterFair accepts UTF-8 JSON. The runtime validator is authoritative; [`schema/rosterfair.schema.json`](../schema/rosterfair.schema.json) gives editors completion and early feedback.

## Top-level fields

| Field | Required | Default | Meaning |
| --- | --- | --- | --- |
| `version` | no | `1` | Input format version; only `1` is supported |
| `name` | no | `Untitled RosterFair scenario` | Human-readable report title |
| `seed` | no | `rosterfair` | String or number used for deterministic search |
| `rounds` | no | `1` | Number of assignments to generate |
| `participants` | yes | — | People or things being assigned |
| `groups` | yes | — | Capacity-limited destinations |
| `constraints` | no | `[]` | Hard rules and weighted preferences |
| `history` | no | `[]` | Earlier groupings used for repeat penalties |
| `options` | no | see below | Search and scoring controls |

IDs are stable machine keys. They must match `^[A-Za-z0-9][A-Za-z0-9._-]*$` and be unique within their collection. Display names may use any Unicode text.

## Participants and groups

```json
{
  "participants": [
    {
      "id": "ava",
      "name": "Ava",
      "attributes": {
        "experience": 8,
        "company": "Orchid",
        "first_timer": false
      }
    }
  ],
  "groups": [
    {
      "id": "alpha",
      "name": "Alpha table",
      "capacity": 4,
      "attributes": {
        "zone": "front"
      }
    }
  ]
}
```

Attribute values must be strings, finite numbers, or booleans. `balance` requires every participant to have a finite number for its selected attribute. `spread` converts the selected values to category labels; a missing value becomes `(missing)`.

Total group capacity must be at least the participant count. Groups may have unused seats.

## Hard constraints

Hard constraints always have a unique `id`. `hard` may be omitted; when present it must be `true`.

### Together

```json
{ "id": "couple", "type": "together", "members": ["ava", "bo"] }
```

Together rules are transitive. If one rule joins A–B and another joins B–C, all three form one indivisible block.

### Apart

```json
{ "id": "conflicts", "type": "apart", "members": ["ava", "bo", "chen"] }
```

Every pair in `members` must use different groups. The example therefore requires three distinct groups.

### Fixed

```json
{ "id": "facilitator", "type": "fixed", "member": "ava", "group": "alpha" }
```

If a fixed participant belongs to a together block, the whole block inherits that group.

### Allowed

```json
{
  "id": "accessible-zone",
  "type": "allowed",
  "member": "bo",
  "groups": ["alpha", "beta"]
}
```

Multiple `allowed` or `fixed` rules intersect. An empty intersection is reported as an `empty_domain` conflict.

### Attribute limit

```json
{
  "id": "mentor-cap",
  "type": "attribute-limit",
  "attribute": "mentor",
  "equals": true,
  "max": 2,
  "groups": ["alpha", "beta"]
}
```

`groups` is optional. When omitted, the maximum applies independently to every group.

## Weighted preferences

Weights must be finite numbers greater than zero. Larger weights make a preference more important relative to other preferences; they do not turn it into a hard rule.

```json
{ "id": "friends", "type": "prefer-together", "members": ["ava", "bo"], "weight": 2 }
{ "id": "coworkers", "type": "prefer-apart", "members": ["chen", "dara"], "weight": 3 }
{ "id": "first-choice", "type": "prefer-group", "member": "eli", "groups": ["alpha"], "weight": 1 }
{ "id": "skill-balance", "type": "balance", "attribute": "experience", "weight": 5 }
{ "id": "company-mix", "type": "spread", "attribute": "company", "weight": 4 }
```

The reported score is a penalty: lower is better. Score components remain separate in JSON and HTML.

## History and rounds

History records who shared a group; historical group names are irrelevant:

```json
{
  "history": [
    {
      "id": "orientation",
      "groups": [
        ["ava", "bo", "chen"],
        ["dara", "eli", "fatima"]
      ]
    }
  ],
  "rounds": 3
}
```

Each prior co-membership adds one count to that pair. During generation, a repeated pair costs:

```text
previous meeting count × options.repeatWeight
```

After a new round is accepted, its pairs become history for the next round.

## Options

```json
{
  "options": {
    "iterations": 12000,
    "maxSearchNodes": 250000,
    "repeatWeight": 5
  }
}
```

- `iterations` controls soft-score improvement. `0` returns the first verified feasible solution.
- `maxSearchNodes` bounds hard-constraint search. Reaching it returns exit `4`, not an infeasibility claim.
- `repeatWeight` controls how strongly prior pairings are avoided. `0` disables only the repeat penalty.

CLI flags override `rounds`, `seed`, `iterations`, and `maxSearchNodes` for one run without changing the source JSON.
