# CURRENT STATE — LocalKnowledge Agent

## Image feature review — 2026-12-07
- Reviewed local image feature at664899a. Reproduced two SDK bugs with failing regressions: valid JSON-escaped prompts exceeded the32KiB metadata read limit, hiding completed images; missing PNG files surfaced raw ENOENT to SDK callers / HTTP500 instead of404.
- Raised bounded metadata read to64KiB (covers maximum accepted escaped input); normalize missing PNG to NotFoundError while preserving other I/O errors. Final pnpm verify PASS: build/lint/typecheck,38suites/184tests on Node22. No live ComfyUI inference, user-server restart, commit or push.

## Local image generation — 2026-12-07 (implemented locally)
- User requested a new branch from main and local text-to-image generation. Created codex/local-image-generation from origin/main9b01e1c (PR1 merged, includes privacy hardening). User has no image engine; hardware query found Intel UHD Graphics620. No engine/model download authorized or performed.
- Shared schema/provider port, fixed ComfyUI SD1.x/SDXL workflow, loopback-only/redirect-blocked requests, bounded PNG retrieval; SDK one active job/30min deadline, disk gallery capped200, scoped cancellation attempt (never global interrupt); protected HTTP status/jobs/files/delete routes.
- Added /images page with bilingual setup, prompt/checkpoint/size/steps/seed, real status polling, elapsed time, authenticated blob preview/download, gallery/delete. No KB/chat contents attached; separate model/engine needed. Completed metadata persists; pending job state does not survive server restart.
- Final pnpm verify PASS on Node22.22.3: build/lint/typecheck/docs,38 suites/182 tests, including15 image regressions (provider9/SDK4/HTTP1/UI1). Browser QA checked offline/setup/form states at1440x1000 dark and390x844 light without horizontal overflow. Real ComfyUI inference remains untested because no engine/model is installed.
- Finish review resolved stale polling errors on reconnection; source review confirmed existing UI conventions. Mechanical design scan found only an existing citation border at style.css944, outside image feature; no global restyle. Isolated preview used separate ignored QA data; user server/data untouched.
- No user data/config changes, active-server restart, commit/push or release repack. Setup guide EN/VI added. ComfyUI/model install and real image generation remain unverified until separately authorized setup.

## Client privacy hardening — 2026-12-07 (completed locally)
- Reviewed local MR snapshot e624d46..7a81369, especially import SSE, source/quality reads and chat. SECURITY.md records findings/data flows; no evidence of a past breach is claimed. Remote review comments were not fetched this turn.
- Added loopback-only validation to built-in chat/embedding and server settings; normalize localhost to literal IP; block redirects in providers and web API. Provider construction now precedes database open to fail safely on invalid URLs.
- Added originless cross-site/same-site Fetch Metadata rejection, privacy headers/CSP defense, upload storagePath omission, unexpected import SSE error redaction. Existing KB isolation/Origin/Host/token checks retained.
- Single-owner runtime remains: shared token grants all KB/history/backup access. No tenant accounts or application-level encryption; local Ollama/custom SDK providers remain trusted. Remote Ollama configurations now fail closed.
- Final pnpm verify PASS: build/lint/typecheck/docs,34suites/167tests on Node22.22.3. Includes real loopback redirects (zero requests reach target), blocked remote settings/providers, token gates before import/chat, originless cross-site requests, upload metadata and SSE error redaction; existing KB/XSS tests pass.
- Bundled Node24 initially failed DB tests because SQLite was compiled for Node22. Official Node22.22.3 downloaded into ignored .privacy-qa and SHA256 checked; prepend its node-v22.22.3-win-x64 directory to PATH when verifying with the current installed native dependency. Log .privacy-verify.log is ignored.
- No user data/config changes, server restart or release repack. Restart backend and refresh browser to apply runtime protections; older tarballs remain unchanged. No interactive browser/packet-capture or remote CI claim. Generated eval report restored to original after tests.
- User requested Git push after verification. Delivery targets origin/codex/development; commit/push outcome is recorded in Git history. QA runtime/logs and generated eval report are excluded.

Cập nhật2026-12-06. Phase1–4 hoàn tất; Phase5 implementation và bản phát hành local đã kiểm chứng. User chọn local-only, không publish npm/cloud. Remote hiện là https://github.com/zinh8803/ai_agent.git; funding chưa cấu hình.

## Đã kiểm chứng
- pnpm verify: build/lint/typecheck PASS,29 suites/140 tests. Final web/docs builds also pass; features2/4 available on codex/development.
- Domain Pack manifest/policy validation, ZIP bounds/path/symlink/executable/version checks; migration2 archive BLOB; SDK install/rollback/export/rebuild/uninstall; HTTP/CLI/UI integration.
- Examples standalone SDK/custom tool/Domain Pack pass. Chạy example bằng `pnpm --filter @lka/examples run pack` (không bỏ run).
-13 tarballs tại release/, manifest/checksums; isolated consumer smoke PASS native SQLite, SDK, citation và declarations.
- VitePress docs local /docs/, hướng dẫn VI/data-guide và nguồn dữ liệu theo lĩnh vực. Production smoke health/web/docs/guide/packs/OpenAPI PASS.
- Browser inspection docs home, Vietnamese data guide và Domain Pack empty/import controls. Lifecycle pack được test API/SDK; chưa claim exhaustive UI lifecycle.
- Lite5/5 và real Standard Qwen3:4b+bge-m3 5/5 có expected port + verified citations. Median Lite4.20ms; Standard37819.35ms. Node peak RSS88.40/98.07MiB, không gồm Ollama/GPU. Host32GB; xem benchmarks/README.md và raw reports.
- Graphify offline1625 nodes/3318 edges/111 communities, không có import cycles. Đã bỏ type-only cycle trong SDK bằng DomainPackHost contract. Không gọi LLM/cloud; semantic document labels có thể cũ.
- CI sửa Node20 không tương thích pnpm11.5.1 (cầnNode>=22.13), matrix22/24; setupNode trước pnpm; run pack rõ ràng.
- Preview session đã dừng; chỉ giữ dữ liệu QA riêng .phase5-preview. User data .lka-data không bị dùng cho benchmark.

## Còn phụ thuộc môi trường ngoài
- CI remote sáu tổ hợp OS/Node: remote đã có nhưng GitHub Actions API không xác thực trả404; gh CLI chưa cài, chưa đọc được run/log nên không thể chứng nhận pass.
- Hardware8GB/16GB: chưa có đúng máy để chứng nhận. Không suy ra từ32GB.
- Public release không được yêu cầu. @lka scope ownership chưa xác nhận.

## Giới hạn giữ nguyên
Core chỉ shared, SDK composition root; tools explicit plan không model-selected; DomainGuard lexical; Agent validation conservative direct extracts/numeric heuristic; memory bounded extractive. Không hứa loại bỏ hallucination. Backup SQLite không kèm file nguồn, cần copy toàn bộ dataDir khi đã dừng clients. Domain Pack export bản gốc, không gồm edits/history. Xem DECISIONS và RELEASE_CHECKLIST trước khi sửa.

Chạy `pnpm start` ở repo root để mở http://127.0.0.1:4317; docs /docs/. .env.example không tự nạp. Node>=22.13 +pnpm11.5.1 cho workflow.

## Chat interruption fix
- User summary run failed at120000ms; persisted conversation history remains intact. UI previously cleared streamed draft on any failure.
- Preserve incomplete answer in current view with unverified/unsaved label; create conversation before streaming; detect EOF without result. No partial output written into model memory. Reload/navigation still discards incomplete local drafts as explicitly labeled.
- Five regression tests cover timeout, EOF, Stop, network failure and successful result. pnpm verify PASS20suites/82tests. Refresh browser to load new web bundle.
- Long summaries: Settings Timeout(ms) may be raised to300000 (max600000), save and restart runtime; max output tokens can be lowered for shorter answers. Existing user settings were not changed.

## Language configuration fix
- Verified live KB and agent both language=vi. ContextBuilder previously omitted the response-language setting; now honors agent > KB > current-question auto. Policy/Lite headers follow resolved language.
- Qwen3 local (Ollama0.40.19) emitted untagged English reasoning with think:false; provider requests structured thinking for exact qwen3 family and ignores thinking. No-answer token exhaustion now errors.
-87 tests after language fix;89 tests after provider regression coverage, full verify passes. Temporary qwen3-lka:4b alias was ineffective and deleted; original models and user settings unchanged.
- Backend restart required to load new provider/core; browser Ctrl+F5 for labels. Core/provider release tarballs have not been repacked for this post-release fix.

- Real-provider summary probe with1536 output tokens exhausted thinking budget without final answer; new explicit no-final-answer error verified. A short greeting with structured thinking did return Vietnamese. Full real-model summary success is NOT claimed. Consider a non-thinking model or larger output/time budget; no downloads/config mutations performed.

## Resolved long silent summary — Qwen2.5
- User explicitly authorized downloading qwen2.5:3b and switching agent after a successful trial. Download completed; agent vinh now uses qwen2.5:3b. Only model field changed; KB/embedding/language/history/token limits remain intact.
- Existing Qwen3 think:true can take minutes without visible output; increasing output/time budgets alone did not solve the user experience. Keep this limitation explicit.
- Direct trial using actual KB chunks: Vietnamese summary, first token65.2s/total91.0s on initial load. Real HTTP stream after switch: Completed, first token18.482s/total21.497s,2 verified citations; saved conversation f24ab5d0-e99f-491b-90fb-361b369d7081. Not a claim of universal factual accuracy or full-document coverage.
- Chat UI shows elapsed seconds and a no-answer-yet notice after30s, with Stop available. Full pnpm verify PASS21suites/89tests. Ctrl+F5 loads new web bundle; agent switch already persisted via live API.

## Input understanding — 2026-12-06
- Social handling recognizes common accentless/glued greetings and shorthand, distinct thanks/goodbye/acknowledgement responses; full questions with greeting prefixes still reach retrieval.
- Shared QuestionInterpreterPort, domain implementation, SDK default wiring. Original question preserved in message/run; interpreted question recorded in analyze step, used for scoped retrieval and provided alongside original in answer context.
- Known shorthand/phrase splitting works offline, including Lite. Suspected glued words/abbreviations in Standard/Agent may use one local model call bounded to15s/192tokens, malformed/timeout fallback, caller abort propagation, numeric/negation guards. No automatic model download.
- Answer prompt uses source context for terminology and asks clarification for ambiguity. No universal typo correction or acronym accuracy claim; short unrecognized typos may not trigger interpretation, and model output can remain imperfect.
- pnpm verify PASS23suites/113tests. Actual Qwen2.5 SDK with isolated sample KB: xinchao4ms, tks2ms, glued summary8.7s, CSDL13.6s with1 verified citation. Summary had no valid citation; do not claim all generated facts verified. User KB/history unchanged; QA files only .phase5-preview/input-understanding.
- Restart server to load changes. Local release tarballs remain from earlier release.

## Answer integrity upgrade — 2026-12-06
- Citation verification checks current KB/content/document/page/heading, not only IDs; source text XML-escaped to prevent delimiter breakout.
- Require Citations now prevents unsourced final generation when no evidence; missing/invalid generated citations fall back to labeled current-source excerpts. Streaming remains provisional and visibly labeled; CLI prints changed final answer. This checks provenance, not full semantic entailment.
- Source preflight applies to citation-required flows. Numeric conflict detection fixed to preserve IP/decimal tokens and ignore standalone numeric fragments; semantic hybrid E2E and cancellation regression pass.
- Provider rejects EOF without done and done_reason=length rather than storing incomplete output; thinking filter handles mixed case and unfinished blocks.
- Full pnpm verify PASS24suites/121tests. pnpm evaluate:accuracy real qwen2.5:3b passed7/7 narrow fixture checks,2 extractive fallbacks; benchmarks/accuracy-local.json. Synthetic temporary KBs only, cleaned up; no user data/config changes.
- Restart backend and refresh browser to use new code. Release tarballs not repacked; remote CI/hardware gates unchanged.

## Critical refusal regression fixed — 2026-12-06
- User live summary and author queries were blocked at evaluate/conflicting_evidence before model generation. Actual DOCX contains chapter/figure numbering and workflow step references that matched the numeric heuristic.
- Standard now enforces source integrity without treating global numeric-conflict heuristics as a hard refusal. Agent Mode remains conservative. Numeric assertion heuristic restricted to declarative phrases; numbering regression fixtures added.
- Full verify PASS24suites/122tests. Exact user summary on actual retrieved chunks in isolated in-memory runtime: Completed35.2s,3citations, insufficientEvidence=false.
- Generic summary retrieval now includes KB name and objective/scope/results terms; answer prompt requests concise cited points instead of copying the table of contents.
- Final live HTTP test with agent test, exact question “Tóm tắt những ý chính”: Completed37.629s, first token30.364s,5 Vietnamese points and2 source-verified citations, saved conversation309b31a2-a5cd-459a-b4bb-1e627fb5bf52. This confirms answering/persistence, not full semantic accuracy: one point still describes document structure from the table of contents.
- Applied latest built server on4317: hidden node6988 from apps/server; same .lka-data. Logs .phase5-preview/server-current*.log. A historic persisted Generating run from16:08UTC remains stale; no recent request was interrupted. Full verify after final code changes PASS24suites/122tests.

## Authorship/source parsing fix — 2026-12-06
- Root cause: mixed-inline DOCX/HTML paragraphs lost plain role labels next to bold names. Fixed whole-block extraction and retained bare text around nested blocks; tests cover labels, formatting, offsets and script stripping. Authorship search adds role terms, preserves original question/KB scope. Prompt asks direct answers and distinguishes student/author from supervisor; no author names hardcoded, no model fine-tuning.
- Backed up DB aaa02b0e-1891-4f5d-a735-f1f4e1c046c1 before reindex. Actual thesis reindex e82ffc7d completed, Ready95chunks (previous86). Original file unchanged; both cover labels restored.
- Live API Qwen2.5 test: “ai làm luận văn này” correctly identifies NGÔ QUỐC VINH,27.875s; “ai hướng dẫn luận văn này” identifies ThS.Nguyễn Trường An,35.185s. Both1verifiedcitation; saved conversation242c6723-de82-46e9-aa59-4284623f5037; local evidence .phase5-preview/authorship-live.json.
- Earlier second probe timed out across an approximately11-hour session gap; fresh two-question probe completed. Source verification still does not prove all model claims. Existing older imported DOCX/HTML elsewhere need reindex to repair extraction.
- Final gate including nested-block text fix PASS24suites/126tests, build/lint/typecheck clean. Current server PID42536 on4317 uses latest build and same data directory.

## Response effort and beginner configuration — 2026-12-06
- Added persisted responseEffort low/medium/high/custom, migration3. Existing agents remain custom with original model/token values; new web agents default Standard+Low. Runtime presets: Low2chunks/4096context/512output, Medium5/8192/1024, High8/16384/2048. Applies to actual retrieval/provider context, caps source count, records budgets in generate steps. Not model-native reasoning effort; does not disable Qwen3 thinking or change model weights.
- Agent configuration includes beginner guide, effort select, model dropdown from live Ollama status, refresh, download with explicit button/progress/Stop/error handling, and collapsible advanced limits. Settings chat/embedding fields also use model dropdowns; default-model vs existing-agent guidance included. Model downloads do not happen automatically. Browser-safe preset subpath avoids bundling shared Node helpers.
- Full verify131/131 incl4runtime-budget tests and legacy DB migration/reopen test; final UI cleanup lint/web build passed. CUA reported local browser access unavailable, so no interactive browser QA claimed. Existing API tests cover confirmed model-pull SSE; no new model downloaded during this work.
- Backed up DB71cff77b-9a5e-4957-938b-669a8240e1d1 before migration; current server PID35596 on4317, healthy. User agents test/vinh unchanged (custom). Temporary QA agent was created and deleted after real HTTP Low test: actual thesis author correct,16.429s,2sources/1citation,1853prompttokens/22outputtokens; .phase5-preview/low-effort-result.json. One sample, not a general speed guarantee.
- To use: Ctrl+F5 → Trợ lý → Cấu hình → Low → Lưu trợ lý; select qwen2.5:3b already installed if desired. Medium for summaries. Older release tarballs not repacked.
- Chat now includes Low/Medium/High selector directly beneath the input beside Send. Default inherits agent setting; selection affects the next send/regenerate only, not saved agent configuration. Switch agent resets selection; streaming locks it. Shared request schema/core/SDK/regenerate route support the override. Full verify131/131 passed with extended override/HTTP tests. Current server PID6660 on4317 has latest build; refresh browser. Interactive browser QA remains unavailable.

## Page URLs and Vietnamese documentation — 2026-12-06
- App derives initial screen from pathname, pushes browser history when navigating and listens to popstate. Routes: /, /chat, /knowledge, /agents, /runs, /settings, /about. Sidebar uses real anchors with modified-click support. Existing server SPA fallback serves direct links/reloads.
- Docs now use VitePress root English and vi locales, separate nav/sidebar/footer labels and Vietnamese versions of all11 guide pages plus home. Fixed vi/quickstart relative links that escaped to English; app docs entry follows UI language. Added English data-guide counterpart to avoid missing locale page.
- verify133/133 incl routing and locale/file/link regressions; docs build passes. Live HTTP: all7app routes and12Vietnamese docs pages return200, Vietnamese HTML lang and sidebar links confirmed. No interactive browser test claimed. Static files are already served by existing server6660; no restart or user-data changes needed.
- User requested code review, commit and push. Pre-commit verify133/133 passed; generated graphify-out changes are intentionally left outside the commit. Local data, backups and tarballs excluded. Remote origin/main matched base ba9bca6 at review time; commit/push outcome is recorded in Git history.

## Citation context and document inspection — 2026-12-06
- Implemented user-selected features2/4 on codex/development: clicking a citation opens scoped source text with offset-based highlight, bounded context and page/heading/version. Reindexed/deleted sources fail explicitly with the saved excerpt labelled historical; no guessed matches.
- Knowledge document action is now “Xem & kiểm tra”: read-only extracted-text quality report, same-KB normalized duplicates, counts and refresh. Bilingual UI and data-guide instructions. No model calls, OCR, semantic grading, auto-edit/delete or new migration/dependency.
- pnpm verify PASS29suites/140tests (build/lint/typecheck/tests). Final web build and docs build pass; git diff --check clean. Regression coverage includes Unicode/repeated offsets, cross-KB denial, stale citations after reindex, duplicate isolation and extraction warnings.
- Live server restarted safely as hidden PID40636 on4317, same data directory. Real thesis read-only HTTP smoke: exact source offset0–1589 matches chunk,800characters after; quality86546normalized characters/95chunks/no warnings. This does not certify completeness or factual accuracy. No model/config/document/history changes during smoke.
- Ctrl+F5 to load latest web; click chat citation or Knowledge → document → Xem & kiểm tra. Interactive browser QA remains unavailable. No new commit/push for these features; pre-existing graphify-out changes untouched, eval report regenerated by tests. Release tarballs remain from earlier build.

## Run history pagination — 2026-12-06
- Added server-side SQL pagination across all history,10/20/50 rows, Previous/Next, current/total pages and run count. Polls selected page every3s; page size resets to1, pending requests cannot display another page's rows. Existing inspect/cancel/refresh retained; legacy /api/runs unchanged.
- pnpm verify PASS29suites/141tests, build/lint/typecheck clean. HTTP regression covers105runs across11pages, unique IDs, empty/out-of-range pages, invalid params and legacy100-item contract. No interactive browser test claimed.
- Server safely reloaded PID36840 on4317, same data directory. Live read-only page1/page2 smoke returned distinct IDs. No user data or model configuration changes; refresh browser to use. Changes remain uncommitted on codex/development alongside prior features.

## PR1 review, imports and mixed-file QA — 2026-12-06
- Implemented historical citation KB recovery, stage-based SSE import progress, bounded embedding batches, per-file failure continuation, local reranking and Low strong-phrase keyword fast path. Detailed decisions in DECISIONS.md; PR1 attachment added. Copilot quota exhausted; fixed actual Codex P2 source-scope review instead. No PR comments posted.
- Real diagnosis: OOP run3c9d1a96 took80.451s, retrieval202ms, generation80.235s with only2chunks. Top sources were title/contents slides; explanation ranked3rd and was omitted by Low. No evidence the model read all documents; model-load/hardware contribution remains unmeasured.
- Isolated in-memory QA copied extracted data from4existing docs/825chunks without modifying user files/config/history. New ranker selects the explanatory OOP slide first. Final qwen2.5:3b Low sample7.492s,1391prompt/139outputtokens,2verified citations, no fallback. Earlier runs still omitted citations; explicit source-number markers + concise required output format fixed this sample. Not a universal accuracy or latency guarantee. Evidence .phase5-preview/multifile-result.json, excluded from Git.
- Initial full verify146/146 passed; final gate after citation prompt/docs changes running. Deployment/commit status to follow.
- Final gate PASS146/146 (30suites), build/lint/typecheck/docs clean. Server PID36560 on4317 now serves latest changes; same data directory. Live read-only health/search smoke passed. Refresh browser. Updating PR1 on codex/development; preserve unrelated staged graphify-out deletions.

## Expanded explanation feature — 2026-12-07
- Added chat “Cách trả lời” selector, Bám tài liệu / Giải thích mở rộng; request-level SDK/API/core/regenerate plumbing. Explicit generated-example heading and untested-code label; existing effort budgets preserved, Medium suggested. Standard/Agent supported, Lite remains extractive.
- Uses app-owned separation of original source excerpts and generated explanation. Single local generation call, no automatic training/download/execution. Missing sources still refused. Generated code is not validated for correctness; real Qwen2.5 sample included an inconsistent explanation of a public setter, so do not claim code correctness.
- Isolated QA on4docs/825chunks with C# BankAccount question: final21.294s,2source citations, separate generated explanation/code, no writes to user docs/config/history. .phase5-preview/expanded-result.json. Earlier delimiter approach was replaced because small model ignored delimiter; topic retrieval improved from generic “ví dụ” matches to “tính đóng gói”.
- Final verify running; pending safe server refresh and requested Git push. Preserve unrelated staged graphify-out deletions and generated eval report.
- Final pnpm verify PASS32suites/152tests, build/lint/typecheck/docs clean. Safe local restart PID36560 →13856 on4317, unchanged .lka-data; health pass. Browser interaction not exercised. User requested push to codex/development; commit scope excludes unrelated staged graphify-out deletions and generated eval report.

## PR1 Copilot six findings — 2026-12-07
- Reviewed PR1 head4e299be (user removed graphify-out since previous work); all six current Copilot issues reproduced in code and fixed. Old citation-KB finding already fixed.
- Expanded verification now parses only app-added markers, displays all selected source excerpts, rejects missing/stale sources, and preserves source references like[99]. Agent expanded uses source-provenance checks without reparsing literal excerpt references as generated claims. Numeric indexing in unfenced code retained.
- Accentless navigation request exception fixed. HTTP/SDK citation source reads only one document by ID and checks KB. Migration4 adds idx_agent_runs_created_id; legacy DB migration/reopen and EXPLAIN QUERY PLAN tests confirm no temp sort and retained runs.
- Targeted29tests pass; final verify in progress. Pending backup/restart and requested Git push. No user data/config mutation during tests.
- Final verify PASS33suites/159tests, build/lint/typecheck/docs clean. Backed up SQLite857f6d07-a23d-4dad-bd70-bffb51f6115b before migration4. Safe restart PID13856 →28756, same .lka-data/4317; live health/history pagination pass. Requested commit/push includes only review fixes and handoff; generated eval report excluded.

## PR review follow-up — 2026-12-07
- Fixed Copilot discussion4817951702: document quality no longer loads/normalizes every peer body per request. Migration5 stores SHA-256 over NFC + collapsed whitespace, indexed by KB/hash/status; SDK reads one target and duplicate metadata only.
- Legacy backfill runs row-by-row once on migration; ingestion/reindex updates fingerprints atomically. Empty text excluded; Ready peers only; KB isolation preserved.
- pnpm verify PASS: build/lint/typecheck and33suites/160tests. Regressions cover legacy migration/reopen, Unicode/whitespace, empty text, cross-KB, failed/deleted/reindexed peers, index query plan and no corpus list on quality route.
- History-index review4817894466 was already fixed in49f9ce9; live EXPLAIN confirms idx_agent_runs_created_id covering index, no temporary sort.
- Backup c29d4a62-81b6-41b2-bc1f-860b2cc0a7dc before migration5. Server restarted safely PID13316, same .lka-data; all4documents fingerprinted and actual thesis quality HTTP returns ok/95chunks. User model settings unchanged. Generated tests/eval/report.json excluded from commit.

## npm release audit — 2026-12-08

- Initial audit and release preparation recorded in NPM_RELEASE_AUDIT.md. Verdict NOT READY TO PUBLISH. Full production-source review, dependency remediation/license review, Node22 and remote OS matrix, scope ownership and OIDC configuration remain open.
- Added npm repository/homepage/bugs metadata to 13 packages, aligned Node engines/READMEs to >=22.13, documented npm CLI/SDK usage.
- Fixed truncated model-pull success reporting with regression test. External temporary artifact consumer now installs from registry when cache is incomplete, checks CLI help, and is included in CI.
- Final Linux Node24.22.3 pnpm verify passes 34 files/168 tests; 13 tarballs packed and external SDK/native SQLite/Lite/citations/types/CLI smoke passes. Registry returns404 for all names; scope ownership unverified. pnpm audit reports43 advisories including3Critical/23High, pending compatibility upgrades.

## Audit continuation — 2026-12-08
- Provider body lifetime timeout and stream cancellation fixed; real HTTP stalled-body regression passes. Existing storage symlink/junction components rejected; race-free filesystem access is not claimed.
- Updated Vitest/unpdf/csv-parse/Hono adapter with lockfile. Audit drops43→10 (0Critical,2High); Zod3 and docs Vite5/esbuild remain flagged.
- Linux Node24 frozen install, verify34files/170tests,13tarballs and external consumer smoke pass. Full-source/license/Node22/OS/scope/OIDC review remains open in NPM_RELEASE_AUDIT.md.

## Dependency migration and Node22 evidence — 2026-12-08
- Zod4.6.7 and VitePress Vite6.4.6 override resolve remaining advisories. pnpm audit reports0 at all severities. Public schema compatibility change documented in CHANGELOG; native OpenAPI conversion replaces zod-to-json-schema.
- Explicit update schemas preserve omitted fields despite Zod4 defaults. Regression added; verify34files/171tests passes on Linux Node24.22.3.
-13tarballs and external consumer smoke pass on Linux Node24.22.3 and Node22.22.3 (official Node binary SHA256 verified). Node22 smoke covers native SQLite/SDK/CLI/types, not the entire unit suite.
- Artifact smoke now verifies SHA256 before installing. Full-source audit, license adjudication and remote Windows/macOS checks remain incomplete. Scope ownership/OIDC setup remains external. Verdict NOT READY TO PUBLISH.

## Release tooling and ingestion safeguard — 2026-12-08
- Changesets3.1.0 configured and validated with13minor changes planned. Versions not applied. Pack now validates dependency order/cycles/private targets and all exported entry points, with artifact path/credential scans.
- Fixed High-severity incremental-import loss: retain existing Ready document until new processing succeeds. Embedding-failure regression checks source/chunks/record preservation.
- Final Linux Node24 verify34files/172tests,13tarballs and external consumer smoke pass. Dependency audit remains0 after Changesets install.
- Resolved production license inventory in DEPENDENCY_LICENSES.md; duck BSD text and sqlite-vec upstream v0.1.9 MIT inspected.
- origin/main advanced to3f2102b (image-generation/docs changes). This working audit remains based on9b01e1c, with local main ref at baseline for Changesets. Reconcile upstream and finish full review/OS CI before publication.

## Indexing lifecycle and final Linux runtime checks — 2026-12-08
- SDK close now refuses to close SQLite while background indexing owns database work; callers await drainIndexingQueue first. Detached worker errors are observed/logged without swallowing errors for concurrent drain callers. Outstanding non-queue SDK operations remain caller-managed.
- Added lifecycle regressions for paused reindex/close/job completion and fatal repository errors with/without drain. Public behavior documented in README, CHANGELOG and pending Changeset.
- Full verify passes35files/174tests on Linux Node24.22.3 and Node22.22.3. Node22 ran in /workspace/audit-evidence/node22-source with copied package files and a separately rebuilt native SQLite binary.
- Repacked13tarballs and external consumer smoke passes on both Node24 and Node22. Evidence lifecycle-verify.log, node22-full.log, lifecycle-pack.log, lifecycle-smoke24.log and lifecycle-smoke22.log.
- Consolidated NPM_RELEASE_AUDIT.md so old dependency counts no longer appear as current blockers. Eight findings:1High,5Medium,2Low;7fixed and1symlink mitigation. Current advisory count0. Verdict still NOT READY: remaining source review, newer upstream image/docs code, Windows/macOS CI, final license/install-script review and owner namespace/OIDC setup.
- No npm publication, push or user-data mutation. Restored only generated tests/eval/report.json after verification.

## Storage concurrency and vector isolation — 2026-12-08
- Fixed stale migration snapshot with immediate write transaction and in-lock recheck; constructor closes SQLite on initialization failure. Two deterministic real-connection/native-handle tests fail before and pass after fixes.
- Fixed High cross-KB vector write/read inconsistency: validate chunk/document ownership in write transaction and constrain semantic joins by all scopes. Tests cover rejected foreign IDs, inconsistent historical row filtering and valid repair, native-enabled and JS fallback.
- Full Linux Node22.22.3 and24.22.3 verify passes37files/178tests.13tarballs repacked; Node24 external smoke passed. Logs storage-final-* under /workspace/audit-evidence. No user data migration, npm publish or push.
- Audit totals11findings:2High,7Medium,2Low;10fixed,1existing-symlink mitigation. Full-source/upstream/Windows/macOS/owner publishing gates remain open.

Final storage artifact consumer smoke also passed on Linux Node22.22.3; evidence: /workspace/audit-evidence/storage-final-smoke22.log. Both supported Node runtimes now cover the latest storage fixes.
## Restore image studio in local web — 2026-12-07
- User reported missing Create images. HEAD870dc9b includes merged PR3 image feature, but dist was still the pre-feature00:44 build; running server PID26924 served old artifacts.
- Rebuilt current checkout; pnpm verify PASS build/lint/typecheck and38suites/184tests. Safely restarted server PID13420 with same .lka-data, no recent active chat; no code/settings/document changes.
- Live /images200, served JS references image-studio and /images, gallery API200. ComfyUI unavailable at127.0.0.1:8188; no actual image generation claimed. User should refresh browser; engine must be started separately. Generated eval report remains uncommitted.

## Docs extensionless route fix — 2026-12-07
- Image studio links /docs/vi/image-generation and /docs/image-generation lacked .html; generated files existed but server returned404. Added extensionless HTML fallback after ordinary static docs serving; directory/assets/explicit HTML preserved, missing pages still404.
- Server build (TypeScript) and lint pass. Live HTTP6routes pass including exact reported URL, explicit HTML, VI/EN roots and data guide; missing route404 confirmed. Safely restarted PID9444, same data/settings, no active chat/image job. No browser interaction test claimed.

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

## Original eight-phase audit continuation — 2026-12-08
- Re-read the reattached original task; continued on codex/development. Added SOURCE_AUDIT_COVERAGE.md with83production files, AST/import/type/pattern checks and honest targeted-manual versus static-only status.263tracked UTF-8 files have0 tested token/private-key matches; bounded scan, not certification.
- Reviewed runtime/CLI/tools/retrieval/memory/server/pack code paths. Fixed stalled custom chat stream cancellation/timeout, two regressions fail before/pass after; subsequent Lite request verifies slot release. Arbitrary provider execution cannot be forcibly terminated.
- Consumer smoke explicitly checks native sqlite-vec, missing-agent errors, pre-cancelled request with no conversation mutation and following Lite/citation success. Pack rejects mismatch between built RUNTIME_VERSION and shared manifest; version instructions updated.
- Resolved production hook inventory222paths:1native install hook and13prepare hooks; DEPENDENCY_LICENSES.md records scope and residual supply-chain trust. Fresh dependency audit0advisories.
- GitHub baseline3739171 CI verified6/6successful jobs via API, run47985282896. This predates audit commits and artifact-smoke addition; current exact-revision remote evidence is still pending. npm whoami returned ENEEDAUTH, so ownership/publisher identity is unverified.
- Frozen install; full verify41files/200tests on Linux Node22.22.3 and24.22.3;13tarballs and strengthened external consumer smoke pass on both. Logs coverage-* under /workspace/audit-evidence. No push, workflow dispatch or publication. Full manual source gaps and current remote/owner gates remain explicit in report.

## Direct DOCX expansion bounds — 2026-12-08
- Direct DOCX imports now validate ZIP entry count, declared/actual expansion, per-entry size and compression ratio before Mammoth; encrypted/unsupported compression entries are rejected. Added yauzl as a direct knowledge dependency.
- Regression reproduces excessive-compression input reaching the parser before the fix; now rejected before conversion. Full Linux Node24 verify passes42files/201tests, build/lint/typecheck (docx-verify24.log). Node22 verification was started; completion is not claimed here.
- User requested skipping further checks and pushing current code to codex/development. Previous push0637d8e was confirmed; its CI had5/6successful jobs at last observation. New commit CI and npm/OIDC ownership remain unverified; no npm publication. Manual review continued but full audit is not certified complete.

## Personal scope preparation — 2026-12-08
- Owner chose personal npm scope @zinh8803; username verified via npm whoami after owner login. No secrets requested or stored in repo. Synced PR6 baseline916caa7 by fast-forward; preserved previous generated eval report under .phase5-preview/eval-report-before-npm-readiness.json.
- Renamed workspace package identities/imports/aliases/current docs/scripts/CI filters, applied pending minor Changeset to13public packages0.2.0, aligned RUNTIME_VERSION and example Domain Pack compatibility. Historical audit/handoff references preserved.
- Baseline exact PR6 CI6/6success including consumer smoke (run48105772566); Windows baseline verify201tests/42files and dependency audit0advisories pass. Final renamed/versioned checks pending; not published. Full manual-source audit gaps remain explicit.
- Final personal-scope verification PASS42files/201tests plus build/lint/typecheck;13tarballs0.2.0 and external consumer smoke pass including CLI/native SQLite/sqlite-vec/declarations/Lite/citations/cancellation. Registry returns404 for all13new names; publication not performed. Artifacts in ignored release/, logs .phase5-preview/personal-scope-*.log. Local running server was not restarted for this release preparation.

## Full audit requested before publish — 2026-12-08 (in progress)
- User explicitly selected completing audit before any npm publication. Personal-scope candidate ca5913b already pushed; no packages published. Earlier baseline full tests201/42 and13artifact smoke/dry-run passed, but new audit edits need fresh final gates.
- Confirmed11failing regression cases in .phase5-preview/audit-integrity-before.log: keyword/hybrid cache shares mutable result objects, retrieval numeric options accept invalid bounds, CLI top-k parses numeric prefixes/opens runtime before validation. Fixed cache clone-on-store/read, shared retrieval count/finite-threshold validation (1..1000), CLI strict integer1..20 before runtime. Targeted15tests now pass. Files packages/retrieval/src/input-* and packages/cli/src/input-integrity.test.ts are new; modifications not committed yet.
- Manual reading this continuation: full loaders, chunker/normalizer, domain guard/question interpreter, context builder/thinking filter, query rewriter/reranker, storage repositories/migrations/domain-pack repository, image service/provider, queue. Remaining coverage table needs updating only for actual reviewed files; full web main/image UI, shared contracts/utilities, examples/scripts still to read. Identified server graceful shutdown callback calls synchronous close while queue may be active; needs regression/fix. No new user data mutations/server restart.

## Completed production-source audit — 2026-12-08
- Reviewed all87production files, refreshed committed LF hashes/AST inventory (0explicit any), closed static-only backlog. Recorded non-atomic vector rebuild, forced-crash job recovery, trusted filesystem ancestors, parser isolation and real-model/hardware limits explicitly.
- Fixed retrieval cache mutation and numeric validation, strict CLI top-k, nested/cyclic logger metadata, graceful HTTP/indexing shutdown, stale web selection responses and inconsistent FTS document ownership.
- Final Windows Node22 build/lint/typecheck and46files/215tests PASS; dependency audit0advisories;13fresh artifacts and independent consumer smoke PASS. Evidence .phase5-preview/full-audit-* and audit/source-review.json. No browser interaction or new real inference claimed.
- Next: push audit commit, verify exact six-job CI, then proceed with controlled npm publication. No package published; user data/server process unchanged. Generated tests/eval/report.json excluded.

## Release gate and npm authentication — 2026-12-09
- Audit/source commit eeac68740330b0e59226355cfa67461f26c22b04 pushed to PR6. Exact push CI run48112470977 completed SUCCESS6/6 Windows/Linux/macOS x Node22/24, including verify/examples/pack/consumer smoke. Duplicate PR run still had queued/running jobs at last check; do not conflate it with the completed push matrix.
- Final13checksum-verified tarballs passed npm publish dry-run. Actual first publish @zinh8803/shared@0.2.0 was attempted after gates; npm rejected E403 requiring2FA or a granular bypass token. npm whoami is zinh8803. Follow-up registry lookup returned404. No packages published; remaining12not attempted.
- Await owner enabling/confirming npm2FA, then use interactive publication authentication. Never request credentials/OTP/recovery codes in chat. Use release/manifest.json and recheck checksums; source candidate eeac687 is CI-verified. Documentation-only follow-up does not change package code.

## npm publication verified — 2026-12-09
- Owner completed npm browser2FA; all13 @zinh8803/*@0.2.0 publication commands succeeded. Initial registry reads returned placeholder/404 metadata; subsequent direct version checks confirm all13versions with SHA512 integrity matching audited tarballs. npm staging list was empty; no pending staging approval identified.
- Fresh external consumer installed @zinh8803/sdk@0.2.0 and @zinh8803/cli@0.2.0 using npm10.9.8 on Windows Node22.22.3, explicit public registry, empty userconfig and fresh temporary cache. npm installed91packages successfully; no workspace/file overrides.
- Consumer PASS: ESM import, NodeNext TypeScript declarations, native SQLite/sqlite-vec, createKB/import TXT/ask Lite with verified citation, missing-agent error, pre-cancel without conversation mutation, following query, CLI --help. No new Ollama/ComfyUI inference claimed. Temporary consumer cleaned safely; user data unchanged.
- Evidence: .phase5-preview/npm-install-smoke.log, release/npm-install-smoke-report.json and release/registry-verification.json. Release0.2.0 is public and downloadable. Existing generated tests/eval/report.json remains excluded.
