# Deployment

GitHub Pages gives a repository one site, so both environments live in it.

|                | prod                | dev                                   |
| -------------- | ------------------- | ------------------------------------- |
| Source         | `main`              | most recently updated `feat/*` branch |
| Address        | `/abhinav-profile/` | `/abhinav-profile/dev/`               |
| Local build    | `make prod`         | `make dev-build`                      |
| Search engines | indexed             | asked not to index                    |

## Workflows

| File           | Runs on                           | Does                                                             |
| -------------- | --------------------------------- | ---------------------------------------------------------------- |
| `ci.yml`       | pull requests, `feat/*` pushes    | All checks. After a `feat/*` push it also refreshes the dev site |
| `deploy.yml`   | `main` pushes, daily at 08:00 IST | All checks, refreshes commit data, builds both sites, deploys. After a feature reaches dev: integration tests, then promotion |
| `discover.yml` | daily at 07:30 IST                | Opens approval issues for new repositories                       |
| `approve.yml`  | owner adds `approved` or `held`   | Tests, commits the decision, publishes                           |

A failing check stops the deployment and the current site stays up. A broken `feat/*` branch only costs the dev site.

## From dev to prod

1. Push to `feat/*`. `ci.yml` runs every check on the branch.
2. If they pass, `deploy.yml` publishes the branch to the dev site.
3. The `integration` job waits until dev serves that commit, then runs the browser tests against the deployed dev site.
4. If they pass, the `promote` job moves `main` to that same commit and deploys prod.

Promotion never merges or forces. It needs a branch that contains everything in `main`, so prod gets exactly what was tested. If `main` is ahead, the run shows a warning and leaves prod alone. Rebase the branch on `main` and push again.

Only the branch on the dev site, the most recently updated `feat/*`, can be promoted. Keep unfinished work on a branch with another prefix, such as `wip/*`: CI does not run there and it never reaches dev or prod.

To run the same tests yourself: `make integration`.

## Roll back

Revert the commit on `main` and push. The previous version is live again once the checks pass:

```bash
git revert <commit>
```

## Setting up from scratch

1. Settings, Pages, Source: **GitHub Actions**.
2. Push to `main`.
3. If you protect `main`, let GitHub Actions push to it. `approve.yml` commits there.

GitHub pauses scheduled workflows after 60 days without repository activity. The Actions tab has a button to resume them.
