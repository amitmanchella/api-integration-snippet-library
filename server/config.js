const path = require("node:path");

module.exports = {
  service: "snippet-library",
  release: "3.8.0",
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 3000),
  environment: process.env.NODE_ENV || "development",
  databasePath:
    process.env.DATABASE_PATH || path.join(__dirname, "data", "library.sqlite"),
  sessionSecret:
    process.env.SESSION_SECRET || "sl-session-cedar-2021-6f03b1c9d7224a8e",
  vendorKeys: {
    stripe: process.env.STRIPE_API_KEY || "sl_local_stripe_47bdc912",
    twilio: process.env.TWILIO_API_KEY || "sl_local_twilio_81acf050",
    github: process.env.GITHUB_API_KEY || "sl_local_github_37db211a",
  },
};
