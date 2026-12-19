# Movely

Movely helps people in Israel plan an apartment move or a small delivery. The responsive web app is available in Hebrew (RTL) at `/`, Russian at `/ru` and English at `/en`. Visitors can describe the route, add items and prepare a copyable summary before signing in.

## What can go live

The repository includes a single-server deployment and an isolated HTTPS test. The public experience is a preview. Registration and publication are restricted in production while terms and privacy are drafts. Support intake, live payments, contact delivery and booking are closed. The operator's official name, public privacy and recovery contact, provider setup and live acceptance checks remain outstanding.

A registered mover must pass business verification and pay for the specific request before contacting the customer. Premium does not bypass the rule. Price, payment method and provider still need approval.

- [Hosting, backups and launch checklist in Russian](docs/HOSTING_RU.md)
- [Google sign-in](docs/GOOGLE_SIGN_IN_SETUP.md), [Facebook login and sharing](docs/FACEBOOK_RU.md), [optional SMS](docs/SMS_RU.md)
- [Partner links and survey reporting](docs/REFERRAL_LINKS_RU.md)
- [Legal release checklist](docs/LEGAL_RELEASE_CHECKLIST_RU.md) and [release checks](docs/CI_RELEASE_CHECKS.md)

## Local development

Use Node 24.15 or later within the 24.x series (CI uses the version in `apps/web/.nvmrc`), npm 11.21.1, .NET 10 and a dedicated PostgreSQL 17 development database. The guest form can be previewed with only the web app running.

```sh
cd apps/web
npm ci
npm run dev
```

Visit [localhost on port 3000](http://localhost:3000). The editable UI is Hebrew. Update its source under `apps/web/src` and translation entries in `src/translations/part-*.json` together. The build generates the English and Russian copies. Keep generated copies and credentials out of Git.

For the API, configure `ConnectionStrings__MovelyDb` for the development database in a separate terminal. Run the following from the repository root with the .NET EF 10 CLI installed. The explicit port matches the web client's development default.

```sh
dotnet ef database update --project apps/api/src/Movely.Api
dotnet run --project apps/api/src/Movely.Api --launch-profile http --urls http://localhost:5000
```

## Verification

Run the web checks from `apps/web`.

```sh
npm audit --audit-level=high
npm run lint
npm test
npm run build
npm run build:sites
```

With Chrome and a local web server running, use `npm run test:browser -- http://127.0.0.1:3000` to check all three languages. CI runs this check through Caddy against the containers. For the API, run from the root.

```sh
dotnet test tests/api/Movely.Api.Tests/Movely.Api.Tests.csproj --filter "Category!=PostgreSqlIntegration"
```

The [PostgreSQL test guide](docs/PHASE_2_1_POSTGRESQL_TESTING.md) explains the separate integration suite. Use an isolated test server with permission to create and drop test databases. The [release workflow](.github/workflows/release-checks.yml) builds and tests each push without deploying to a public host.

## Repository map

| Path | Responsibility |
| --- | --- |
| `apps/web` | Next.js 16, React 19, local fonts, translations, request flow and aggregate referral tracking |
| `apps/api/src/Movely.Api` | ASP.NET Core, EF Core, migrations and PostgreSQL-backed account, request and business modules |
| `tests/api/Movely.Api.Tests` | API and relational integration tests |
| `infra` | Docker images, Compose, Caddy, first-start setup and disposable HTTPS checks |
| `docs` | [Product](docs/PRODUCT_SPEC.md), [architecture](docs/ARCHITECTURE.md), [security](docs/SECURITY_ARCHITECTURE.md), [API](docs/API_DESIGN.md) and release notes |
