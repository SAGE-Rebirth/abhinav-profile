# Working on this project

1. `make feature NAME=short-name` starts a `feat/short-name` branch from `main`.
2. Build it with `make dev`.
3. Run `make verify`. It runs the same checks as CI.
4. Push. CI tests the branch and publishes it to the dev site.
5. Integration tests run on the dev site. If they pass, the branch is promoted to `main` and prod. See [From dev to prod](docs/deployment.md#from-dev-to-prod).

## Conventions

- Any other branch: open a pull request, and it merges itself once the checks pass. A draft waits.
- One change per commit, so any of them can be reverted on its own.
- Commit messages start with a type: `feat:`, `fix:`, `content:`, `docs:`, `chore:`, `ci:`.
- New logic gets a unit test. New behaviour a visitor can see gets a browser test.
- Versions are pinned. Say why in the pull request when adding a dependency.
- True black (`#000`) is reserved for the black hole. Everything else uses the colours in `src/styles/global.css`.
- Claims on the site must be checkable: from GitHub, Credly or another public source.
- Record changes a visitor would notice in `CHANGELOG.md`.
