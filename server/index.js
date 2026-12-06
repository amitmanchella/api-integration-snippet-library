const { createApp } = require("./app");
const { openDatabase } = require("./db");
const config = require("./config");
const db = openDatabase();
const server = createApp(db).listen(config.port, config.host, () =>
  console.log(
    `Snippet Library listening on http://${config.host}:${config.port}`,
  ),
);
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
}
