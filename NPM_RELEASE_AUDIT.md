# npm release audit — 2026-12-08

## Current disposition

Full production-source review backlog is closed; see SOURCE_AUDIT_COVERAGE.md and audit/source-review.json. The historical sections below retain their original results and package names. The current candidate is @zinh8803/*@0.2.0. Final artifact checks and exact-source CI6/6 passed at eeac687. Publication completed after owner2FA. All13versions0.2.0 are verified on npm; fresh npm-install consumer smoke passed. See the latest release entry.

Additional findings fixed: mutable retrieval cache, unchecked SDK/CLI counts, nested logger metadata disclosure/cyclic serialization, server close during indexing, stale web conversation/KB responses, and inconsistent FTS document ownership. New regression coverage exercises the backend findings; web changes have source/build coverage rather than new interactive QA. Known operational limitations are explicitly recorded in SOURCE_AUDIT_COVERAGE.md; full rebuild atomicity and forced-crash job recovery are not promised.

## A. Historical audit summary

**NOT READY TO PUBLISH.** Latest full verification:200tests/41files on Linux Node22.22.3 and24.22.3. Fifteen project findings: 0 Critical, 2 High, 9 Medium and 4 Low. Thirteen are fixed; two filesystem findings are mitigated for existing symlinks, with concurrent filesystem replacement outside the guarantee. Dependency audit fell from 43 advisories (3 Critical, 23 High, 16 Moderate, 1 Low) to **zero reported advisories** after validated dependency upgrades. This does not certify absence of undisclosed vulnerabilities.

The audit began at **9b01e1c**. At the user's request, all fixes were committed as **8edb4f2** on `codex/development`, then remote development **3739171** was merged as **4da7c99**. Its source tree matches the observed remote main **3f2102b**, so the newer image-generation/docs code is now included. Integration review found and corrected two Zod3-style record schemas in the ComfyUI provider for Zod4 compatibility. Complete production-source coverage remains unfinished. Passing tests are not a substitute for that review.

All 13 libraries are in the SDK/CLI dependency closure and need publication with the present architecture. Root, applications and examples remain private. Packages support ESM and TypeScript declarations on Node >=22.13; CommonJS compatibility is not promised. No package has been published and no push to main has been made.

## B. Package readiness matrix

| Package | Version | Dependencies | Build | Smoke coverage | Readiness |
| --- | --- | --- | --- | --- | --- |
| @lka/shared | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/storage | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/citations | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/core | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/domain | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/validation | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/knowledge | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/providers | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/retrieval | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/tools | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/memory | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/sdk | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |
| @lka/cli | 0.1.0 | Resolved in packed manifest | Pass | Shared SDK/CLI consumer | Blocked |

Each package includes MIT LICENSE, README, JavaScript and declarations. Native storage, SDK composition and CLI execute through the packed dependency graph. Individual public exports have not all been exercised independently.

## C. Findings

1. **Medium, fixed** — `packages/providers/src/ollama-provider.ts:178`. A model-pull stream containing progress then EOF previously resolved successfully. Reproduce with an injected fetch returning a progress NDJSON line and closing. Require the terminal success status. Regression added to providers.test.ts.
2. **Medium, fixed** — `packages/providers/src/ollama-provider.ts:327`, request body lifecycle. Request timer is cleared after response headers, before body consumption. A local server returning headers and then stalling can exceed the direct provider timeout. Reproduce with a loopback HTTP fixture that flushes headers and never completes JSON or NDJSON. Keep timeout ownership through body consumption and cancel the reader on early exit. Dedicated real HTTP stalled-body regressions pass for JSON and NDJSON. Core execution has a separate timeout, so impact differs by entry point.
3. **Medium, mitigated** — `packages/storage/src/file-storage.ts:58`, storage operations. Lexical child-path validation follows symlinks on read and write. An actor with local write access to storage can create a symlink pointing outside the storage root. Reproduce in a disposable directory by linking a document path to an outside marker file and calling readDocumentFile. Reject symlink components and use safe handle-based access, accounting for races. No remote route for creating such a symlink was established.
4. **Medium, fixed** — `packages/core/package.json:24` and sibling package engines. Published metadata advertised Node 20.0 although AbortSignal.any requires a later runtime and repository tooling requires >=22.13. Install the old artifact under Node 20.0 and execute cancellation composition to expose the mismatch. Metadata and package READMEs now state >=22.13.
5. **Low, fixed** — `scripts/smoke-release.mjs:17`. Consumer directory was inside the checkout and installation forced offline mode. A clean cache fails resolving semver-selected dependencies (observed missing mammoth 1.13.1). Consumer now uses os.tmpdir and ordinary verified registry installation. CLI help added to smoke checks; CI now runs artifact smoke.
6. **Low, fixed** — package manifests lacked repository/homepage/bugs metadata. Inspect packed JSON to reproduce. All 13 manifests now identify the repository directory, homepage and issue tracker.

7. **High, fixed** — `packages/knowledge/src/ingestion-service.ts:168`. Incremental replacement deleted an existing Ready document before parsing/embedding its replacement. Reproduce by importing a document, then making the embedding provider fail during a same-name incremental update. The original record, chunks and source were lost. The fix retains the original until replacement processing succeeds. The regression checks all three remain readable on embedding failure. Concurrent same-name updates and crash-atomic database/filesystem changes remain unverified.
8. **Medium, fixed for background indexing** — `packages/sdk/src/index.ts:393` and `packages/knowledge/src/indexing-queue.ts:92`. Calling synchronous `close()` during a queued reindex closed SQLite before the worker completed; database errors outside the per-job catch could become unhandled promise rejections. Reproduce by pausing reindex on a promise, enqueuing it, closing the runtime, then releasing the promise. Close now throws while indexing is active and keeps SQLite open; callers must await `drainIndexingQueue()` first. Detached worker failures are observed/logged while concurrent drain callers still receive the rejection. Two regression tests verify successful job completion after a refused close and fatal repository errors with/without drain. This guard does not track arbitrary concurrent SDK requests: callers must finish those before closing.

9. **Medium, fixed** — `packages/storage/src/database.ts:83`, runMigrations. Migration eligibility was read before acquiring the transaction lock; a second connection could finish migrations in that window, causing the first to execute duplicate DDL. Regression injects a second real connection between the snapshot and write; it fails before the fix. Each migration now takes an immediate write transaction and rechecks the migration row under that lock. The test preserves a KB written by the competing connection. This is deterministic interleaving coverage, not a multiprocess stress benchmark.
10. **Medium, fixed** — `packages/storage/src/database.ts:33`, constructor. Initialization failure leaked the already-open native SQLite handle. Regression injects a throwing logger during initialization and confirms the handle remained open before the fix. Initialization is now wrapped in cleanup/rethrow; regression verifies the handle closes and original error propagates.
11. **High, fixed** — `packages/storage/src/vector-repository.ts:145`, upsertEmbeddings/searchSemantic. The public repository accepted a chunk from KB B with a KB A vector scope. SQL foreign keys validate each ID separately, not their relationship; semantic joins filtered only the vector scope. This could expose B's chunk in A's semantic results after inconsistent writes. Reproduce by creating a Ready chunk in B and passing its ID to upsertEmbeddings with A's ID. Regression demonstrates that this write was accepted before the fix. Scoped chunk/document ownership is now checked inside the vector write transaction, and both native and JS search joins require matching chunk/document/vector scopes. Tests also inject a historical inconsistent row, confirm it is invisible in A, then verify a valid B write repairs its scope. No unauthenticated HTTP exploit or historical data breach is claimed.

12. **Medium, mitigated** — `packages/sdk/src/image-generation.ts`, filesystem operations. The gallery accepted an existing symlink/junction as its directory and followed symlink image files. Reproduce by generating an image, moving the gallery directory, replacing it with a junction, then reading/deleting the image or starting another job. Existing-path checks now cover directory, metadata, PNG, temporary metadata and failure cleanup. Regression confirms external bytes remain unchanged and no new external PNG is written. Another test blocks a linked PNG file. Data-directory ancestors must remain trusted; this is not race-free against a concurrent hostile filesystem writer.
13. **Low, fixed** — `packages/sdk/src/image-generation.ts`, execute. Cancelling immediately after start still called the provider after asynchronous directory setup. A custom provider ignoring an already-aborted signal could perform unnecessary generation. Regression uses a spy provider and immediate cancel; it was called before the fix and is not called afterward. Abort checks now precede setup and provider invocation. In-flight cancellation still depends on the provider honoring its signal.

14. **Medium, fixed** — `packages/core/src/agent-runtime.ts`, generation loop; `packages/core/src/abortable.ts`. Custom chat adapters could ignore AbortSignal and leave `iterator.next()` pending forever. The runtime timeout only aborted a signal, so the run and semaphore slot never completed. Reproduce with an injected async generator awaiting a never-resolving promise, then cancel or let the20ms runtime deadline expire. Two regressions timed out before the fix and now reject with cancellation/timeout, then complete a following Lite request. Each next() and cleanup wait is now abort-bounded. This releases runtime ownership; it cannot forcibly stop arbitrary injected adapter code or guarantee adapter-owned resource cleanup.
15. **Low, guarded** — `packages/shared/src/domain-pack.ts:4` and `scripts/pack-release.mjs`. Changesets updates manifest versions but does not update the hardcoded runtime compatibility version. Applying the pending minor release without updating this constant would advertise an old CLI/Domain Pack runtime version. Pack now rejects a built RUNTIME_VERSION that differs from the shared manifest, and Changesets instructions require updating the constant and rebuilding. Versions were not applied during this audit.

Security tests also cover KB isolation, API auth/origin checks, loopback-only providers, redirects, ZIP traversal, cancellation and citation integrity. Constructor cleanup and the stale migration snapshot now have targeted regression coverage. Full review still needs interrupted-job recovery, wider concurrency stress, memory bounds and remaining production entry points.

Dependency remediation: Vitest4.1.12, unpdf1.4.0, csv-parse7.0.3, Hono adapter2.1.11, Zod4.6.7 and the VitePress Vite6.4.6 override. Native Zod OpenAPI conversion replaces zod-to-json-schema. Explicit partial update schemas preserve omitted fields under Zod4; regression coverage and CHANGELOG record the public schema-type compatibility change. Changesets3.1.0 is pinned. Lockfile changes resolve declared dependency changes; no advisory was hidden by disabling checks.

Tarball validation rejects development/private data paths and scans tested private-key/npm/GitHub-token patterns. It validates exports, main/types/bin targets, workspace reference resolution, dependency order and cycles. All 13 artifacts include MIT LICENSE, README, JavaScript and declarations. These bounded scans cannot prove absence of arbitrary secrets. `DEPENDENCY_LICENSES.md` lists resolved production metadata and reviewed duck/sqlite-vec licenses; redistribution notices still need preservation. Native dependencies execute installation/build scripts; consumers must review their resolved graph, which is not pinned by this monorepo lockfile.

## D. Test evidence

Linux x64, pnpm11.5.1. Evidence is stored under `/workspace/audit-evidence/`.

| Command / check | Result | Evidence |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | Pass on Node24 | Earlier frozen-install run |
| `pnpm verify` on Node24.22.3 | Pass: build, lint, typecheck, 35 files / 174 tests | `lifecycle-verify.log` |
| `pnpm audit --json` after Changesets installation | 0 advisories | `release-audit.json` |
| `pnpm changeset status` | 13 packages planned for minor releases; versions not applied | `changesets-status-final.log` |
| Node22.22.3 external artifact smoke at earlier revision | Pass | `zod-smoke22.log` and earlier smoke report |

Final validation also passed:

| Command / runtime | Result | Evidence |
| --- | --- | --- |
| Frozen install, native rebuild, `pnpm verify`, Node22.22.3 | Pass: build, lint, typecheck, 35 files / 174 tests | `node22-full.log` |
| `pnpm release:pack`, Node24.22.3 | Pass: 13 artifacts | `lifecycle-pack.log`, `release/manifest.json` |
| `pnpm release:smoke`, Node24.22.3 | Pass | `lifecycle-smoke24.log` |
| `pnpm release:smoke`, Node22.22.3 | Pass | `lifecycle-smoke22.log`, `release/smoke-report.json` |
| `git diff --check` | Pass | Local working tree check |

These final runs include both the incremental-import and background-indexing fixes. The official Node22 binary was SHA256-checked before use. The isolated source-copy install uses `--package-import-method copy`, followed by `pnpm rebuild better-sqlite3`, to avoid sharing native build output with Node24.

Artifact smoke installs the actual manifest-checksummed tarballs into a fresh external temporary consumer and checks ESM, NodeNext declarations, CLI help, SDK initialization, native SQLite, KB creation, document import, Lite Mode and verified citations. Initial offline installation failed on uncached mammoth1.13.1; removing the offline-only assumption fixed the consumer setup.

Windows/macOS have not been executed for these local audit changes. Remote baseline CI has now been inspected: all six OS/Node jobs passed for3739171; see the current evidence below. The CI workflow defines Node22/24 on ubuntu-latest/windows-latest/macos-latest and runs frozen install, verify, examples, pack and smoke. Real Ollama Standard Mode inference has not been validated in this audit. Fixture tests do not establish model quality.

Registry lookups returned404 for all13names at check time. This means no public metadata was returned; it does **not** establish namespace ownership or publish permission.

## E. Remaining blockers

- Finish the remaining production-source review, including newly integrated image-generation code. Upstream reconciliation through3739171 is complete.
- Run and inspect the Windows/macOS CI jobs for the exact release revision. Finish lifecycle/concurrency and external-consumer cancellation coverage.
- Review final consumer dependency licenses/notices and native install scripts before distribution.
- Verify npm scope ownership and publisher identity; configure package-level trusted publishing and a protected GitHub environment. Recheck registry state immediately before release.

## F. Controlled release process

Changesets is installed and configured (`.changeset/config.json`); the pending changeset plans minor updates for all13packages. The local comparison ref main is at9b01e1c, not the newer remote main. Align it with the eventual reviewed release base before versioning. No publishing workflow is enabled.

After closing blockers, review `pnpm changeset status`, run `pnpm changeset version`, inspect every version/dependency/release-note change, and regenerate the lockfile. Update `RUNTIME_VERSION` in shared to the new shared manifest version, review Domain Pack compatibility ranges, then run frozen install, `pnpm verify`, `pnpm release:pack`, and `pnpm release:smoke` on the approved revision. Review the regenerated manifest and checksums. Versioning and publishing have not been run during this task.

For future publication, configure npm Trusted Publishing for each package to the exact repository/workflow/environment. Use a protected environment with required reviewers, manual `workflow_dispatch`, `contents: read`, `id-token: write`, and an npm CLI supporting OIDC. Preserve branch protection. The owner may need to bootstrap first publication before configuring trusted publishing; scope ownership must be established first. Avoid long-lived npm tokens.

The following is the current0.1.0 artifact dependency order, for a future approved OIDC job only. Regenerate these filenames after Changesets versioning; never publish stale pre-version artifacts.

```sh
npm publish release/lka-shared-0.1.0.tgz --access public --provenance
npm publish release/lka-storage-0.1.0.tgz --access public --provenance
npm publish release/lka-citations-0.1.0.tgz --access public --provenance
npm publish release/lka-core-0.1.0.tgz --access public --provenance
npm publish release/lka-domain-0.1.0.tgz --access public --provenance
npm publish release/lka-validation-0.1.0.tgz --access public --provenance
npm publish release/lka-knowledge-0.1.0.tgz --access public --provenance
npm publish release/lka-providers-0.1.0.tgz --access public --provenance
npm publish release/lka-retrieval-0.1.0.tgz --access public --provenance
npm publish release/lka-tools-0.1.0.tgz --access public --provenance
npm publish release/lka-memory-0.1.0.tgz --access public --provenance
npm publish release/lka-sdk-0.1.0.tgz --access public --provenance
npm publish release/lka-cli-0.1.0.tgz --access public --provenance
```

Bind publication to reviewed SHA256 values in `release/manifest.json`. Root/apps/examples must remain private. Package READMEs document npm CLI/SDK installation, local persistence and shutdown requirements in English/Vietnamese.

## G. Final verdict

**NOT READY TO PUBLISH.** Verified fixes and local release artifacts are prepared. Full source coverage, upstream reconciliation, cross-platform evidence and owner-controlled publishing setup remain open.

## Storage audit continuation — 2026-12-08

The migration/constructor regressions failed against the previous code (`migration-before.log`) and pass after the fixes. Cross-KB vector writes were accepted before the fix (`vector-before.log`); regression now rejects them and checks historical inconsistent-row filtering in both native-enabled and JS fallback configurations.

Full verification passed178tests/37files on Linux Node24.22.3 and Node22.22.3 (`storage-final-verify24.log`, `storage-final-verify22.log`). Repacked13artifacts (`storage-final-pack.log`) and Node24 external consumer passed (`storage-final-smoke24.log`). Earlier lifecycle evidence is retained as history. These changes add no schema migration and do not scan or mutate the user's existing data.

Final storage artifact consumer smoke also passed on Linux Node22.22.3; evidence: /workspace/audit-evidence/storage-final-smoke22.log. Both supported Node runtimes now cover the latest storage fixes.

## Continue on codex/development — 2026-12-08
- User requested moving current code to codex/development and continuing fixes. Created local branch preserving all edits, committed audit checkpoint8edb4f2, then merged origin/codex/development3739171 as4da7c99. Resolved four conflicts by retaining both audit safeguards and upstream image/docs changes. Branch tracks origin/codex/development; no push performed.
- Remote development3739171 has the same source tree as observed origin/main3f2102b; upstream reconciliation is complete through that point.
- Integration build exposed two Zod3 record signatures in ComfyUI history/output schemas. Adapted both to explicit string-key Zod4 records. Existing image workflow/status/error/cancellation/API tests run in the full suite.
- Linux Node24.22.3 and22.22.3 verify passes41files/195tests, build/lint/typecheck;13tarballs repacked and Node24 external consumer passes. Evidence development-verify24.log, development-verify22.log, development-pack.log, development-smoke24.log under /workspace/audit-evidence.
- Complete source audit, real ComfyUI/Ollama inference, Windows/macOS evidence and publisher setup remain outstanding. No model quality claim, publication or push.

The merged development artifacts also pass Node22.22.3 external consumer smoke (development-smoke22.log); both runtime checks use the latest13tarballs.

## Image storage and early cancellation — 2026-12-08
- Added three regressions; all failed on prior code: gallery junction follows external storage, PNG symlink exposes target bytes, immediate cancellation still invokes provider.
- Reject existing directory/metadata/PNG/temp symlinks in generated image operations and cleanup. Abort checks before directory setup and provider invocation prevent already-cancelled work. Parent data directory remains trusted; concurrent path replacement is not race-free.
- Full verify on Linux Node22.22.3 and24.22.3 passes41files/198tests, build/lint/typecheck.13tarballs repacked; Node24 consumer smoke passes. Evidence image-storage-before.log, image-storage-verify22.log, image-storage-verify24.log, image-storage-pack.log, image-storage-smoke24.log under /workspace/audit-evidence.
- Audit now13findings:2High,8Medium,3Low;11fixed,2existing-symlink mitigations. Remaining full-source/OS/inference/publisher gates unchanged. No user data changes, push or publication.

Latest image-storage artifacts also pass Node22 external consumer smoke; image-storage-smoke22.log records the result.

## Full-task coverage checkpoint — 2026-12-08

The reattached task matches the original eight-phase audit. `SOURCE_AUDIT_COVERAGE.md` now lists every production source file and separates AST checks from targeted manual review.83files/14,417lines were statically inventoried, with0 undeclared external imports and0 explicit any keywords. A separate263tracked-text-file scan found0 matches for the specified private-key/npm/GitHub-token patterns. Neither scan is an exhaustive secret or semantic analysis; remaining manual review is explicitly listed, not silently marked complete.

Resolved production dependency traversal found222unique package paths. Lifecycle hook review found one production install hook (better-sqlite3 prebuild download/native compilation) and13prepare hooks. See DEPENDENCY_LICENSES.md and evidence resolved-install-scripts.json. Fresh pnpm audit reports0advisories across625total dependencies (coverage-dependency-audit.json).

GitHub API now responds successfully. [Development baseline CI](https://github.com/zinh8803/ai_agent/actions/runs/47985282896) at3739171 completed all six Ubuntu/Windows/macOS × Node22/24 jobs successfully, including verify/examples/pack. Those jobs did not run the new artifact-smoke step and predate local audit fixes; they cannot close the exact-release-revision CI gate. Evidence github-actions-read.json and github-baseline-jobs.json. No workflow was dispatched and no code was pushed.

`npm whoami --registry=https://registry.npmjs.org` returned ENEEDAUTH. Publisher identity and @lka ownership remain unverified; publication instructions are conditional and must not be executed yet. No login or token setup was attempted.

Frozen install and full verify pass200tests/41files on Linux Node24.22.3 and22.22.3. Artifact smoke now explicitly asserts sqlite-vec native loading, rejects missing-agent and pre-aborted requests, verifies cancellation creates no conversation, and confirms a subsequent Lite/citation request still works. Evidence coverage-install.log, coverage-verify24.log, coverage-verify22.log and coverage-version-pack.log. Final artifact smoke evidence is recorded after completion.

| Requested phase | Current status |
| --- | --- |
| 1 — Codebase/packages | Dependency closure and private/public package inventory established |
| 2 — Full source review | Whole-tree static checks and targeted review; manual gaps enumerated in SOURCE_AUDIT_COVERAGE.md |
| 3 — npm manifests |13artifacts validated; ownership/authentication remains external |
| 4 — Execution tests | Linux22/24 passes; prior six-job CI verified; current remote matrix still pending |
| 5 — Security/contents/licenses | Bounded tracked/tarball scans and resolved metadata/hooks reviewed; complete dependency-code/legal certification not claimed |
| 6 — Documentation | npm SDK/CLI usage, Node support, compatibility and persistence/shutdown notes present in VI/EN package docs |
| 7 — Release process | Changesets, version guard, artifact gates and OIDC proposal prepared; no publication workflow enabled |
| 8 — Report/verdict | Report delivered; NOT READY TO PUBLISH while named gates remain open |

Final current13artifact consumer checks pass on Node24 and22: coverage-final-smoke24.log and coverage-final-smoke22.log. Source inventory hashes refreshed after the final pack guard.

## Personal npm scope candidate — 2026-12-08

This section supersedes the earlier package names and version-planning status. The owner chose the personal npm account `zinh8803`; `npm whoami --registry=https://registry.npmjs.org` confirmed that account on the Windows workstation. No credentials are recorded in this repository.

- All 13 public packages now use `@zinh8803/*`; private workspace applications/examples, imports, aliases, CI filters and installation examples were updated consistently. Historical audit/handoff entries retain the old `@lka` names as historical evidence.
- Applied the existing Changesets minor-release plan: all 13 package versions are `0.2.0`, with generated changelogs. Built runtime compatibility must match `RUNTIME_VERSION = 0.2.0`. The example Domain Pack explicitly accepts both `^0.1.0` and `^0.2.0`; third-party packs keep their declared compatibility requirements.
- PR6 baseline commit `916caa7bb0a341da2d87143b2d8bc9195bf7c889` passed all six Windows/Linux/macOS × Node22/24 CI jobs, including external consumer smoke: https://github.com/zinh8803/ai_agent/actions/runs/48105772566 . This closes the old baseline CI gap, but is not evidence for a later changed release candidate.
- Windows Node22.22.3 baseline verification passed42files/201tests plus build/lint/typecheck; dependency audit reported0advisories. Scope/version changes require their own final checks below.
- Authentication is established; actual publication is not. Full manual production-source audit remains incomplete as documented in SOURCE_AUDIT_COVERAGE.md; this scope/version migration does not certify those gaps closed. npm package bootstrap and optional future OIDC configuration are distinct steps.

Do not execute the old `lka-*-0.1.0.tgz` command list above. Use only filenames and SHA256 values from the newly generated `release/manifest.json`. Public SDK/CLI names are `@zinh8803/sdk@0.2.0` and `@zinh8803/cli@0.2.0`. Root/apps/examples remain private and must not be published.

### Candidate validation result
- Windows Node22.22.3: frozen install, build/lint/typecheck,42test files/201tests PASS after the namespace/version migration. Logs: .phase5-preview/personal-scope-{install,verify}.log.
- All13 @zinh8803 artifacts0.2.0 packed and inspected; independent temporary consumer install passed ESM, NodeNext declarations, native SQLite/sqlite-vec, SDK Lite/citations, missing-agent/cancellation behavior and CLI help. Logs: .phase5-preview/personal-scope-{pack,smoke}.log; release/manifest.json and release/smoke-report.json hold local evidence.
- Registry lookups returned404 for all13 new names before any publication; npm authentication returned zinh8803. Neither lookup nor dry-run constitutes publication. Remote CI must be checked again for the new namespace/version commit.
- npm publish --dry-run --access public passed for all13manifest-checksummed tarballs. This validates packaging only; it does not upload packages or prove a later publish will bypass npm2FA.

## Full-source audit final local validation
- Windows Node22.22.3: build/lint/typecheck and215tests/46files PASS (.phase5-preview/full-audit-final.log).
- Fresh dependency audit:0reported advisories.13artifacts repacked and independent consumer smoke PASS (.phase5-preview/full-audit-{pack,smoke}.log).
- Source review complete for87production files; remaining exact-commit CI gate is pending push. No npm publication.

## Release gate and npm authentication — 2026-12-09
- Audit/source commit eeac68740330b0e59226355cfa67461f26c22b04 pushed to PR6. Exact push CI run48112470977 completed SUCCESS6/6 Windows/Linux/macOS x Node22/24, including verify/examples/pack/consumer smoke. Duplicate PR run still had queued/running jobs at last check; do not conflate it with the completed push matrix.
- Final13checksum-verified tarballs passed npm publish dry-run. Actual first publish @zinh8803/shared@0.2.0 was attempted after gates; npm rejected E403 requiring2FA or a granular bypass token. npm whoami is zinh8803. Follow-up registry lookup returned404. No packages published; remaining12not attempted.
- Await owner enabling/confirming npm2FA, then use interactive publication authentication. Never request credentials/OTP/recovery codes in chat. Use release/manifest.json and recheck checksums; source candidate eeac687 is CI-verified. Documentation-only follow-up does not change package code.

## npm publication verified — 2026-12-09
- Owner completed npm browser2FA; all13 @zinh8803/*@0.2.0 publication commands succeeded. Initial registry reads returned placeholder/404 metadata; subsequent direct version checks confirm all13versions with SHA512 integrity matching audited tarballs. npm staging list was empty; no pending staging approval identified.
- Fresh external consumer installed @zinh8803/sdk@0.2.0 and @zinh8803/cli@0.2.0 using npm10.9.8 on Windows Node22.22.3, explicit public registry, empty userconfig and fresh temporary cache. npm installed91packages successfully; no workspace/file overrides.
- Consumer PASS: ESM import, NodeNext TypeScript declarations, native SQLite/sqlite-vec, createKB/import TXT/ask Lite with verified citation, missing-agent error, pre-cancel without conversation mutation, following query, CLI --help. No new Ollama/ComfyUI inference claimed. Temporary consumer cleaned safely; user data unchanged.
- Evidence: .phase5-preview/npm-install-smoke.log, release/npm-install-smoke-report.json and release/registry-verification.json. Release0.2.0 is public and downloadable. Existing generated tests/eval/report.json remains excluded.
