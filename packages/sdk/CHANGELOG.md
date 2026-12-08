# @zinh8803/sdk

## 0.2.0

### Minor Changes

- 8edb4f2: Prepare the first public release with Node >=22.13 and Zod4 validation schemas. Consumers using Zod3-specific exported schema types must migrate. Preserve absent fields in partial updates. Harden provider timeout/download completion and existing storage symlink checks. Include verified tarball metadata and installation guidance.

  Keep an existing indexed document when incremental replacement parsing or embedding fails.

  Guard SDK close during background indexing; observe detached worker failures.

  - Reject cross-KB vector writes and filter inconsistent historical vector rows; recheck migrations under a write lock and close SQLite on initialization failure.

  Integrate upstream image generation and adapt ComfyUI history/output record schemas to Zod4.

  - Reject existing symlinks in generated-image storage, including cleanup, and stop cancelled jobs before invoking the image provider.

  - Bound custom chat stream reads/cleanup by runtime cancellation and timeout; strengthen consumer error/cancellation/native-load smoke and reject runtime/manifest version mismatches during packing.

### Patch Changes

- Updated dependencies [8edb4f2]
  - @zinh8803/citations@0.2.0
  - @zinh8803/core@0.2.0
  - @zinh8803/domain@0.2.0
  - @zinh8803/knowledge@0.2.0
  - @zinh8803/memory@0.2.0
  - @zinh8803/providers@0.2.0
  - @zinh8803/retrieval@0.2.0
  - @zinh8803/shared@0.2.0
  - @zinh8803/storage@0.2.0
  - @zinh8803/tools@0.2.0
  - @zinh8803/validation@0.2.0
