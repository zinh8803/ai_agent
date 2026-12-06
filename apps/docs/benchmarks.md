# Benchmarks

Run the measured workload with:

```sh
pnpm benchmark -- --mode lite
pnpm benchmark -- --mode standard --model qwen3:4b --embedding-model bge-m3
```

The benchmark uses a disposable KB and real indexed text. Standard mode requires existing local models and never downloads them. Reports include hardware, model identity, sample counts, import/query latency, retrieval/citation results, Node peak RSS and sampled host/Ollama memory information where available.

Node RSS excludes the external Ollama process and GPU allocations. Host memory includes unrelated processes. Ollama residency sizes are not a time-continuous peak measurement. Reports are workload observations, not a certified hardware minimum. Do not infer successful operation on an 8 GB or 16 GB machine from a run on a different host.

Actual local reports and remaining acceptance limits are recorded in `benchmarks/` and `RELEASE_CHECKLIST.md`. CI runs deterministic integration tests and does not benchmark a real LLM by default.


## Recorded local run

| Mode | Samples | Median ms | p95 ms | Node peak RSS MiB | Expected port + verified citation |
| --- | --- | --- | --- | --- | --- |
| lite | 5 | 4.20 | 18.85 | 88.40 | 5/5 |
| standard | 5 | 37819.35 | 48215.45 | 98.07 | 5/5 |


Standard5/5 samples contained the expected port and a verified citation. The32GB host is not an8/16GB certification. Raw reports are in benchmarks/lite.json and standard.json.
