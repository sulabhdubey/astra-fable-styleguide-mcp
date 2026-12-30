# Review one component

The development CLI adds a button-only mode to the [React/Vite preview](RUNNING_APP.md). For Storybook use the [portable story guide](STORYBOOK.md). Both require a trusted local project. Browser observations do not prove that a particular source file produced the rendered output.

## Check one button

Save a project.json beside the source, build and package manifest. Use the actual paths, preview port and button ID. The following assumes src/main.css is inside the source snapshot.

```json
{
  "schemaVersion": 2,
  "integration": "vite-preview",
  "url": "http://127.0.0.1:4173/",
  "sourceDirectory": "src",
  "buildDirectory": "dist",
  "identityFiles": ["package.json"],
  "journey": {"mode": "buttons", "buttons": ["#save"], "stylesheet": "src/main.css"},
  "targetPaths": {"#save": "src/main.css", "page": "src/main.css"},
  "measurements": [{"target": "#save", "selector": "#save", "spacing": {"paddingTop": "space.4"}}]
}
```

Start the production preview. From the installed consumer directory use `npx --no-install stylecon check /path/to/project.json --format json --output /private/check.json`. Open the same project in Studio to inspect a finding. The optional stylesheet scan covers one named source file. Omitting it means no source check. Set measurements to an empty array to skip extra design measurements.

The public MCP returns a CSS token verdict and explicitly leaves rendering unchecked. The local report separates the source scan and rendered outcomes. At 390 and 1280 CSS pixels in light and dark preferences, the browser checks button size, keyboard focus, outline contrast and page overflow. Extra design measurements use light mode. Hidden, duplicate and unsupported targets cannot establish a pass. The project minimum is 40px per dimension. No dialog or source editing is required. Review the precise scope before relying on a result.

A separate dialog journey can still use the documented literal CSS repair flow. When the mapped source equals the build, and a reversible browser intervention confirms the declaration, the private JSON finding can include origin with the source hash, declaration offsets, selector, property and expected token. Without this evidence, a path is a label. Rebuild after changes and check the same state again.

## Maintainer commands

Run the following commands with the installed CLI. Keep the inputs private.

- `stylecon impact check.json proposed.json` evaluates unchanged recorded button dimensions against a proposed pinned constitution. It shows newly failing and resolved targets. Other rules and any resulting layout changes require fresh rendering.
- `stylecon tokens dtcg 2025.10 tokens.json` imports a [DTCG 2025.10](https://www.designtokens.org/tr/2025.10/format/) subset for review. It resolves group types and curly-brace aliases, lists missing references and cycles, and flags color rounding. Supported values are opaque sRGB and px or rem dimensions. No canonical files are written. Group inheritance, multi-mode resolution, JSON pointers and complex token types are outside this adapter.
- Append `--verify check.json` to compare supported pixel font sizes and top padding against the recorded computed values at matching token paths. Other values remain unverified. Review proposed edits separately, use [constitution authoring](CONSTITUTION_AUTHORING.md) and approve the exact candidate before export.
- `stylecon team assess base.json head.json policy.json` evaluates two [Git receipts](PR_REGRESSIONS.md). Always generate both under the same reviewed tool, configuration and constitution. Capture base on a trusted revision and protect the policy file with normal code review. These receipts are local integrity checks, not signatures.

## Team policy

```json
{
  "version": 1,
  "mode": "strict",
  "constitutionSha256": "<reviewed specification hash>",
  "baselineSha256": "<reviewed base receipt evidenceSha256>",
  "exceptions": []
}
```

Strict mode blocks either a new or existing violation. The optional no-new-regressions mode permits existing violations and still reports them. Only an existing measured finding may receive an exception. Use its finding ID from the private report with owner, reason and expires (YYYY-MM-DD, exclusive UTC). Missing evidence, changed coverage, invalid exceptions and mismatched pins block the gate. Share only the summary after inspecting its revision identifiers. It omits paths, labels, selectors, observed values, reasons and identities. A passing team policy grants no release authority.

The included pull-request check compares the committed profile example at both Git revisions. The summary has four sections for new, existing, resolved and incomplete findings. To use it on a different repository, review the runner and replace the fixed project path with your tracked configuration. Keep credentials out of the runner. Never run an untrusted build with privileged tokens.
