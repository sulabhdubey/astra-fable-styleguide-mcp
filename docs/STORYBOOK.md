> Use the [trial distribution checklist](TRIAL_DOWNLOAD.md). Historical build artifacts may have expired.

# Check a portable Storybook story

This local integration runs configured React stories through Storybook's public
`composeStories` / `run` API in a trusted Vite production build. It checks the
rendered state after the story finishes. It does not connect to the Storybook
manager UI or discover arbitrary Storybook installations.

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
a story with an explicit title, and a unique rendered element ID.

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
4. Inspect the first issue, review the brief, edit only the trusted copy and
   rebuild. Use **Recheck after rebuild** on the same story and rules. The count
   compares failing checks that now pass at the same viewport with the same
   expected value. Apply reviewed changes to your repository manually.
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
be read from the composed story's public `id` property. Only plain unique element
IDs and the existing font, top-padding and declared contrast measurements are
supported. Story args and explicit globals must be JSON data; functions and
unsupported values fail closed. Include required decorators/styles in the entry.
Pass explicit `globals` to the harness when used; ambient manager UI globals are
not imported automatically.

Use `sourceDirectory` for all story/component source and `identityFiles` for
package metadata, build configuration and the lockfile. Include all relevant
inputs; this is configured-path provenance, not a complete dependency proof.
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
