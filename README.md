# Snippet Library

The Platform Engineering workspace for integration patterns, vendor connections, and customer operations. Employees find and maintain API snippets; team owners keep vendor credentials alongside the integrations they operate; administrators manage employee access and linked customer records. The original Stripe, Twilio, and GitHub guides remain available as a static catalog and through the MCP server.

## Stack and layout

| Area | Implementation |
| --- | --- |
| Web | HTML, CSS, browser JavaScript modules, bundled Marked renderer in `web-app/` |
| API | Node.js 24, Express, cookie-based employee sessions in `server/` |
| Storage | SQLite through Node's SQLite driver; five tables and persistent local files |
| MCP | Existing TypeScript server, MCP SDK, Zod, stdio transport |
| Checks | ESLint, Node test runner, Supertest, GitHub Actions |
| Infrastructure | Terraform, AWS ALB, container hosts, EBS, Secrets Manager |

## Run locally

```sh
nvm install
nvm use
npm ci
npm run seed
npm start
```

Open **http://localhost:3000**. Local startup binds to the loopback interface. The seed is transactional and leaves an existing workspace unchanged.

| Employee | Role | Team |
| --- | --- | --- |
| priya.shah@northstar.example | admin | Platform Engineering |
| marcus.lee@northstar.example | member | Revenue Systems |
| elena.rossi@northstar.example | member | Customer Experience |
| owen.brooks@northstar.example | member | Developer Experience |

These local accounts share the password `library-local-2026`. Set `SEED_PASSWORD` before the first seed to choose another password. All seeded organizations, employee addresses, and integration keys are synthetic. No provider credentials are needed for local use.

After signing in, search the library, open a snippet, or create a new one. Authors and administrators can edit snippets. **Integrations** manages your saved connections and endpoint checks. **Administration** includes employees, customer accounts, and activity history. **Vendor catalog** opens the original repository guides; **Diagnostics** displays process information.

### Configuration

| Variable | Purpose |
| --- | --- |
| `HOST`, `PORT` | Listener address; defaults to `127.0.0.1:3000` |
| `DATABASE_PATH` | SQLite file; defaults to `server/data/library.sqlite` |
| `SESSION_SECRET` | Employee session signing key |
| `NODE_ENV` | `production` enables HTTPS-only cookies |
| `STRIPE_API_KEY`, `TWILIO_API_KEY`, `GITHUB_API_KEY` | Process-level vendor settings |
| `SEED_PASSWORD` | Initial employee password, read only by the seed command |

The API initializes the schema on startup, but never seeds automatically. SQLite data and local environment files are excluded from Git. To use a fresh workspace without removing existing data, select another `DATABASE_PATH` and run the seed command against it.

## API routes

All routes except health, sign-in, and sign-out require an employee session. JSON responses use resource names (`snippets`, `credential`, `users`) and errors use `{ "error": "…" }`. Sessions last eight hours; sign-out clears the browser cookie.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Load balancer health |
| POST | `/api/auth/login` | Sign in with `email` and `password` |
| POST | `/api/auth/logout` | Clear the employee session cookie |
| GET | `/api/auth/me` | Current employee profile |
| GET | `/api/snippets` | List; optional `sort` and `vendor` selectors |
| GET | `/api/snippets/search?q=payments` | Search title, vendor, and topics |
| GET | `/api/snippets/:id` | Snippet detail |
| POST | `/api/snippets` | Create a snippet |
| PUT | `/api/snippets/:id` | Update an authored snippet (or administrator edit) |
| POST | `/api/snippets/import` | Import a multipart `file` export, up to 1 MiB and 100 entries |
| GET, POST | `/api/vendor-credentials` | List your connections; save a connection |
| GET, DELETE | `/api/vendor-credentials/:id` | Open or remove a connection |
| POST | `/api/integrations/test` | Retrieve the response from a JSON `url` |
| GET | `/api/diagnostics` | Runtime and process configuration |
| GET, POST | `/api/admin/users` | List or create employee accounts |
| PATCH | `/api/admin/users/:id` | Change an employee role |
| GET | `/api/admin/integrations` | Integration choices for customer records |
| GET, POST | `/api/admin/customer-accounts` | List or create customer accounts |
| PUT | `/api/admin/customer-accounts/:id` | Edit a customer account |
| GET | `/api/admin/audit-log` | Latest 100 workspace activities |

Snippet writes and imports accept `title`, `vendor`, `language`, `tags` (comma-separated), and `markdown`. List sorting accepts `title`, `vendor`, `created_at`, and `updated_at`. A vendor selector such as `{stripe,twilio}` selects multiple vendors. Connection writes accept `vendor`, `label`, `api_key`, and `base_url`; customer writes accept `name`, `email`, `external_id`, `integration_id`, and `status` (`active`, `paused`, or `onboarding`).

## Static catalog

The static catalog does not require the API or a database:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/web-app/. The page reads local metadata and Markdown. Serving only `web-app/` also works: the catalog falls back to the original GitHub main content when local vendor files are unavailable. API-backed employee edits are stored separately in SQLite and do not rewrite repository Markdown or MCP tools.

## MCP server

```sh
npm ci --prefix api-snippet-library-mcp
npm run build:mcp
node api-snippet-library-mcp/build/index.js
```

Configure a stdio client such as Claude Desktop with an absolute path:

```json
{
  "mcpServers": {
    "snippet-library": {
      "command": "node",
      "args": ["/absolute/path/api-integration-snippet-library/api-snippet-library-mcp/build/index.js"]
    }
  }
}
```

The server discovers actions from `### Auth:`, `### Read:`, and `### Write:` headings in `vendors/*/snippet.md`. Existing tool names, including `test-echo`, are unchanged. To add a vendor, create its Markdown and metadata files, run `node scripts/generateMetadataIndex.js`, and restart the MCP process. Set `API_SNIPPET_VENDORS_DIR` to load snippets from a vendors directory outside the repository. [MCP walkthrough](https://www.loom.com/share/b2429b1bc9714d9eaee72f61ca86e467?sid=7415c62b-3489-4910-adcf-e9306b508e20).

## Development checks

```sh
npm run lint
npm test
npm run build:mcp
npm run test:mcp
```

API tests use a newly seeded, in-memory database per test. MCP checks connect over stdio, list the existing vendor tools, and call a guide and the echo tool. GitHub Actions runs lint, API tests, MCP build/checks, and Terraform validation on every pull request and pushes to `main`.

## Container and infrastructure definitions

Build from the repository root:

```sh
docker build -f server/Dockerfile -t snippet-library-api:3.8.0 .
docker build -f web-app/Dockerfile -t snippet-library-web:3.8.0 .
```

`infra/` describes the production topology, not a deployment performed by this change. It has no automatic apply job. Validate without cloud credentials:

```sh
terraform -chdir=infra fmt -check
terraform -chdir=infra init -backend=false
terraform -chdir=infra validate
```

Before an approved release, operators must provide an ACM certificate, configure a remote Terraform state backend, publish both images to their ECR repositories, populate the configuration secret, and arrange DNS. Secret JSON fields match `SESSION_SECRET`, `STRIPE_API_KEY`, `TWILIO_API_KEY`, and `GITHUB_API_KEY`; values are managed outside Terraform. Bootstrap retries until the release images and configuration are available. Use the organization's release process for any provisioning or promotion.

SQLite remains embedded in the single API container, backed by encrypted EBS attached to a private-subnet host. There is no network database listener. Daily volume snapshots retain the database and its journal files for 30 days. See [architecture](docs/architecture.md) for sign-in, container boundaries, backup/restore, and proxy behavior; see the [glossary](docs/glossary.md) for workspace terminology.
