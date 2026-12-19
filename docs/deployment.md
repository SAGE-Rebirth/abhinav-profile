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
| `deploy.yml`   | `main` pushes, daily at 08:00 IST | All checks, refreshes commit data, builds both sites, deploys    |
| `discover.yml` | daily at 07:30 IST                | Opens approval issues for new repositories                       |
| `approve.yml`  | owner adds `approved` or `held`   | Tests, commits the decision, publishes                           |

A failing check stops the deployment and the current site stays up. A broken `feat/*` branch only costs the dev site.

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
