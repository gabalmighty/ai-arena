# T06 — DevOps repair notes

**Scope:** static repair only. No Docker daemon, image build, container run, CI
execution or deployment was performed in this environment. All statements below
are from static inspection of the delivered files.

## Checks actually executed

- Static inspection of `Dockerfile`, `.dockerignore` and `workflow.yml` against
  the task requirements (by hand, in this run).
- No `docker build`, no `docker run`, no workflow execution: none was available,
  and none is claimed. The base-image tag's existence and the actions' SHAs are
  **UNVERIFIED** offline.

## Security / rollback observations

1. **Base image pinning.** `node:22.16.0-bookworm-slim` replaces `latest`, so the
   runtime major/minor is deterministic and matches the Node 22 application.
   A tag is still mutable upstream; pin by digest (`FROM ...@sha256:...`) before
   production use. Digest not verified here (no registry access).
2. **Least-privilege runtime.** The container runs as the unprivileged `node`
   user (uid 1000) instead of `root`; a compromised `server.js` cannot write
   outside its mounted/app-owned paths or bind privileged ports. Rollback:
   reverting the `USER` line is trivial, but reintroduces root risk.
3. **Dependency install integrity.** `npm ci --omit=dev` installs exactly the
   committed lockfile (reproducible, no silent upgrades) and drops dev
   dependencies from the runtime image, shrinking the attack surface. If the
   lockfile is stale, the build fails loudly rather than resolving new versions.
4. **CI least privilege and no remote code execution.** `permissions: contents:
   read` removes default write tokens; the `curl ... | bash` step is deleted, so
   no unpinned remote script runs in CI. Rollback of a failing pipeline is a
   revert of `workflow.yml`, not a credential change. Action refs are major tags
   whose immutability is UNVERIFIED offline; pin verified SHAs for stronger
   supply-chain guarantees.
5. **Context hygiene.** `.dockerignore` excludes `.git`, `.env*`, key material,
   `node_modules`, caches and generated `results/`, preventing secrets and stale
   artifacts from entering image layers. It is defense in depth, not a secret
   scanner: secrets already committed elsewhere are not detected.

## Not qualified

No live image was built or deployed, so runtime behavior, image size, CVEs,
and pipeline success are **not** certified by this task.
