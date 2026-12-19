# Deployment

GitHub Pages gives a repository one site, so both environments live in it.

|                | prod                | dev                                   |
| -------------- | ------------------- | ------------------------------------- |
| Source         | `main`              | most recently updated `feat/*` branch |
| Address        | `/abhinav-profile/` | `/abhinav-profile/dev/`               |
| Local build    | `make prod`         | `make dev-build`                      |
| Search engines | indexed             | asked not to index                    |

## Workflows

| File           | Runs on                           | Does                                                                    |
| -------------- | --------------------------------- | ----------------------------------------------------------------------- |
| `ci.yml`       | pull requests, `feat/*` pushes    | All checks, then refreshes the dev site (`feat/*`) or merges (others)   |
| `deploy.yml`   | `main` pushes, daily at 08:00 IST | Refreshes commit data, builds both sites, deploys, promotes dev to prod |
| `rollback.yml` | the owner presses Run workflow    | Puts an earlier version back on prod and on `main`                      |
| `discover.yml` | daily at 07:30 IST                | Opens approval issues for new repositories                              |
| `approve.yml`  | owner adds `approved` or `held`   | Tests, commits the decision, publishes                                  |
| `checks.yml`   | called by `ci.yml`, `deploy.yml`  | Every check, side by side                                               |
| `browsers.yml` | called by `checks.yml` and others | The browser tests, split over four machines                             |

A failing check stops the deployment and the current site stays up. A broken `feat/*` branch only costs the dev site.

`deploy.yml` skips the checks when they have already passed on the same commit. The jobs run in the images the Dockerfiles start from, through `.github/scripts/in-image.sh`, because building our own images took longer than the checks.

## From dev to prod

1. Push to `feat/*`. `ci.yml` runs every check on the branch.
2. If they pass, `deploy.yml` publishes the branch to the dev site.
3. The `integration` job waits until dev serves that commit, then runs the browser tests against the deployed dev site.
4. If they pass, the `promote` job moves `main` to that same commit and deploys prod.

Promotion never merges or forces. It needs a branch that contains everything in `main`, so prod gets exactly what was tested. If `main` is ahead, the run shows a warning and leaves prod alone. Rebase the branch on `main` and push again.

Only the branch on the dev site, the most recently updated `feat/*`, can be promoted. Keep unfinished work on a branch with another prefix, such as `wip/*`: CI does not run there and it never reaches dev or prod.

To run the same tests yourself: `make integration`.

## Pull requests merge themselves

A pull request from a branch of this repository is merged and deployed as soon as every check passes, if the owner or Dependabot opened it. Open it as a draft to hold it back. Pull requests from forks always wait for the owner.

A pull request from a `feat/*` branch takes the route above instead, through dev. GitHub marks it as merged when the branch is promoted.

## Roll back

1. Open [Roll back](https://github.com/SAGE-Rebirth/abhinav-profile/actions/workflows/rollback.yml) and press **Run workflow**.
2. Leave the box empty for the version before the current one, or enter any earlier commit of `main`.

The files that were live then are kept for 90 days and go straight back up. Older versions are built again first. `main` gets a new commit with the files of that version, so the next deployment doesn't bring the problem back and no history is lost. Project approvals made since then are undone too. `.github` stays as it is.

Measured on 2026-12-19: 36 seconds from pressing the button to the earlier version being live, without downtime.

To undo a rollback, roll back to the commit you came from.

To undo one change and keep the later ones, use `git revert <commit>` on a new branch.

## Setting up from scratch

1. Settings, Pages, Source: **GitHub Actions**.
2. Push to `main`.
3. If you protect `main`, let GitHub Actions push to it. `approve.yml` commits there.

GitHub pauses scheduled workflows after 60 days without repository activity. The Actions tab has a button to resume them.
