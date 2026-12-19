# Abhinav's portfolio

[![Deploy](https://github.com/SAGE-Rebirth/abhinav-profile/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/SAGE-Rebirth/abhinav-profile/actions/workflows/deploy.yml)

Live: **https://sage-rebirth.github.io/abhinav-profile/**

Visitors land in front of a black hole, fall through it as they scroll, and arrive in a city. Every building is a project, and every floor is a day I committed to it.

![The landing page](public/card.jpg)

## Run it

You need Docker and Make. Nothing else is installed on your machine.

```bash
make dev
```

Then open http://localhost:4321/abhinav-profile/. Run `make` on its own to list every command.

| Command               | What it does                                                                  |
| --------------------- | ----------------------------------------------------------------------------- |
| `make dev`            | Live-reloading site                                                           |
| `make preview`        | The production build, served locally                                          |
| `make verify`         | Everything CI runs: lint, types, unit, browser, accessibility and speed tests |
| `make feature NAME=x` | Start a `feat/x` branch                                                       |
| `make discover`       | List repositories waiting for approval                                        |
| `make approve REPO=x` | Put a project on the site                                                     |
| `make sync`           | Refresh commit data from GitHub                                               |

`sync`, `discover` and `approve` read GitHub through your `gh` login.

## How it ships

| Branch   | Environment | Address                                                    |
| -------- | ----------- | ---------------------------------------------------------- |
| `main`   | prod        | `/abhinav-profile/`                                        |
| `feat/*` | dev         | `/abhinav-profile/dev/` (the most recently updated branch) |

New public repositories open an approval issue. Nothing appears on the site until the owner labels it `approved`.

## Documentation

- [Architecture](docs/architecture.md): how the pieces fit and where to find them
- [Content](docs/content.md): adding projects, editing text, contact address
- [Deployment](docs/deployment.md): branches, environments, rollback
- [Performance and security](docs/performance-and-security.md): budgets, caching, policy
- [Decisions](docs/decisions/): why this stack
- [Contributing](CONTRIBUTING.md) and [Changelog](CHANGELOG.md)
