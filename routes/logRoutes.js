const express = require("express");
const router = express.Router();
const { Log } = require("../middleware/logger");
const authMiddleware = require("../middleware/auth");
const logController = require("../controllers/logController");

// Log route registration
(async () => {
  await Log("backend", "info", "route", "Registering log routes");
})();

// POST /api/logs - Create a log entry
router.post("/", authMiddleware, logController.createLog);

// GET /api/logs - Get all log entries (from mock DB)
router.get("/", authMiddleware, logController.getLogs);

module.exports = router;