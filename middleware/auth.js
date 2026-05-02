require("dotenv").config();
const { Log } = require("../middleware/logger");

async function authMiddleware(req, res, next) {
  const token = process.env.ACCESS_TOKEN;

  if (!token) {
    await Log("backend", "error", "middleware", "ACCESS_TOKEN missing in environment");
    return res.status(401).json({ error: "Unauthorized: access token not configured" });
  }

  req.accessToken = token;
  next();
}

module.exports = authMiddleware;