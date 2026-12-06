# Local benchmark results

Measured workload:32 bilingual service documents,5 questions, context4096/output256 for Standard. Host: Windows, Node22.22.3, i7-10750H, approximately32GB RAM. Standard uses actual Ollama qwen3:4b and bge-m3. No mock model. See raw JSON for timestamps, model digests, answer text and residency samples.

| Mode | Samples | Median ms | p95 ms | Node peak RSS MiB | Expected port + verified citation |
| --- | --- | --- | --- | --- | --- |
| lite | 5 | 4.20 | 18.85 | 88.40 | 5/5 |
| standard | 5 | 37819.35 | 48215.45 | 98.07 | 5/5 |

Lite measured2026-12-04; Standard measured2026-12-05 (local timezone). This is a small workload, not a general quality benchmark. The expected-port check is substring matching. Verified citation means source identity verification, not a proof of every generated claim. First query may include loading; repeated queries may use caches. Host background activity is not controlled.

Node RSS excludes Ollama and GPU memory. api/ps residency is sampled and is not external process peak RAM. Do not claim certified minimum8GB/16GB hardware from this32GB host.

Reproduce: `pnpm benchmark -- --mode lite` and `pnpm benchmark -- --mode standard --model qwen3:4b --embedding-model bge-m3`. Models must already be installed. Data is generated in a disposable temp KB and cleaned up.

## Accuracy regression probe — 2026-12-06
Run `pnpm evaluate:accuracy` after `pnpm build`. Uses installed qwen2.5:3b (override LKA_EVAL_MODEL), isolated temporary KBs and no automatic downloads. Report: accuracy-local.json.

Latest run passed7/7 predefined checks: greetings, thanks, numeric lookup, abbreviation, glued question, insufficient knowledge and cross-KB isolation. Two answers used explicitly labeled original-source excerpts because generated citations failed. This is not a100% semantic accuracy claim: checks are expected substrings, source identity and abstention on a small synthetic fixture. No user documents were tested or modified.
