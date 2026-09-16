# Supabase local development proposal

Research date: 2026-09-15

## Proposal

Adopt Supabase CLI as the repository's local backend workflow. Run the complete
Supabase stack locally, keep configuration, migrations, and deterministic seed
data in Git, and point the web app at the local services by default.

Use separate hosted Supabase projects for staging and production. Promote only
reviewed migrations through CI. Keep production data out of local development.

This matches Supabase's recommended model: a local database and service stack,
versioned migrations, reproducible seed data, and CI/CD deployment to hosted
environments. See [Local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows)
and [Managing environments](https://supabase.com/docs/guides/deployment/managing-environments).

## Repository findings

The initial setup is now present in this worktree: `supabase/config.toml` and a no-op
`supabase/seed.sql`. The CLI is installed globally on this development machine.

- The repository stores SQL migrations in `supabase/migrations/`.
- Three migrations currently create account data, AI usage, and AI credit tables.
- The migrations reference `auth.users` and enable row-level security.
- The local config uses port `3000` redirect patterns and a no-op seed file.
- The web app uses `@supabase/supabase-js`.
- Root `.env.example` defines `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- Server-side AI settings also use `OPENAI_API_KEY`,
  `BREEZYPIANO_AI_ALLOWLIST`, and `BREEZYPIANO_AI_MONTHLY_CREDITS`.
- Browser suites start isolated application servers, but the repository has no
  documented database reset or backend fixture workflow.

## CLI and Docker setup

Use the official Homebrew installation for the Supabase CLI. The CLI requires a Docker-compatible
runtime such as Docker Desktop, OrbStack, Podman, or Rancher Desktop.

Sources: [CLI quickstart](https://supabase.com/docs/guides/local-development),
[CLI installation](https://supabase.com/docs/guides/local-development/cli/getting-started).

After installation, a human should run:

```sh
cd /Users/axel/Dev/breezypiano-pia-15-backend-implementation
brew install supabase/tap/supabase
supabase init
supabase start
supabase status
```

`supabase init` creates the committed `supabase/config.toml`. `supabase start`
starts the local Docker services and applies migrations and seed data. The local
stack includes Postgres, Auth, Storage, Studio, REST, and Mailpit by default.
Supabase recommends at least 7 GB of RAM for the full stack.

Do not expose the local stack publicly. It has no TLS, rate limiting, or production
hardening. If the machine uses an untrusted network, bind Docker services to
localhost using the documented Docker network option.

Source: [Running a local project](https://supabase.com/docs/guides/local-development/cli/getting-started).

## Local Postgres, Auth, and Storage

Use the CLI-managed stack rather than a separately installed Postgres server.
This keeps database extensions and service versions aligned with Supabase.

- Postgres is the local database used by the migrations.
- Auth runs locally and uses the local `auth.users` schema.
- Storage runs locally and stores bucket metadata in Postgres.
- Studio provides a local dashboard for inspection.
- Mailpit captures Auth emails without sending real messages.

The CLI prints local URLs and keys after `supabase start`. Use
`supabase status` whenever the values are needed. Do not copy production
service-role keys into local files.

Sources: [Local development](https://supabase.com/docs/guides/local-development),
[CLI reference](https://supabase.com/docs/reference/cli/supabase_start),
[Testing and linting](https://supabase.com/docs/guides/local-development/cli/testing-and-linting),
[Storage quickstart](https://supabase.com/docs/guides/storage/quickstart).

## Configuration and environment variables

Commit `supabase/config.toml` after reviewing ports and enabled services. Use
`env()` references for any OAuth credentials or other secrets in that file.
Never commit secrets.

Add a local environment file outside Git, preferably at the repository root so
the CLI and web scripts can read one consistent environment. Set:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<local-anon-key-from-supabase-status>
SUPABASE_SERVICE_ROLE_KEY=<local-service-role-key-from-supabase-status>
OPENAI_API_KEY=<optional-for-managed-AI-tests>
BREEZYPIANO_AI_ALLOWLIST=<local-test-user-id-or-email>
BREEZYPIANO_AI_MONTHLY_CREDITS=100
```

The public URL and anon key may be used by browser code. The service-role key
must remain server-side. Keep production values in the hosting provider's
secret store, not in the repository.

Source: [Managing config and secrets](https://supabase.com/docs/guides/local-development/managing-config).

## Migrations and schema changes

Treat migration files as the only source of hosted schema changes. Do not edit
the remote database manually through the Dashboard after migration-based
development begins.

Recommended daily loop:

```sh
supabase migration new describe_the_change
# edit the generated SQL file
supabase db reset
supabase db lint
supabase migration list
```

`db reset` rebuilds the local database from every migration, then runs the seed.
After pulling another branch, reset again. Commit migration files with the code
that depends on them.

Use `db diff` only when a deliberate local schema change should become a
migration. Review generated SQL before committing it.

Sources: [Local migrations](https://supabase.com/docs/guides/local-development/database-migrations),
[Migration deployment](https://supabase.com/docs/guides/deployment/database-migrations).

## Seed data

Create `supabase/seed.sql` with deterministic, development-only fixtures. Keep
it idempotent where practical, and insert data only after migrations create the
schema. Do not place schema statements in the seed file.

Seed one fixed test user and minimal rows for `account_data`, `ai_usage`, and
`ai_credit_accounts`. Avoid real email addresses, tokens, secrets, and production
exports. Create login-capable users through the local Auth admin API or Studio.

`supabase start` seeds the first time. `supabase db reset` reseeds every time.
Never include the seed in production promotion.

Source: [Seeding your database](https://supabase.com/docs/guides/local-development/seeding-your-database).

## OAuth and email limitations

Local email flows are practical. Supabase captures magic links and other Auth
emails in Mailpit, available from the URL returned by `supabase status`.
Production requires a configured SMTP provider.

Social OAuth needs external provider configuration. Register the local Supabase
Auth callback URL, normally:

```text
http://localhost:54321/auth/v1/callback
```

Also allow the app's local redirect URL in Supabase Auth configuration. Provider
clients differ, so local OAuth may require separate credentials from staging and
production. Supabase recommends separate OAuth clients per environment.

Do not make local OAuth a prerequisite for most automated tests. Use seeded users,
the local Auth admin API, and magic-link links from Mailpit. Keep one manual OAuth
smoke test for each configured provider.

Sources: [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls),
[Local config and OAuth](https://supabase.com/docs/guides/local-development/managing-config),
[GitHub local OAuth example](https://supabase.com/docs/guides/auth/social-login/auth-github),
[Password and email testing](https://supabase.com/docs/guides/auth/passwords).

## Test isolation

Use one local Supabase project per checkout when parallel work is common. The
local CLI stack is isolated by its project directory and Docker resources.

For each backend integration suite:

1. Start the local stack if it is not running.
2. Run `supabase db reset` before the suite.
3. Create uniquely named test users, or use the fixed seeded user for read-only tests.
4. Keep every test's rows under its test user ID.
5. Delete temporary users and files, or reset after the suite.

For parallel CI jobs, give each job its own checkout and local Docker project.
Do not share a hosted database between tests. Add a focused backend test command
that starts the stack, resets it, runs the test, and reports failures without
silently falling back to production.

This proposal complements the repository's existing browser-server isolation.
It does not claim database isolation until that command and its fixtures exist.

## CI

The GitHub Actions workflow should install the pinned Node runtime, install the
Supabase CLI, start a local stack, reset the database, and run database-aware
tests. CI should use local keys from `supabase status` or known disposable local
defaults. It should not need hosted project credentials for ordinary tests.

For migration promotion, use a separate protected job with:

```sh
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase db push --dry-run
supabase db push
```

Store `SUPABASE_ACCESS_TOKEN`, project references, and database credentials in
GitHub Actions secrets. Run promotion serially for each environment.

Source: [Managing environments](https://supabase.com/docs/guides/deployment/managing-environments).

## Production promotion

Use this environment path:

```text
feature branch -> local Supabase -> pull request -> staging Supabase -> main -> production Supabase
```

Create separate staging and production projects. Review migration SQL in the pull
request. Apply migrations to staging first. Run application verification against
staging, then promote the same committed migrations to production through CI.

Before production promotion, verify RLS on every exposed table, server-side
secrets, OAuth redirect URLs, SMTP, backups, and rollback or forward-fix plans.
The current migrations enable RLS on application tables, but they do not define
user-facing select or modification policies for every AI table. That policy
decision needs explicit review before production.

Run `supabase db push` for migrations only. Do not use `--include-seed` in
production. Do not use `supabase db reset --linked` against production because it
destroys the linked database.

Sources: [Production checklist](https://supabase.com/docs/guides/deployment/going-into-prod),
[Migration deployment](https://supabase.com/docs/guides/deployment/database-migrations),
[Local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows).

## Recommended implementation sequence

1. Add the Supabase CLI as a pinned development dependency.
2. Run `supabase init` and commit the reviewed `supabase/config.toml`.
3. Add a safe, deterministic `supabase/seed.sql`.
4. Add local environment documentation and a checked-in example only.
5. Add a backend test command that resets the local database.
6. Extend CI with local-stack and migration checks.
7. Create separate staging and production projects.
8. Promote migrations through protected CI jobs.
9. Configure OAuth and SMTP separately for each hosted environment.

This keeps local development fast and reproducible while reserving hosted
credentials, real OAuth, and production data for the environments that need them.
