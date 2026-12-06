const { randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");
const jwt = require("jsonwebtoken");

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(
    Buffer.from(hash, "hex"),
    scryptSync(password, salt, 64),
  );
}
function publicUser(user) {
  const { password_hash: _password, ...profile } = user;
  return profile;
}
function authentication(db, config) {
  return (req, res, next) => {
    try {
      const token =
        req.cookies.session ||
        req.get("Authorization")?.replace(/^Bearer /, "");
      const claims = jwt.verify(token, config.sessionSecret, {
        algorithms: ["HS256"],
        issuer: "snippet-library",
      });
      const user = db
        .prepare("SELECT * FROM users WHERE id = ?")
        .get(claims.sub);
      if (!user) return res.status(401).json({ error: "Please sign in." });
      req.user = publicUser(user);
      next();
    } catch {
      res.status(401).json({ error: "Please sign in." });
    }
  };
}
function adminOnly(req, res, next) {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Administrator access required." });
  next();
}
module.exports = {
  hashPassword,
  verifyPassword,
  publicUser,
  authentication,
  adminOnly,
};
