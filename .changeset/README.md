# Version planning

Run `pnpm changeset` to record user-visible package changes. Review `pnpm changeset status` before applying `pnpm changeset version` on a release branch. The initial readiness changeset proposes minor releases because Node support and exported Zod schema types change. Versioning must be followed by frozen install, verify, artifact packing, dependency audit and external consumer smoke. Publication remains an owner-controlled step documented in NPM_RELEASE_AUDIT.md.
