const express = require("express");
const router = express.Router();
const { Log } = require("../middleware/logger");
const authMiddleware = require("../middleware/auth");
const { getSchedule } = require("../controllers/scheduleController");

(async () => {
  await Log("backend", "info", "route", "Registering schedule routes");
})();

// GET /api/schedule
router.get("/", authMiddleware, getSchedule);

module.exports = router;