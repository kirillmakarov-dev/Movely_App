# Release checks

`.github/workflows/release-checks.yml` runs on pushes, pull requests and manual dispatch. It does not deploy the site or API.

## Web job

- Node from `apps/web/.nvmrc` (24.22.2), npm 11.21.1.
- Clean dependency install from the lockfile, npm audit (high/critical fail), lint, all Vitest tests, Next production build and Sites build.
- Generated `dist` is not a source artifact. Build it from the exact commit being released.

## API and PostgreSQL job

- .NET SDK 10.0.402 selected by a CI-local global.json; this does not change the developer machine SDK.
- NuGet audits direct and transitive dependencies. Known vulnerability warnings are errors via Directory.Build.props.
- Ordinary API tests and PostgreSQL tests run in separate steps. PostgreSQL 17 is an isolated service container using a disposable test-only password, without production secrets.
- Each PostgreSQL fixture creates a randomly named test database, applies all EF migrations, and removes only that database at teardown. Tests cover persisted identity data, relational constraints, versioned consents and transaction rollback when saving consent fails.
- `MOVELY_REQUIRE_POSTGRES_TESTS=true` makes a missing connection fail initialization instead of silently skipping the database suite.
- The last step publishes the API into the runner temporary directory. Passing CI is not deployment proof.

## HTTPS and Chrome job

The Linux runner builds the two images, applies migrations to its own PostgreSQL volume, and starts Caddy on localhost. It checks the public routes, static assets, metadata, disabled providers and one synthetic referral. The Chrome check opens 25 routes per language at two screen widths, plus three extra widths on five routes. It checks layout, text direction, local images, unexpected external requests, and a guest request including address privacy. It uses the locally issued certificate only for the disposable localhost stack. The workflow removes its temporary volumes at the end.

To repeat the browser check with Chrome installed, run `npm run test:browser -- http://127.0.0.1:3000` from `apps/web` against a local production build. Use `https://localhost` for the isolated Compose stack. Set `MOVELY_SCREENSHOTS` to an output directory outside the source tree to save previews. These checks cover signed-out pages. They do not approve real provider credentials or guarantee device-specific behaviour.

## Local checks

Use Node 24.15+ (recommended version in .nvmrc) and npm 11.21.1 for web commands in apps/web: `npm ci`, `npm audit --audit-level=high`, `npm run lint`, `npm test`, `npm run build`, `npm run build:sites`.

For API tests without PostgreSQL, run `dotnet test tests/api/Movely.Api.Tests/Movely.Api.Tests.csproj --filter "Category!=PostgreSqlIntegration"` from the repository root.

For the database suite, set `MOVELY_TEST_POSTGRES_CONNECTION_STRING` to a dedicated local/test PostgreSQL instance whose user can create databases, and set `MOVELY_REQUIRE_POSTGRES_TESTS=true`. Then run the same project with filter `Category=PostgreSqlIntegration`. Never use production credentials. Do not treat skipped database tests as a passing migration check.

Actions are pinned to verified commit SHAs, checkout does not persist credentials, and workflow permissions are read-only. Branch protection is not enabled by this file; configuring required checks remains a repository-owner release decision.

Initial local limitation on 2026-10-29: Docker Desktop failed during Inference Manager initialization. No factory reset or data deletion was attempted. PostgreSQL execution is therefore to be verified through the isolated GitHub service container.


## Verified release candidate

[Run 50543718520](https://github.com/kirillmakarov-dev/Movely_App/actions/runs/50543718520) for `03d7b6f` passed 520 web tests, 535 API tests and 71 PostgreSQL tests. All 195 Chrome layout checks and all three guest flows passed against the isolated HTTPS stack. Provider sign-in and SMS delivery with live accounts still need staging verification.

## Historical run from the initial two-job workflow

[Run 40886340053](https://github.com/kirillmakarov-dev/Movely_App/actions/runs/40886340053) completed successfully for source commit `6d72328c0ca4e45a0eb31474cbd5d7d9f6841b1a`: both jobs passed; 79 API tests and 16 PostgreSQL tests passed with zero skips, along with web audit/tests and both builds. The initial CI run exposed the relational insert cycle in draft creation; the successful run includes the transactional fix and its rollback regression test.
