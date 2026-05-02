const { Log } = require("../middleware/logger");
const { getTop10Notifications } = require("../services/notificationService");

async function getTopNotifications(req, res) {
  await Log(
    "backend",
    "info",
    "controller",
    "getTopNotifications handler invoked"
  );

  try {
    await Log(
      "backend",
      "debug",
      "controller",
      "Delegating to notificationService.getTop10Notifications"
    );

    const results = await getTop10Notifications();

    await Log(
      "backend",
      "info",
      "controller",
      `Returning ${results.length} top notifications`
    );

    return res.status(200).json({ topNotifications: results });
  } catch (error) {
    await Log(
      "backend",
      "error",
      "controller",
      `getTopNotifications failed: ${error.message}`
    );
    return res.status(500).json({ error: error.message });
  }
}

module.exports = { getTopNotifications };