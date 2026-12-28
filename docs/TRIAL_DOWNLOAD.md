# Storybook trial distribution

Use the [project releases](https://github.com/sulabhdubey/astra-fable-styleguide-mcp/releases) and look for a **Storybook trial** prerelease with the exact commit and SHA-256 for each file. If the selected trial is missing, withdrawn or has a different digest, stop. A regular maintenance package and an expired CI artifact are not substitutes.

1. Download the named archive, install-cli.mjs and SHA256SUMS together. Compare the installer and archive digests against the release record before running code. Use Get-FileHash on Windows or shasum -a 256 on macOS.
2. Use the [installer](INSTALLATION.md) with a new destination. From that directory invoke the installed command with `npx --no-install stylecon`. Use `browser-install` if `doctor` reports that Chromium is missing.
3. Run `npx --no-install stylecon demo /absolute/new-directory --storybook` and open the generated README. Build only the supplied starter. Keep the preview on loopback. Use `doctor /absolute/new-directory/project` to check readiness.
4. Open Studio for that project. Measure the broken button, inspect the rule and correct the starter manually. Rebuild and recheck the same story. Reload to inspect the saved result. Do not share screenshots or project files without permission.

## Maintainer checks

Prepare a fresh development archive from a clean commit and run the installed archive browser verification. Require both dependency audits, the standalone starter receipt and all relevant CI checks at that commit. Only with publication authorization, use a unique prerelease tag containing the commit identity. Include SHA256SUMS, installer, archive and sanitized verification metadata. Never reuse the tag for changed bytes or mark this channel latest.

Check every asset by downloading it without login and matching each SHA-256 before sharing the link. Preserve the original entry if a new candidate supersedes it. A release asset avoids CI artifact expiration but can still be removed or withdrawn. The local trial check verifies the supplied bytes independently of network availability.
