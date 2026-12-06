const app = document.getElementById("app");
const navigation = document.getElementById("navigation");
const account = document.getElementById("account");
let user;
let staticMode = false;
let activePage = "";
let renderVersion = 0;
let searchVersion = 0;
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const date = (value) =>
  new Date(value.replace(" ", "T") + "Z").toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const field = (label, name, value = "", type = "text", extra = "") =>
  `<label>${label}<input name="${name}" type="${type}" value="${escape(value)}" ${extra} required></label>`;
const header = (eyebrow, title, description, actions = "") =>
  `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="subheading">${description}</p></div><div class="actions">${actions}</div></div>`;
const vendorBadge = (vendor) =>
  `<span class="vendor-icon ${escape(vendor)}">${escape(vendor.slice(0, 2).toUpperCase())}</span>`;
const empty = (message) => `<div class="empty">${message}</div>`;
function notice(message, error = false) {
  const element = document.getElementById("notice");
  element.textContent = message;
  element.className = error ? "notice error" : "notice";
  element.hidden = false;
}
async function api(url, options = {}) {
  const response = await fetch("/api" + url, {
    ...options,
    headers:
      options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" },
  });
  if (response.status === 204) return null;
  const payload = await response.json();
  if (!response.ok) {
    if (response.status === 401 && !url.includes("/auth/")) {
      user = null;
      chrome();
      signIn();
    }
    throw new Error(payload.error || "The request could not be completed.");
  }
  return payload;
}
function chrome() {
  navigation.innerHTML = user
    ? `<a href="#library" data-page="library"><span>▦</span>Snippet library</a><a href="#integrations" data-page="integrations"><span>⇄</span>Integrations</a>${user.role === "admin" ? '<div class="workspace-label">MANAGE</div><a href="#admin/users" data-page="admin"><span>▤</span>Administration</a><a href="#diagnostics" data-page="diagnostics"><span>◷</span>Diagnostics</a>' : ""}<a href="#catalog" data-page="catalog"><span>⌘</span>Vendor catalog</a>`
    : '<a href="#library">▦ &nbsp; Snippet library</a>';
  account.innerHTML = user
    ? `<span class="avatar">${escape(
        user.name
          .split(" ")
          .map((word) => word[0])
          .join(""),
      )}</span><span>${escape(user.name)}<small>${escape(user.team)}</small></span><button class="text-button" id="logout">Sign out</button>`
    : '<span class="muted">Team workspace</span>';
  document.getElementById("logout")?.addEventListener("click", async () => {
    try {
      await api("/auth/logout", { method: "POST" });
      user = null;
      chrome();
      signIn();
    } catch (error) {
      notice(error.message, true);
    }
  });
}
function signIn() {
  app.innerHTML = `<div class="login-layout"><section><p class="eyebrow">THE PLATFORM TEAM'S SHARED WORKSPACE</p><h1>Good integrations<br>start here.</h1><p class="subheading">Find a proven pattern. Connect a vendor.<br>Keep the next team moving.</p><div class="login-stats"><div><strong>01</strong>Reusable patterns</div><div><strong>02</strong>Shared context</div><div><strong>03</strong>Clear ownership</div></div></section><section class="panel login-panel"><span class="label">EMPLOYEE ACCESS</span><h2>Sign in to your workspace</h2><p class="muted">Use your Northstar employee account.</p><form id="login">${field("Work email", "email", "", "email", 'autocomplete="username"')}${field("Password", "password", "", "password", 'autocomplete="current-password"')}<button class="primary" type="submit">Sign in <span>→</span></button></form><p class="form-note">Need an account? Contact your platform administrator.</p></section></div>`;
}
function cards(snippets) {
  return snippets.length
    ? snippets
        .map(
          (snippet) =>
            `<a class="snippet-card" href="#snippet/${snippet.id}"><div class="card-top">${vendorBadge(snippet.vendor)}<span class="muted">${escape(snippet.language)}</span><span class="card-arrow">↗</span></div><h2>${escape(snippet.title)}</h2><p class="card-description">${escape(snippet.markdown.replace(/[#`*]/g, "").slice(0, 105))}…</p><div class="tags">${snippet.tags
              .split(",")
              .filter(Boolean)
              .slice(0, 3)
              .map((tag) => `<span>${escape(tag.trim())}</span>`)
              .join(
                "",
              )}</div><div class="card-footer"><span>${escape(snippet.vendor)}</span><span>Updated ${date(snippet.updated_at)}</span></div></a>`,
        )
        .join("")
    : empty("No snippets match your search. Try a vendor or topic.");
}
async function render() {
  if (!user) return signIn();
  const version = ++renderVersion;
  const route = location.hash.slice(1) || "library";
  const [page, id] = route.split("/");
  activePage = page;
  document.getElementById("notice").hidden = true;
  document
    .querySelectorAll("nav a")
    .forEach((link) =>
      link.classList.toggle("active", link.dataset.page === page),
    );
  app.innerHTML = empty("Loading workspace…");
  try {
    let html;
    if (page === "library") {
      const { snippets } = await api("/snippets?sort=updated_at");
      html =
        header(
          "KNOWLEDGE / INTEGRATIONS",
          "Snippet library",
          "Patterns that work. Context that stays with your team.",
          '<a class="primary button" href="#new">+ Create snippet</a>',
        ) +
        `<div class="overview-strip"><div><strong>${snippets.length}</strong> shared snippets</div><div><strong>${new Set(snippets.map((s) => s.vendor)).size}</strong> vendor integrations</div><div><span class="status-dot"></span> Team-maintained collection</div></div><div class="toolbar"><input id="searchBox" type="search" placeholder="Search snippets, vendors, or topics…" aria-label="Search snippets"><select id="sort" aria-label="Sort snippets"><option value="updated_at">Last updated</option><option value="title">Title</option><option value="vendor">Vendor</option><option value="created_at">Created date</option></select><span id="resultCount">${snippets.length} snippets</span></div><div id="snippetResults" class="snippet-grid">${cards(snippets)}</div><details class="panel import-panel"><summary>Import from an existing collection</summary><p class="muted">Upload a JSON export containing one snippet or an array of snippets.</p><form id="import"><input name="file" type="file" accept=".json,application/json" aria-label="Snippet export" required><button type="submit" class="secondary">Import snippets</button></form></details>`;
    } else if (page === "snippet") {
      const { snippet } = await api(`/snippets/${id}`);
      html =
        `<a class="back" href="#library">← All snippets</a>` +
        header(
          escape(snippet.vendor.toUpperCase()),
          escape(snippet.title),
          `${escape(snippet.language)} · Updated ${date(snippet.updated_at)}`,
          snippet.owner_id === user.id || user.role === "admin"
            ? `<a class="secondary button" href="#edit/${id}">Edit snippet</a>`
            : "",
        ) +
        `<article class="panel markdown">${marked.parse(snippet.markdown)}</article>`;
    } else if (page === "new" || page === "edit") {
      const snippet =
        page === "edit" ? (await api(`/snippets/${id}`)).snippet : {};
      html =
        `<a class="back" href="#library">← All snippets</a>` +
        header(
          "CONTRIBUTE",
          page === "edit" ? "Edit snippet" : "Create a snippet",
          "Give the next team a useful starting point.",
        ) +
        `<form class="panel editor" id="snippet-form" data-id="${escape(snippet.id || "")}"><div class="form-grid">${field("Title", "title", snippet.title)}${field("Vendor", "vendor", snippet.vendor)}${field("Language", "language", snippet.language || "JavaScript")}${field("Topics, separated by commas", "tags", snippet.tags || "integration")}</div><label>Markdown<textarea name="markdown" rows="16" required placeholder="# Integration guide">${escape(snippet.markdown || "")}</textarea></label><div class="form-actions"><a href="#library" class="text-button">Cancel</a><button class="primary" type="submit">Save snippet</button></div></form>`;
    } else if (page === "integrations") {
      const { credentials } = await api("/vendor-credentials");
      html =
        header(
          "CONNECTIONS",
          "Your integrations",
          "Vendor credentials and endpoints used by your team.",
        ) +
        `<div class="two-columns"><section><h2 class="section-title">Saved connections <span class="count">${credentials.length}</span></h2>${credentials.length ? credentials.map((c) => `<div class="panel connection">${vendorBadge(c.vendor)}<div><h3>${escape(c.label)}</h3><p class="muted">${escape(c.base_url)}</p></div><button class="secondary" data-action="credential" data-id="${c.id}">View</button><button class="text-button" data-action="remove-credential" data-id="${c.id}">Remove</button><div id="credential-${c.id}" class="credential-detail" hidden></div></div>`).join("") : empty("No saved connections yet. Add your first integration.")}
      <section class="panel"><h2>Test an endpoint</h2><p class="muted">Check the response before adding it to a workflow.</p><form id="test-integration">${field("Endpoint URL", "url", "", "url", 'placeholder="https://api.example.com/health"')}<button class="secondary" type="submit">Test integration</button></form><pre id="test-result" hidden></pre></section></section><section class="panel"><p class="eyebrow">NEW CONNECTION</p><h2>Save vendor credentials</h2><form id="credential-form">${field("Vendor", "vendor", "", "text", 'placeholder="stripe"')}${field("Connection label", "label", "", "text", 'placeholder="Revenue billing"')}${field("API key", "api_key", "", "password", 'autocomplete="off"')}${field("Base URL", "base_url", "", "url", 'placeholder="https://api.stripe.com"')}<button class="primary" type="submit">Save connection</button></form></section></div>`;
    } else if (page === "admin") {
      if (user.role !== "admin")
        throw new Error("Administrator access required.");
      const tab = id || "users";
      html =
        header(
          "WORKSPACE MANAGEMENT",
          "Administration",
          "People, customer accounts, and the history behind each change.",
        ) +
        `<div class="tabs"><a class="${tab === "users" ? "active" : ""}" href="#admin/users">Users</a><a class="${tab === "customers" ? "active" : ""}" href="#admin/customers">Customer accounts</a><a class="${tab === "audit" ? "active" : ""}" href="#admin/audit">Activity log</a></div>`;
      if (tab === "users") {
        const { users } = await api("/admin/users");
        html += `<div class="panel table-wrap"><table><thead><tr><th>Employee</th><th>Team</th><th>Role</th><th>Joined</th><th></th></tr></thead><tbody>${users.map((u) => `<tr><td><strong>${escape(u.name)}</strong><small>${escape(u.email)}</small></td><td>${escape(u.team)}</td><td><span class="badge">${escape(u.role)}</span></td><td>${date(u.created_at)}</td><td>${u.id !== user.id ? `<button class="text-button" data-action="role" data-id="${u.id}" data-role="${u.role === "admin" ? "member" : "admin"}">Make ${u.role === "admin" ? "member" : "admin"}</button>` : "Current account"}</td></tr>`).join("")}</tbody></table></div><section class="panel"><h2>Add an employee</h2><form id="user-form"><div class="form-grid">${field("Full name", "name")}${field("Work email", "email", "", "email")}${field("Team", "team")}${field("Initial password", "password", "", "password", 'minlength="10"')}<label>Role<select name="role"><option>member</option><option>admin</option></select></label></div><button class="primary" type="submit">Create account</button></form></section>`;
      } else if (tab === "customers") {
        const [{ customers }, { integrations }] = await Promise.all([
          api("/admin/customer-accounts"),
          api("/admin/integrations"),
        ]);
        html += `<div class="panel table-wrap"><table><thead><tr><th>Customer</th><th>External ID</th><th>Integration</th><th>Status</th><th></th></tr></thead><tbody>${customers.map((c) => `<tr><td><strong>${escape(c.name)}</strong><small>${escape(c.email)}</small></td><td><code>${escape(c.external_id)}</code></td><td>${escape(c.integration_label)}</td><td><span class="badge ${escape(c.status)}">${escape(c.status)}</span></td><td><button class="text-button" data-action="edit-customer" data-customer="${escape(JSON.stringify(c))}">Edit</button></td></tr>`).join("")}</tbody></table></div><section class="panel"><h2 id="customer-form-title">Add a customer account</h2><form id="customer-form"><input name="id" type="hidden"><div class="form-grid">${field("Customer name", "name")}${field("Contact email", "email", "", "email")}${field("External account ID", "external_id")}<label>Integration<select name="integration_id" required><option value="">Select integration</option>${integrations.map((i) => `<option value="${i.id}">${escape(i.label)} (${escape(i.vendor)})</option>`).join("")}</select></label><label>Status<select name="status"><option>onboarding</option><option>active</option><option>paused</option></select></label></div><button class="primary" type="submit">Save customer</button></form></section>`;
      } else if (tab === "audit") {
        const { events } = await api("/admin/audit-log");
        html += `<div class="panel table-wrap"><table><thead><tr><th>Activity</th><th>Employee</th><th>Record</th><th>Date</th></tr></thead><tbody>${events.map((e) => `<tr><td>${escape(e.action)}</td><td>${escape(e.actor || "System")}</td><td>${escape(e.resource_type)} ${e.resource_id || ""}</td><td>${date(e.created_at)}</td></tr>`).join("")}</tbody></table></div>`;
      } else throw new Error("Page not found.");
    } else if (page === "diagnostics") {
      if (user.role !== "admin")
        throw new Error("Administrator access required.");
      const diagnostics = await api("/admin/diagnostics");
      html =
        header(
          "OPERATIONS",
          "Workspace diagnostics",
          "Runtime information for integration support.",
        ) +
        `<section class="panel"><h2>Runtime</h2><pre>${escape(JSON.stringify(diagnostics, null, 2))}</pre></section>`;
    } else if (page === "catalog") {
      html =
        header(
          "REFERENCE",
          "Vendor catalog",
          "Original integration examples, also available through MCP.",
        ) +
        '<div class="catalog-layout"><aside id="vendorResults"></aside><section class="panel markdown" id="snippetView" aria-live="polite">Select a vendor to view its integration guide.</section></div>';
    } else throw new Error("Page not found.");
    if (version !== renderVersion) return;
    app.innerHTML = html;
    if (page === "library") {
      document.getElementById("searchBox").addEventListener("input", search);
      document.getElementById("sort").addEventListener("change", search);
    }
    if (page === "catalog") await catalog();
  } catch (error) {
    if (version === renderVersion)
      app.innerHTML = `<section class="panel"><h1>Unable to open this page</h1><p>${escape(error.message)}</p><a href="#library">Return to library</a></section>`;
  }
}
async function search() {
  const version = ++searchVersion;
  const term = document.getElementById("searchBox").value.trim();
  const sort = document.getElementById("sort").value;
  try {
    const { snippets } = await api(
      term
        ? `/snippets/search?q=${encodeURIComponent(term)}`
        : `/snippets?sort=${sort}`,
    );
    if (activePage !== "library" || version !== searchVersion) return;
    document.getElementById("snippetResults").innerHTML = cards(snippets);
    document.getElementById("resultCount").textContent =
      `${snippets.length} snippets`;
  } catch (error) {
    notice(error.message, true);
  }
}
async function catalog() {
  const { loadIndex } = await import("./data.js");
  const { renderVendorList } = await import("./ui.js");
  const index = await loadIndex();
  window.allVendors = index.vendors;
  renderVendorList(index.vendors);
}
app.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const formId = form.getAttribute("id");
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  const data = Object.fromEntries(new FormData(form));
  const request = (url, method = "POST", body = data) =>
    api(url, { method, body: JSON.stringify(body) });
  try {
    if (formId === "login") {
      user = (await request("/auth/login")).user;
      chrome();
      await render();
    } else if (formId === "snippet-form") {
      const result = await request(
        "/snippets" + (form.dataset.id ? "/" + form.dataset.id : ""),
        form.dataset.id ? "PUT" : "POST",
      );
      location.hash = `snippet/${result.snippet.id}`;
    } else if (formId === "credential-form") {
      await request("/vendor-credentials");
      await render();
      notice("Connection saved.");
    } else if (formId === "test-integration") {
      const result = await request("/integrations/test");
      const output = document.getElementById("test-result");
      output.hidden = false;
      output.textContent = JSON.stringify(result, null, 2);
    } else if (formId === "user-form") {
      await request("/admin/users");
      await render();
      notice("Employee account created.");
    } else if (formId === "customer-form") {
      await request(
        "/admin/customer-accounts" + (data.id ? "/" + data.id : ""),
        data.id ? "PUT" : "POST",
      );
      await render();
      notice("Customer account saved.");
    } else if (formId === "import") {
      const result = await api("/snippets/import", {
        method: "POST",
        body: new FormData(form),
      });
      await render();
      notice(`Imported ${result.count} snippets.`);
    }
  } catch (error) {
    notice(error.message, true);
  } finally {
    if (button) button.disabled = false;
  }
});
app.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  try {
    if (action === "credential") {
      const { credential } = await api(`/vendor-credentials/${id}`);
      const detail = document.getElementById(`credential-${id}`);
      detail.hidden = !detail.hidden;
      detail.textContent = `${credential.label}: ${credential.api_key}`;
      button.textContent = detail.hidden ? "View" : "Hide";
    } else if (action === "remove-credential") {
      if (!confirm("Remove this saved connection?")) return;
      await api(`/vendor-credentials/${id}`, { method: "DELETE" });
      await render();
      notice("Connection removed.");
    } else if (action === "role") {
      await api(`/admin/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ role: button.dataset.role }),
      });
      await render();
      notice("Employee role updated.");
    } else if (action === "edit-customer") {
      const customer = JSON.parse(button.dataset.customer);
      const form = document.getElementById("customer-form");
      for (const element of form.elements)
        if (element.name in customer) element.value = customer[element.name];
      document.getElementById("customer-form-title").textContent =
        "Edit customer account";
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      form.elements.name.focus();
    }
  } catch (error) {
    notice(error.message, true);
  }
});
window.addEventListener("hashchange", () => {
  if (!staticMode) render();
});
async function boot() {
  try {
    const health = await fetch("/api/health");
    if (
      !health.ok ||
      !health.headers.get("content-type")?.includes("application/json")
    ) {
      staticMode = true;
      navigation.innerHTML =
        '<a class="active" href="#catalog">▦ &nbsp; Vendor catalog</a>';
      app.innerHTML =
        header(
          "REFERENCE",
          "Snippet library",
          "Curated API integration examples for your next project.",
        ) +
        '<div class="toolbar"><input id="searchBox" type="search" placeholder="Search vendor or topic…" aria-label="Search vendors"></div><div class="catalog-layout"><aside id="vendorResults"></aside><section class="panel markdown" id="snippetView" aria-live="polite">Select a vendor to view its integration guide.</section></div>';
      await catalog();
      document
        .getElementById("searchBox")
        .addEventListener("input", async (event) => {
          const { renderVendorList } = await import("./ui.js");
          const term = event.target.value.toLowerCase();
          renderVendorList(
            window.allVendors.filter(
              (v) =>
                v.vendorName.toLowerCase().includes(term) ||
                v.topics.some((t) => t.toLowerCase().includes(term)),
            ),
          );
        });
      return;
    }
    try {
      user = (await api("/auth/me")).user;
    } catch {
      user = null;
    }
    chrome();
    await render();
  } catch (error) {
    app.innerHTML = empty(escape(error.message));
  }
}
boot();
