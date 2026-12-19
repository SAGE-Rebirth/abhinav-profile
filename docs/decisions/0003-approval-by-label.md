# 3. New projects need the owner's label

**Status:** accepted, 2026-12-19

**Context.** New repositories should reach the site through CI, but only after approval.

**Decision.** A daily job opens an issue for each new repository. The owner's `approved` label starts the job that tests, commits and publishes it.

**Alternatives.** A pull request per project needs a repository setting that lets Actions open pull requests, and takes more taps on a phone. Publishing automatically by topic has no approval step.

**Consequences.** `approve.yml` pushes to `main`, so branch protection must allow it.
