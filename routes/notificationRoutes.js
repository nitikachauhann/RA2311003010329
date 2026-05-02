const express = require("express");
const router = express.Router();
const { Log } = require("../middleware/logger");
const authMiddleware = require("../middleware/auth");
const { getTopNotifications } = require("../controllers/notificationController");

(async () => {
  await Log("backend", "info", "route", "Registering notification routes");
})();

// GET /api/notifications/top
router.get("/top", authMiddleware, getTopNotifications);

module.exports = router;