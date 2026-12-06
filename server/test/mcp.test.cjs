const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const path = require("node:path");
const mcpRoot = path.resolve(__dirname, "../../api-snippet-library-mcp");
const mcpRequire = createRequire(path.join(mcpRoot, "package.json"));
const { Client } = mcpRequire("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = mcpRequire(
  "@modelcontextprotocol/sdk/client/stdio.js",
);

test("MCP lists original vendor actions and returns snippets", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(mcpRoot, "build/index.js")],
    stderr: "pipe",
  });
  const client = new Client({ name: "workspace-check", version: "1.0.0" });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    for (const vendor of ["github", "stripe", "twilio"])
      assert.ok(tools.some((tool) => tool.name.startsWith(`${vendor}-`)));
    const result = await client.callTool({
      name: "stripe-auth",
      arguments: {},
    });
    assert.ok(result.content[0].text.includes("Stripe"));
    const echo = await client.callTool({
      name: "test-echo",
      arguments: { message: "workspace-ready" },
    });
    assert.equal(echo.content[0].text, "Echo: workspace-ready");
  } finally {
    await client.close();
  }
});
