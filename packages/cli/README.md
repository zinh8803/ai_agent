# @zinh8803/cli

Command-line interface for local knowledge, agents and Domain Packs.

Part of the LocalKnowledge Agent workspace, version 0.2.0, MIT licensed. Node.js >=22.13; ESM only. Public declarations are included in `dist/`. This package has not been published to npm by the local release workflow.

Use `@zinh8803/sdk` as the application entry point. It runs without an HTTP server or browser. Runtime and source documents stay local by default; providers may change that boundary when explicitly configured.

Build from the repository root with `pnpm install` and `pnpm build`. See root README.md and apps/docs for installation, API, security, Domain Packs and known limits. Local packages are created with `pnpm release:pack`; all @zinh8803 dependencies must be available at matching versions.

## npm installation after publication

Requires Node.js >=22.13. Packages are ESM-only. The current source checkout does not establish that an npm release exists.

```sh
npm install --global @zinh8803/cli
lka --help
npx --package @zinh8803/cli lka --help
lka kb create "Science" --lang en
lka doc import "Science" ./guide.txt
lka agent create "Science helper" --kb "Science"
lka ask "What does the guide explain?" --agent "Science helper" --lite
```

Run commands from the same working directory to reuse the default `.lka-data` directory, or set `LKA_DATA_DIR` to an absolute persistent path. Lite Mode works without Ollama. For generated answers, run local Ollama and explicitly download the model you select for the agent. Native SQLite installation may require Python, a C++ compiler and make when a prebuilt binary is unavailable.

Tiếng Việt — Cài Node.js >=22.13, chạy các lệnh trên sau khi package được phát hành. Dùng `--lite` để hỏi đáp từ trích đoạn tài liệu. Đặt `LKA_DATA_DIR` để dùng chung thư mục dữ liệu giữa các phiên.

Report reproducible bugs through the repository Issues page. Follow the repository SECURITY.md for vulnerability reporting.
