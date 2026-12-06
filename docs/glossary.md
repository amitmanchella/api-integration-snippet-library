# Workspace glossary

| Term | Meaning |
| --- | --- |
| Snippet Library | The employee workspace for API patterns, integration settings, and customer account operations |
| Employee | A person with a workspace login, team affiliation, and member or admin role |
| Member | An employee who reads the library, authors snippets, and manages their saved connections |
| Admin | An employee who also manages users, customer accounts, and workspace activity |
| Team | An employee's organizational group; ownership is recorded per employee |
| Vendor | A third-party integration provider, such as Stripe, Twilio, or GitHub |
| Snippet | A titled Markdown guide with a vendor, language, topics, author, and timestamps |
| Topic | A comma-separated discovery label on a snippet |
| Vendor catalog | The original read-only repository guides, available without an employee API |
| Connection / integration | A saved vendor credential record with a label, API key, base URL, and owner |
| Process configuration | Settings loaded by the API at startup, including integration settings |
| Customer account | A customer record linked to a saved integration and external account ID; not an employee login |
| External ID | The identifier a vendor assigns to a customer or organization |
| Active | A customer account currently using its integration |
| Onboarding | A customer account being configured |
| Paused | A customer account temporarily not operating its integration |
| Audit event | A timestamped employee action associated with a workspace record |
| Session | An eight-hour signed employee token normally carried by an HTTP-only cookie |
| Export / import | A file containing one snippet object or an array used to transfer a collection |
| MCP | Model Context Protocol; the stdio server exposes repository vendor actions to compatible assistants |
| Vendor action | A tool derived from a Markdown action heading, for example `stripe-auth` |
| SQLite | The embedded relational database stored on the API host's persistent volume |
| WAL | Write-ahead log; a companion file used by SQLite when committing changes |
| ALB | Application Load Balancer; the public HTTPS entrypoint that selects web or API targets |
| Private subnet | A network segment with no direct inbound route from the internet |
| EBS | Elastic Block Store; the persistent encrypted disk holding SQLite data |
| Secrets Manager | AWS service holding process configuration outside container images and Terraform state |
| NAT gateway | The outbound path used by private hosts to reach HTTPS services |
| Release tag | The shared immutable version selected for the web and API container images |
