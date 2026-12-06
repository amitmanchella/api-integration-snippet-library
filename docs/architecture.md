# Architecture

## Containers and storage

```mermaid
flowchart LR
    Employee[Employee browser] -->|HTTPS :443| ALB[Public Application Load Balancer]
    subgraph VPC[AWS VPC]
      ALB
      subgraph PrivateA[Private subnet - zone A]
        API[Node.js / Express API container :3000]
        DB[(SQLite database + WAL on encrypted EBS)]
        API -->|local filesystem| DB
      end
      subgraph PrivateB[Private subnet - zone B]
        Web[Nginx web container :80]
      end
      ALB -->|/api/*| API
      ALB -->|all other paths| Web
      API -->|outbound HTTPS via NAT| Vendors[Vendor APIs]
    end
    Secrets[AWS Secrets Manager] -->|API host bootstrap| API
    DB --> Backups[AWS Backup snapshots]
    Client[MCP client] -->|stdio| MCP[TypeScript MCP process]
    MCP --> Files[Repository vendor Markdown]
    Web --> Files
```

Local development uses one Express listener for both `/api` and static assets. The hosted layout splits web and API into two containers on private EC2 hosts. The ALB is the only public listener. Each host is managed through Systems Manager rather than inbound SSH. There is one API writer and one web instance; the two-zone network does not make the application or database automatically highly available.

SQLite is an embedded database, so its location follows the API host: a private subnet in zone A, with a separate encrypted EBS volume mounted at `/var/lib/snippet-library`. It is not an RDS instance and has no database TCP port. WAL mode and a five-second busy timeout support concurrent requests within the process. Do not mount this database from multiple hosts or increase API replicas without changing the storage design. The volume survives host replacement and has Terraform destroy protection.

## Sign-in flow

1. The browser posts an employee email and password to `/api/auth/login`.
2. Express looks up the employee and compares the password with the stored salted scrypt hash.
3. A successful login creates an eight-hour HS256 session cookie and records an activity event. The cookie is HTTP-only, same-site Lax, and HTTPS-only when `NODE_ENV=production`.
4. Each API request verifies the session and loads the current employee from SQLite. Role changes therefore take effect on subsequent requests rather than waiting for the session to expire.
5. The browser obtains its profile from `/api/auth/me`, then loads the library. Administrators additionally see the employee, customer, and activity views.
6. Sign-out clears the browser cookie. There is no server-side session revocation table; previously issued tokens expire according to their lifetime.

Employee accounts are separate from customer accounts. Customers do not sign in to this service. Administrators create employees and set roles. Snippet authors or administrators maintain authored content. Vendor connections record their owning employee; the connection list is scoped to that employee.

## Data model

| Table | Role | Relationships |
| --- | --- | --- |
| `users` | Employee identity, team, role, password hash | Parent of authored snippets and connections |
| `snippets` | Markdown patterns, vendor, language, topics, timestamps | `owner_id` → users |
| `vendor_credentials` | Saved vendor connection settings | `owner_id` → users |
| `customer_accounts` | External customer IDs, contacts, lifecycle status | `integration_id` → vendor_credentials |
| `audit_log` | Employee actions and record references | `actor_id` → users |

SQLite foreign keys are enabled on every connection. Customer-linked connections cannot be removed until accounts are reassigned. Bootstrap schema version is 1. Schema changes after this version should use explicit versioned migrations rather than editing existing records during startup.

Seed data includes the repository guides and additional operational patterns. Seeding an already populated database does nothing. Repository Markdown remains the source for the static catalog and MCP; API edits do not automatically synchronize back into Git.

## Trust boundaries and proxy chain

| Boundary | Request path and handling |
| --- | --- |
| Browser → public edge | HTTPS terminates at the ALB using an existing ACM certificate; HTTP redirects to HTTPS |
| Edge → private containers | `/api/*` goes directly to Express; other requests go to Nginx; ingress is limited to the ALB's group |
| Browser → employee API | Session middleware runs before workspace routes; admin middleware runs before `/api/admin/*` |
| API → local SQLite | The API process owns the data directory; EBS persistence is separate from the container image |
| API → external vendors | Endpoint checks make outbound requests with a five-second timeout |
| Host → Secrets Manager | Only the API instance role reads the configuration secret; it materializes an owner-only environment file in `/run` |
| MCP client → files | Local stdio process reads checked-in Markdown; it does not connect to the employee API or SQLite |

Production API proxy chain: **browser → ALB → Express**. Production static chain: **browser → ALB → Nginx**. Nginx does not proxy API requests. Express trusts one upstream proxy hop, matching the ALB topology; the ALB supplies forwarding headers. Private host ingress prevents browsers from reaching Express directly. If another proxy is introduced, the forwarding-header and trusted-hop configuration must be reviewed together. Local access has no forwarding proxy.

The API container receives configuration from its process environment. Vendor connection records are maintained in the workspace database; these are distinct from process-level integration settings. Diagnostics (`/api/admin/diagnostics`) is limited to administrators and returns only service, release, environment, Node version, and uptime; it never includes secrets or vendor connection keys. Activity events include actor, action, resource type, resource ID, and time, rather than request bodies.

## Release and operations

The Docker definitions produce separate API and web images. ECR tags are immutable, so every release uses a new tag shared across both repositories. Terraform declares the ALB, subnet routing, container hosts, configuration secret, persistent database volume, logs, and backup policy; it does not populate secret values or publish images. CI performs static validation only and has no AWS credentials or apply stage.

Container hosts run a systemd service that pulls the selected image and restarts the container after failures. API startup waits for its data volume and reads configuration from Secrets Manager. Missing image tags or configuration leave the service retrying rather than loading seed records. Initialize the first employee accounts through the controlled seed command with an operator-supplied password before admitting traffic; subsequent accounts are managed in the UI.

Daily AWS Backup snapshots retain the entire database volume, including SQLite journal files, for 30 days. Recovery is crash-consistent: restore a volume in the API availability zone, stop the API, attach and mount the restored volume, verify SQLite integrity, then restart and check health, sign-in, and record counts. Exercise restore procedures before relying on the retention policy. A host or zone failure requires operator intervention; cross-zone failover and multi-writer replication are not included.

The `/api/health` endpoint is an unauthenticated process health probe. Operators should additionally monitor response errors, disk use, backup completion, and sign-in success. Logs use CloudWatch with a 30-day retention period. Audit records remain in SQLite until a retention policy is introduced.
