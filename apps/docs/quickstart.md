# Run locally

Use Node.js >=22.13 and pnpm 11.5.1 (the tested package manager). Install Ollama only for generated answers or vector search. Hardware targets are not certified minimum requirements; see [Benchmarks](./benchmarks).

From the repository root:

```sh
pnpm install
pnpm build
pnpm start
```

Open `http://127.0.0.1:4317`. Create a Knowledge Base without an embedding model, upload `.txt` or `.md`, create a **Lite** agent, and ask a question containing terms from the document. Open a citation to see its excerpt.

For Standard Mode, install models explicitly with `ollama pull qwen3:4b` and `ollama pull bge-m3`. Set the KB embedding model to `bge-m3`, rebuild vectors, and choose Standard for the agent. No model is downloaded automatically.

## Development

Run `pnpm dev:server` and `pnpm dev:web` in separate terminals after building dependencies. Vite uses port 5173 and proxies the API to 4317. `pnpm docs:dev` serves these docs separately at `/docs/`.

## Configuration

`.env.example` is a reference, not an automatically loaded dotenv file. Set environment variables in the shell. `LKA_SERVER_HOST` defaults to `127.0.0.1`; `LKA_SERVER_PORT` defaults to `4317`. Server `LKA_DATA_DIR` resolves relative paths from the repository root; CLI/SDK resolve them from the current directory. Prefer an absolute path for shared data.

Settings persist in SQLite and override initial model/URL environment defaults. Restart after changing runtime limits or Ollama URL. New agents inherit the saved model/context defaults; existing agents have their own configuration.

## Backup

The Settings snapshot covers SQLite only. To preserve source files as well, stop all runtimes using the database and copy the entire data directory. Restore from a local snapshot takes effect on restart and retains `backups/before-restore.sqlite`.
