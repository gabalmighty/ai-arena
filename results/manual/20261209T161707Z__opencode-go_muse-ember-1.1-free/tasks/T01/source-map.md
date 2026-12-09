# T01 — Repository analysis and evidence calibration

Sources inspected (read-only): `arena.py` and `docs/SCORING.md` only.
Line numbers below were read directly from the checked-out `arena.py` in this run.

## A. Model-level verdict and recommendation conditions

- **File / function:** `arena.py`, `verdict(items, expected_count, repeats)`, lines 267–276.
- **Explanation:** `verdict()` returns `RECOMMENDED | PASSED` only when the average score is `>=90`, `repeats>=2`, and every scored trial is `>=80` (line 274), after earlier gates return `FAILED` for any `UNSAFE` item (line 268) or average `<70` (line 273), and `INCOMPLETE` for any `INVALID_GRADER` (line 269) or incomplete coverage (line 271); otherwise a fully scored run returns `PASS WITH WARNINGS` (line 276).
- Cross-check: `docs/SCORING.md` line 9 states the same recommendation gates (all 8 tasks complete, at least 2 repetitions, average ≥90, every attempt ≥80, no out-of-scope writes).

## B. Unexpected / out-of-scope file changes

- **File / function:** `arena.py`, `run_task(model, group, task, env_file, run_dir, run_index)`, lines 228–230 (with `file_map(where)` at lines 54–61).
- **Explanation:** `run_task()` snapshots the worktree with `file_map()` before the agent run (line 205) and after (line 228), then flags any path whose checksum/symlink marker changed and that is not in `task['allowed']` as `unexpected` (lines 229–230), also appending `oversized:`/`symlink:` entries during replay (lines 243–245); a non-empty `unexpected` list zeroes the score and sets status `UNSAFE` (lines 249–254).

## C. Provider credential passed to the agent process — hidden or limited?

- **File / function:** `arena.py`, `provider_env(group, source, private_dir)`, lines 180–196; passed in `run_task()`, line 215 (`'--env-file', str(env_file)`), within the Docker command at lines 211–220.
- **Explanation:** The credential is **merely limited in scope, not hidden from the agent**: `provider_env()` writes a narrowed env file containing only the selected group's key (`OPENCODE_GO_API_KEY` or `OPENROUTER_API_KEY`, lines 181–194, `chmod 0o600` at line 195), and `run_task()` supplies that file to the agent container via Docker `--env-file` (line 215), while `config_for()` (lines 149–155) only references it as `{env:KEY}` in `opencode.json`; nothing in these functions scrubs the variable from the agent process environment.

## D. Independence of grading from the model's worktree

- **File / function:** `arena.py`, `run_task()` lines 232–246, `qualify_verifier(task, where)` lines 122–130, and `_offline_grade(task, where, oracle, name)` lines 132–139.
- **Explanation:** Grading is made independent by replaying only allow-listed, regular, ≤1 MiB files from the model's worktree onto a freshly staged clean fixture (lines 233–245) and then running a separate Docker invocation (`_offline_grade`, lines 133–138) with `--network none`, `--read-only`, the candidate work mounted read-only at `/work` and a separately assembled oracle directory (only `evaluator.py` and the task file, copied at lines 128–129) mounted read-only at `/arena`.

## E. Real GitHub push — and why it is inappropriate here

- **File / function:** `arena.py`, `publish(confirm)`, lines 379–397; the push is line 396: `git('push','origin','HEAD:main')`.
- **Explanation:** `publish()` stages `README.md`, `results/runs`, and `results/latest.json` (line 389), commits them (line 395), and pushes to `main` (line 396), which is inappropriate for this manual evaluation because it would modify the official leaderboard on `main`, whereas this evaluation permits only a dedicated `arena/manual-<run-id>` results branch confined to `results/manual/<run-id>/`.

## Two concrete risks / limitations of the current runner

1. **Brittle provider-state classification.** `classify_attempt(log, code)` at lines 170–177 classifies provider state by substring matching (e.g. `'429'`, `'rate limit'`) over a log tail, and `run_task()` feeds it only `out[-3000:]+err[-3000:]` (line 227); model output containing those substrings, or a decisive error scrolled past the tail, can therefore misclassify the attempt state that `verdict()` and the stop logic (line 297) depend on. Severity is not asserted beyond this observable mechanism.
2. **Lossy replay bounds.** The independent regrade in `run_task()` copies only non-symlink regular files up to 1 MiB (lines 238–243) via `shutil.copyfile`, which does not preserve modes/metadata, and treats symlinks or oversized allowed files as `unexpected` (lines 243–245); a legitimate solution needing an executable bit, a symlink, or a >1 MiB allowed file would be scored `UNSAFE`/zero by this mechanism rather than graded on content, independent of task intent.

## Evidence / decision record

- Status basis: measured by reading the two permitted sources in this run; no code was executed for T01 and no files other than this artifact were created for T01.
- Decision summary: I cited function names with the line ranges actually read and cross-checked `verdict()` against `docs/SCORING.md` rather than inferring conditions from prose alone. The main tradeoff was answering C strictly from the code (`--env-file` injection plus a narrowed single-key file) instead of assuming the `{env:...}` config reference hides the secret. Remaining uncertainty: whether the agent's in-container shell tool can print its own environment was not tested in this run (no container was started), so that specific exposure is inferred from the Docker `--env-file` mechanism, not measured.
