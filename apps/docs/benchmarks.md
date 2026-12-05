# Benchmarks

Run the measured workload with:

```sh
pnpm benchmark -- --mode lite
pnpm benchmark -- --mode standard --model qwen3:4b --embedding-model bge-m3
```

The benchmark uses a disposable KB and real indexed text. Standard mode requires existing local models and never downloads them. Reports include hardware, model identity, sample counts, import/query latency, retrieval/citation results, Node peak RSS and sampled host/Ollama memory information where available.

Node RSS excludes the external Ollama process and GPU allocations. Host memory includes unrelated processes. Ollama residency sizes are not a time-continuous peak measurement. Reports are workload observations, not a certified hardware minimum. Do not infer successful operation on an 8 GB or 16 GB machine from a run on a different host.

Actual local reports and remaining acceptance limits are recorded in `benchmarks/` and `RELEASE_CHECKLIST.md`. CI runs deterministic integration tests and does not benchmark a real LLM by default.
