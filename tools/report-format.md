# Test report format

Every run of a platform's tests writes one report (TEST-7): a JSON file, UTF-8, in this format on
all three platforms. The report check reads the reports and compares them with the platform's
scenarios in `openspec/specs/` and its cases in `spec/cases/` and `spec/extra-cases/`.

## Where

One file per suite and run. On the web:

| Suite | File |
| --- | --- |
| `cases` | `web/test-results/cases-report.json` (`npm run test:cases` in `web/`) |
| `scenarios` | `web/test-results/scenarios-report.json` (when the step definitions exist) |

The Android and iOS runs write theirs under `android/` and `ios/` in the same format.

## Top level

```json
{
  "platform": "web",
  "suite": "cases",
  "entries": []
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `platform` | `"android"`, `"ios"` or `"web"` | The platform that ran. |
| `suite` | string | `"cases"`, `"scenarios"`, or another suite's name. |
| `entries` | array | One entry per case or scenario that the suite holds, in the order run. |

## Entries

| Field | Type | Meaning |
| --- | --- | --- |
| `kind` | `"case"` or `"scenario"` | What the entry is. |
| `id` | string | A case: its folder name, e.g. `"ref-60"`. A scenario: `"<capability>/<scenario name>"`, the folder under `openspec/specs/` and the name after `Scenario:` exactly as written. |
| `status` | `"passed"`, `"failed"`, `"skipped"`, `"pending"` or `"expected-failure"` | The result. Only `"passed"` is a pass. |
| `details` | object or `null` | What a reader needs to act on the result; for a failure, why it failed. |

An added case whose folder name is already an approved case's (TEST-4 forbids it) runs under the id
`"extra-cases/<name>"` and fails.

### `details` of a case

```json
{
  "source": "spec/cases/ref-1",
  "errors": [],
  "fields": [
    {
      "field": "azimuth_deg",
      "expected": 173.5,
      "computed": 173.75,
      "tolerance": { "azimuth_deg": 0.2 },
      "message": "off by 0.25"
    }
  ]
}
```

| Field | Present | Meaning |
| --- | --- | --- |
| `source` | always | The case folder, relative to the repository root. |
| `errors` | failed | What failed the case apart from its fields: a malformed case (cases README 2.3, 2.7, 2.8), a failed computation, a tile read outside the case's `dem`, an attempt to reach the network, a field that the kind's adapter may not return. |
| `fields` | failed | Every field of `[expected]` that failed: its expected value as the case writes it; the computed value (in time fields, `YYYY-MM-DD HH:MM:SS UTC±H` in the case's zone followed by the instant in epoch milliseconds; `null` when not computed); the tolerance entries that the comparison used; and why it failed. |

## What the report check does with it (TEST-7)

For each platform, the report check fails when a case or scenario of that platform has no entry,
when an entry names no case or scenario of that platform, when an id occurs twice, and when an
entry is `"skipped"`, `"pending"` or `"expected-failure"`. A `"failed"` entry also fails the run of
its suite, whose check is red already.
