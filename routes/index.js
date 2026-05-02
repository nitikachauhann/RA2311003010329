const express = require("express");
const router = express.Router();
const { Log } = require("../middleware/logger");
const logRoutes = require("./logRoutes");
const scheduleRoutes = require("./scheduleRoutes");
const notificationRoutes = require("./notificationRoutes");

(async () => {
  await Log("backend", "info", "route", "Mounting all routes");
})();

router.use("/logs", logRoutes);
router.use("/schedule", scheduleRoutes);
router.use("/notifications", notificationRoutes);

module.exports = router;