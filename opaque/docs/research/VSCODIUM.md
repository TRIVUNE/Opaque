# VSCodium: how it builds and maintains a VS Code fork

## 1. Summary
VSCodium is not a fork of the VS Code source code. It is a set of build scripts and patch files that turn a clean Microsoft `vscode` release into freely licensed binaries. For each build, the scripts fetch the exact VS Code commit for a release tag, copy VSCodium branding and product settings on top, apply patch files that remove Microsoft branding and telemetry and change defaults, then run the normal VS Code build. The result is shipped as VSCodium with its own name, icons, update feed, and extension gallery. When VS Code moves to a new release, maintainers refresh the patch files against the new source instead of merging upstream git history.

## 2. Build pipeline
1. **Choose the upstream version** (`get_repo.sh`): reads `upstream/stable.json` or `upstream/insider.json` for the Microsoft tag and commit, or asks the VS Code update API for the latest build. It computes a VSCodium `RELEASE_VERSION` (Microsoft version plus a time stamp) and exports `MS_TAG`, `MS_COMMIT`, and `RELEASE_VERSION`.
2. **Fetch clean VS Code** (`get_repo.sh`): creates a `vscode/` folder, adds `https://github.com/Microsoft/vscode.git` as `origin`, does a shallow fetch of `MS_COMMIT`, and checks out `FETCH_HEAD`. This gives a clean upstream source tree with no VSCodium git merge history.
3. **Copy VSCodium assets** (`prepare_vscode.sh`): copies files from `src/stable/` or `src/insider/` into `vscode/` (icons and platform assets) and replaces the license file with VSCodium's `LICENSE`.
4. **Rewrite product metadata** (`prepare_vscode.sh`, helpers `setpath` / `setpath_json`): edits `vscode/product.json` with `jq`. It sets documentation and link URLs, the extensions gallery, the license/report URLs, update/download URLs (unless updates are disabled), and all name, bundle ID, data folder, protocol, server, tunnel, and Windows identifier values for stable or insider. It then merges the repo-root `product.json` into `vscode/product.json` with `jq -s '.[0] * .[1]'`, so keys from the repo-root `product.json` win on conflict.
5. **Apply patches and extension adjustments** (`prepare_vscode.sh` + `utils.sh`): sources `utils.sh` for shared helpers. It may apply `patches/00-update-disable.patch.yet` when `DISABLE_UPDATE=yes`. It runs JSON action files (`patches/*.json`) through `apply_actions()` (currently supports deleting listed paths). It applies every `patches/*.patch` in file-name order through `apply_patch()`, then insider patches, then OS-specific patches, then `patches/user/*.patch`.
6. **Install dependencies and neutralize telemetry** (`prepare_vscode.sh`): sets Electron/Playwright skip-download flags, runs `node build/npm/preinstall.ts`, runs `npm ci` with retries, adjusts `package.json` and server manifest names/version, injects built-in announcements, runs `undo_telemetry.sh`, replaces Microsoft corporation strings in build files, and fixes Linux/Windows packaging metadata.
7. **Build and package** (`build.sh`): sources `version.sh` (creates `BUILD_SOURCEVERSION` from the release version if needed) and `prepare_vscode.sh`, sets Node memory options, runs `npm run gulp vscode-min-prepack`, then runs platform packaging gulp tasks (`vscode-darwin-*`, `vscode-win32-*`, or `vscode-linux-*`). It also generates Group Policy definitions, builds the CLI, and builds REH/REH-web targets when requested.
8. **Record the built upstream revision** (`update_upstream.sh`): after a successful build, writes the used `tag` and `commit` back to `upstream/${VSCODE_QUALITY}.json` and commits/pushes that metadata change.

## 3. Patches
- **How a patch is applied** (`utils.sh`, `apply_patch()`): the script copies the patch to a `.bak`, replaces placeholders such as `!!APP_NAME!!`, `!!BINARY_NAME!!`, `!!GH_REPO_PATH!!`, and `!!RELEASE_VERSION!!` with VSCodium values, then runs `git apply --ignore-whitespace` inside the `vscode/` source tree. On failure it prints an error and exits with code 1. The original patch file is restored from `.bak` after the attempt.
- **What happens when one no longer applies**: during a normal prepare/build, `apply_patch()` stops the build immediately. During patch maintenance, `dev/update_patches.sh` (`check_file()`) tries `git apply --reject`; if git produces no `.rej` files it creates fallback reject chunks with a small Python helper (`generate_rejects()`). It then lists `.rej` files and pauses until the maintainer resolves conflicts.
- **How maintainers refresh patches for a new VS Code release** (`dev/update_patches.sh`): the script resets the `vscode/` working tree to a clean `HEAD` and removes old helper commits. For each patch, it also considers earlier patches in the same numeric group (same leading digit, lower second digit) so dependent patches apply in the right order. It applies a helper settings patch as a temporary commit (`VSCODIUM HELPER`), tries the target patch, and when there are conflicts waits for manual fixes. After the maintainer fixes the code (the docs recommend running `npm run watch` and `./script/code.sh` until it works), the script captures the new diff with `git diff --staged -U1 > <patch-file>`, resets the helper commit, and moves to the next patch. It repeats this for stable patches, insider patches, and OS/target-specific patch folders.
- **Naming scheme**: files are `NN-description.patch`. The first two digits control order and grouping: patches that share the first digit belong to one group, and a patch like `12-...` is refreshed with `10-...` and `11-...` applied first. `*.patch.no` and `*.patch.yet` are present but not active (the normal loop applies only `*.patch`; `00-update-disable.patch.yet` is the only disabled patch explicitly selected by name). `*.json` files in `patches/` are action lists (file removals) applied before patch files. Subfolders hold insider, OS, or target-specific patches (`patches/insider`, `patches/linux/osx/windows/...`, `client/reh`).

## 4. product.json
- **How it is combined**: `prepare_vscode.sh` starts from VS Code's own `vscode/product.json` (copied to `.bak`), changes selected keys with `jq`, then runs `jq -s '.[0] * .[1]' product.json ../product.json`. The first file is the modified VS Code product file; the second is VSCodium's repo-root `product.json`. Because of that order, keys present in VSCodium's repo-root `product.json` override the VS Code values when they conflict.
- **Keys VSCodium sets in the script**: marketplace/gallery (`extensionsGallery`), documentation/report/release-note/tips/keyboard shortcut URLs, `linkProtectionTrustedDomains`, update/download URLs (`updateUrl`, `downloadUrl`) when updates are enabled, and product identity keys. Identity keys include short/long/application names, data folder names, Linux icon name, quality, URL protocol, server/tunnel names and mutexes, macOS bundle ID, Windows app IDs/user IDs/registry names/context-menu class IDs, and `tunnelApplicationConfig`.
- **Keys in VSCodium's repo-root `product.json`**: extension allow lists and capability maps, not branding. It defines `extensionAllowedBadgeProviders`, `extensionAllowedBadgeProvidersRegex`, `extensionsEnabledWithApiProposalVersion`, `extensionEnabledApiProposals`, `extensionKind`, `extensionPointExtensionKind`, `extensionSyncedKeys`, and `extensionVirtualWorkspacesSupport`.
- **Gallery keys and values set by the script**:
  - `extensionsGallery.serviceUrl`: `https://open-vsx.org/vscode/gallery`
  - `extensionsGallery.itemUrl`: `https://open-vsx.org/vscode/item`
  - `extensionsGallery.latestUrlTemplate`: `https://open-vsx.org/vscode/gallery/{publisher}/{name}/latest`
  - `extensionsGallery.controlUrl`: `https://raw.githubusercontent.com/EclipseFdn/publish-extensions/refs/heads/master/extension-control/extensions.json`
  - `linkProtectionTrustedDomains`: `["https://open-vsx.org"]`
- **Extra gallery behavior**: `patches/00-settings-gallery.patch` adds support for `itemUrl` and `latestUrlTemplate` in VS Code's product type and gallery manifest code, and makes gallery URLs configurable through environment variables (`VSCODE_GALLERY_*`) when product config is loaded.

## 5. Telemetry
- `patches/00-telemetry-disable.patch`: changes default settings to off for telemetry level, old `telemetry.enableTelemetry`, natural language command palette search, edit telemetry, natural language settings search, crash reporting, and experiments (`workbench.enableExperiments`).
- `undo_telemetry.sh`: scans the prepared `vscode/` source for `*.data.microsoft.com` endpoints and rewrites them to `0.0.0.0` (uses ripgrep when available). This is a broad text-level safety net after patches and dependency install.
- `prepare_vscode.sh`: calls `../undo_telemetry.sh` during preparation, so the endpoint rewrite runs on every prepared source tree.
- `prepare_vscode.sh` (product links): replaces Microsoft-specific feedback/release/shortcut URLs with VSCodium or Microsoft documentation links as chosen by the script; it also sets `reportIssueUrl` to the VSCodium GitHub issues page.
- `patches/00-update-disable.patch.yet` (only when `DISABLE_UPDATE=yes`): disables update/settings surfaces related to Microsoft update behavior. It is not applied by default.

## 6. Updates and releases
- **Detecting a new VS Code release**: `get_repo.sh` can query `https://update.code.visualstudio.com/api/update/...` for the latest quality build. The repo also stores upstream commit metadata in `upstream/stable.json` and `upstream/insider.json`; `update_upstream.sh` refreshes those files after a build.
- **Building a VSCodium release**: CI/workflow scripts export build flags and platform variables, then run `get_repo.sh` and `build.sh` (the docs point to the stable workflow files under `.github/workflows/`). `build.sh` prepares the source and runs VS Code's gulp packaging tasks; platform-specific scripts create installers/archives.
- **Publishing**: `utils.sh` defines the default GitHub repo/asset names (`VSCodium/vscodium`), and `prepare_vscode.sh` sets product `downloadUrl` to VSCodium GitHub releases. The README states that build scripts upload resulting binaries to GitHub releases. (The exact upload steps are in workflow files not read for this note.)
- **How installed copies update**: `prepare_vscode.sh` sets `updateUrl` to `https://raw.githubusercontent.com/VSCodium/versions/refs/heads/master` (unless updates are disabled) and points download links to VSCodium releases. The actual update metadata is therefore served from the separate `VSCodium/versions` repository, not from Microsoft's update service.

## 7. Patch list relevant to Opaque
"Opaque needs it?" is a suggestion for Opaque's current goals (rebrand, Open VSX, no Microsoft telemetry, small forks). "From name" means I did not read that patch file.

| Patch file | What it does | Opaque needs it? |
|---|---|---|
| `00-binary-fix-name.patch` | Adjusts binary/executable naming for the VSCodium build. (from name) | Maybe later - only if Opaque changes binary names outside `product.json`. |
| `00-brand-remove-branding.patch` | Replaces Microsoft/VS Code user-visible strings and links with VSCodium placeholders across UI, installer, and extension text. (read first 150 lines; full file is much larger) | Yes - same class of work Opaque needs for product name/icons/branding, but review carefully before taking wholesale. |
| `00-build-disable-esbuild.patch.no` | Disabled variant for an esbuild-related build workaround. (from name) | No - disabled in VSCodium and not part of Opaque's stated goals. |
| `00-build-disable-mangle.patch.no` | Disabled variant for a build mangling workaround. (from name) | No - disabled and not needed for Opaque's goals. |
| `00-build-download-extensions-from-gh.patch` | Changes built-in extension download source to GitHub. (from name) | Maybe later - useful only if Opaque keeps Microsoft's built-in extension download flow and needs a different source. |
| `00-build-package-missing-dependencies.patch` | Adds or fixes missing packaging dependencies in the build. (from name) | Maybe later - only if Opaque hits the same packaging issue. |
| `00-build-update-electron.patch.no` | Disabled Electron version update patch. (from name) | No - disabled and risky to copy blindly. |
| `00-build-update-sourcemap-url.patch` | Adjusts source map URL handling in builds. (from name) | No - not related to Opaque's product goals. |
| `00-cloud-remove.patch` | Removes cloud-related integration. (from name) | Maybe later - depends on whether Opaque wants to remove Microsoft cloud features beyond telemetry. |
| `00-community-add-announcements.patch` | Adds community/VSCodium announcements. (from name) | No - Opaque should use its own announcements, not VSCodium's. |
| `00-copilot-disable-terminal-suggest.patch` | Disables Copilot terminal suggestion behavior. (from name) | Maybe later - only if Opaque ships Copilot features and wants that default off. |
| `00-copilot-fix-action-condition.patch` | Fixes a Copilot action condition. (from name) | Maybe later - only if Opaque keeps that Copilot code path and hits the bug. |
| `00-copilot-remove-terminal-hint.patch` | Removes a Copilot terminal hint from UI. (from name) | Maybe later - branding/product choice, not required for core Opaque goals. |
| `00-ext-git-ai-coauthor-off.patch` | Turns off Git AI co-author behavior by default. (from name) | Maybe later - product default choice. |
| `00-ext-github-authentication-use-pat.patch` | Changes GitHub authentication extension behavior to use PAT flow. (from name) | Maybe later - relevant only if Opaque keeps GitHub auth extension and wants this behavior. |
| `00-ext-github-remove-vscodedev.patch` | Removes vscode.dev-specific GitHub integration behavior. (from name) | Maybe later - only if that Microsoft service link appears in Opaque's target feature set. |
| `00-extension-disable-signature-verification.patch` | Disables extension signature verification behavior. (from name) | No - security tradeoff; do not copy without a clear Opaque requirement. |
| `00-remote-add-missing-dependencies.patch` | Adds missing dependencies for remote features. (from name) | Maybe later - only if Opaque builds remote components and hits the issue. |
| `00-remote-add-url.patch` | Adds/adjusts remote server URL handling. (from name) | Maybe later - remote-specific. |
| `00-remote-disable-client-validation.patch` | Disables remote client validation. (from name) | No - security/compatibility tradeoff; avoid unless required. |
| `00-remote-remove-missing-vsda.patch` | Removes or guards missing VSDA dependency for remote scenarios. (from name) | Maybe later - only for remote builds with that dependency problem. |
| `00-security-add-command-filter.patch` | Adds filtering for commands to reduce risky command exposure. (from name) | Maybe later - security hardening worth reviewing, but not in Opaque's stated scope. |
| `00-settings-gallery.patch` | Adds Open VSX/gallery URL fields and env-var overrides for the extensions gallery. (read) | Yes - directly matches Opaque's Open VSX goal. |
| `00-settings-user-product.patch` | Changes how user/product settings are handled. (from name) | Maybe later - only if Opaque needs custom product settings loading. |
| `00-telemetry-disable.patch` | Sets telemetry, crash reporting, experiments, and natural-language online search defaults to off. (read) | Yes - directly matches Opaque's "no Microsoft telemetry" goal. |
| `00-tunnel-disable-recommendation.patch` | Disables tunnel recommendation UI/behavior. (from name) | Maybe later - product cleanup, not required now. |
| `00-ui-custom-font.patch` | Applies a custom UI font. (from name) | No - VSCodium branding choice, not Opaque's. |
| `00-ui-disable-modernui.patch` | Disables modern UI behavior. (from name) | No - product taste, not required. |
| `00-ui-improve-eol-banner.patch` | Adjusts end-of-life banner behavior/text. (from name) | Maybe later - only if Opaque keeps that banner and needs different wording. |
| `00-ui-report-issue.patch` | Changes the "report issue" flow/links. (from name) | Yes - Opaque should point issue reporting to its own tracker. |
| `00-update-disable.patch.yet` | Disables update UI/mechanism when selected. (from name; disabled file) | Maybe later - useful if Opaque does not ship Microsoft's update channel. |
| `00-update-rename-cache-path.patch` | Renames update cache path. (from name) | Maybe later - only together with an Opaque update system. |
| `00-vsce-use-custom-lib.patch` | Makes vsce-related tooling use a custom library. (from name) | No - VSCodium release tooling concern. |
| `10-version-add-release.patch` | Adds release/version information to builds. (from name) | Maybe later - only if Opaque adopts VSCodium-style release version stamping. |
| `11-update-use-github-release.patch` | Makes update checks use GitHub releases. (from name) | Maybe later - only if Opaque uses GitHub releases for updates. |
| `12-update-add-cooldown.patch` | Adds cooldown logic to update checks. (from name) | Maybe later - only with Opaque update flow. |
| `20-keymap-use-custom-lib.patch` | Uses a custom keymap library. (from name) | No - not related to Opaque's stated goals. |
| `21-policy-use-custom-lib.patch` | Switches policy watcher to VSCodium's library and registry path. (from name, and documented in `docs/patches.md`) | Maybe later - relevant only if Opaque needs Windows Group Policy support under its own name. |
| `22-osproxy-use-custom-lib.patch` | Uses a custom OS proxy library. (from name) | No - not related to Opaque's stated goals. |
| `30-build-add-missing-dependencies.patch` | Adds missing build dependencies. (from name) | Maybe later - only if the same build break appears. |
| `40-cli-use-reh-archive.patch` | Adjusts CLI to use REH archive behavior. (from name) | Maybe later - only if Opaque ships remote/CLI artifacts the same way. |
| `50-build-improve-gulp-tasks.patch` | Improves or fixes gulp build tasks. (from name) | Maybe later - only if Opaque uses the same packaging flow and needs the fix. |
| `51-build-disable-non-ascii.patch.no` | Disabled patch related to non-ASCII build behavior. (from name) | No - disabled. |
| `52-ext-copilot-remove-it.json` | JSON action file that removes Copilot-related Italian localization/content. (from name) | No - very specific cleanup; not an Opaque goal. |
| `53-ext-copilot-remove-it.patch` | Patch that removes Copilot-related Italian localization/content. (from name) | No - very specific cleanup; not an Opaque goal. |
| `60-security-add-option-for-malicious-ext.patch` | Adds an option related to malicious extensions. (from name) | Maybe later - security feature, but needs product review. |
| `61-extension-close-connection.patch` | Fixes extension connection closing behavior. (from name) | Maybe later - bug fix worth reviewing if Opaque hits it. |
| `80-ui-disable-onboarding.json` | JSON action/config to disable onboarding elements. (from name) | Maybe later - only if Opaque wants a different first-run experience. |
| `81-ui-disable-onboarding.patch` | Patch to disable or change onboarding UI. (from name) | Maybe later - only if Opaque wants a different first-run experience. |

## 8. Merge versus patches for Opaque

| Topic | Git merge (Opaque today) | Patch files on clean release (VSCodium style) |
|---|---|---|
| Conflict handling | Conflicts appear during `git merge`; you resolve them in the source tree and keep the resolution in history. | Conflicts appear when `git apply` fails; you resolve them and regenerate patch files (`dev/update_patches.sh` flow). |
| Effort per VS Code release | Usually low while Opaque touches few core files; grows when upstream edits the same files. | Small when patch set is small; grows with every patched file because patches must be refreshed and revalidated. |
| How big Opaque's changes may be | Works well for small, localized edits and for Opaque-owned extensions. Large core edits create recurring merge conflicts. | Scales to large core forks, but every extra hunk increases patch-refresh cost and failure risk. |
| How contributors work day to day | Normal git workflow in one repo; easy to build and debug from the merged source. | Contributors debug a prepared `vscode/` source, then move fixes back into patch files or scripts; extra step and more tooling. |
| How the dev build works | Build the repo you are in (current Opaque model). | Fetch clean upstream, run prepare/patch scripts, then build the generated `vscode/` tree. |
| Risk of silent breakage | Merge conflicts are visible; but a "clean" merge can still hide behavior regressions. | A failed patch is loud; a patch that still applies can still change the wrong place. `undo_telemetry.sh` shows VSCodium also uses broad safety nets. |

**Recommendation (3-6 sentences):** Opaque should keep the current git-merge model for now. Opaque's own features already live in `extensions/opaque-*`, and its core VS Code changes are intentionally tiny (today only the `extensionsGallery` block in `product.json`). A VSCodium-style patch system would add script and patch-maintenance work before Opaque needs it. Opaque can still borrow VSCodium's concrete patch ideas: keep product identity in `product.json`, point the gallery to Open VSX, and add a deliberate telemetry-removal pass. Switch to generated patch files only if Opaque starts carrying many scattered edits to VS Code core files on every release.

## 9. What to take
- `patches/00-settings-gallery.patch` (VSCodium): copy the idea into Opaque's `product.json` handling and, if needed, a small core patch. It would replace the current manual Open VSX block in `product.json` with a more complete gallery config (`itemUrl`, `latestUrlTemplate`, `controlUrl`) and optional env-var overrides.
- `patches/00-telemetry-disable.patch` (VSCodium): use as a checklist for Opaque's planned "no Microsoft telemetry" change. It would add explicit default-off settings in VS Code core files (telemetry, crash reporter, experiments, natural-language search services) instead of relying only on product links.
- `undo_telemetry.sh` (VSCodium): adapt as an Opaque verification script (for example under `opaque/scripts/`) that scans the built source for `*.data.microsoft.com`. It would add a safety check after merges/patches; it should not replace source-level defaults.
- `prepare_vscode.sh` product-key block (VSCodium): reuse the key list as a template for Opaque branding work in `product.json`. It would cover names, data folders, bundle/protocol IDs, server/tunnel IDs, and report/update URLs when Opaque adds those planned core changes.
- `dev/update_patches.sh` + `utils.sh` (`apply_patch`) (VSCodium): keep as reference only. If Opaque later outgrows git merges, these files show a minimal patch-apply/refresh workflow (placeholder substitution, `git apply --reject`, regenerate patch from staged diff). They would replace Opaque's current "merge upstream tag" release flow.
