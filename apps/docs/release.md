# Local release

This repository prepares a local release. No npm packages, GitHub repository, funding URL or hosted documentation have been published by this task.

```sh
pnpm verify
pnpm release:pack
```

Tarballs are written to `release/`, with public declarations, sources, README and MIT license. Workspace dependency references are rewritten by pnpm pack. The release check inspects their contents and dependencies. Do not publish until you control the @zinh8803 scope or rename it consistently.

`.github/workflows/ci.yml` defines Windows/Linux/macOS jobs. A local Windows pass is not a substitute for running those remote jobs after a repository exists. The workflow has no registry credentials and does not publish automatically.

See CONTRIBUTING.md, SECURITY.md, CHANGELOG.md and RELEASE_CHECKLIST.md at the repository root. FUNDING.yml intentionally has no destination until the owner supplies one. The MIT license applies to project code; model and imported-document licenses remain their respective authors' terms.
