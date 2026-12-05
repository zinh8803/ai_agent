# CLI

Run commands with `pnpm lka` from the repository root. Global options: `--data-dir <path>` and `--ollama-url <url>`. Use `--help` on each subcommand for full options.

```sh
pnpm lka status
pnpm lka kb create "Team guide"
pnpm lka doc import "Team guide" ./guide.md
pnpm lka agent create "Guide" --kb "Team guide"
pnpm lka ask "backup policy" --agent "Guide" --lite
pnpm lka doc list "Team guide"
pnpm lka kb jobs "Team guide"
pnpm lka kb rebuild-vectors "Team guide" --embedding-model bge-m3
```

Ctrl+C cancels an active answer. Source files are imported only when requested; no recursive background filesystem scan occurs.

## Domain Packs

```sh
pnpm lka pack create domain-packs/example local-runtime-guide.zip
pnpm lka pack validate local-runtime-guide.zip
pnpm lka pack import local-runtime-guide.zip
pnpm lka pack list
pnpm lka pack export local-runtime-guide exported-guide.zip
pnpm lka pack rebuild local-runtime-guide
pnpm lka pack remove local-runtime-guide --yes
```

Create/export refuse to overwrite an existing file. Import can take `--model` and `--embedding-model`; embedding is opt-in and requires a locally installed model. Remove deletes the pack's owned KB, its agents and history. Export returns the original distribution, not personal edits or conversations.
