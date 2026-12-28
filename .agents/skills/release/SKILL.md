---
name: release
description: Prepare, verify, and publish puzzledict GitHub releases through a release PR and a verified candidate build.
---

# Release puzzledict

The main agent owns version selection, release risk decisions, and the confirmation with the maintainer. Use GPT-6.2 Sol with medium reasoning effort for deterministic steps such as version synchronization, candidate verification, and workflow dispatch. Phase one publishes to GitHub Releases. Chrome Web Store integration is phase two.

## Prepare a candidate

1. Review user-facing changes since the last published tag. Choose a patch for compatible fixes and routine data updates, a minor version for compatible features, or a major version for breaking changes. Check that the proposed tag and GitHub Release are unused. The extension and word-root data have independent versions.
2. Prepare a release PR targeting `main`. Keep `## [Unreleased]` in `CHANGELOG.md` and add `## [X.Y.Z] - YYYY-MM-DD` immediately below that section. Use `### English` and `### 简体中文` exactly once each as the two level-three headings. Put release notes under each heading. Use level-four headings such as `#### Added` or `#### 新增` for categories. Headings and HTML comments do not count as release notes.
3. Run `npm run release:version -- X.Y.Z` and `npm run release:check`. Run `npm run --silent release:notes -- X.Y.Z` to validate and print the requested candidate section. Existing historical entries can keep their original format.
4. Dispatch `build-and-package.yml` on the release PR branch with `gh workflow run build-and-package.yml --ref RELEASE_BRANCH -f release_candidate=true`. The candidate build runs pre-merge verification. Use the artifact named `puzzledict-vVERSION-RUN_NUMBER-attempt-RUN_ATTEMPT` from the successful run. It contains a single ZIP, `release-notes.md`, and `release.json` with `version`, `commit`, `tree`, and `sha256`.
5. Verify that the candidate commit is the release PR head, its tree matches the metadata, the ZIP hashes to the recorded SHA-256, and `release-notes.md` contains the formal bilingual notes. Record the build run ID and artifact ID for that attempt. Flag changes to extension permissions, privacy disclosures, or bundled licenses in the confirmation.

## Confirm and publish

1. Ask for one confirmation binding the version, candidate commit SHA and source tree SHA, ZIP SHA-256, build run ID, artifact ID, bilingual notes, and GitHub Releases channel. This confirmation authorizes merging and publishing that candidate. If those details change, the changed candidate requires its own confirmation.
2. After confirmation, merge the release PR and verify that the `main` source tree matches the confirmed candidate tree. If it differs, return to candidate preparation.
3. Manually dispatch `release.yml` on `main` with the confirmed `build_run_id`, `artifact_id`, `version`, and `sha256`. The default `publish=false` runs a full dry run after merge if needed. Set `publish=true` for the confirmed publish using the same inputs. The candidate build already completed pre-merge verification.
4. If a retry finds the correct release tag already present, use the same confirmed inputs. The workflow can recover from the tagged commit in `main` history. Verify the published tag, release notes, and ZIP against the confirmed candidate.
