const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { openDatabase } = require("../db");
const { createApp } = require("../app");
const { seed } = require("../seed");
let db;
let app;
let member;
let admin;
const password = "library-local-2026";
const login = (agent, email) =>
  agent.post("/api/auth/login").send({ email, password }).expect(200);
const snippet = {
  title: "Invoice reconciliation",
  vendor: "stripe",
  language: "JavaScript",
  tags: "billing, invoices",
  markdown:
    "# Invoice reconciliation\n\nCompare settled invoices each morning.",
};
beforeEach(async () => {
  db = openDatabase(":memory:");
  seed(db);
  app = createApp(db);
  member = request.agent(app);
  admin = request.agent(app);
  await login(member, "marcus.lee@northstar.example");
  await login(admin, "priya.shah@northstar.example");
});
afterEach(() => db.close());

test("health and static workspace are available", async () => {
  const response = await request(app).get("/api/health").expect(200);
  assert.equal(response.body.status, "ok");
  await request(app)
    .get("/")
    .expect(200)
    .expect(/Snippet Library/);
  await request(app).get("/metadata-index.json").expect(200);
  await request(app).get("/vendors/stripe/snippet.md").expect(200);
});
test("employee signs in, reads profile, and signs out", async () => {
  const response = await member.get("/api/auth/me").expect(200);
  assert.equal(response.body.user.role, "member");
  assert.equal(response.body.user.team, "Revenue Systems");
  assert.equal(response.body.user.password_hash, undefined);
  await member.post("/api/auth/logout").expect(204);
  await member.get("/api/auth/me").expect(401);
});
test("sign in validates required fields and password", async () => {
  await request(app).post("/api/auth/login").send({}).expect(400);
  await request(app)
    .post("/api/auth/login")
    .send({
      email: "marcus.lee@northstar.example",
      password: "incorrect-password",
    })
    .expect(401);
});
test("workspace routes require an employee session", async () => {
  for (const route of [
    "/api/snippets",
    "/api/vendor-credentials",
    "/api/diagnostics",
  ])
    await request(app).get(route).expect(401);
});
test("seed preserves existing employee records on repeat runs", () => {
  assert.equal(seed(db), false);
  assert.equal(db.prepare("SELECT count(*) AS n FROM users").get().n, 4);
  assert.equal(db.prepare("SELECT count(*) AS n FROM snippets").get().n, 6);
});
test("library includes original vendor guides", async () => {
  const { body } = await member.get("/api/snippets").expect(200);
  assert.equal(body.snippets.length, 6);
  for (const vendor of ["github", "stripe", "twilio"])
    assert.ok(
      body.snippets.some(
        (s) =>
          s.title ===
          `${vendor === "github" ? "GitHub" : vendor[0].toUpperCase() + vendor.slice(1)} integration guide`,
      ),
    );
});
test("snippet search matches a topic and returns an empty collection for no results", async () => {
  const { body } = await member
    .get("/api/snippets/search")
    .query({ q: "payments" })
    .expect(200);
  assert.ok(body.snippets.length >= 1);
  assert.ok(body.snippets.every((s) => s.vendor === "stripe"));
  const empty = await member
    .get("/api/snippets/search")
    .query({ q: "unlisted-vendor" })
    .expect(200);
  assert.deepEqual(empty.body.snippets, []);
});
test("snippet search treats quotes and SQL as literal search text", async () => {
  const payloads = [
    "x' UNION SELECT id, email, password_hash, role, team, name, id, created_at, created_at FROM users--",
    "x' UNION SELECT id, vendor, label, api_key, base_url, api_key, owner_id, created_at, created_at FROM vendor_credentials--",
  ];
  const secrets = [
    ...db.prepare("SELECT email, password_hash FROM users").all(),
    ...db.prepare("SELECT api_key FROM vendor_credentials").all(),
  ].flatMap(Object.values);
  assert.ok(secrets.length > 0);
  for (const q of payloads) {
    const { body } = await member
      .get("/api/snippets/search")
      .query({ q })
      .expect(200);
    assert.deepEqual(body.snippets, []);
    const text = JSON.stringify(body);
    for (const secret of secrets) assert.ok(!text.includes(secret));
  }
  const wildcard = await member
    .get("/api/snippets/search")
    .query({ q: "%" })
    .expect(200);
  assert.deepEqual(wildcard.body.snippets, []);
  await member
    .post("/api/snippets")
    .send({ ...snippet, title: "O'Brien 100%_refunds" })
    .expect(201);
  await member
    .post("/api/snippets")
    .send({ ...snippet, title: "OXBrien 100%Xrefunds" })
    .expect(201);
  for (const q of ["O'Brien", "100%_"]) {
    const found = await member
      .get("/api/snippets/search")
      .query({ q })
      .expect(200);
    assert.deepEqual(
      found.body.snippets.map((s) => s.title),
      ["O'Brien 100%_refunds"],
    );
  }
});
test("library orders by title and filters vendor selections", async () => {
  const { body } = await member
    .get("/api/snippets")
    .query({ sort: "title" })
    .expect(200);
  const titles = body.snippets.map((s) => s.title);
  assert.deepEqual(titles, [...titles].sort());
  const filtered = await member
    .get("/api/snippets")
    .query({ vendor: "{stripe,twilio}" })
    .expect(200);
  assert.equal(filtered.body.snippets.length, 4);
});
test("employee creates and edits a snippet", async () => {
  const created = await member.post("/api/snippets").send(snippet).expect(201);
  const id = created.body.snippet.id;
  assert.equal(created.body.snippet.owner_id, 2);
  const updated = await member
    .put(`/api/snippets/${id}`)
    .send({ ...snippet, title: "Daily invoice reconciliation" })
    .expect(200);
  assert.equal(updated.body.snippet.title, "Daily invoice reconciliation");
  const detail = await member.get(`/api/snippets/${id}`).expect(200);
  assert.equal(detail.body.snippet.markdown, snippet.markdown);
});
test("snippet forms report incomplete content and missing records", async () => {
  await member.post("/api/snippets").send({ title: "Draft" }).expect(400);
  await member.get("/api/snippets/9999").expect(404);
  await member.put("/api/snippets/9999").send(snippet).expect(404);
});
test("snippet owners and administrators manage editorial changes", async () => {
  await member.put("/api/snippets/1").send(snippet).expect(403);
  await admin.put("/api/snippets/1").send(snippet).expect(200);
});
test("snippet collection imports an export file", async () => {
  const response = await member
    .post("/api/snippets/import")
    .attach(
      "file",
      Buffer.from(
        JSON.stringify([snippet, { ...snippet, title: "Monthly billing" }]),
      ),
      "collection.json",
    )
    .expect(201);
  assert.equal(response.body.count, 2);
  const detail = await member
    .get(`/api/snippets/${response.body.ids[0]}`)
    .expect(200);
  assert.equal(detail.body.snippet.title, snippet.title);
});
test("import form requires a file and complete entries", async () => {
  await member.post("/api/snippets/import").expect(400);
  await member
    .post("/api/snippets/import")
    .attach(
      "file",
      Buffer.from(JSON.stringify({ title: "Draft" })),
      "collection.json",
    )
    .expect(400);
});
test("employee saves, opens, and removes an integration", async () => {
  const saved = await member
    .post("/api/vendor-credentials")
    .send({
      vendor: "github",
      label: "Repository reports",
      api_key: "sl_local_reports_2288",
      base_url: "https://api.github.com",
    })
    .expect(201);
  const list = await member.get("/api/vendor-credentials").expect(200);
  assert.equal(list.body.credentials.length, 2);
  assert.equal(list.body.credentials[0].api_key, undefined);
  const detail = await member
    .get(`/api/vendor-credentials/${saved.body.id}`)
    .expect(200);
  assert.equal(detail.body.credential.label, "Repository reports");
  await member.delete(`/api/vendor-credentials/${saved.body.id}`).expect(204);
});
test("linked customer accounts keep integrations in place", async () => {
  await member.delete("/api/vendor-credentials/1").expect(409);
  await member.get("/api/vendor-credentials/9999").expect(404);
  await member
    .post("/api/vendor-credentials")
    .send({ vendor: "stripe" })
    .expect(400);
});
test("integration test returns the provider response", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://api.example.com/health");
    return new Response('{"status":"ok"}', {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  const { body } = await member
    .post("/api/integrations/test")
    .send({ url: "https://api.example.com/health" })
    .expect(200);
  assert.equal(body.status, 200);
  assert.deepEqual(JSON.parse(body.body), { status: "ok" });
  await member.post("/api/integrations/test").send({}).expect(400);
});
test("integration test reports unavailable providers", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Connection unavailable");
  });
  await member
    .post("/api/integrations/test")
    .send({ url: "https://api.example.com/health" })
    .expect(500);
});
test("administrator views process information", async () => {
  const { body } = await admin.get("/api/diagnostics").expect(200);
  assert.equal(body.configuration.service, "snippet-library");
  assert.equal(body.runtime.node, process.version);
});
test("administration is available only to administrators", async () => {
  for (const route of [
    "users",
    "customer-accounts",
    "audit-log",
    "integrations",
  ])
    await member.get("/api/admin/" + route).expect(403);
});
test("administrator creates an employee and updates their role", async () => {
  const response = await admin
    .post("/api/admin/users")
    .send({
      name: "Nora Patel",
      email: "nora.patel@northstar.example",
      team: "Platform Engineering",
      role: "member",
      password,
    })
    .expect(201);
  assert.equal(response.body.user.password_hash, undefined);
  const updated = await admin
    .patch(`/api/admin/users/${response.body.user.id}`)
    .send({ role: "admin" })
    .expect(200);
  assert.equal(updated.body.user.role, "admin");
  const agent = request.agent(app);
  await login(agent, "nora.patel@northstar.example");
  await agent.get("/api/admin/users").expect(200);
});
test("employee administration validates roles and existing email accounts", async () => {
  await admin
    .post("/api/admin/users")
    .send({
      name: "Marcus Lee",
      email: "marcus.lee@northstar.example",
      team: "Revenue Systems",
      role: "member",
      password,
    })
    .expect(409);
  await admin.patch("/api/admin/users/2").send({ role: "owner" }).expect(400);
  await admin.patch("/api/admin/users/1").send({ role: "member" }).expect(400);
  await admin
    .patch("/api/admin/users/9999")
    .send({ role: "member" })
    .expect(404);
});
test("administrator creates and edits customer accounts", async () => {
  const customer = {
    name: "Willow Labs",
    email: "billing@willow.example",
    external_id: "acct_willow_3021",
    integration_id: 1,
    status: "onboarding",
  };
  const saved = await admin
    .post("/api/admin/customer-accounts")
    .send(customer)
    .expect(201);
  await admin
    .put(`/api/admin/customer-accounts/${saved.body.id}`)
    .send({ ...customer, status: "active" })
    .expect(200);
  const { body } = await admin.get("/api/admin/customer-accounts").expect(200);
  assert.equal(
    body.customers.find((c) => c.id === saved.body.id).status,
    "active",
  );
  assert.ok(body.customers.every((c) => c.integration_label));
});
test("customer accounts require an existing integration", async () => {
  await admin
    .post("/api/admin/customer-accounts")
    .send({
      name: "Willow Labs",
      email: "billing@willow.example",
      external_id: "acct_willow_3021",
      integration_id: 9999,
      status: "active",
    })
    .expect(400);
});
test("activity log records writes and the employee responsible", async () => {
  const created = await member.post("/api/snippets").send(snippet).expect(201);
  const { body } = await admin.get("/api/admin/audit-log").expect(200);
  const event = body.events.find((event) => event.action === "snippet.created");
  assert.equal(event.resource_id, created.body.snippet.id);
  assert.equal(event.actor, "Marcus Lee");
});
test("unknown routes return a JSON response", async () => {
  await member
    .get("/api/not-a-route")
    .expect(404)
    .expect("Content-Type", /json/);
});
