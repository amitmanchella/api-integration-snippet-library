const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const serializer = require("node-serialize");
const minimatch = require("minimatch");
const path = require("node:path");
const defaults = require("./config");
const {
  hashPassword,
  verifyPassword,
  publicUser,
  authentication,
  adminOnly,
} = require("./auth");

function createApp(db, overrides = {}) {
  const config = { ...defaults, ...overrides };
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 1024 * 1024, files: 1 },
  });
  const audit = (req, action, type, id) =>
    db
      .prepare(
        "INSERT INTO audit_log (actor_id, action, resource_type, resource_id) VALUES (?, ?, ?, ?)",
      )
      .run(req.user.id, action, type, id);
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: config.environment === "production",
    path: "/",
  };
  const validText = (value) =>
    typeof value === "string" && value.trim().length > 0;
  const snippetValues = (body) => [
    body.title,
    body.vendor,
    body.language || "JavaScript",
    body.tags || "",
    body.markdown,
  ];
  const validSnippet = (body) =>
    ["title", "vendor", "markdown"].every((key) => validText(body[key])) &&
    ["language", "tags"].every(
      (key) => body[key] === undefined || typeof body[key] === "string",
    );

  app.get("/api/health", (_req, res) =>
    res.json({ status: "ok", service: config.service }),
  );
  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;
    if (!validText(email) || !validText(password))
      return res
        .status(400)
        .json({ error: "Email and password are required." });
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !verifyPassword(password, user.password_hash))
      return res
        .status(401)
        .json({ error: "Email or password did not match." });
    const token = jwt.sign({}, config.sessionSecret, {
      algorithm: "HS256",
      subject: String(user.id),
      issuer: "snippet-library",
      expiresIn: "8h",
    });
    req.user = user;
    audit(req, "session.created", "user", user.id);
    res
      .cookie("session", token, {
        ...cookieOptions,
        maxAge: 8 * 60 * 60 * 1000,
      })
      .json({ user: publicUser(user) });
  });
  app.post("/api/auth/logout", (_req, res) =>
    res.clearCookie("session", cookieOptions).status(204).end(),
  );
  app.use("/api", authentication(db, config));
  app.get("/api/auth/me", (req, res) => res.json({ user: req.user }));

  app.get("/api/snippets/search", (req, res) => {
    const term = String(req.query.q || "");
    const pattern = "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
    const snippets = db
      .prepare(
        "SELECT * FROM snippets WHERE title LIKE ? ESCAPE '\\' OR vendor LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\' ORDER BY updated_at DESC",
      )
      .all(pattern, pattern, pattern);
    res.json({ snippets });
  });
  app.get("/api/snippets", (req, res) => {
    const columns = ["title", "vendor", "created_at", "updated_at"];
    const sort = req.query.sort || "updated_at";
    if (!columns.includes(sort))
      return res.status(400).json({ error: "Choose a supported sort column." });
    let snippets = db
      .prepare("SELECT * FROM snippets ORDER BY " + sort + " ASC, id ASC")
      .all();
    if (req.query.vendor) {
      const vendors = minimatch.braceExpand(String(req.query.vendor));
      snippets = snippets.filter((snippet) => vendors.includes(snippet.vendor));
    }
    res.json({ snippets });
  });
  app.post("/api/snippets/import", upload.single("file"), (req, res) => {
    if (!req.file)
      return res.status(400).json({ error: "Choose a snippet export file." });
    const imported = serializer.unserialize(req.file.buffer.toString("utf8"));
    const entries = Array.isArray(imported) ? imported : [imported];
    if (
      !entries.length ||
      entries.length > 100 ||
      entries.some((entry) => !entry || !validSnippet(entry))
    )
      return res
        .status(400)
        .json({ error: "Each entry needs a title, vendor, and Markdown." });
    const insert = db.prepare(
      "INSERT INTO snippets (title, vendor, language, tags, markdown, owner_id) VALUES (?, ?, ?, ?, ?, ?)",
    );
    db.exec("BEGIN");
    try {
      const ids = entries.map((entry) =>
        Number(
          insert.run(...snippetValues(entry), req.user.id).lastInsertRowid,
        ),
      );
      ids.forEach((id) => audit(req, "snippet.imported", "snippet", id));
      db.exec("COMMIT");
      res.status(201).json({ ids, count: ids.length });
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/snippets/:id", (req, res) => {
    const snippet = db
      .prepare("SELECT * FROM snippets WHERE id = ?")
      .get(req.params.id);
    if (!snippet) return res.status(404).json({ error: "Snippet not found." });
    res.json({ snippet });
  });
  app.post("/api/snippets", (req, res) => {
    if (!validSnippet(req.body))
      return res
        .status(400)
        .json({ error: "Title, vendor, and Markdown are required." });
    const result = db
      .prepare(
        "INSERT INTO snippets (title, vendor, language, tags, markdown, owner_id) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(...snippetValues(req.body), req.user.id);
    const id = Number(result.lastInsertRowid);
    audit(req, "snippet.created", "snippet", id);
    res
      .status(201)
      .json({
        snippet: db.prepare("SELECT * FROM snippets WHERE id = ?").get(id),
      });
  });
  app.put("/api/snippets/:id", (req, res) => {
    const snippet = db
      .prepare("SELECT * FROM snippets WHERE id = ?")
      .get(req.params.id);
    if (!snippet) return res.status(404).json({ error: "Snippet not found." });
    if (snippet.owner_id !== req.user.id && req.user.role !== "admin")
      return res
        .status(403)
        .json({
          error: "Only the owner or an administrator can edit this snippet.",
        });
    if (!validSnippet(req.body))
      return res
        .status(400)
        .json({ error: "Title, vendor, and Markdown are required." });
    db.prepare(
      "UPDATE snippets SET title = ?, vendor = ?, language = ?, tags = ?, markdown = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(...snippetValues(req.body), snippet.id);
    audit(req, "snippet.updated", "snippet", snippet.id);
    res.json({
      snippet: db
        .prepare("SELECT * FROM snippets WHERE id = ?")
        .get(snippet.id),
    });
  });

  app.get("/api/vendor-credentials", (req, res) =>
    res.json({
      credentials: db
        .prepare(
          "SELECT id, owner_id, vendor, label, base_url, created_at FROM vendor_credentials WHERE owner_id = ? ORDER BY label",
        )
        .all(req.user.id),
    }),
  );
  app.get("/api/vendor-credentials/:id", (req, res) => {
    const credential = db
      .prepare("SELECT * FROM vendor_credentials WHERE id = ?")
      .get(req.params.id);
    if (!credential)
      return res.status(404).json({ error: "Integration not found." });
    res.json({ credential });
  });
  app.post("/api/vendor-credentials", (req, res) => {
    const { vendor, label, api_key, base_url } = req.body;
    if (![vendor, label, api_key, base_url].every(validText))
      return res
        .status(400)
        .json({ error: "Vendor, label, API key, and base URL are required." });
    const id = Number(
      db
        .prepare(
          "INSERT INTO vendor_credentials (owner_id, vendor, label, api_key, base_url) VALUES (?, ?, ?, ?, ?)",
        )
        .run(req.user.id, vendor, label, api_key, base_url).lastInsertRowid,
    );
    audit(req, "integration.created", "vendor_credential", id);
    res.status(201).json({ id });
  });
  app.delete("/api/vendor-credentials/:id", (req, res) => {
    const record = db
      .prepare("SELECT * FROM vendor_credentials WHERE id = ? AND owner_id = ?")
      .get(req.params.id, req.user.id);
    if (!record)
      return res.status(404).json({ error: "Integration not found." });
    if (
      db
        .prepare("SELECT id FROM customer_accounts WHERE integration_id = ?")
        .get(record.id)
    )
      return res
        .status(409)
        .json({
          error:
            "Move linked customer accounts before removing this integration.",
        });
    db.prepare("DELETE FROM vendor_credentials WHERE id = ?").run(record.id);
    audit(req, "integration.deleted", "vendor_credential", record.id);
    res.status(204).end();
  });
  app.post("/api/integrations/test", async (req, res) => {
    if (!validText(req.body.url))
      return res.status(400).json({ error: "Enter an endpoint URL." });
    const response = await fetch(req.body.url, {
      signal: AbortSignal.timeout(5000),
    });
    const body = (await response.text()).slice(0, 16000);
    audit(req, "integration.tested", "integration", null);
    res.json({
      status: response.status,
      contentType: response.headers.get("content-type"),
      body,
    });
  });
  app.get("/api/diagnostics", (_req, res) => {
    const vendorCredentials = db
      .prepare(
        "SELECT vendor, label, api_key FROM vendor_credentials ORDER BY id",
      )
      .all();
    res.json({
      configuration: config,
      runtime: {
        node: process.version,
        uptime: process.uptime(),
        pid: process.pid,
      },
      vendorCredentials,
    });
  });

  app.use("/api/admin", adminOnly);
  app.get("/api/admin/users", (_req, res) =>
    res.json({
      users: db
        .prepare(
          "SELECT id, name, email, team, role, created_at FROM users ORDER BY name",
        )
        .all(),
    }),
  );
  app.post("/api/admin/users", (req, res) => {
    const { name, email, team, role, password } = req.body;
    if (
      ![name, email, team, password].every(validText) ||
      !["member", "admin"].includes(role) ||
      password.length < 10
    )
      return res
        .status(400)
        .json({
          error: "Complete all fields; passwords need at least 10 characters.",
        });
    if (db.prepare("SELECT id FROM users WHERE email = ?").get(email))
      return res
        .status(409)
        .json({ error: "That email already has an account." });
    const id = Number(
      db
        .prepare(
          "INSERT INTO users (name, email, team, role, password_hash) VALUES (?, ?, ?, ?, ?)",
        )
        .run(name, email, team, role, hashPassword(password)).lastInsertRowid,
    );
    audit(req, "user.created", "user", id);
    res
      .status(201)
      .json({
        user: publicUser(
          db.prepare("SELECT * FROM users WHERE id = ?").get(id),
        ),
      });
  });
  app.patch("/api/admin/users/:id", (req, res) => {
    if (!["member", "admin"].includes(req.body.role))
      return res.status(400).json({ error: "Choose member or admin." });
    if (Number(req.params.id) === req.user.id && req.body.role !== "admin")
      return res
        .status(400)
        .json({ error: "Ask another administrator to change your role." });
    const result = db
      .prepare("UPDATE users SET role = ? WHERE id = ?")
      .run(req.body.role, req.params.id);
    if (!result.changes)
      return res.status(404).json({ error: "Account not found." });
    audit(req, "user.updated", "user", Number(req.params.id));
    res.json({
      user: publicUser(
        db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id),
      ),
    });
  });
  app.get("/api/admin/integrations", (_req, res) =>
    res.json({
      integrations: db
        .prepare(
          "SELECT id, label, vendor FROM vendor_credentials ORDER BY label",
        )
        .all(),
    }),
  );
  app.get("/api/admin/customer-accounts", (_req, res) =>
    res.json({
      customers: db
        .prepare(
          "SELECT c.*, v.vendor, v.label AS integration_label FROM customer_accounts c JOIN vendor_credentials v ON c.integration_id = v.id ORDER BY c.name",
        )
        .all(),
    }),
  );
  const customerValues = (body) => [
    body.name,
    body.email,
    body.external_id,
    Number(body.integration_id),
    body.status,
  ];
  const validCustomer = (body) =>
    [body.name, body.email, body.external_id].every(validText) &&
    ["active", "paused", "onboarding"].includes(body.status) &&
    !!db
      .prepare("SELECT id FROM vendor_credentials WHERE id = ?")
      .get(Number(body.integration_id) || 0);
  app.post("/api/admin/customer-accounts", (req, res) => {
    if (!validCustomer(req.body))
      return res
        .status(400)
        .json({ error: "Complete all fields and select an integration." });
    const id = Number(
      db
        .prepare(
          "INSERT INTO customer_accounts (name, email, external_id, integration_id, status) VALUES (?, ?, ?, ?, ?)",
        )
        .run(...customerValues(req.body)).lastInsertRowid,
    );
    audit(req, "customer.created", "customer_account", id);
    res.status(201).json({ id });
  });
  app.put("/api/admin/customer-accounts/:id", (req, res) => {
    if (!validCustomer(req.body))
      return res
        .status(400)
        .json({ error: "Complete all fields and select an integration." });
    const result = db
      .prepare(
        "UPDATE customer_accounts SET name = ?, email = ?, external_id = ?, integration_id = ?, status = ? WHERE id = ?",
      )
      .run(...customerValues(req.body), req.params.id);
    if (!result.changes)
      return res.status(404).json({ error: "Customer account not found." });
    audit(req, "customer.updated", "customer_account", Number(req.params.id));
    res.json({ id: Number(req.params.id) });
  });
  app.get("/api/admin/audit-log", (_req, res) =>
    res.json({
      events: db
        .prepare(
          "SELECT a.*, u.name AS actor FROM audit_log a LEFT JOIN users u ON a.actor_id = u.id ORDER BY a.id DESC LIMIT 100",
        )
        .all(),
    }),
  );
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Route not found." }),
  );
  app.use("/vendors", express.static(path.join(__dirname, "../vendors")));
  app.get("/metadata-index.json", (_req, res) =>
    res.sendFile(path.join(__dirname, "../metadata-index.json")),
  );
  app.use(express.static(path.join(__dirname, "../web-app")));
  app.use((error, _req, res, _next) => {
    const status =
      error instanceof multer.MulterError || error instanceof SyntaxError
        ? 400
        : 500;
    res
      .status(status)
      .json({
        error:
          status === 400
            ? "Check the request format and file size."
            : "The request could not be completed.",
      });
  });
  return app;
}
module.exports = { createApp };
