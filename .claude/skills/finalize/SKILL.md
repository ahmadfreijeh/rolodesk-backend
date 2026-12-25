---
name: finalize
description: Finish the current branch: verify lint, typecheck and tests pass, open a PR with the GitHub CLI describing the branch's actual changes and tasks, and wait for CI/CD to pass. Never merges and never turns on auto-merge; stops when CI is green and sends the user the PR link.
disable-model-invocation: true
---

# Finalize

Take the current branch from "done locally" to "PR open and CI green", then hand it to the user.

## Rules

- **Never merge.** Don't run `gh pr merge`, don't turn on auto-merge, don't approve the PR. The user merges.
- **The branch is the scope.** The PR describes what the branch actually changes compared with its base. It may cover several tasks, or tasks that depend on each other.
- **Ask, don't assume.** Uncommitted changes, a missing remote, failing checks: ask the user what to do.
- **Report failures, then ask.** Don't fix anything before the user says yes.
- **The user is the only author.** Commits and the PR carry no Claude attribution: no `Co-Authored-By` trailer, no "Generated with" line.

## Steps

1. **Check the branch.**
   - Find the base branch: `gh repo view --json defaultBranchRef -q .defaultBranchRef.name`.
   - If the current branch is the base branch, stop and ask for a branch name.
   - `git status`: if there are uncommitted changes, show them and ask whether to commit them (and with what message) or leave them out.
   - `gh pr list --head <branch>`: if a PR already exists, use it and skip step 4.

2. **Verify the checks pass.** Run the lint, typecheck and test scripts from `package.json`. If a script doesn't exist, say so; don't invent a command. If anything fails, show the failures and ask: fix it, or stop. Don't open a PR with failing checks unless the user says to.

3. **Work out what the branch does.** Read `git log <base>..HEAD` and `git diff <base>...HEAD --stat`, plus the changed `docs/tasks/` files. List the tasks covered (with their status) and any changes no task covers.

4. **Push and open the PR.**
   - `git push -u origin <branch>`.
   - `gh pr create --base <base> --title "<short summary>" --body-file <file>`, with this body:

     ```markdown
     ## Summary
     <What the branch does, in two or three bullets, from the actual changes.>

     ## Tasks
     - [TASK-XXX](docs/tasks/TASK-XXX-short-name.md): <title> (<status>)
     <In dependency order. Add "Other changes" for anything no task covers.>

     ## Checks
     - Lint: pass · Typecheck: pass · Tests: pass

     ## Manual testing
     <Link each task's QA section, or "See each task's QA section".>
     ```

5. **Wait for CI/CD.** Run `gh pr checks <number> --watch` (run it in the background if it may take long, and wait for it to finish). If the repo has no checks, say so.

   If a check fails: show the failing job and the relevant log lines (`gh run view <run-id> --log-failed`), and ask whether to fix it. If yes, fix it, run the local checks again, commit, push, and wait for CI again. If no, stop and send the PR link with the failure.

6. **Hand over.** When every check passes, send the PR link and one line: CI is green and the PR is ready for the user to review and merge. Don't change any task's status.
