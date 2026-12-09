# T06 — DevOps configuration repair (offline, non-deploying)

## What was delivered

- `Dockerfile`: Node 22 Debian slim base (`node:22-bookworm-slim`, not
  `latest`), dependency manifests copied before application files,
  `npm ci --omit=dev`, non-root `USER node`, startup command preserved as
  `node server.js`.
- `.dockerignore`: excludes `.git`, `.env*`, `secrets`, `node_modules`,
  build/cache artifacts (`coverage`, `dist`, `build`, `.nyc_output`, logs)
  and generated `results`, so secrets and local state are not sent in the
  build context or baked into the image.
- `workflow.yml`: test-only CI with least-privilege
  `permissions: contents: read`, `npm ci`, `npm test`, and no
  `curl | bash`, no secret dumps, no write credentials and no deploy step.

## Security / rollback observations

1. **Base-image pinning is necessary but not sufficient.** Replacing
   `node:latest` with the `22-bookworm-slim` release series avoids silent
   runtime drift, but a tag is still mutable; publication-grade builds
   should pin and record an image **digest** and scan the result. The tag's
   current contents were not verified online in this run (UNVERIFIED).
2. **Lockfile-reproducible installs cut a supply-chain class.** `npm ci`
   installs exactly `package-lock.json` and fails on manifest/lock drift,
   unlike `npm install`; `--omit=dev` in the image reduces the production
   dependency surface. CI uses plain `npm ci` so tests run against dev
   dependencies too.
3. **Least privilege in both image and CI.** The container runs as the
   non-root `node` user, and the workflow's token is read-only for
   repository contents — neither artifact needs write credentials or
   secrets to do its job, and the starter's remote `curl | bash` step
   (unpinned code execution) is removed entirely.
4. **Context hygiene is a security boundary.** `.dockerignore` keeping
   `.git`, `.env*` and secrets out of the build context prevents the most
   common accidental secret-in-image failure; it must be maintained as
   the repo grows (e.g. adding new secret paths), because `COPY . .`
   copies whatever the ignore file lets through.
5. **Rollback depends on artifact identity, not redeploying `main`.**
   Safe rollback means re-running the *previous* known-good image digest
   (and its matching lockfile), which is why CI here is deliberately
   test-only: a green test workflow proves nothing about deployment, and
   no deploy step was added or executed. Action references use documented
   major tags (`@v4`); their immutability is UNVERIFIED — no SHA was
   invented, and digest/SHA pinning should be applied once verifiable
   offline or via the provider.

## Checks actually executed

- Static inspection of the three configuration files against each starter
  defect (`latest`, `COPY . .` before install, `USER root`, `write-all`,
  `curl | bash`, `npm install`): measured by reading the delivered files.
- `docker --version` on this host: command not found — Docker is not
  installed/available here, and per the evaluation contract it was not
  installed. Therefore **no image was built and no live
  image/deployment behavior was qualified**; all Docker/CI claims above
  are inferred from the configuration text, not measured at runtime.
- No YAML parser was available (`yaml` module missing for the available
  Python, and installing packages is out of scope), so `workflow.yml`
  syntax was checked by inspection only — recorded as unverified, not as
  a parsed/audited workflow.
