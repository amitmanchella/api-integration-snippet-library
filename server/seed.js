const { openDatabase } = require("./db");
const { hashPassword } = require("./auth");
const { readVendors } = require("../scripts/parseVendors");

function seed(
  db,
  password = process.env.SEED_PASSWORD || "library-local-2026",
) {
  if (db.prepare("SELECT count(*) AS count FROM users").get().count)
    return false;
  db.exec("BEGIN");
  try {
    const users = [
      [
        "priya.shah@northstar.example",
        "Priya Shah",
        "Platform Engineering",
        "admin",
      ],
      [
        "marcus.lee@northstar.example",
        "Marcus Lee",
        "Revenue Systems",
        "member",
      ],
      [
        "elena.rossi@northstar.example",
        "Elena Rossi",
        "Customer Experience",
        "member",
      ],
      [
        "owen.brooks@northstar.example",
        "Owen Brooks",
        "Developer Experience",
        "member",
      ],
    ];
    const insertUser = db.prepare(
      "INSERT INTO users (email, name, team, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    users.forEach((user, i) =>
      insertUser.run(
        ...user,
        hashPassword(password),
        `2022-0${i + 1}-14 09:00:00`,
      ),
    );
    const insertSnippet = db.prepare(
      "INSERT INTO snippets (title, vendor, language, tags, markdown, owner_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    for (const vendor of readVendors()) {
      insertSnippet.run(
        `${vendor.vendorName} integration guide`,
        vendor.vendorName.toLowerCase(),
        vendor.language || "JavaScript",
        vendor.topics.join(", "),
        vendor.snippetContent,
        1,
        "2022-08-12 10:30:00",
        "2026-10-18 14:15:00",
      );
    }
    const entries = [
      [
        "Retrying payment requests",
        "stripe",
        "TypeScript",
        "payments, retries, idempotency",
        '# Retrying payment requests\n\nKeep the same idempotency key across retries for a single order.\n\n```ts\nconst payment = await stripe.paymentIntents.create({\n  amount: order.total,\n  currency: "usd",\n}, { idempotencyKey: order.id });\n```\n\nContact Revenue Systems before changing retry intervals.',
        2,
      ],
      [
        "Delivery status callbacks",
        "twilio",
        "JavaScript",
        "sms, callbacks, operations",
        "# Delivery status callbacks\n\nRecord the message SID alongside the customer notification.\n\n```js\nawait notifications.update(messageSid, { status: messageStatus });\n```\n\nThe Customer Experience team reviews undelivered messages each morning.",
        3,
      ],
      [
        "Repository onboarding checklist",
        "github",
        "Markdown",
        "repos, onboarding, platform",
        "# Repository onboarding\n\n1. Assign a team owner.\n2. Enable the standard branch policy.\n3. Register the repository in the service catalog.\n4. Add the integration installation ID to the account record.\n\n## Ownership\n\nDeveloper Experience maintains this checklist.",
        4,
      ],
    ];
    entries.forEach((row) =>
      insertSnippet.run(...row, "2023-04-03 08:30:00", "2026-11-21 16:45:00"),
    );
    const credential = db.prepare(
      "INSERT INTO vendor_credentials (owner_id, vendor, label, api_key, base_url, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    credential.run(
      2,
      "stripe",
      "Revenue billing",
      "sl_local_revenue_stripe_9183",
      "https://api.stripe.com",
      "2022-09-08 12:00:00",
    );
    credential.run(
      3,
      "twilio",
      "Customer notifications",
      "sl_local_support_twilio_2281",
      "https://api.twilio.com",
      "2023-02-17 12:00:00",
    );
    credential.run(
      1,
      "github",
      "Platform automation",
      "sl_local_platform_github_7720",
      "https://api.github.com",
      "2022-05-09 12:00:00",
    );
    const customer = db.prepare(
      "INSERT INTO customer_accounts (name, email, external_id, integration_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    customer.run(
      "Juniper Logistics",
      "billing@juniper.example",
      "acct_juniper_1042",
      1,
      "active",
      "2023-06-11 10:00:00",
    );
    customer.run(
      "Lumen Health",
      "operations@lumen.example",
      "acct_lumen_2091",
      2,
      "onboarding",
      "2026-10-03 10:00:00",
    );
    customer.run(
      "Cedar Analytics",
      "platform@cedar.example",
      "org_cedar_0371",
      3,
      "active",
      "2024-01-19 10:00:00",
    );
    db.prepare(
      "INSERT INTO audit_log (actor_id, action, resource_type, resource_id) VALUES (?, ?, ?, ?)",
    ).run(1, "workspace.initialized", "workspace", 1);
    db.exec("COMMIT");
    return true;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
if (require.main === module) {
  const db = openDatabase();
  console.log(
    seed(db)
      ? "Workspace records loaded."
      : "Workspace already contains accounts; no changes made.",
  );
  db.close();
}
module.exports = { seed };
