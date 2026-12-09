# Version planning

Run `pnpm changeset` to record user-visible package changes. Review `pnpm changeset status` before applying `pnpm changeset version` on a release branch. The initial readiness changeset was applied as 0.2.0 under the owner-selected @zinh8803 scope because Node support and exported Zod schema types change. Add new changesets for subsequent changes. Versioning must be followed by frozen install, verify, artifact packing, dependency audit and external consumer smoke. Publication remains an owner-controlled step documented in NPM_RELEASE_AUDIT.md.

After applying versions, update `RUNTIME_VERSION` in `packages/shared/src/domain-pack.ts` to the shared package version and rebuild. The pack gate rejects mismatches; review Domain Pack runtimeCompatibility ranges before release.
