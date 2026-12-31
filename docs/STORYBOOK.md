> Use the [trial distribution checklist](TRIAL_DOWNLOAD.md). Historical build artifacts may have expired.

# Check a portable Storybook story

This local integration runs configured React stories through Storybook's public
`composeStories` / `run` API in a trusted Vite production build. It checks the
rendered state after the story finishes. It does not connect to the Storybook
manager UI or discover arbitrary Storybook installations.

## Guided start in the development build

Use the matching installer and CLI archive from the same reviewed build. Verify
the installer and checksum file against a trusted distribution before execution.
This path is separate from previously distributed trials. It requires Node 22.13+
and npm, downloads dependencies and installs Chromium if it cannot launch.

```sh
node install-cli.mjs ./reviewed-cli.tgz ./SHA256SUMS /work/new-consumer --start
```

Replace the archive name with the exact filename in the checksum file.
With an already verified CLI use `stylecon start /work/new-sample`.
Choose a new path with an existing parent. Only the bundled sample is built.
The command opens loopback servers and prints a private Studio link. Open it,
choose project `.`, select **Broken** and run checks. Keep the terminal open.
Use Ctrl+C to stop both servers. After stopping, set the preview port in
`project.json` to the port used by the manual preview before resuming.

## Check your version first

Use `stylecon --help` from the selected trial. Earlier archives may provide only
the starter. These source changes do not update an installed CLI. The checks
use Chromium from the CLI's pinned Playwright runtime and run locally.

Each row is a complete combination tested with the sample. ReactDOM must match
React, and @storybook/react must match Storybook. Mixing rows is unsupported.

| React | Storybook | Vite |
| --- | --- | --- |
| 19.3.0 | 10.6.3 | 8.3.7 (starter) |
| 19.2.8 | 10.6.11 | 8.4.6 |
| 19.3.1 | 10.6.2 | 8.3.8 |
| 19.3.1 | 10.6.11 | 8.4.6 |

## Try an existing story without editing its repository

Start with the [isolated starter](#generate-an-isolated-starter) if you just
want to see a result. For your own code, choose one trusted package directory,
a story with an explicit title, and a visible element. Use `auto` in place of
the quoted ID to choose it in Studio without editing JSX.

```sh
stylecon story inspect /work/components
stylecon story prepare /work/components /work/button-trial src/Button.stories.tsx example-button--primary "#buy" src/Button.tsx src/Button.css
```

Inspection reads local metadata and lists candidate files without running scripts.
It prefers installed versions, then the npm lock, then exact declarations.
A pnpm v9 root lock can supply version hints. The comparison lists the closest
sample by known version differences and marks unconfirmed packages. It does
not resolve a pnpm workspace or recommend changing dependencies. A pnpm lock,
linked packages, missing data, conflicts and ranges without resolution can give
`unknown`. An untested exact combination is `unsupported`. Exit 2 also flags
partial discovery or no stories. Discovery skips hidden and generated directories
and stops at 60 stories, 4,000 entries or 10 levels. Recognition only covers
version metadata. It cannot prove your project renders correctly.

Preparation creates a new folder outside the source tree on the **starter stack**.
Use an existing parent and a new plain directory name. Supply only explicitly
selected JS, TS, JSX, TSX or CSS files, with forward slashes and simple names.
The limit is 30 files, 512 KB each and 2 MB total. Links, dotfiles, JSON and
other assets are excluded. The command never installs dependencies or runs the
project. Keep the copy private. Review any warnings and the generated README.

1. Compare the copy against your real story. Restore required decorators, global
   styles, providers, aliases and trusted dependencies in the copy. Review all
   imports and code before building. A copy provides no execution sandbox.
2. Confirm the composed story ID, one visible matching target and the intended
   tokens in `project/project.json`. The sample values are examples. A difference
   from them alone does not establish a defect in your design system.
3. Follow the generated README to build and serve on loopback, run
   `stylecon doctor project`, then open `stylecon studio project --evidence evidence`.
4. Run once for a preview. Prepared copies start incomplete. Pick the element
   from either screenshot or the keyboard list. Review its font size and top
   padding against the active bundled or pinned tokens. A matching token is a
   suggestion. Confirm to save one measurement in `project.json` and recheck.
   The prior config is backed up in the private evidence directory. This changes
   the isolated project only. For manual setup, set the target and tokens in the
   configuration and remove `ruleReviewRequired` after review.
5. Inspect the first issue, review the brief, edit only the trusted copy and
   rebuild. Use **Recheck after rebuild** on the same story and rules. The count
   compares failing checks that now pass at the same viewport with the same
   expected value. Apply reviewed changes to your repository manually.
6. After preparing a brief, use **List changed inputs**. Review the real diff
   locally, confirm it, then choose **Verify reviewed changes**. This checks
   the exact reviewed build. Compare pictures, measurements and regressions
   after a recheck or in private history. Missing, stale or incompatible runs
   cannot prove improvement. Keep briefs private until you review their text.
5. **Optional pilot feedback** previews a local JSON summary before saving.
   It excludes source, paths, selectors and screenshots. Review it again before
   sharing. If setup stops before Studio opens, use the supplied feedback form.
   Report false passes, missing styles and any unexpected file changes.

The CLI never synchronizes the copy back into your project. Stop both servers
when done. To test a native build, configure the trusted harness below.

## Generate an isolated starter

In a CLI package containing the onboarding commands, create a new absolute folder:

```sh
stylecon demo /absolute/new-storybook-trial --storybook
```

On Windows, use a new path such as `C:\Trials\storybook-trial` with an existing
parent. The command refuses an existing destination. It copies a standalone
project, pinned npm lockfile, setup instructions, private evidence folder and
optional `PILOT_FEEDBACK.md`; it does not install packages or run project code.
Follow the generated README to install, build and preview the sample, then run
`stylecon doctor <trial>/project` before checking a story. No source checkout,
account or paid model is required. This requires the new candidate package;
earlier trial archives do not gain these commands automatically.

Doctor reports Node, actual Chromium launch, installed dependency versions,
configuration/source/build identity and matching loopback index bytes separately.
It rejects redirects and uses bounded preview requests. Exit 0 means prerequisites
are ready, **not** story compliance. Run the story checks for measured results.
Exit 2 names the failed prerequisite and a manual recovery step. Doctor never
installs dependencies, executes package scripts or changes source.

The optional form records setup help, useful/incorrect findings, missed defects,
manual correction and recheck, persistence, privacy concerns and a second task.
Nothing is sent automatically; participation and public quotation are separate.

## Try the repository fixture

From a reviewed source checkout:

```sh
pnpm install --frozen-lockfile
pnpm --filter @styleconstitution/storybook-fixture build
pnpm --filter @styleconstitution/storybook-fixture preview
```

In another terminal, after building the CLI:

```sh
node packages/cli/dist/stylecon.mjs check apps/storybook-fixture --story constitution-components--broken --rules typography,spacing
```

The broken story should report 12px font size against 16px and 3px top padding
against 16px. Button, input, card and the opened dialog examples should pass the
configured measurements. Skipped, failed and unfinished stories are incomplete,
not passes. The dialog example checks its rendered open state; it does not certify
focus containment, dismissal or the complete interaction journey.

## Use Local Studio

Start Studio with the fixture's parent as workspace and an existing private
evidence directory outside that workspace. Select `storybook-fixture`, choose a
story and one or more rule groups, then run checks.

- Inspect observed and expected values, with viewport excerpts highlighting failing elements.
- Select findings and prepare a correction brief for review before sharing.
- Make the intended change in your trusted project, rebuild, then check the same story and rules.
- Open the complete Studio link in a new tab after restarting or refreshing authentication.
  Selecting the project restores the last checked story/rules; previous checks,
  screenshots and values remain in private history. They are historical evidence,
  and cannot restore correction or brief authority.

Story screenshots can contain private UI. They remain local and are omitted from
the sanitized review packet. No automatic JSX, component or transformed-CSS repair
is enabled. Existing static/Vite correction capabilities retain their own limits.

## Connect an existing project

Use `apps/storybook-fixture/project.json`, `src/main.mjs` and `vite.config.mjs` as
the versioned examples. Import the actual CSF modules using `composeStories`,
include project/addon annotations using `setProjectAnnotations`, and pass its
`beforeAll` hook into `mountStoryHarness`. The helper is shipped at
`@styleconstitution/cli/dist/runtime/packages/cli/storybook/harness.mjs` in the
development CLI archive. Build a separate self-contained Vite entry for these
portable stories. The Studio never executes your package scripts.

Configure each composed story's exact ID, source label and measurements. IDs can
be read from the composed story's public `id` property. Supported selectors are unique plain IDs, simple quoted data-testid selectors
and unique common element tags. The picker replaces only a single simple
font-size and top-padding measurement. More complex rules, multiple targets
and contrast remain manual. Story args and explicit globals must be JSON data; functions and
unsupported values fail closed. Include required decorators/styles in the entry.
Pass explicit `globals` to the harness when used; ambient manager UI globals are
not imported automatically.

Use the starter build plugin in `vite.config.mjs`, keep all story sources under
`src` and produce `dist`. Include package.json, index.html, the Vite config,
the bundled proof.mjs and the lockfile in `identityFiles`. The build records a
digest of configured inputs and outputs in dist/stylecon-proof.json. A missing
or outdated proof requires a rebuild. Keep imports self-contained. This check
cannot authenticate a malicious project, detect every external build input,
or establish dependency provenance.
Source and build directories must be separate. The loopback origin must serve
the configured build's exact bytes. External requests, redirects, WebSockets,
downloads and runtime errors produce incomplete evidence. Development HMR servers
are unsupported. The browser runs trusted project code; this is not a hostile-code
sandbox or cryptographic attestation of story completion.

The receipt binds the configured source/build bytes, constitution hash, selected
story/rules, args/globals, viewport and tool versions. Changing source requires a
new check. Changing the selected rules or constitution prevents an old result
from being presented as resolution. A project constitution snapshot may be pinned
in configuration; Studio's interactive constitution adoption currently supports
static/Vite projects only.

## Verification

```sh
node --test tests/storybook.test.mjs tests/story-adoption.test.mjs tests/storybook-onboarding.test.mjs
pnpm --filter @styleconstitution/storybook-fixture build
node scripts/test-storybook.mjs
```

The browser test checks all eight fixture states, changed served bytes, Studio
selection, highlighted evidence, brief creation, narrow layout, restart/history
and stale-source refusal.
The archive verifier also exercises the installed CLI and installed Studio path.
It generates the starter from the installed archive, installs its own locked
dependencies without lifecycle scripts, builds and previews it, checks all eight
states, and rehearses manual correction, reload and saved history. It does not
borrow source files or dependency links from the repository for that starter.
These are local fixtures, not independent developer adoption evidence.

## Review a story across Git revisions

Use two trusted, clean checkouts with the same configuration and rule selection.
Build and serve each revision in turn at the configured loopback port, then
capture each receipt **outside** the checkout. Keep the CLI fixed. For example,
with the first revision running use the first command. Repeat on the second
revision with the output filename changed to head.json.

```sh
stylecon ci capture project.json /private/base.json --story example-button--primary --rules typography,spacing
stylecon ci compare /private/base.json /private/head.json
```

Send only reviewed Markdown to the GitHub job summary. The existing workflow
checks the committed profile example. Storybook capture is opt-in and requires
a trusted build. Never execute untrusted PR code with secrets or write access.
The summary shows up to five items per group. Use `--format json` for full
comparison data. Receipts omit story screenshots and hash the story state.
Project paths, selectors and observations can still be sensitive. Exit 0 means
the selected checks passed, 1 means violations remain and 2 requires investigation.
Use the same viewport, browser, constitution, story state and rules on both sides.

## Check light and dark tokens

In the development build with theme support, start a new sample and select
**Themed** in Studio. Run checks. Compare the alias path, expected token
value and computed style for each property in the four cells. The sample
checks the text, background, font size and top padding of one button.

```sh
stylecon check /work/new-sample/project --story constitution-components--themed --rules theme --format json
```

For an existing trusted portable story, add this measurement to the story in
project.json and replace the selector and target with your own unique element.

```json
{
  "selector": "#themed",
  "target": "#themed",
  "theme": {
    "light": { "color": "semantic.text.primary", "backgroundColor": "semantic.surface.primary" },
    "dark": { "color": "semantic.text.inverse", "backgroundColor": "semantic.surface.inverse" }
  }
}
```

Use matching properties in both schemes. The supported properties are
`color` and `backgroundColor` (opaque six-digit hex tokens) plus
`fontSize` and `paddingTop` (px dimension tokens). Values come from the
bundled or pinned constitution. Invalid paths, alias cycles, unsupported units
and partial definitions block the run. Rule mappings are reviewed manually.
The checker never changes the canonical tokens or the component source.

The browser emulates `prefers-color-scheme` before opening each story at
1280px and 390px. Other rule groups use the light view. Select **theme** to
include this comparison. A class switch, manual theme override, density,
brand, interaction state or unconfigured viewport requires separate evidence.
This measures computed properties. It does not establish the actual CSS
variable chain, pixel appearance or contrast compliance. A hidden, ambiguous
or unsupported observation is incomplete. A private screenshot may be omitted
when it exceeds the size limit. The measured results remain available.

To try a regression, change just the dark text in the copy to `#0F172A`.
Rebuild, then recheck. Light should pass while dark fails at both widths.
Restore the original, rebuild and compare again. Review every related scheme
and width in the agent brief. The sanitized review packet omits token paths.
Keep screenshots, full reports and briefs private until reviewed.
